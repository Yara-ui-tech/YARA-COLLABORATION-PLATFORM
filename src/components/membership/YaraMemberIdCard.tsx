import React, { useState, useRef, useEffect } from 'react';
import { jsPDF } from 'jspdf';
import {
  Camera,
  Download,
  FileText,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  MapPin,
  CreditCard,
  Loader2,
  Sparkles,
  UserCheck
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { supabase } from '../../lib/supabase';
import { ASSETS } from '../../constants/assets';
import { useQrCode } from '../../utils/qrCodeHelper';
import { buildOfficialVerificationUrl } from '../../services/yaraCertificateStudioService';

interface Props {
  compact?: boolean;
}

function isRealUploadedPhoto(url?: string | null): boolean {
  if (!url || !url.trim()) return false;
  const clean = url.trim().toLowerCase();
  if (clean.includes('placeholder') || clean.includes('default') || clean.endsWith('avatar.svg')) {
    return false;
  }
  return true;
}

async function fetchAsBase64(url: string): Promise<string> {
  if (!url || url.startsWith('data:')) return url;
  try {
    const res = await fetch(url, { mode: 'cors' });
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || url));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return url;
  }
}

/**
 * Crops any uploaded image into a crisp centered 3:4 passport-sized portrait (420x560 JPEG)
 * so the Digital ID Card always looks clean, balanced, and professional.
 */
async function createPassportPortraitBlobAndDataUrl(
  file: File
): Promise<{ blob: Blob; dataUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = objectUrl;
    });

    const targetW = 420;
    const targetH = 560; // 3:4 standard passport photo ratio
    const targetRatio = targetW / targetH;
    const srcRatio = img.width / img.height;

    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;

    if (srcRatio > targetRatio) {
      // Landscape image: crop sides evenly, keeping centered face
      sw = img.height * targetRatio;
      sx = (img.width - sw) / 2;
    } else {
      // Tall portrait: crop slightly more from bottom so head stays nicely framed
      sh = img.width / targetRatio;
      sy = Math.max(0, (img.height - sh) * 0.25);
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Image conversion failed'))), 'image/jpeg', 0.9);
    });

    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function renderIdCardSvgToCanvas(svgEl: SVGSVGElement): Promise<HTMLCanvasElement> {
  const width = 2024;
  const height = 1276;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  const imgs = Array.from(clone.querySelectorAll('image'));
  await Promise.all(
    imgs.map(async img => {
      const href = img.getAttribute('href') || img.getAttribute('xlink:href') || '';
      if (href && !href.startsWith('data:')) {
        const b64 = await fetchAsBase64(href);
        img.setAttribute('href', b64);
        img.removeAttribute('xlink:href');
      }
    })
  );

  const svgStr = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = blobUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#06143F';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

function formatCardDate(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export const YaraMemberIdCard: React.FC<Props> = ({ compact = false }) => {
  const { user, profile, refreshProfile } = useAuth();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [resolvedMemberId, setResolvedMemberId] = useState<string>('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [downloading, setDownloading] = useState<'png' | 'pdf' | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Sync member photo & auto-assign a unique Member ID if registered member lacks one
  useEffect(() => {
    if (!user || !profile) return;

    const localKey = `yara_passport_photo_${user.id}`;
    let savedLocalPhoto = '';
    try {
      savedLocalPhoto = localStorage.getItem(localKey) || '';
    } catch {}

    if (isRealUploadedPhoto(profile.avatar_url)) {
      setPhotoUrl(profile.avatar_url!);
    } else if (isRealUploadedPhoto(savedLocalPhoto)) {
      setPhotoUrl(savedLocalPhoto);
    } else {
      setPhotoUrl('');
    }

    if (profile.member_id && profile.member_id.trim()) {
      setResolvedMemberId(profile.member_id.trim());
    } else {
      const year = new Date().getFullYear();
      const suffix = user.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || String(Math.floor(1000 + Math.random() * 9000));
      const generatedId = `YARA-${year}-${suffix}`;
      setResolvedMemberId(generatedId);

      // Persist auto-assigned Member ID cleanly to profiles
      supabase
        .from('profiles')
        .update({ member_id: generatedId, updated_at: new Date().toISOString() })
        .eq('id', user.id)
        .then(({ error }) => {
          if (!error && refreshProfile) refreshProfile().catch(() => {});
        });
    }
  }, [user, profile, refreshProfile]);

  const issuedDate = profile?.created_at ? new Date(profile.created_at) : new Date();
  const expiryDate = new Date(issuedDate);
  expiryDate.setFullYear(expiryDate.getFullYear() + 2); // Strictly valid for 2 years

  const issuedStr = formatCardDate(issuedDate);
  const expiryStr = formatCardDate(expiryDate);

  const memberName = (profile?.display_name || user?.email?.split('@')[0] || 'YARA Full Member').trim();
  const memberRoleLabel =
    profile?.role === 'admin'
      ? 'YARA Executive Administrator'
      : profile?.role === 'mentor'
      ? 'YARA Accredited Mentor'
      : profile?.role === 'teacher'
      ? 'YARA STEM Educator'
      : 'Full YARA Member';

  const chapterOrSchool =
    profile?.school_institution ||
    (profile?.province ? `${profile.province} Chapter` : 'Young Africans Robotics Association');

  const verifyUrl = buildOfficialVerificationUrl(resolvedMemberId || 'YARA-MEMBER');
  const qrDataUrl = useQrCode(verifyUrl, {
    width: 220,
    darkColor: '#06143F',
    lightColor: '#FFFFFF'
  });

  const hasValidPhoto = isRealUploadedPhoto(photoUrl);

  const handlePassportPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setErrorNotice(null);
    setStatusNotice(null);

    if (!file.type.startsWith('image/')) {
      setErrorNotice('Please upload a clear JPG, PNG, or WebP passport-sized photo.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorNotice('Photo file is too large. Please select an image under 4MB.');
      return;
    }

    setUploadingPhoto(true);
    try {
      const { blob, dataUrl } = await createPassportPortraitBlobAndDataUrl(file);
      let finalUrl = dataUrl;

      // Try uploading to Supabase Storage avatars bucket first
      try {
        const filePath = `passport-${user.id}-${Date.now()}.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from('avatars')
          .upload(filePath, blob, {
            contentType: 'image/jpeg',
            upsert: true,
            cacheControl: '3600'
          });
        if (!uploadErr) {
          const { data: pub } = supabase.storage.from('avatars').getPublicUrl(filePath);
          if (pub?.publicUrl) finalUrl = pub.publicUrl;
        }
      } catch {
        // Fallback gracefully to the cropped passport JPEG data URL
      }

      // Persist photo URL on user's profile + localStorage backup
      try {
        localStorage.setItem(`yara_passport_photo_${user.id}`, dataUrl);
      } catch {}

      await supabase
        .from('profiles')
        .update({ avatar_url: finalUrl, updated_at: new Date().toISOString() })
        .eq('id', user.id);

      setPhotoUrl(finalUrl);
      setStatusNotice('Passport photo saved! Your 2-Year YARA Digital Membership ID Card is now unlocked for download.');
      if (refreshProfile) await refreshProfile().catch(() => {});
    } catch (err: any) {
      setErrorNotice(err?.message || 'Could not process your passport photo. Please try another clear image.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadPng = async () => {
    if (!svgRef.current || !hasValidPhoto) return;
    setDownloading('png');
    try {
      const canvas = await renderIdCardSvgToCanvas(svgRef.current);
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      const safe = memberName.replace(/[^a-zA-Z0-9]/g, '_');
      a.href = url;
      a.download = `YARA_Digital_Member_ID_${safe}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!svgRef.current || !hasValidPhoto) return;
    setDownloading('pdf');
    try {
      const canvas = await renderIdCardSvgToCanvas(svgRef.current);
      const imgData = canvas.toDataURL('image/jpeg', 0.96);
      // Standard CR80 ID card print size: 85.6mm x 54mm
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: [85.6, 54]
      });
      pdf.addImage(imgData, 'JPEG', 0, 0, 85.6, 54, undefined, 'FAST');
      const safe = memberName.replace(/[^a-zA-Z0-9]/g, '_');
      pdf.save(`YARA_Digital_Member_ID_${safe}.pdf`);
    } finally {
      setDownloading(null);
    }
  };

  if (!user || !profile) return null;

  const nameFontSize =
    memberName.length > 30 ? 24 : memberName.length > 22 ? 29 : 34;

  return (
    <section
      className={`rounded-3xl border-2 border-[#D9A52B]/40 bg-gradient-to-br from-[#06143F] via-[#07266B] to-[#040B24] text-white shadow-2xl overflow-hidden ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
      }`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D9A52B]/20 border border-[#D9A52B]/50 text-[#F5D77B] text-[10px] font-black uppercase tracking-widest">
            <Sparkles className="w-3 h-3" />
            <span>Official Full YARA Member Credential • Valid 2 Years</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            Your YARA Digital Membership ID Card
          </h3>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Every registered YARA member receives an official 2-year Digital Membership ID Card. Upload a <strong className="text-white">clear, professional, passport-sized photo</strong> to activate and download your card.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePassportPhotoSelect}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingPhoto}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] hover:brightness-105 text-[#06143F] font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
          >
            {uploadingPhoto ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
            <span>{hasValidPhoto ? 'Change Passport Photo' : 'Upload Passport Photo'}</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="mt-4 p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div className="mt-4 p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorNotice}</span>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Live CR80 Digital Membership ID Card SVG */}
        <div className="lg:col-span-7">
          <div className="p-2 rounded-2xl bg-slate-950/70 border border-white/15 shadow-2xl">
            <svg
              ref={svgRef}
              viewBox="0 0 1012 638"
              className="w-full h-auto block select-none rounded-xl"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                <linearGradient id="idCardBg" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FCFCFD" />
                  <stop offset="100%" stopColor="#EFF4FC" />
                </linearGradient>
                <linearGradient id="idHeaderNavy" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#06143F" />
                  <stop offset="60%" stopColor="#073B91" />
                  <stop offset="100%" stopColor="#06143F" />
                </linearGradient>
                <linearGradient id="idGoldBar" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#B88318" />
                  <stop offset="50%" stopColor="#F5D77B" />
                  <stop offset="100%" stopColor="#D9A52B" />
                </linearGradient>
                <pattern
                  id="idSecurityMicro"
                  width="220"
                  height="38"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(-14)"
                >
                  <text
                    x="0"
                    y="20"
                    fill="#258BE8"
                    fillOpacity="0.065"
                    fontSize="9"
                    fontWeight="700"
                    letterSpacing="1.8"
                    fontFamily="'Inter', Arial, sans-serif"
                  >
                    YARA OFFICIAL MEMBER • INNOVATE. EDUCATE. EMPOWER.
                  </text>
                </pattern>
                <clipPath id="idLogoClip">
                  <circle cx="80" cy="68" r="42" />
                </clipPath>
                <clipPath id="idPassportClip">
                  <rect x="46" y="176" width="214" height="284" rx="14" />
                </clipPath>
                <clipPath id="idSealClip">
                  <circle cx="914" cy="240" r="42" />
                </clipPath>
              </defs>

              {/* Base Card */}
              <rect x="0" y="0" width="1012" height="638" rx="28" fill="url(#idCardBg)" />
              <rect x="0" y="136" width="1012" height="444" fill="url(#idSecurityMicro)" />

              {/* Top Navy Corporate Header Band */}
              <path
                d="M 0,28 Q 0,0 28,0 L 984,0 Q 1012,0 1012,28 L 1012,136 L 0,136 Z"
                fill="url(#idHeaderNavy)"
              />
              <rect x="0" y="132" width="1012" height="8" fill="url(#idGoldBar)" />

              {/* Official Circular YARA Logo */}
              <circle cx="80" cy="68" r="45" fill="#06143F" stroke="url(#idGoldBar)" strokeWidth="3" />
              <image
                href={ASSETS.LOGO}
                x="35"
                y="23"
                width="90"
                height="90"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#idLogoClip)"
              />

              {/* Organization Title */}
              <text
                x="144"
                y="60"
                fill="#FFFFFF"
                fontSize="24"
                fontWeight="900"
                letterSpacing="1"
                fontFamily="'Inter', Arial, sans-serif"
              >
                YOUNG AFRICANS ROBOTICS ASSOCIATION
              </text>
              <text
                x="144"
                y="88"
                fill="#F5D77B"
                fontSize="13.5"
                fontWeight="800"
                letterSpacing="4"
                fontFamily="'Inter', Arial, sans-serif"
              >
                OFFICIAL DIGITAL MEMBERSHIP ID CARD
              </text>
              <text
                x="144"
                y="112"
                fill="#93C5FD"
                fontSize="11.5"
                fontWeight="700"
                letterSpacing="1.6"
                fontFamily="'Inter', Arial, sans-serif"
              >
                INNOVATE • EDUCATE • EMPOWER  |  WWW.YARIA.TECH
              </text>

              {/* Left Passport Photo Frame (3:4 Standard Portrait) */}
              <rect
                x="42"
                y="172"
                width="222"
                height="292"
                rx="18"
                fill="#E2E8F0"
                stroke="url(#idGoldBar)"
                strokeWidth="4"
              />
              {hasValidPhoto ? (
                <image
                  href={photoUrl}
                  x="46"
                  y="176"
                  width="214"
                  height="284"
                  preserveAspectRatio="xMidYMid slice"
                  clipPath="url(#idPassportClip)"
                />
              ) : (
                <g>
                  <rect x="46" y="176" width="214" height="284" rx="14" fill="#F1F5F9" />
                  <circle cx="153" cy="272" r="42" fill="#CBD5E1" />
                  <path d="M 88,415 Q 153,345 218,415 L 218,460 L 88,460 Z" fill="#CBD5E1" />
                  <text
                    x="153"
                    y="442"
                    textAnchor="middle"
                    fill="#475569"
                    fontSize="13"
                    fontWeight="800"
                    fontFamily="'Inter', Arial, sans-serif"
                  >
                    PASSPORT PHOTO REQUIRED
                  </text>
                </g>
              )}

              {/* Member Status Badge Below Photo */}
              <rect x="42" y="478" width="222" height="34" rx="17" fill="#06143F" stroke="url(#idGoldBar)" strokeWidth="1.8" />
              <text
                x="153"
                y="500"
                textAnchor="middle"
                fill="#F5D77B"
                fontSize="12.5"
                fontWeight="900"
                letterSpacing="1.6"
                fontFamily="'Inter', Arial, sans-serif"
              >
                ACTIVE FULL MEMBER
              </text>

              {/* Center-Right Member Identity Details */}
              <text
                x="298"
                y="196"
                fill="#64748B"
                fontSize="11.5"
                fontWeight="800"
                letterSpacing="2"
                fontFamily="'Inter', Arial, sans-serif"
              >
                FULL NAME
              </text>
              <text
                x="298"
                y="236"
                fill="#06143F"
                fontSize={nameFontSize}
                fontWeight="900"
                fontFamily="Georgia, 'Times New Roman', serif"
                textLength={memberName.length > 34 ? '540' : undefined}
                lengthAdjust={memberName.length > 34 ? 'spacingAndGlyphs' : undefined}
              >
                {memberName}
              </text>
              <line x1="298" y1="252" x2="835" y2="252" stroke="#CBD5E1" strokeWidth="1.5" />

              {/* Role & Member ID Row */}
              <text x="298" y="282" fill="#64748B" fontSize="11" fontWeight="800" letterSpacing="1.8" fontFamily="'Inter', Arial, sans-serif">
                DESIGNATION / ROLE
              </text>
              <text x="298" y="308" fill="#073B91" fontSize="20" fontWeight="800" fontFamily="'Inter', Arial, sans-serif">
                {memberRoleLabel}
              </text>

              <text x="298" y="348" fill="#64748B" fontSize="11" fontWeight="800" letterSpacing="1.8" fontFamily="'Inter', Arial, sans-serif">
                OFFICIAL MEMBER ID
              </text>
              <rect x="298" y="358" width="278" height="40" rx="10" fill="#06143F" />
              <text
                x="437"
                y="384"
                textAnchor="middle"
                fill="#F5D77B"
                fontSize="19"
                fontWeight="900"
                fontFamily="Consolas, 'Courier New', monospace"
              >
                {resolvedMemberId || 'YARA-2026-0001'}
              </text>

              {/* Institution / Chapter */}
              <text x="298" y="428" fill="#64748B" fontSize="11" fontWeight="800" letterSpacing="1.8" fontFamily="'Inter', Arial, sans-serif">
                CHAPTER / INSTITUTION
              </text>
              <text x="298" y="452" fill="#0F172A" fontSize="16.5" fontWeight="700" fontFamily="'Inter', Arial, sans-serif">
                {chapterOrSchool.length > 42 ? `${chapterOrSchool.slice(0, 40)}...` : chapterOrSchool}
              </text>

              {/* Issued & 2-Year Expiry Dates */}
              <text x="298" y="492" fill="#64748B" fontSize="10.5" fontWeight="800" letterSpacing="1.6" fontFamily="'Inter', Arial, sans-serif">
                ISSUED DATE
              </text>
              <text x="298" y="514" fill="#06143F" fontSize="16" fontWeight="800" fontFamily="'Inter', Arial, sans-serif">
                {issuedStr}
              </text>

              <text x="480" y="492" fill="#64748B" fontSize="10.5" fontWeight="800" letterSpacing="1.6" fontFamily="'Inter', Arial, sans-serif">
                VALID UNTIL (2 YEARS)
              </text>
              <text x="480" y="514" fill="#059669" fontSize="16" fontWeight="900" fontFamily="'Inter', Arial, sans-serif">
                {expiryStr}
              </text>

              {/* Top-Right Official Gold Seal */}
              <circle cx="914" cy="240" r="45" fill="#FFFFFF" stroke="url(#idGoldBar)" strokeWidth="2.8" />
              <image
                href={ASSETS.OFFICIAL_GOLD_SEAL}
                x="870"
                y="196"
                width="88"
                height="88"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#idSealClip)"
              />

              {/* Bottom-Right Scannable QR Code */}
              <rect
                x="832"
                y="348"
                width="142"
                height="142"
                rx="14"
                fill="#FFFFFF"
                stroke="url(#idGoldBar)"
                strokeWidth="2.5"
              />
              {qrDataUrl && (
                <image
                  href={qrDataUrl}
                  x="842"
                  y="358"
                  width="122"
                  height="122"
                  preserveAspectRatio="xMidYMid meet"
                />
              )}
              <text
                x="903"
                y="512"
                textAnchor="middle"
                fill="#06143F"
                fontSize="10.5"
                fontWeight="900"
                letterSpacing="1.5"
                fontFamily="'Inter', Arial, sans-serif"
              >
                SCAN TO VERIFY
              </text>

              {/* Bottom Navy Security Strip */}
              <path
                d="M 0,554 L 1012,554 L 1012,610 Q 1012,638 984,638 L 28,638 Q 0,638 0,610 Z"
                fill="#06143F"
              />
              <text
                x="44"
                y="603"
                fill="#E2E8F0"
                fontSize="13.5"
                fontWeight="700"
                fontFamily="'Inter', Arial, sans-serif"
              >
                HQ: Chinhoyi University of Technology (CUT), Zimbabwe  •  Valid for 2 Years
              </text>
              <text
                x="968"
                y="603"
                textAnchor="end"
                fill="#F5D77B"
                fontSize="15"
                fontWeight="900"
                letterSpacing="1.2"
                fontFamily="'Inter', Arial, sans-serif"
              >
                www.yaria.tech
              </text>
            </svg>
          </div>
        </div>

        {/* Right: Passport Photo Requirements, Downloads & $5 Physical Card Office Notice */}
        <div className="lg:col-span-5 space-y-4">
          {/* Passport Photo Requirement Checklist */}
          <div className="p-4 rounded-2xl bg-white/5 border border-white/15 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-[#F5D77B] flex items-center gap-1.5">
                <UserCheck className="w-4 h-4" />
                <span>Passport Photo Requirements</span>
              </span>
              <span
                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                  hasValidPhoto
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                }`}
              >
                {hasValidPhoto ? 'Verified Photo' : 'Photo Needed'}
              </span>
            </div>
            <ul className="text-[11px] text-slate-300 space-y-1.5 leading-relaxed">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-300 shrink-0 mt-0.5" />
                <span>Passport-sized, clear front-facing headshot of yourself</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-300 shrink-0 mt-0.5" />
                <span>Professional appearance, good lighting &amp; plain background</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-300 shrink-0 mt-0.5" />
                <span>No sunglasses, heavy filters, or group photos</span>
              </li>
            </ul>
          </div>

          {/* Download Buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!hasValidPhoto || downloading !== null}
              className="py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition"
              title={hasValidPhoto ? 'Download HD Digital ID Card PNG' : 'Upload a clear passport photo first'}
            >
              <Download className="w-4 h-4" />
              <span>{downloading === 'png' ? 'Saving...' : 'Download PNG'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!hasValidPhoto || downloading !== null}
              className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition"
              title={hasValidPhoto ? 'Download Print-Ready ID Card PDF' : 'Upload a clear passport photo first'}
            >
              <FileText className="w-4 h-4" />
              <span>{downloading === 'pdf' ? 'Saving...' : 'Download PDF'}</span>
            </button>
          </div>

          {!hasValidPhoto && (
            <p className="text-[11px] text-amber-200 font-semibold text-center">
              Upload your clear, professional passport-sized photo above to unlock Digital ID downloads.
            </p>
          )}

          {/* Physical PVC Membership ID Card Info ($5 USD, Valid 2 Years) */}
          <div className="p-4 rounded-2xl bg-[#D9A52B]/15 border border-[#D9A52B]/50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-[#F5D77B] flex items-center gap-1.5">
                <CreditCard className="w-4 h-4" />
                <span>Need a Physical Membership ID Card?</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#F5D77B] text-[#06143F] text-[10px] font-black">
                $5 USD • 2 Years
              </span>
            </div>
            <p className="text-[11px] text-slate-200 leading-relaxed">
              Your <strong className="text-white">Digital Membership ID Card</strong> is included with your YARA account. To receive an official printed <strong className="text-[#F5D77B]">Physical YARA Membership ID Card</strong> (valid for <strong className="text-white">2 years</strong>), visit the <strong className="text-white">YARA Office</strong> and pay <strong className="text-[#F5D77B]">$5 USD</strong>.
            </p>
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-cyan-200 pt-0.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>YARA Office HQ: Chinhoyi University of Technology (CUT) &amp; Authorized Chapter Offices</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
