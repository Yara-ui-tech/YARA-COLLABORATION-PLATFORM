import React, { useRef, useState, useEffect } from 'react';
import { jsPDF } from 'jspdf';
import {
  CertificateDesignDocument,
  DesignerLayer,
  YARA_BRAND_COLORS,
  YARA_OFFICIAL_DOMAIN
} from '../../types/certificateDesigner';
import { useQrCode, generateQrCodeDataUrl } from '../../utils/qrCodeHelper';
import { buildOfficialVerificationUrl } from '../../services/yaraCertificateStudioService';

interface RendererProps {
  design: CertificateDesignDocument;
  certificateNumber?: string;
  interactive?: boolean;
  selectedLayerIds?: string[];
  onSelectLayer?: (layerId: string | null, additive?: boolean) => void;
  onUpdateLayer?: (layerId: string, patch: Partial<DesignerLayer>, commitHistory?: boolean) => void;
  onMoveSelectedBy?: (dx: number, dy: number, commitHistory?: boolean) => void;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  className?: string;
}

/**
 * Helper to fetch an external/local image URL as a base64 Data URL so serialized SVG
 * renders cleanly onto an offscreen 300 DPI canvas without CORS taint.
 */
async function imageUrlToDataUrl(url: string): Promise<string> {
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
 * Renders any CertificateDesignDocument directly to a 300 DPI equivalent Canvas (3366 x 2379)
 * using the live SVG DOM element (or serialized clone) for exact pixel-perfect output.
 */
export async function exportSvgElementToHighResCanvas(
  svgElement: SVGSVGElement,
  scale = 3 // 1122 * 3 = 3366px x 2379px (~300 DPI for A4 Landscape 297x210mm)
): Promise<HTMLCanvasElement> {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;

  // Strip interactive editor selection overlays before export
  clone.querySelectorAll('[data-editor-ui="true"]').forEach(el => el.remove());

  clone.setAttribute('width', String(1122 * scale));
  clone.setAttribute('height', String(793 * scale));
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

  // Inline all <image> hrefs as base64 data URLs
  const imgs = Array.from(clone.querySelectorAll('image'));
  await Promise.all(
    imgs.map(async img => {
      const href = img.getAttribute('href') || img.getAttribute('xlink:href') || '';
      if (href && !href.startsWith('data:')) {
        const dataUrl = await imageUrlToDataUrl(href);
        img.setAttribute('href', dataUrl);
        img.removeAttribute('xlink:href');
      }
    })
  );

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = blobUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 1122 * scale;
    canvas.height = 793 * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.fillStyle = '#FCFCFD';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function exportCertificateSvgToPdfBytes(
  svgElement: SVGSVGElement,
  scale = 3
): Promise<Uint8Array> {
  const canvas = await exportSvgElementToHighResCanvas(svgElement, scale);
  const imgData = canvas.toDataURL('image/jpeg', 0.96);
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });
  pdf.addImage(imgData, 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
  const arrayBuffer = pdf.output('arraybuffer');
  return new Uint8Array(arrayBuffer);
}

export async function downloadCertificateSvgAsPdf(
  svgElement: SVGSVGElement,
  filename: string
): Promise<void> {
  const bytes = await exportCertificateSvgToPdfBytes(svgElement, 3);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadCertificateSvgAsPng(
  svgElement: SVGSVGElement,
  filename: string
): Promise<void> {
  const canvas = await exportSvgElementToHighResCanvas(svgElement, 3);
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Headless helper to render any CertificateDesignDocument directly to PDF bytes
 * (used by Bulk Certificate ZIP Generator).
 */
export async function renderDesignDocumentToPdfBytes(
  design: CertificateDesignDocument,
  certificateNumber: string
): Promise<Uint8Array> {
  const verifyUrl = buildOfficialVerificationUrl(certificateNumber);
  const qrDataUrl = await generateQrCodeDataUrl(verifyUrl, {
    width: 240,
    darkColor: YARA_BRAND_COLORS.deepNavy,
    lightColor: '#FFFFFF'
  });

  // Pre-inline logo and signature assets
  const resolvedImages = new Map<string, string>();
  for (const layer of design.layers) {
    if (layer.imageUrl && !resolvedImages.has(layer.imageUrl)) {
      resolvedImages.set(layer.imageUrl, await imageUrlToDataUrl(layer.imageUrl));
    }
  }

  // Mount temporary offscreen SVG via DOM helper? Even cleaner: use a hidden DOM host rendered by caller
  // or build standalone SVG markup directly! Let's build crisp standalone SVG markup mirroring the renderer!
  const svgMarkup = buildStandaloneCertificateSvgMarkup(design, certificateNumber, qrDataUrl, resolvedImages);
  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = blobUrl;
    });
    const scale = 2.5;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(1122 * scale);
    canvas.height = Math.round(793 * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = design.backgroundColor || '#FCFCFD';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const imgData = canvas.toDataURL('image/jpeg', 0.95);

    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    pdf.addImage(imgData, 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
    return new Uint8Array(pdf.output('arraybuffer'));
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Dynamically scales text font size so long recipient names, institutions, or
 * achievement badges fit cleanly on one line without overlapping borders or seals.
 */
function computeFittedFontSize(
  text: string,
  baseFontSize: number,
  maxWidth: number,
  letterSpacing = 0,
  charWidthFactor = 0.56,
  minFontSize = 12
): number {
  const longestLine = String(text || '')
    .split('\n')
    .reduce((max, line) => Math.max(max, line.trim().length), 0);
  if (longestLine === 0 || maxWidth <= 0) return baseFontSize;
  const estimatedWidth = longestLine * (baseFontSize * charWidthFactor + Math.max(0, letterSpacing));
  if (estimatedWidth <= maxWidth) return baseFontSize;
  const scaled = Math.floor((maxWidth / estimatedWidth) * baseFontSize);
  return Math.max(minFontSize, Math.min(baseFontSize, scaled));
}

function buildStandaloneCertificateSvgMarkup(
  design: CertificateDesignDocument,
  certificateNumber: string,
  qrDataUrl: string,
  resolvedImages: Map<string, string>
): string {
  const W = design.canvasWidth || 1122;
  const H = design.canvasHeight || 793;
  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2.5}" height="${H * 2.5}">`
  );
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="${escapeXml(design.backgroundColor || '#FCFCFD')}" />`);

  for (const layer of design.layers) {
    if (!layer.visible) continue;
    const op = layer.opacity ?? 1;

    if (layer.type === 'microtext_watermark' && layer.watermark) {
      const wm = layer.watermark;
      const tileW = Math.max(80, wm.spacingX / (wm.density || 1));
      const tileH = Math.max(18, wm.spacingY / (wm.density || 1));
      const textLine = escapeXml(`${wm.primaryText} • ${wm.secondaryText} • `);
      parts.push(`
        <defs>
          <pattern id="wm_${layer.id}" width="${tileW}" height="${tileH}" patternUnits="userSpaceOnUse" patternTransform="rotate(${wm.angle})">
            <text x="0" y="${Math.round(tileH * 0.45)}" fill="${escapeXml(wm.color)}" fill-opacity="${wm.opacity}" font-size="${wm.fontSize}" font-weight="700" letter-spacing="1.2" font-family="Inter, Arial, sans-serif">${textLine}</text>
            <text x="${Math.round(tileW * 0.35)}" y="${Math.round(tileH * 0.92)}" fill="${escapeXml(wm.color)}" fill-opacity="${wm.opacity}" font-size="${wm.fontSize}" font-weight="700" letter-spacing="1.2" font-family="Inter, Arial, sans-serif">${textLine}</text>
          </pattern>
        </defs>
        <rect x="0" y="0" width="${W}" height="${H}" fill="url(#wm_${layer.id})" opacity="${op}" />
      `);
    } else if (layer.type === 'guilloche_texture') {
      const c = escapeXml(layer.color || YARA_BRAND_COLORS.royalBlue);
      let wavePaths = '';
      for (let i = 0; i < 12; i++) {
        wavePaths += `<path d="M -40 ${150 + i * 11} C 260 ${55 + i * 9}, 540 ${275 - i * 8}, 1160 ${70 + i * 10}" />`;
        wavePaths += `<path d="M -40 ${635 + i * 9} C 320 ${735 - i * 10}, 700 ${520 + i * 9}, 1160 ${665 - i * 8}" />`;
      }
      parts.push(`<g stroke="${c}" stroke-opacity="${op}" fill="none" stroke-width="1.1">${wavePaths}</g>`);
    } else if (layer.type === 'outer_border') {
      const bw = layer.borderWidth || 4;
      const outer = escapeXml(layer.borderColor || YARA_BRAND_COLORS.deepNavy);
      const inner = escapeXml(layer.secondaryColor || YARA_BRAND_COLORS.metallicGold);
      parts.push(`
        <g opacity="${op}">
          <rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" fill="none" stroke="${outer}" stroke-width="${bw}" />
          <rect x="${layer.x + 8}" y="${layer.y + 8}" width="${layer.width - 16}" height="${layer.height - 16}" fill="none" stroke="${inner}" stroke-width="${Math.max(1.8, bw * 0.55)}" />
        </g>
      `);
    } else if (layer.type === 'corner_ribbons') {
      const blue = escapeXml(layer.color || YARA_BRAND_COLORS.royalBlue);
      const gold = escapeXml(layer.secondaryColor || YARA_BRAND_COLORS.metallicGold);
      parts.push(`
        <g opacity="${op}">
          <defs>
            <linearGradient id="rb_blue" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#06143F" />
              <stop offset="50%" stop-color="${blue}" />
              <stop offset="100%" stop-color="#06143F" />
            </linearGradient>
            <linearGradient id="rb_gold" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#9A6C12" />
              <stop offset="40%" stop-color="#F5D77B" />
              <stop offset="70%" stop-color="${gold}" />
              <stop offset="100%" stop-color="#F5D77B" />
            </linearGradient>
          </defs>
          <path d="M 0 0 L 245 0 C 145 38, 52 130, 0 245 Z" fill="url(#rb_blue)" />
          <path d="M 0 185 C 48 92, 138 24, 240 0 L 210 0 C 115 26, 36 86, 0 156 Z" fill="url(#rb_gold)" />
          <path d="M 0 248 C 44 134, 136 46, 260 0 L 244 0 C 122 44, 34 128, 0 226 Z" fill="url(#rb_gold)" />
          <path d="M 0 226 C 36 126, 122 44, 244 0 L 214 0 C 102 42, 26 112, 0 194 Z" fill="url(#rb_blue)" />
          <path d="M 1122 793 L 850 793 C 962 762, 1068 688, 1122 575 Z" fill="url(#rb_blue)" />
          <path d="M 1122 612 C 1062 706, 962 768, 845 793 L 888 793 C 992 766, 1076 706, 1122 642 Z" fill="url(#rb_gold)" />
          <path d="M 1122 678 C 1076 734, 1004 774, 922 793 L 964 793 C 1032 772, 1086 738, 1122 702 Z" fill="url(#rb_gold)" />
        </g>
      `);
    } else if (layer.type === 'logo') {
      const href = resolvedImages.get(layer.imageUrl || '') || layer.imageUrl || '';
      const cx = layer.x + layer.width / 2;
      const cy = layer.y + layer.height / 2;
      const r = Math.min(layer.width, layer.height) / 2;
      const zoomR = r * 1.28;
      parts.push(`
        <g opacity="${op}">
          <defs><clipPath id="clip_${layer.id}"><circle cx="${cx}" cy="${cy}" r="${r - 2.5}" /></clipPath></defs>
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="${escapeXml(layer.backgroundColor || YARA_BRAND_COLORS.deepNavy)}" stroke="${escapeXml(layer.borderColor || YARA_BRAND_COLORS.metallicGold)}" stroke-width="3" />
          ${href ? `<image href="${href}" x="${cx - zoomR}" y="${cy - zoomR}" width="${zoomR * 2}" height="${zoomR * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#clip_${layer.id})" />` : ''}
        </g>
      `);
    } else if (layer.type === 'signature_image' || layer.type === 'image') {
      const href = resolvedImages.get(layer.imageUrl || '') || layer.imageUrl || '';
      const isSeal = layer.id === 'layer-official-seal' || (layer.imageUrl || '').includes('seal');
      parts.push(`
        <g opacity="${op}" ${isSeal ? 'style="mix-blend-mode:multiply"' : ''}>
          ${href ? `<image href="${href}" x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" preserveAspectRatio="${layer.preserveAspectRatio !== false ? 'xMidYMid meet' : 'none'}" />` : ''}
          ${layer.type === 'signature_image' ? `<line x1="${layer.x - 10}" y1="${layer.y + layer.height + 2}" x2="${layer.x + layer.width + 10}" y2="${layer.y + layer.height + 2}" stroke="${YARA_BRAND_COLORS.deepNavy}" stroke-width="1.5" />` : ''}
        </g>
      `);
    } else if (layer.type === 'award_ribbon') {
      const x = layer.x;
      const y = layer.y;
      const w = layer.width;
      const h = layer.height;
      const pts = `${x},${y} ${x + w},${y} ${x + w - 16},${y + h / 2} ${x + w},${y + h} ${x},${y + h} ${x + 16},${y + h / 2}`;
      parts.push(`
        <g opacity="${op}">
          <defs>
            <linearGradient id="aw_${layer.id}" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="${escapeXml(layer.backgroundColor || YARA_BRAND_COLORS.metallicGold)}" />
              <stop offset="50%" stop-color="${escapeXml(layer.secondaryColor || YARA_BRAND_COLORS.lightGold)}" />
              <stop offset="100%" stop-color="${escapeXml(layer.backgroundColor || YARA_BRAND_COLORS.metallicGold)}" />
            </linearGradient>
          </defs>
          <line x1="${x - 110}" y1="${y + h / 2}" x2="${x - 10}" y2="${y + h / 2}" stroke="${YARA_BRAND_COLORS.metallicGold}" stroke-width="1.8" />
          <line x1="${x + w + 10}" y1="${y + h / 2}" x2="${x + w + 110}" y2="${y + h / 2}" stroke="${YARA_BRAND_COLORS.metallicGold}" stroke-width="1.8" />
          <polygon points="${pts}" fill="url(#aw_${layer.id})" />
          <text x="${x + w / 2}" y="${y + h / 2 + 5.5}" text-anchor="middle" fill="${escapeXml(layer.color || YARA_BRAND_COLORS.deepNavy)}" font-size="${layer.fontSize || 16}" font-weight="${layer.fontWeight || 800}" letter-spacing="${layer.letterSpacing || 3}" font-family="Inter, Arial, sans-serif">${escapeXml(layer.text || 'AWARDED TO')}</text>
        </g>
      `);
    } else if (layer.type === 'achievement_badge') {
      const x = layer.x;
      const y = layer.y;
      const w = layer.width;
      const h = layer.height;
      const rawText = layer.text || '';
      const lines = rawText.split('\n').filter(Boolean);
      const isAiEducatorsBanner =
        layer.id === 'layer-achievement-badge-ai' ||
        rawText.toUpperCase().includes('AI FOR EDUCATORS');
      if (isAiEducatorsBanner) {
        const line1 = escapeXml(lines[0] || 'AI FOR EDUCATORS');
        const line2 = escapeXml(lines[1] || 'TRAINING PROGRAMME');
        parts.push(`
          <g opacity="${op}">
            <defs>
              <linearGradient id="ach_${layer.id}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="${escapeXml(layer.backgroundColor || YARA_BRAND_COLORS.royalBlue)}" />
                <stop offset="100%" stop-color="${escapeXml(layer.secondaryColor || YARA_BRAND_COLORS.deepNavy)}" />
              </linearGradient>
            </defs>
            <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" ry="${h / 2}" fill="url(#ach_${layer.id})" stroke="${escapeXml(layer.borderColor || YARA_BRAND_COLORS.metallicGold)}" stroke-width="${layer.borderWidth || 2.5}" />
            <g transform="translate(${x + 56}, ${y + h / 2 - 22})">
              <rect x="4" y="13" width="32" height="20" rx="2.5" fill="none" stroke="#FFFFFF" stroke-width="2" />
              <line x1="0" y1="35" x2="40" y2="35" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" />
              <text x="20" y="27" text-anchor="middle" fill="#FFFFFF" font-size="11" font-weight="800" font-family="Inter, Arial, sans-serif">AI</text>
              <polygon points="20,0 38,6 20,11 2,6" fill="#FFFFFF" />
              <line x1="36" y1="7" x2="36" y2="14" stroke="#FFFFFF" stroke-width="1.6" />
            </g>
            <line x1="${x + 114}" y1="${y + 12}" x2="${x + 114}" y2="${y + h - 12}" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="1.5" />
            <text x="${x + 132 + (w - 152) / 2}" y="${y + 28}" text-anchor="middle" fill="#FFFFFF" font-size="22" font-weight="900" letter-spacing="1.2" font-family="Inter, Arial, sans-serif">${line1}</text>
            <text x="${x + 132 + (w - 152) / 2}" y="${y + 50}" text-anchor="middle" fill="#E2ECFF" font-size="14" font-weight="700" letter-spacing="2.8" font-family="Inter, Arial, sans-serif">${line2}</text>
          </g>
        `);
      } else {
        const fittedFs = computeFittedFontSize(rawText, layer.fontSize || 18, w - 76, 0, 0.56, 11);
        parts.push(`
          <g opacity="${op}">
            <defs>
              <linearGradient id="ach_${layer.id}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="${escapeXml(layer.backgroundColor || YARA_BRAND_COLORS.royalBlue)}" />
                <stop offset="100%" stop-color="${escapeXml(layer.secondaryColor || YARA_BRAND_COLORS.deepNavy)}" />
              </linearGradient>
            </defs>
            <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" ry="${h / 2}" fill="url(#ach_${layer.id})" stroke="${escapeXml(layer.borderColor || YARA_BRAND_COLORS.metallicGold)}" stroke-width="${layer.borderWidth || 2.5}" />
            <circle cx="${x + 30}" cy="${y + h / 2}" r="11" fill="none" stroke="#F5D77B" stroke-width="2" />
            <text x="${x + w / 2 + 8}" y="${y + h / 2 + fittedFs * 0.34}" text-anchor="middle" fill="${escapeXml(layer.color || '#FFFFFF')}" font-size="${fittedFs}" font-weight="${layer.fontWeight || 700}" font-family="Inter, Arial, sans-serif">${escapeXml(rawText)}</text>
          </g>
        `);
      }
    } else if (layer.type === 'credential_id') {
      const x = layer.x;
      const y = layer.y;
      const w = layer.width;
      const certVal = escapeXml(layer.text || certificateNumber);
      parts.push(`
        <g opacity="${op}">
          <text x="${x + w / 2}" y="${y + 16}" text-anchor="middle" fill="${YARA_BRAND_COLORS.deepNavy}" font-size="14" font-weight="700" font-family="Inter, Arial, sans-serif">Credential ID:</text>
          <rect x="${x}" y="${y + 24}" width="${w}" height="40" rx="20" ry="20" fill="${escapeXml(layer.backgroundColor || '#FFFFFF')}" stroke="${escapeXml(layer.borderColor || YARA_BRAND_COLORS.metallicGold)}" stroke-width="${layer.borderWidth || 2}" />
          <text x="${x + w / 2}" y="${y + 49}" text-anchor="middle" fill="${escapeXml(layer.color || YARA_BRAND_COLORS.deepNavy)}" font-size="${layer.fontSize || 16}" font-weight="800" font-family="Consolas, monospace">${certVal}</text>
        </g>
      `);
    } else if (layer.type === 'qr_code') {
      parts.push(`
        <g opacity="${op}">
          <rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="12" ry="12" fill="${escapeXml(layer.backgroundColor || '#FFFFFF')}" stroke="${escapeXml(layer.borderColor || YARA_BRAND_COLORS.metallicGold)}" stroke-width="${layer.borderWidth || 2}" />
          <image href="${qrDataUrl}" x="${layer.x + 6}" y="${layer.y + 6}" width="${layer.width - 12}" height="${layer.height - 12}" preserveAspectRatio="xMidYMid meet" />
        </g>
      `);
    } else if (layer.type === 'verify_block') {
      const x = layer.x;
      const y = layer.y;
      parts.push(`
        <g opacity="${op}">
          <text x="${x}" y="${y + 18}" fill="${escapeXml(layer.color || YARA_BRAND_COLORS.deepNavy)}" font-size="18" font-weight="900" letter-spacing="1.2" font-family="Inter, Arial, sans-serif">${escapeXml(layer.verifyHeading || 'VERIFY')}</text>
          <text x="${x}" y="${y + 38}" fill="#1E3561" font-size="12.5" font-weight="600" font-family="Inter, Arial, sans-serif">${escapeXml(layer.verifySubtext || 'Scan the QR Code or visit:')}</text>
          <rect x="${x}" y="${y + 48}" width="164" height="28" rx="14" ry="14" fill="${escapeXml(layer.backgroundColor || YARA_BRAND_COLORS.royalBlue)}" />
          <text x="${x + 82}" y="${y + 66.5}" text-anchor="middle" fill="#FFFFFF" font-size="13" font-weight="800" font-family="Inter, Arial, sans-serif">${escapeXml(layer.verifyUrlLabel || YARA_OFFICIAL_DOMAIN)}</text>
        </g>
      `);
    } else if (layer.type === 'shape') {
      if (layer.shapeVariant === 'line') {
        parts.push(`<line x1="${layer.x}" y1="${layer.y + layer.height / 2}" x2="${layer.x + layer.width}" y2="${layer.y + layer.height / 2}" stroke="${escapeXml(layer.borderColor || YARA_BRAND_COLORS.metallicGold)}" stroke-width="${layer.borderWidth || 2}" opacity="${op}" />`);
      } else if (layer.shapeVariant === 'circle') {
        parts.push(`<ellipse cx="${layer.x + layer.width / 2}" cy="${layer.y + layer.height / 2}" rx="${layer.width / 2}" ry="${layer.height / 2}" fill="${escapeXml(layer.backgroundColor || 'transparent')}" stroke="${escapeXml(layer.borderColor || YARA_BRAND_COLORS.metallicGold)}" stroke-width="${layer.borderWidth || 2}" opacity="${op}" />`);
      } else {
        const rx = layer.shapeVariant === 'pill' ? layer.height / 2 : layer.borderRadius || 8;
        parts.push(`<rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="${rx}" fill="${escapeXml(layer.backgroundColor || 'transparent')}" stroke="${escapeXml(layer.borderColor || YARA_BRAND_COLORS.metallicGold)}" stroke-width="${layer.borderWidth || 2}" opacity="${op}" />`);
      }
    } else if (layer.type === 'text') {
      const raw = layer.textTransform === 'uppercase' ? (layer.text || '').toUpperCase() : (layer.text || '');
      const lines = raw.split('\n');
      const anchor = layer.textAlign === 'left' ? 'start' : layer.textAlign === 'right' ? 'end' : 'middle';
      const tx =
        layer.textAlign === 'left'
          ? layer.x
          : layer.textAlign === 'right'
          ? layer.x + layer.width
          : layer.x + layer.width / 2;
      const charFactor = layer.fontStyle === 'italic' ? 0.54 : 0.58;
      const fs = computeFittedFontSize(
        raw,
        layer.fontSize || 18,
        Math.max(120, layer.width - 16),
        layer.letterSpacing || 0,
        charFactor,
        11
      );
      const lh = (layer.lineHeight || 1.28) * fs;
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${tx}" dy="${idx === 0 ? fs : lh}">${escapeXml(line)}</tspan>`
        )
        .join('');
      const bgRect = layer.backgroundColor
        ? `<rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="6" fill="${escapeXml(layer.backgroundColor)}" opacity="${op}" />`
        : '';
      parts.push(`
        ${bgRect}
        <text x="${tx}" y="${layer.y}" text-anchor="${anchor}" fill="${escapeXml(layer.color || YARA_BRAND_COLORS.deepNavy)}" font-size="${fs}" font-weight="${layer.fontWeight || 600}" font-style="${layer.fontStyle || 'normal'}" letter-spacing="${layer.letterSpacing || 0}" font-family="${escapeXml(layer.fontFamily || 'Inter, Arial, sans-serif')}" opacity="${op}">${tspans}</text>
      `);
    }
  }

  parts.push(`</svg>`);
  return parts.join('\n');
}

export const YaraVectorCertificateRenderer: React.FC<RendererProps> = ({
  design,
  certificateNumber,
  interactive = false,
  selectedLayerIds = [],
  onSelectLayer,
  onUpdateLayer,
  onMoveSelectedBy,
  svgRef,
  className = ''
}) => {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const activeRef = svgRef || internalRef;

  const credLayer = design.layers.find(l => l.type === 'credential_id');
  const resolvedCertNum = (certificateNumber || credLayer?.text || 'YARA-AI-EDU-2026-0001').trim();
  const verificationUrl = buildOfficialVerificationUrl(resolvedCertNum);
  const qrDataUrl = useQrCode(verificationUrl, {
    width: 240,
    darkColor: YARA_BRAND_COLORS.deepNavy,
    lightColor: '#FFFFFF'
  });

  // Drag / Resize pointer state
  const [dragState, setDragState] = useState<{
    mode: 'move' | 'resize';
    layerId: string;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
    preserveRatio: boolean;
  } | null>(null);

  const clientDeltaToSvgDelta = (dxClient: number, dyClient: number) => {
    const svg = activeRef.current;
    if (!svg) return { dx: dxClient, dy: dyClient };
    const rect = svg.getBoundingClientRect();
    const scaleX = design.canvasWidth / Math.max(1, rect.width);
    const scaleY = design.canvasHeight / Math.max(1, rect.height);
    return { dx: dxClient * scaleX, dy: dyClient * scaleY };
  };

  useEffect(() => {
    if (!dragState) return;
    let lastClientX = dragState.startClientX;
    let lastClientY = dragState.startClientY;

    const handleMove = (e: PointerEvent) => {
      if (dragState.mode === 'move') {
        const { dx, dy } = clientDeltaToSvgDelta(e.clientX - lastClientX, e.clientY - lastClientY);
        lastClientX = e.clientX;
        lastClientY = e.clientY;
        if (onMoveSelectedBy && selectedLayerIds.length > 1 && selectedLayerIds.includes(dragState.layerId)) {
          onMoveSelectedBy(dx, dy, false);
        } else if (onUpdateLayer) {
          const total = clientDeltaToSvgDelta(e.clientX - dragState.startClientX, e.clientY - dragState.startClientY);
          onUpdateLayer(
            dragState.layerId,
            {
              x: Math.round(dragState.startX + total.dx),
              y: Math.round(dragState.startY + total.dy)
            },
            false
          );
        }
      } else if (dragState.mode === 'resize' && onUpdateLayer) {
        const total = clientDeltaToSvgDelta(e.clientX - dragState.startClientX, e.clientY - dragState.startClientY);
        const newW = Math.max(24, Math.round(dragState.startW + total.dx));
        const newH = dragState.preserveRatio
          ? Math.max(24, Math.round((newW / Math.max(1, dragState.startW)) * dragState.startH))
          : Math.max(18, Math.round(dragState.startH + total.dy));
        onUpdateLayer(dragState.layerId, { width: newW, height: newH }, false);
      }
    };

    const handleUp = () => {
      // Commit snapshot to Undo history on release
      if (onUpdateLayer) {
        onUpdateLayer(dragState.layerId, {}, true);
      }
      setDragState(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragState, onUpdateLayer, onMoveSelectedBy, selectedLayerIds]);

  const beginDrag = (e: React.PointerEvent, layer: DesignerLayer) => {
    if (!interactive) return;
    e.stopPropagation();
    onSelectLayer?.(layer.id, e.shiftKey);
    if (layer.locked) return;
    if (
      layer.type === 'microtext_watermark' ||
      layer.type === 'guilloche_texture' ||
      layer.type === 'corner_ribbons' ||
      layer.type === 'outer_border'
    ) {
      return;
    }
    setDragState({
      mode: 'move',
      layerId: layer.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: layer.x,
      startY: layer.y,
      startW: layer.width,
      startH: layer.height,
      preserveRatio: Boolean(layer.preserveAspectRatio)
    });
  };

  const beginResize = (e: React.PointerEvent, layer: DesignerLayer) => {
    if (!interactive || layer.locked) return;
    e.stopPropagation();
    setDragState({
      mode: 'resize',
      layerId: layer.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: layer.x,
      startY: layer.y,
      startW: layer.width,
      startH: layer.height,
      preserveRatio: layer.type === 'logo' || layer.type === 'qr_code' || Boolean(layer.preserveAspectRatio)
    });
  };

  const renderLayer = (layer: DesignerLayer) => {
    if (!layer.visible) return null;
    const isSelected = interactive && selectedLayerIds.includes(layer.id);
    const cursorStyle =
      interactive && !layer.locked && !['microtext_watermark', 'guilloche_texture', 'corner_ribbons', 'outer_border'].includes(layer.type)
        ? 'move'
        : interactive
        ? 'pointer'
        : 'default';

    const commonProps = {
      key: layer.id,
      opacity: layer.opacity ?? 1,
      style: { cursor: cursorStyle },
      onPointerDown: (e: React.PointerEvent) => beginDrag(e, layer)
    };

    const rotationTransform =
      layer.rotation && layer.rotation !== 0
        ? `rotate(${layer.rotation} ${layer.x + layer.width / 2} ${layer.y + layer.height / 2})`
        : undefined;

    switch (layer.type) {
      case 'microtext_watermark': {
        const wm = layer.watermark || {
          primaryText: 'YARA',
          secondaryText: 'INNOVATE. EDUCATE. EMPOWER.',
          fontSize: 7.5,
          color: '#258BE8',
          opacity: 0.07,
          angle: -18,
          spacingX: 240,
          spacingY: 36,
          density: 1
        };
        const tileW = Math.max(80, wm.spacingX / Math.max(0.5, wm.density || 1));
        const tileH = Math.max(18, wm.spacingY / Math.max(0.5, wm.density || 1));
        const lineText = `${wm.primaryText} • ${wm.secondaryText} • `;
        const patId = `yara-wm-${layer.id}`;
        return (
          <g {...commonProps}>
            <defs>
              <pattern
                id={patId}
                width={tileW}
                height={tileH}
                patternUnits="userSpaceOnUse"
                patternTransform={`rotate(${wm.angle})`}
              >
                <text
                  x="0"
                  y={tileH * 0.44}
                  fill={wm.color}
                  fillOpacity={wm.opacity}
                  fontSize={wm.fontSize}
                  fontWeight={700}
                  letterSpacing={1.2}
                  fontFamily="'Inter', 'Segoe UI', sans-serif"
                >
                  {lineText}
                </text>
                <text
                  x={tileW * 0.38}
                  y={tileH * 0.92}
                  fill={wm.color}
                  fillOpacity={wm.opacity}
                  fontSize={wm.fontSize}
                  fontWeight={700}
                  letterSpacing={1.2}
                  fontFamily="'Inter', 'Segoe UI', sans-serif"
                >
                  {lineText}
                </text>
              </pattern>
            </defs>
            <rect x="0" y="0" width={design.canvasWidth} height={design.canvasHeight} fill={`url(#${patId})`} />
          </g>
        );
      }

      case 'guilloche_texture': {
        const strokeCol = layer.color || YARA_BRAND_COLORS.royalBlue;
        return (
          <g {...commonProps} stroke={strokeCol} fill="none" strokeWidth={1.15}>
            {Array.from({ length: 12 }).map((_, i) => (
              <path
                key={`wt-${i}`}
                d={`M -40 ${150 + i * 11} C 260 ${55 + i * 9}, 540 ${275 - i * 8}, 1160 ${70 + i * 10}`}
              />
            ))}
            {Array.from({ length: 12 }).map((_, i) => (
              <path
                key={`wb-${i}`}
                d={`M -40 ${635 + i * 9} C 320 ${735 - i * 10}, 700 ${520 + i * 9}, 1160 ${665 - i * 8}`}
              />
            ))}
            {Array.from({ length: 9 }).map((_, i) => (
              <path
                key={`wr-${i}`}
                d={`M ${905 + i * 14} 140 C ${1045 + i * 6} 310, ${825 + i * 12} 490, ${1085 + i * 8} 640`}
              />
            ))}
          </g>
        );
      }

      case 'outer_border': {
        const bw = layer.borderWidth || 4;
        return (
          <g {...commonProps}>
            <rect
              x={layer.x}
              y={layer.y}
              width={layer.width}
              height={layer.height}
              fill="none"
              stroke={layer.borderColor || YARA_BRAND_COLORS.deepNavy}
              strokeWidth={bw}
            />
            <rect
              x={layer.x + 8}
              y={layer.y + 8}
              width={layer.width - 16}
              height={layer.height - 16}
              fill="none"
              stroke={layer.secondaryColor || YARA_BRAND_COLORS.metallicGold}
              strokeWidth={Math.max(1.8, bw * 0.55)}
            />
            {/* Footer Vertical Gold Dividers matching reference */}
            <line x1={368} y1={606} x2={368} y2={724} stroke={layer.secondaryColor || YARA_BRAND_COLORS.metallicGold} strokeWidth={1.5} opacity={0.8} />
            <line x1={704} y1={606} x2={704} y2={724} stroke={layer.secondaryColor || YARA_BRAND_COLORS.metallicGold} strokeWidth={1.5} opacity={0.8} />
            {/* Vertical Gold Divider next to Logo */}
            <line x1={255} y1={56} x2={255} y2={150} stroke={layer.secondaryColor || YARA_BRAND_COLORS.metallicGold} strokeWidth={2} opacity={0.9} />
          </g>
        );
      }

      case 'corner_ribbons': {
        const blue = layer.color || YARA_BRAND_COLORS.royalBlue;
        const gold = layer.secondaryColor || YARA_BRAND_COLORS.metallicGold;
        const gBlueId = `cr-blue-${layer.id}`;
        const gGoldId = `cr-gold-${layer.id}`;
        return (
          <g {...commonProps}>
            <defs>
              <linearGradient id={gBlueId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={YARA_BRAND_COLORS.deepNavy} />
                <stop offset="48%" stopColor={blue} />
                <stop offset="100%" stopColor={YARA_BRAND_COLORS.deepNavy} />
              </linearGradient>
              <linearGradient id={gGoldId} x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#9A6C12" />
                <stop offset="38%" stopColor={YARA_BRAND_COLORS.lightGold} />
                <stop offset="68%" stopColor={gold} />
                <stop offset="100%" stopColor={YARA_BRAND_COLORS.lightGold} />
              </linearGradient>
            </defs>
            {/* Top-left metallic corner sweep */}
            <path d="M 0 0 L 245 0 C 145 38, 52 130, 0 245 Z" fill={`url(#${gBlueId})`} />
            <path d="M 0 185 C 48 92, 138 24, 240 0 L 210 0 C 115 26, 36 86, 0 156 Z" fill={`url(#${gGoldId})`} />
            <path d="M 0 248 C 44 134, 136 46, 260 0 L 244 0 C 122 44, 34 128, 0 226 Z" fill={`url(#${gGoldId})`} />
            <path d="M 0 226 C 36 126, 122 44, 244 0 L 214 0 C 102 42, 26 112, 0 194 Z" fill={`url(#${gBlueId})`} />
            {/* Bottom-right metallic corner sweep */}
            <path d="M 1122 793 L 850 793 C 962 762, 1068 688, 1122 575 Z" fill={`url(#${gBlueId})`} />
            <path d="M 1122 612 C 1062 706, 962 768, 845 793 L 888 793 C 992 766, 1076 706, 1122 642 Z" fill={`url(#${gGoldId})`} />
            <path d="M 1122 678 C 1076 734, 1004 774, 922 793 L 964 793 C 1032 772, 1086 738, 1122 702 Z" fill={`url(#${gGoldId})`} />
          </g>
        );
      }

      case 'logo': {
        const cx = layer.x + layer.width / 2;
        const cy = layer.y + layer.height / 2;
        const r = Math.min(layer.width, layer.height) / 2;
        const zoomR = r * 1.28;
        const clipId = `logo-clip-${layer.id}`;
        return (
          <g {...commonProps} transform={rotationTransform}>
            <defs>
              <clipPath id={clipId}>
                <circle cx={cx} cy={cy} r={Math.max(4, r - 2.5)} />
              </clipPath>
            </defs>
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill={layer.backgroundColor || YARA_BRAND_COLORS.deepNavy}
              stroke={layer.borderColor || YARA_BRAND_COLORS.metallicGold}
              strokeWidth={3}
            />
            {layer.imageUrl && (
              <image
                href={layer.imageUrl}
                x={cx - zoomR}
                y={cy - zoomR}
                width={zoomR * 2}
                height={zoomR * 2}
                preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#${clipId})`}
              />
            )}
          </g>
        );
      }

      case 'signature_image':
      case 'image': {
        const isSeal = layer.id === 'layer-official-seal' || (layer.imageUrl || '').includes('seal');
        return (
          <g
            {...commonProps}
            transform={rotationTransform}
            style={{
              ...commonProps.style,
              ...(isSeal ? { mixBlendMode: 'multiply' as const } : {})
            }}
          >
            {layer.imageUrl ? (
              <image
                href={layer.imageUrl}
                x={layer.x}
                y={layer.y}
                width={layer.width}
                height={layer.height}
                preserveAspectRatio={layer.preserveAspectRatio !== false ? 'xMidYMid meet' : 'none'}
              />
            ) : (
              <path
                d={`M ${layer.x + 15} ${layer.y + layer.height - 14} C ${layer.x + 42} ${layer.y + 8}, ${layer.x + 70} ${layer.y + 12}, ${layer.x + 62} ${layer.y + layer.height - 16} C ${layer.x + 58} ${layer.y + layer.height - 4}, ${layer.x + 98} ${layer.y + 16}, ${layer.x + 122} ${layer.y + 36} C ${layer.x + 144} ${layer.y + 52}, ${layer.x + 165} ${layer.y + 22}, ${layer.x + layer.width - 14} ${layer.y + 34}`}
                stroke={YARA_BRAND_COLORS.deepNavy}
                strokeWidth={2.5}
                fill="none"
                strokeLinecap="round"
              />
            )}
            {layer.type === 'signature_image' && (
              <line
                x1={layer.x - 10}
                y1={layer.y + layer.height + 2}
                x2={layer.x + layer.width + 10}
                y2={layer.y + layer.height + 2}
                stroke={YARA_BRAND_COLORS.deepNavy}
                strokeWidth={1.6}
              />
            )}
          </g>
        );
      }

      case 'award_ribbon': {
        const { x, y, width: w, height: h } = layer;
        const gradId = `award-grad-${layer.id}`;
        const points = `${x},${y} ${x + w},${y} ${x + w - 16},${y + h / 2} ${x + w},${y + h} ${x},${y + h} ${x + 16},${y + h / 2}`;
        return (
          <g {...commonProps} transform={rotationTransform}>
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={layer.backgroundColor || YARA_BRAND_COLORS.metallicGold} />
                <stop offset="50%" stopColor={layer.secondaryColor || YARA_BRAND_COLORS.lightGold} />
                <stop offset="100%" stopColor={layer.backgroundColor || YARA_BRAND_COLORS.metallicGold} />
              </linearGradient>
            </defs>
            <line x1={x - 115} y1={y + h / 2} x2={x - 10} y2={y + h / 2} stroke={YARA_BRAND_COLORS.metallicGold} strokeWidth={1.8} />
            <line x1={x + w + 10} y1={y + h / 2} x2={x + w + 115} y2={y + h / 2} stroke={YARA_BRAND_COLORS.metallicGold} strokeWidth={1.8} />
            <polygon points={points} fill={`url(#${gradId})`} />
            <text
              x={x + w / 2}
              y={y + h / 2 + 5.5}
              textAnchor="middle"
              fill={layer.color || YARA_BRAND_COLORS.deepNavy}
              fontSize={layer.fontSize || 16}
              fontWeight={layer.fontWeight || 800}
              letterSpacing={layer.letterSpacing || 3}
              fontFamily={layer.fontFamily || "'Inter', sans-serif"}
            >
              {layer.text || 'AWARDED TO'}
            </text>
          </g>
        );
      }

      case 'achievement_badge': {
        const { x, y, width: w, height: h } = layer;
        const gradId = `ach-grad-${layer.id}`;
        const rawText = layer.text || '';
        const lines = rawText.split('\n').filter(Boolean);
        const isAiEducatorsBanner =
          layer.id === 'layer-achievement-badge-ai' ||
          rawText.toUpperCase().includes('AI FOR EDUCATORS');
        if (isAiEducatorsBanner) {
          const line1 = lines[0] || 'AI FOR EDUCATORS';
          const line2 = lines[1] || 'TRAINING PROGRAMME';
          return (
            <g {...commonProps} transform={rotationTransform}>
              <defs>
                <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor={layer.backgroundColor || YARA_BRAND_COLORS.royalBlue} />
                  <stop offset="100%" stopColor={layer.secondaryColor || YARA_BRAND_COLORS.deepNavy} />
                </linearGradient>
              </defs>
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={h / 2}
                ry={h / 2}
                fill={`url(#${gradId})`}
                stroke={layer.borderColor || YARA_BRAND_COLORS.metallicGold}
                strokeWidth={layer.borderWidth || 2.5}
              />
              {/* Laptop + Graduation Cap AI Icon */}
              <g transform={`translate(${x + 56}, ${y + h / 2 - 22})`}>
                <rect x="4" y="13" width="32" height="20" rx="2.5" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                <line x1="0" y1="35" x2="40" y2="35" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
                <text x="20" y="27" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily="'Inter', sans-serif">
                  AI
                </text>
                <polygon points="20,0 38,6 20,11 2,6" fill="#FFFFFF" />
                <line x1="36" y1="7" x2="36" y2="14" stroke="#FFFFFF" strokeWidth="1.6" />
              </g>
              <line x1={x + 114} y1={y + 12} x2={x + 114} y2={y + h - 12} stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={1.5} />
              <text
                x={x + 132 + (w - 152) / 2}
                y={y + 28}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={22}
                fontWeight={900}
                letterSpacing={1.2}
                fontFamily={layer.fontFamily || "'Inter', sans-serif"}
              >
                {line1}
              </text>
              <text
                x={x + 132 + (w - 152) / 2}
                y={y + 50}
                textAnchor="middle"
                fill="#E2ECFF"
                fontSize={14}
                fontWeight={700}
                letterSpacing={2.8}
                fontFamily={layer.fontFamily || "'Inter', sans-serif"}
              >
                {line2}
              </text>
            </g>
          );
        }

        const fittedFs = computeFittedFontSize(rawText, layer.fontSize || 18, w - 76, 0, 0.56, 11);
        return (
          <g {...commonProps} transform={rotationTransform}>
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={layer.backgroundColor || YARA_BRAND_COLORS.royalBlue} />
                <stop offset="100%" stopColor={layer.secondaryColor || YARA_BRAND_COLORS.deepNavy} />
              </linearGradient>
            </defs>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx={h / 2}
              ry={h / 2}
              fill={`url(#${gradId})`}
              stroke={layer.borderColor || YARA_BRAND_COLORS.metallicGold}
              strokeWidth={layer.borderWidth || 2.5}
            />
            {/* Gold Award Rosette Icon */}
            <g transform={`translate(${x + 30}, ${y + h / 2})`}>
              <circle cx="0" cy="-2" r="9.5" fill="none" stroke={YARA_BRAND_COLORS.lightGold} strokeWidth="2.2" />
              <circle cx="0" cy="-2" r="4.5" fill={YARA_BRAND_COLORS.metallicGold} />
              <path d="M -4 7 L -6 14 L 0 11 L 6 14 L 4 7" fill={YARA_BRAND_COLORS.lightGold} />
            </g>
            <text
              x={x + w / 2 + 10}
              y={y + h / 2 + fittedFs * 0.34}
              textAnchor="middle"
              fill={layer.color || '#FFFFFF'}
              fontSize={fittedFs}
              fontWeight={layer.fontWeight || 700}
              fontFamily={layer.fontFamily || "'Inter', sans-serif"}
            >
              {rawText}
            </text>
          </g>
        );
      }

      case 'credential_id': {
        const { x, y, width: w } = layer;
        return (
          <g {...commonProps} transform={rotationTransform}>
            <text
              x={x + w / 2}
              y={y + 16}
              textAnchor="middle"
              fill={YARA_BRAND_COLORS.deepNavy}
              fontSize={14}
              fontWeight={700}
              fontFamily="'Inter', sans-serif"
            >
              Credential ID:
            </text>
            <rect
              x={x}
              y={y + 24}
              width={w}
              height={40}
              rx={20}
              ry={20}
              fill={layer.backgroundColor || '#FFFFFF'}
              stroke={layer.borderColor || YARA_BRAND_COLORS.metallicGold}
              strokeWidth={layer.borderWidth || 2}
            />
            <text
              x={x + w / 2}
              y={y + 49.5}
              textAnchor="middle"
              fill={layer.color || YARA_BRAND_COLORS.deepNavy}
              fontSize={layer.fontSize || 16}
              fontWeight={800}
              fontFamily="'JetBrains Mono', Consolas, monospace"
            >
              {resolvedCertNum}
            </text>
          </g>
        );
      }

      case 'qr_code': {
        return (
          <g {...commonProps} transform={rotationTransform}>
            <rect
              x={layer.x}
              y={layer.y}
              width={layer.width}
              height={layer.height}
              rx={12}
              ry={12}
              fill={layer.backgroundColor || '#FFFFFF'}
              stroke={layer.borderColor || YARA_BRAND_COLORS.metallicGold}
              strokeWidth={layer.borderWidth || 2}
            />
            {qrDataUrl && (
              <image
                href={qrDataUrl}
                x={layer.x + 6}
                y={layer.y + 6}
                width={Math.max(10, layer.width - 12)}
                height={Math.max(10, layer.height - 12)}
                preserveAspectRatio="xMidYMid meet"
              />
            )}
          </g>
        );
      }

      case 'verify_block': {
        const { x, y } = layer;
        return (
          <g {...commonProps} transform={rotationTransform}>
            <text
              x={x}
              y={y + 18}
              fill={layer.color || YARA_BRAND_COLORS.deepNavy}
              fontSize={18}
              fontWeight={900}
              letterSpacing={1.2}
              fontFamily="'Inter', sans-serif"
            >
              {layer.verifyHeading || 'VERIFY'}
            </text>
            <text
              x={x}
              y={y + 38}
              fill="#1E3561"
              fontSize={12.5}
              fontWeight={600}
              fontFamily="'Inter', sans-serif"
            >
              {layer.verifySubtext || 'Scan the QR Code or visit:'}
            </text>
            <rect
              x={x}
              y={y + 48}
              width={164}
              height={28}
              rx={14}
              ry={14}
              fill={layer.backgroundColor || YARA_BRAND_COLORS.royalBlue}
            />
            <text
              x={x + 82}
              y={y + 66.5}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize={13}
              fontWeight={800}
              fontFamily="'Inter', sans-serif"
            >
              {layer.verifyUrlLabel || YARA_OFFICIAL_DOMAIN}
            </text>
          </g>
        );
      }

      case 'shape': {
        return (
          <g {...commonProps} transform={rotationTransform}>
            {layer.shapeVariant === 'line' ? (
              <line
                x1={layer.x}
                y1={layer.y + layer.height / 2}
                x2={layer.x + layer.width}
                y2={layer.y + layer.height / 2}
                stroke={layer.borderColor || YARA_BRAND_COLORS.metallicGold}
                strokeWidth={layer.borderWidth || 2}
              />
            ) : layer.shapeVariant === 'circle' ? (
              <ellipse
                cx={layer.x + layer.width / 2}
                cy={layer.y + layer.height / 2}
                rx={layer.width / 2}
                ry={layer.height / 2}
                fill={layer.backgroundColor || 'transparent'}
                stroke={layer.borderColor || YARA_BRAND_COLORS.metallicGold}
                strokeWidth={layer.borderWidth || 2}
              />
            ) : (
              <rect
                x={layer.x}
                y={layer.y}
                width={layer.width}
                height={layer.height}
                rx={layer.shapeVariant === 'pill' ? layer.height / 2 : layer.borderRadius || 8}
                fill={layer.backgroundColor || 'transparent'}
                stroke={layer.borderColor || YARA_BRAND_COLORS.metallicGold}
                strokeWidth={layer.borderWidth || 2}
              />
            )}
          </g>
        );
      }

      case 'text': {
        const displayText =
          layer.textTransform === 'uppercase'
            ? (layer.text || '').toUpperCase()
            : layer.text || '';
        const lines = displayText.split('\n');
        const anchor =
          layer.textAlign === 'left'
            ? 'start'
            : layer.textAlign === 'right'
            ? 'end'
            : 'middle';
        const tx =
          layer.textAlign === 'left'
            ? layer.x
            : layer.textAlign === 'right'
            ? layer.x + layer.width
            : layer.x + layer.width / 2;
        const charFactor = layer.fontStyle === 'italic' ? 0.54 : 0.58;
        const fs = computeFittedFontSize(
          displayText,
          layer.fontSize || 18,
          Math.max(120, layer.width - 16),
          layer.letterSpacing || 0,
          charFactor,
          11
        );
        const lh = (layer.lineHeight || 1.28) * fs;

        return (
          <g {...commonProps} transform={rotationTransform}>
            {/* Decorative Flanking Gold Lines for Motto & Programme Subtitle */}
            {layer.bindingKey === 'motto' && (
              <>
                <line x1={layer.x + 12} y1={layer.y + 13} x2={layer.x + 92} y2={layer.y + 13} stroke={YARA_BRAND_COLORS.metallicGold} strokeWidth={1.6} />
                <line x1={layer.x + layer.width - 92} y1={layer.y + 13} x2={layer.x + layer.width - 12} y2={layer.y + 13} stroke={YARA_BRAND_COLORS.metallicGold} strokeWidth={1.6} />
              </>
            )}
            {layer.bindingKey === 'programmeSubtitle' && (
              <>
                <line x1={layer.x - 55} y1={layer.y + 12} x2={layer.x + 12} y2={layer.y + 12} stroke={YARA_BRAND_COLORS.metallicGold} strokeWidth={1.5} />
                <line x1={layer.x + layer.width - 12} y1={layer.y + 12} x2={layer.x + layer.width + 55} y2={layer.y + 12} stroke={YARA_BRAND_COLORS.metallicGold} strokeWidth={1.5} />
              </>
            )}
            {/* Soft highlight box when backgroundColor is configured (e.g. Recipient Name band) */}
            {layer.backgroundColor && (
              <rect
                x={layer.x}
                y={layer.y}
                width={layer.width}
                height={layer.height}
                rx={6}
                fill={layer.backgroundColor}
              />
            )}
            {/* Invisible hit box so clicking/dragging text is effortless */}
            {interactive && (
              <rect
                x={layer.x}
                y={layer.y}
                width={layer.width}
                height={Math.max(layer.height, lines.length * lh)}
                fill={isSelected ? 'rgba(37, 139, 232, 0.05)' : 'transparent'}
              />
            )}
            <text
              x={tx}
              y={layer.y}
              textAnchor={anchor}
              fill={layer.color || YARA_BRAND_COLORS.deepNavy}
              fontSize={fs}
              fontWeight={layer.fontWeight || 600}
              fontStyle={layer.fontStyle || 'normal'}
              letterSpacing={layer.letterSpacing || 0}
              fontFamily={layer.fontFamily || "'Inter', sans-serif"}
            >
              {lines.map((line, i) => (
                <tspan key={i} x={tx} dy={i === 0 ? fs : lh}>
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        );
      }

      default:
        return null;
    }
  };

  return (
    <svg
      ref={activeRef}
      viewBox={`0 0 ${design.canvasWidth} ${design.canvasHeight}`}
      className={`w-full h-auto block select-none shadow-2xl rounded-lg bg-[#FCFCFD] ${className}`}
      onPointerDown={() => interactive && onSelectLayer?.(null)}
    >
      {/* Solid Off-White Canvas Base */}
      <rect
        x="0"
        y="0"
        width={design.canvasWidth}
        height={design.canvasHeight}
        fill={design.backgroundColor || YARA_BRAND_COLORS.offWhite}
      />

      {/* Render All Layers in Order */}
      {design.layers.map(renderLayer)}

      {/* Interactive Selection Outlines & Resize Handles (excluded from PDF/PNG exports) */}
      {interactive &&
        design.layers
          .filter(
            l =>
              l.visible &&
              selectedLayerIds.includes(l.id) &&
              !['microtext_watermark', 'guilloche_texture', 'corner_ribbons'].includes(l.type)
          )
          .map(layer => (
            <g key={`sel-${layer.id}`} data-editor-ui="true">
              <rect
                x={layer.x - 3}
                y={layer.y - 3}
                width={layer.width + 6}
                height={layer.height + 6}
                fill="none"
                stroke="#258BE8"
                strokeWidth={2}
                strokeDasharray="6 3"
                pointerEvents="none"
              />
              {!layer.locked && (
                <rect
                  x={layer.x + layer.width - 4}
                  y={layer.y + layer.height - 4}
                  width={12}
                  height={12}
                  rx={2}
                  fill="#258BE8"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  style={{ cursor: 'nwse-resize' }}
                  onPointerDown={e => beginResize(e, layer)}
                />
              )}
            </g>
          ))}
    </svg>
  );
};
