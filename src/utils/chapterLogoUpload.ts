import { supabase } from '../lib/supabase';
import { Chapter } from '../types/chapters';

export const CHAPTER_LOGO_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const CHAPTER_LOGO_MIN_DIM = 48;
export const CHAPTER_LOGO_MAX_DIM = 4096;
export const CHAPTER_LOGO_TARGET_MAX = 512;

export type AllowedLogoFormat = 'png' | 'jpeg' | 'webp';

/**
 * Inspects binary magic headers (not just filename extension) to verify real image format.
 */
export function detectLogoFormatFromBytes(bytes: Uint8Array): AllowedLogoFormat | null {
  if (!bytes || bytes.length < 3) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }

  return null;
}

/**
 * Enforces permission boundary: Only authorized administrators or an approved
 * leader assigned to THIS chapter may modify the school's logo.
 */
export function canUserManageChapterBranding(
  chapter: Pick<Chapter, 'id' | 'leaders'>,
  actor: { email?: string | null; isAdmin?: boolean; assignedChapterId?: string | null }
): boolean {
  if (actor.isAdmin) return true;
  if (actor.assignedChapterId && actor.assignedChapterId === chapter.id) return true;
  const cleanEmail = (actor.email || '').trim().toLowerCase();
  if (!cleanEmail) return false;
  return Boolean(
    chapter.leaders?.some(
      l =>
        (l.email || '').trim().toLowerCase() === cleanEmail &&
        l.is_approved_by_admin !== false
    )
  );
}

export interface ValidatedLogoPreview {
  format: AllowedLogoFormat;
  mimeType: string;
  originalWidth: number;
  originalHeight: number;
  optimizedBlob: Blob;
  previewDataUrl: string;
}

/**
 * Reads magic bytes, checks size & pixel dimensions, and proportionally optimizes
 * the logo on a transparent-capable canvas (preserving PNG/WebP transparency).
 */
export async function validateAndOptimizeChapterLogo(
  file: File,
  maxBytes = CHAPTER_LOGO_MAX_BYTES
): Promise<ValidatedLogoPreview> {
  if (!file) {
    throw new Error('Please choose a logo image file first.');
  }
  if (file.size <= 0 || file.size > maxBytes) {
    throw new Error(`Logo file must be under ${(maxBytes / (1024 * 1024)).toFixed(1)} MB.`);
  }

  const headSlice = await file.slice(0, 16).arrayBuffer();
  const detected = detectLogoFormatFromBytes(new Uint8Array(headSlice));
  if (!detected) {
    throw new Error('Invalid image file content. Only genuine PNG, JPG/JPEG, and WebP logos are allowed.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image file.'));
      el.src = objectUrl;
    });

    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (
      w < CHAPTER_LOGO_MIN_DIM ||
      h < CHAPTER_LOGO_MIN_DIM ||
      w > CHAPTER_LOGO_MAX_DIM ||
      h > CHAPTER_LOGO_MAX_DIM
    ) {
      throw new Error(
        `Logo dimensions must be between ${CHAPTER_LOGO_MIN_DIM}x${CHAPTER_LOGO_MIN_DIM} and ${CHAPTER_LOGO_MAX_DIM}x${CHAPTER_LOGO_MAX_DIM} pixels (received ${w}x${h}).`
      );
    }

    // Proportional scaling without distortion
    const scale = Math.min(1, CHAPTER_LOGO_TARGET_MAX / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas image processor unavailable.');

    // Preserve alpha transparency for PNG & WebP
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outMime =
      detected === 'png'
        ? 'image/png'
        : detected === 'webp'
        ? 'image/webp'
        : 'image/jpeg';

    const optimizedBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        b => (b ? resolve(b) : reject(new Error('Failed to encode optimized logo image.'))),
        outMime,
        detected === 'png' ? undefined : 0.9
      );
    });

    const previewDataUrl = canvas.toDataURL(outMime, detected === 'png' ? undefined : 0.9);

    return {
      format: detected,
      mimeType: outMime,
      originalWidth: w,
      originalHeight: h,
      optimizedBlob,
      previewDataUrl
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Securely uploads an already-validated chapter school logo to Supabase Storage
 * (`images` bucket) and returns the public URL (with Data URL fallback only if storage is offline).
 */
export async function uploadValidatedChapterLogoToStorage(
  chapter: Pick<Chapter, 'id' | 'leaders'>,
  validated: ValidatedLogoPreview,
  actor: { email?: string | null; isAdmin?: boolean; assignedChapterId?: string | null }
): Promise<string> {
  if (!canUserManageChapterBranding(chapter, actor)) {
    throw new Error('Permission Denied: Only this chapter’s assigned leader or a YARIA administrator can update its school logo.');
  }

  const ext = validated.format === 'jpeg' ? 'jpg' : validated.format;
  const path = `chapter-logos/${chapter.id}-${Date.now()}.${ext}`;

  try {
    const { data, error } = await supabase.storage
      .from('images')
      .upload(path, validated.optimizedBlob, {
        contentType: validated.mimeType,
        upsert: true,
        cacheControl: '3600'
      });

    if (!error && data?.path) {
      const { data: pub } = supabase.storage.from('images').getPublicUrl(data.path);
      if (pub?.publicUrl) return pub.publicUrl;
    }
  } catch (err) {
    console.warn('Chapter logo cloud storage upload fallback notice:', err);
  }

  return validated.previewDataUrl;
}
