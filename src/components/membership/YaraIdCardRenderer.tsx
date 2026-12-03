import React, { useId, useRef } from 'react';
import { jsPDF } from 'jspdf';
import { ASSETS } from '../../constants/assets';
import { useQrCode } from '../../utils/qrCodeHelper';
import {
  CR80_CANVAS,
  CR80_MM,
  IdCardLayer,
  IdCardRenderData,
  IdCardSide,
  IdCardSideConfig
} from '../../types/idCardDesigner';
import { buildMemberVerificationUrl, formatDisplayDate } from '../../services/idCardManagementService';

interface Props {
  side: IdCardSide;
  config: IdCardSideConfig;
  data: IdCardRenderData;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  className?: string;
  // Interactive visual editor props (optional)
  interactive?: boolean;
  selectedLayerId?: string | null;
  onSelectLayer?: (layerId: string | null) => void;
  onUpdateLayer?: (layerId: string, patch: Partial<IdCardLayer>, commitHistory?: boolean) => void;
  showSafeGuides?: boolean;
}

function interpolateText(raw: string, data: IdCardRenderData): string {
  return (raw || '')
    .replace(/\{\{full_name\}\}/gi, data.fullName || 'Member Full Name')
    .replace(/\{\{member_id\}\}/gi, data.memberId || 'YARA-M00001')
    .replace(/\{\{role\}\}/gi, data.roleLabel || 'MEMBER')
    .replace(/\{\{issue_date\}\}/gi, formatDisplayDate(data.issueDate))
    .replace(/\{\{expiry_date\}\}/gi, formatDisplayDate(data.expiryDate))
    .replace(/\{\{website\}\}/gi, data.website || 'www.yaria.tech')
    .replace(/\{\{email\}\}/gi, data.email || 'inforyara@gmail.com')
    .replace(/\{\{org_name\}\}/gi, data.organizationName || 'Young Africans Robotics Association');
}

function wrapLines(text: string, maxCharsPerLine: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const w of words) {
      if (!current) {
        current = w;
      } else if ((current + ' ' + w).length <= maxCharsPerLine) {
        current += ' ' + w;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function isRealPhoto(url?: string | null): boolean {
  if (!url || !url.trim()) return false;
  const lower = url.toLowerCase();
  return !lower.includes('placeholder') && !lower.includes('default') && !lower.endsWith('avatar.svg');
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

export async function renderIdCardSvgToCanvas(
  svgEl: SVGSVGElement,
  scale = 2,
  bgColor = '#FFFFFF'
): Promise<HTMLCanvasElement> {
  const width = Math.round(CR80_CANVAS.width * scale);
  const height = Math.round(CR80_CANVAS.height * scale);

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  // Strip any editor-only selection/guide overlays before exporting
  clone.querySelectorAll('[data-editor-only="true"]').forEach(el => el.remove());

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
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function exportIdCardPng(
  svgEl: SVGSVGElement,
  filename: string,
  bgColor = '#FFFFFF'
): Promise<void> {
  const canvas = await renderIdCardSvgToCanvas(svgEl, 2, bgColor);
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function drawCropMarks(pdf: jsPDF, bleed: number, w: number, h: number): void {
  pdf.setDrawColor(120, 120, 120);
  pdf.setLineWidth(0.12);
  const len = 1.4;
  // Top-left
  pdf.line(0, bleed, len, bleed);
  pdf.line(bleed, 0, bleed, len);
  // Top-right
  pdf.line(w + bleed * 2 - len, bleed, w + bleed * 2, bleed);
  pdf.line(w + bleed, 0, w + bleed, len);
  // Bottom-left
  pdf.line(0, h + bleed, len, h + bleed);
  pdf.line(bleed, h + bleed * 2 - len, bleed, h + bleed * 2);
  // Bottom-right
  pdf.line(w + bleed * 2 - len, h + bleed, w + bleed * 2, h + bleed);
  pdf.line(w + bleed, h + bleed * 2 - len, w + bleed, h + bleed * 2);
}

/**
 * Exports a 300-DPI print-ready CR80 double-sided PDF (Page 1: Front, Page 2: Back)
 * Exact ISO CR80 dimensions: 85.60 mm x 53.98 mm (or +2mm bleed with crop marks).
 */
export async function exportIdCardDoubleSidedPdf(
  frontSvg: SVGSVGElement,
  backSvg: SVGSVGElement,
  filename: string,
  options: { includeBleed?: boolean; frontBg?: string; backBg?: string } = {}
): Promise<void> {
  const bleed = options.includeBleed ? CR80_MM.bleedMm : 0;
  const pageW = CR80_MM.width + bleed * 2;
  const pageH = CR80_MM.height + bleed * 2;

  const [frontCanvas, backCanvas] = await Promise.all([
    renderIdCardSvgToCanvas(frontSvg, 2, options.frontBg || '#FFFFFF'),
    renderIdCardSvgToCanvas(backSvg, 2, options.backBg || '#06143F')
  ]);

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [pageW, pageH]
  });

  // Page 1: FRONT
  if (bleed > 0) {
    pdf.setFillColor(options.frontBg || '#FFFFFF');
    pdf.rect(0, 0, pageW, pageH, 'F');
  }
  pdf.addImage(
    frontCanvas.toDataURL('image/png'),
    'PNG',
    bleed,
    bleed,
    CR80_MM.width,
    CR80_MM.height,
    undefined,
    'FAST'
  );
  if (bleed > 0) drawCropMarks(pdf, bleed, CR80_MM.width, CR80_MM.height);

  // Page 2: BACK (identically aligned for duplex PVC printers)
  pdf.addPage([pageW, pageH], 'landscape');
  if (bleed > 0) {
    pdf.setFillColor(options.backBg || '#06143F');
    pdf.rect(0, 0, pageW, pageH, 'F');
  }
  pdf.addImage(
    backCanvas.toDataURL('image/png'),
    'PNG',
    bleed,
    bleed,
    CR80_MM.width,
    CR80_MM.height,
    undefined,
    'FAST'
  );
  if (bleed > 0) drawCropMarks(pdf, bleed, CR80_MM.width, CR80_MM.height);

  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export async function exportBulkIdCardsDoubleSidedPdf(
  cardPairs: Array<{ frontSvg: SVGSVGElement; backSvg: SVGSVGElement; frontBg?: string; backBg?: string }>,
  filename: string,
  includeBleed = false
): Promise<void> {
  if (cardPairs.length === 0) return;
  const bleed = includeBleed ? CR80_MM.bleedMm : 0;
  const pageW = CR80_MM.width + bleed * 2;
  const pageH = CR80_MM.height + bleed * 2;

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [pageW, pageH]
  });

  for (let i = 0; i < cardPairs.length; i++) {
    const pair = cardPairs[i];
    const [frontCanvas, backCanvas] = await Promise.all([
      renderIdCardSvgToCanvas(pair.frontSvg, 2, pair.frontBg || '#FFFFFF'),
      renderIdCardSvgToCanvas(pair.backSvg, 2, pair.backBg || '#06143F')
    ]);

    if (i > 0) pdf.addPage([pageW, pageH], 'landscape');
    if (bleed > 0) {
      pdf.setFillColor(pair.frontBg || '#FFFFFF');
      pdf.rect(0, 0, pageW, pageH, 'F');
    }
    pdf.addImage(frontCanvas.toDataURL('image/png'), 'PNG', bleed, bleed, CR80_MM.width, CR80_MM.height, undefined, 'FAST');
    if (bleed > 0) drawCropMarks(pdf, bleed, CR80_MM.width, CR80_MM.height);

    pdf.addPage([pageW, pageH], 'landscape');
    if (bleed > 0) {
      pdf.setFillColor(pair.backBg || '#06143F');
      pdf.rect(0, 0, pageW, pageH, 'F');
    }
    pdf.addImage(backCanvas.toDataURL('image/png'), 'PNG', bleed, bleed, CR80_MM.width, CR80_MM.height, undefined, 'FAST');
    if (bleed > 0) drawCropMarks(pdf, bleed, CR80_MM.width, CR80_MM.height);
  }

  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export async function printIdCardDoubleSided(
  frontSvg: SVGSVGElement,
  backSvg: SVGSVGElement,
  title = 'YARA Member ID Card'
): Promise<void> {
  const [frontCanvas, backCanvas] = await Promise.all([
    renderIdCardSvgToCanvas(frontSvg, 2, '#FFFFFF'),
    renderIdCardSvgToCanvas(backSvg, 2, '#06143F')
  ]);
  const fUrl = frontCanvas.toDataURL('image/png');
  const bUrl = backCanvas.toDataURL('image/png');

  const win = window.open('', '_blank', 'width=900,height=650');
  if (!win) {
    alert('Please allow pop-ups to print directly, or use Download Print-Ready PDF.');
    return;
  }
  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>${title}</title>
        <style>
          @page { size: 85.6mm 53.98mm; margin: 0; }
          body { margin: 0; padding: 0; background: #fff; }
          .page { width: 85.6mm; height: 53.98mm; page-break-after: always; overflow: hidden; }
          .page:last-child { page-break-after: auto; }
          img { width: 100%; height: 100%; display: block; object-fit: cover; }
        </style>
      </head>
      <body>
        <div class="page"><img src="${fUrl}" /></div>
        <div class="page"><img src="${bUrl}" /></div>
        <script>window.onload = function() { setTimeout(function(){ window.print(); }, 250); };</script>
      </body>
    </html>
  `);
  win.document.close();
}

export const YaraIdCardRenderer: React.FC<Props> = ({
  side,
  config,
  data,
  svgRef,
  className = '',
  interactive = false,
  selectedLayerId = null,
  onSelectLayer,
  onUpdateLayer,
  showSafeGuides = false
}) => {
  const uid = useId().replace(/:/g, '');
  const internalRef = useRef<SVGSVGElement | null>(null);
  const activeRef = svgRef || internalRef;

  const verifyUrl = buildMemberVerificationUrl(data.verificationToken || data.memberId, data.website);
  const qrDataUrl = useQrCode(verifyUrl, {
    width: 300,
    darkColor: '#06143F',
    lightColor: '#FFFFFF'
  });

  // Drag & resize interaction state
  const dragStateRef = useRef<{
    mode: 'move' | 'resize';
    layerId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const clientToSvgDelta = (dxClient: number, dyClient: number) => {
    const svg = activeRef.current;
    if (!svg) return { dx: dxClient, dy: dyClient };
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { dx: dxClient, dy: dyClient };
    return {
      dx: (dxClient / rect.width) * CR80_CANVAS.width,
      dy: (dyClient / rect.height) * CR80_CANVAS.height
    };
  };

  const beginDrag = (e: React.PointerEvent, layer: IdCardLayer, mode: 'move' | 'resize') => {
    if (!interactive || layer.locked || !onUpdateLayer) return;
    e.stopPropagation();
    onSelectLayer?.(layer.id);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);

    dragStateRef.current = {
      mode,
      layerId: layer.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: layer.x,
      origY: layer.y,
      origW: layer.width,
      origH: layer.height
    };

    const handleMove = (mv: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st) return;
      const { dx, dy } = clientToSvgDelta(mv.clientX - st.startClientX, mv.clientY - st.startClientY);
      if (st.mode === 'move') {
        let nextX = Math.round(st.origX + dx);
        let nextY = Math.round(st.origY + dy);
        // Gentle magnetic snap to horizontal center
        const centerOffset = nextX + st.origW / 2 - CR80_CANVAS.width / 2;
        if (Math.abs(centerOffset) < 10) {
          nextX = Math.round(CR80_CANVAS.width / 2 - st.origW / 2);
        }
        onUpdateLayer(st.layerId, { x: nextX, y: nextY }, false);
      } else {
        const nextW = Math.max(24, Math.round(st.origW + dx));
        const nextH = Math.max(16, Math.round(st.origH + dy));
        onUpdateLayer(st.layerId, { width: nextW, height: nextH }, false);
      }
    };

    const handleUp = () => {
      const st = dragStateRef.current;
      if (st) {
        onUpdateLayer(st.layerId, {}, true);
      }
      dragStateRef.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const radius = Math.max(0, Math.min(60, config.cornerRadius ?? 28));

  return (
    <svg
      ref={activeRef}
      viewBox={`0 0 ${CR80_CANVAS.width} ${CR80_CANVAS.height}`}
      className={`w-full h-auto block select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
      onPointerDown={() => {
        if (interactive) onSelectLayer?.(null);
      }}
    >
      <defs>
        <clipPath id={`cardClip-${uid}`}>
          <rect x="0" y="0" width={CR80_CANVAS.width} height={CR80_CANVAS.height} rx={radius} ry={radius} />
        </clipPath>

        <linearGradient id={`hdrGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={config.primaryColor || '#06143F'} />
          <stop offset="65%" stopColor={config.secondaryColor || '#073B91'} />
          <stop offset="100%" stopColor={config.primaryColor || '#06143F'} />
        </linearGradient>

        <linearGradient id={`accentGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={config.secondaryColor || '#073B91'} />
          <stop offset="100%" stopColor={config.accentColor || '#258BE8'} />
        </linearGradient>

        {/* Tech Circuit Pattern */}
        <pattern
          id={`circuitPat-${uid}`}
          width="140"
          height="140"
          patternUnits="userSpaceOnUse"
        >
          <g
            fill="none"
            stroke={config.circuitColor || config.accentColor || '#258BE8'}
            strokeOpacity={config.circuitOpacity ?? 0.1}
            strokeWidth="1.6"
          >
            <path d="M 10,20 H 55 L 70,35 H 125" />
            <circle cx="10" cy="20" r="3" fill={config.circuitColor || '#258BE8'} fillOpacity={config.circuitOpacity ?? 0.1} />
            <circle cx="125" cy="35" r="3" fill={config.circuitColor || '#258BE8'} fillOpacity={config.circuitOpacity ?? 0.1} />
            <path d="M 25,95 H 60 L 78,75 H 130" />
            <circle cx="25" cy="95" r="3" fill={config.circuitColor || '#258BE8'} fillOpacity={config.circuitOpacity ?? 0.1} />
            <path d="M 45,130 V 105 L 65,85" />
            <circle cx="45" cy="130" r="2.5" fill={config.circuitColor || '#258BE8'} fillOpacity={config.circuitOpacity ?? 0.1} />
            <path d="M 105,55 V 115 L 125,130" />
            <circle cx="105" cy="55" r="2.5" fill={config.circuitColor || '#258BE8'} fillOpacity={config.circuitOpacity ?? 0.1} />
          </g>
        </pattern>

        {/* Dynamic clip paths for circular logos & rounded photos */}
        {config.layers.map(layer => {
          if (layer.type === 'logo') {
            const cx = layer.x + layer.width / 2;
            const cy = layer.y + layer.height / 2;
            const r = Math.min(layer.width, layer.height) / 2;
            return (
              <clipPath key={`clip-${layer.id}`} id={`clip-${uid}-${layer.id}`}>
                <circle cx={cx} cy={cy} r={r} />
              </clipPath>
            );
          }
          if (layer.type === 'photo' || layer.type === 'image') {
            return (
              <clipPath key={`clip-${layer.id}`} id={`clip-${uid}-${layer.id}`}>
                <rect
                  x={layer.x}
                  y={layer.y}
                  width={layer.width}
                  height={layer.height}
                  rx={layer.borderRadius ?? 14}
                  ry={layer.borderRadius ?? 14}
                />
              </clipPath>
            );
          }
          return null;
        })}
      </defs>

      <g clipPath={`url(#cardClip-${uid})`}>
        {/* 1. Card Base Background */}
        <rect
          x="0"
          y="0"
          width={CR80_CANVAS.width}
          height={CR80_CANVAS.height}
          fill={config.backgroundColor || (side === 'front' ? '#FFFFFF' : '#06143F')}
        />

        {/* Optional Uploaded Background Image */}
        {config.backgroundImageUrl && (
          <image
            href={config.backgroundImageUrl}
            x="0"
            y="0"
            width={CR80_CANVAS.width}
            height={CR80_CANVAS.height}
            preserveAspectRatio="xMidYMid slice"
            opacity={config.backgroundImageOpacity ?? 0.15}
          />
        )}

        {/* 2. Subtle Technology Circuit Pattern */}
        {config.showCircuitPattern && (
          <rect
            x="0"
            y="0"
            width={CR80_CANVAS.width}
            height={CR80_CANVAS.height}
            fill={`url(#circuitPat-${uid})`}
          />
        )}

        {/* 3. Corporate Curved Blue Accents (Front vs Back) */}
        {config.showCurvedAccents && side === 'front' && (
          <g>
            {/* Top Sweeping Corporate Navy & Royal Blue Header Wave */}
            <path
              d="M 0,0 L 1011,0 L 1011,116 Q 760,152 490,132 Q 210,112 0,148 Z"
              fill={`url(#hdrGrad-${uid})`}
            />
            <path
              d="M 0,148 Q 210,112 490,132 Q 760,152 1011,116 L 1011,132 Q 755,168 485,146 Q 210,126 0,160 Z"
              fill={config.accentColor || '#258BE8'}
            />
            {/* Bottom-Right Curved Corporate Accent Ribbon */}
            <path
              d="M 560,638 Q 795,606 1011,538 L 1011,638 Z"
              fill={`url(#hdrGrad-${uid})`}
              opacity="0.96"
            />
            <path
              d="M 480,638 Q 765,594 1011,516 L 1011,538 Q 795,606 560,638 Z"
              fill={config.accentColor || '#258BE8'}
              opacity="0.9"
            />
          </g>
        )}

        {config.showCurvedAccents && side === 'back' && (
          <g>
            {/* Top-Right Sweeping Royal/Cyan Glow Curve */}
            <path
              d="M 540,0 L 1011,0 L 1011,150 Q 815,92 540,0 Z"
              fill={`url(#accentGrad-${uid})`}
              opacity="0.32"
            />
            {/* Bottom Sweeping Royal & Cyan Ribbon */}
            <path
              d="M 0,564 Q 360,596 1011,556 L 1011,638 L 0,638 Z"
              fill={config.secondaryColor || '#073B91'}
              opacity="0.58"
            />
            <path
              d="M 0,558 Q 360,590 1011,550 L 1011,558 Q 360,598 0,566 Z"
              fill={config.accentColor || '#258BE8'}
              opacity="0.85"
            />
          </g>
        )}

        {/* 4. Render Every Configurable Layer */}
        {config.layers.map(layer => {
          if (!layer.visible) return null;

          const isSelected = interactive && selectedLayerId === layer.id;
          const transform = layer.rotation
            ? `rotate(${layer.rotation} ${layer.x + layer.width / 2} ${layer.y + layer.height / 2})`
            : undefined;

          const commonGroupProps: React.SVGProps<SVGGElement> = {
            opacity: layer.opacity ?? 1,
            transform,
            style: interactive ? { cursor: layer.locked ? 'not-allowed' : 'move' } : undefined,
            onPointerDown: interactive ? e => beginDrag(e, layer, 'move') : undefined
          };

          // --- LOGO LAYER ---
          if (layer.type === 'logo') {
            const logoSrc = layer.imageUrl || data.logoUrl || ASSETS.LOGO;
            const cx = layer.x + layer.width / 2;
            const cy = layer.y + layer.height / 2;
            const r = Math.min(layer.width, layer.height) / 2;
            return (
              <g key={layer.id} {...commonGroupProps}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={r + (layer.borderWidth || 0) / 2}
                  fill="#06143F"
                  stroke={layer.borderColor || '#FFFFFF'}
                  strokeWidth={layer.borderWidth || 0}
                />
                <image
                  href={logoSrc}
                  x={layer.x}
                  y={layer.y}
                  width={layer.width}
                  height={layer.height}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#clip-${uid}-${layer.id})`}
                />
              </g>
            );
          }

          // --- MEMBER PHOTOGRAPH LAYER (NEVER STRETCHED) ---
          if (layer.type === 'photo') {
            const hasPhoto = isRealPhoto(data.photoUrl);
            const rx = layer.borderRadius ?? 16;
            return (
              <g key={layer.id} {...commonGroupProps}>
                <rect
                  x={layer.x}
                  y={layer.y}
                  width={layer.width}
                  height={layer.height}
                  rx={rx}
                  ry={rx}
                  fill={layer.backgroundColor || '#EFF6FF'}
                  stroke={layer.borderColor || '#073B91'}
                  strokeWidth={layer.borderWidth ?? 4}
                />
                {hasPhoto ? (
                  <image
                    href={data.photoUrl!}
                    x={layer.x}
                    y={layer.y}
                    width={layer.width}
                    height={layer.height}
                    preserveAspectRatio="xMidYMid slice"
                    clipPath={`url(#clip-${uid}-${layer.id})`}
                  />
                ) : (
                  <g clipPath={`url(#clip-${uid}-${layer.id})`}>
                    <rect
                      x={layer.x}
                      y={layer.y}
                      width={layer.width}
                      height={layer.height}
                      fill="#E2E8F0"
                    />
                    <circle
                      cx={layer.x + layer.width / 2}
                      cy={layer.y + layer.height * 0.36}
                      r={Math.min(layer.width, layer.height) * 0.19}
                      fill="#94A3B8"
                    />
                    <path
                      d={`M ${layer.x + layer.width * 0.16},${layer.y + layer.height} Q ${layer.x + layer.width / 2},${layer.y + layer.height * 0.56} ${layer.x + layer.width * 0.84},${layer.y + layer.height} Z`}
                      fill="#94A3B8"
                    />
                    <text
                      x={layer.x + layer.width / 2}
                      y={layer.y + layer.height - 16}
                      textAnchor="middle"
                      fill="#334155"
                      fontSize="13"
                      fontWeight="800"
                      fontFamily="'Inter', Arial, sans-serif"
                    >
                      MEMBER PHOTO
                    </text>
                  </g>
                )}
              </g>
            );
          }

          // --- ASSIGNED MEMBERSHIP ROLE BADGE (ONLY DISPLAYS ASSIGNED ROLE) ---
          if (layer.type === 'role_badge') {
            const label = interpolateText(layer.text || '{{role}}', data);
            const finalText = layer.textTransform === 'uppercase' ? label.toUpperCase() : label;
            const bg = data.roleBadgeBg || layer.backgroundColor || '#073B91';
            const fg = data.roleBadgeText || layer.color || '#FFFFFF';
            return (
              <g key={layer.id} {...commonGroupProps}>
                <rect
                  x={layer.x}
                  y={layer.y}
                  width={layer.width}
                  height={layer.height}
                  rx={layer.borderRadius ?? layer.height / 2}
                  ry={layer.borderRadius ?? layer.height / 2}
                  fill={bg}
                  stroke={layer.borderColor || '#258BE8'}
                  strokeWidth={layer.borderWidth ?? 2}
                />
                <text
                  x={layer.x + layer.width / 2}
                  y={layer.y + layer.height / 2 + (layer.fontSize || 18) * 0.34}
                  textAnchor="middle"
                  fill={fg}
                  fontSize={layer.fontSize || 18}
                  fontWeight={layer.fontWeight || 900}
                  letterSpacing={layer.letterSpacing ?? 2.2}
                  fontFamily={layer.fontFamily || "'Inter', Arial, sans-serif"}
                >
                  {finalText}
                </text>
              </g>
            );
          }

          // --- EXECUTIVE DIRECTOR SIGNATURE LAYER ---
          if (layer.type === 'signature') {
            const sigSrc = layer.imageUrl || data.signatureUrl || '';
            const lineY = layer.y + layer.height - 30;
            return (
              <g key={layer.id} {...commonGroupProps}>
                {sigSrc ? (
                  <image
                    href={sigSrc}
                    x={layer.x}
                    y={layer.y}
                    width={layer.width}
                    height={Math.max(24, layer.height - 34)}
                    preserveAspectRatio="xMinYMid meet"
                  />
                ) : (
                  <text
                    x={layer.x + 8}
                    y={lineY - 12}
                    fill={layer.color || '#FFFFFF'}
                    fillOpacity="0.45"
                    fontSize="24"
                    fontStyle="italic"
                    fontFamily="Georgia, 'Times New Roman', serif"
                  >
                    Authorized Signature
                  </text>
                )}
                <line
                  x1={layer.x}
                  y1={lineY}
                  x2={layer.x + layer.width}
                  y2={lineY}
                  stroke={layer.borderColor || '#38BDF8'}
                  strokeWidth="2"
                />
                <text
                  x={layer.x}
                  y={lineY + 22}
                  fill={layer.color || '#FFFFFF'}
                  fontSize="13.5"
                  fontWeight="900"
                  letterSpacing="2"
                  fontFamily="'Inter', Arial, sans-serif"
                >
                  {layer.caption || 'EXECUTIVE DIRECTOR'}
                </text>
              </g>
            );
          }

          // --- DYNAMIC MEMBER VERIFICATION QR CODE (BACK OF CARD) ---
          if (layer.type === 'qr_code') {
            const pad = Math.max(8, Math.round(Math.min(layer.width, layer.height) * 0.06));
            return (
              <g key={layer.id} {...commonGroupProps}>
                <rect
                  x={layer.x}
                  y={layer.y}
                  width={layer.width}
                  height={layer.height}
                  rx={layer.borderRadius ?? 16}
                  ry={layer.borderRadius ?? 16}
                  fill={layer.backgroundColor || '#FFFFFF'}
                  stroke={layer.borderColor || '#258BE8'}
                  strokeWidth={layer.borderWidth ?? 3}
                />
                {qrDataUrl && (
                  <image
                    href={qrDataUrl}
                    x={layer.x + pad}
                    y={layer.y + pad}
                    width={layer.width - pad * 2}
                    height={layer.height - pad * 2}
                    preserveAspectRatio="xMidYMid meet"
                  />
                )}
              </g>
            );
          }

          // --- DECORATIVE SHAPE LAYER ---
          if (layer.type === 'shape') {
            if (layer.shapeVariant === 'circle') {
              const cx = layer.x + layer.width / 2;
              const cy = layer.y + layer.height / 2;
              return (
                <g key={layer.id} {...commonGroupProps}>
                  <ellipse
                    cx={cx}
                    cy={cy}
                    rx={layer.width / 2}
                    ry={layer.height / 2}
                    fill={layer.backgroundColor || '#258BE8'}
                    stroke={layer.borderColor || 'none'}
                    strokeWidth={layer.borderWidth || 0}
                  />
                </g>
              );
            }
            return (
              <g key={layer.id} {...commonGroupProps}>
                <rect
                  x={layer.x}
                  y={layer.y}
                  width={layer.width}
                  height={layer.height}
                  rx={layer.shapeVariant === 'pill' ? layer.height / 2 : layer.borderRadius ?? 4}
                  ry={layer.shapeVariant === 'pill' ? layer.height / 2 : layer.borderRadius ?? 4}
                  fill={layer.backgroundColor || '#258BE8'}
                  stroke={layer.borderColor || 'none'}
                  strokeWidth={layer.borderWidth || 0}
                />
              </g>
            );
          }

          // --- CUSTOM IMAGE LAYER ---
          if (layer.type === 'image') {
            return (
              <g key={layer.id} {...commonGroupProps}>
                {layer.imageUrl ? (
                  <image
                    href={layer.imageUrl}
                    x={layer.x}
                    y={layer.y}
                    width={layer.width}
                    height={layer.height}
                    preserveAspectRatio="xMidYMid meet"
                    clipPath={`url(#clip-${uid}-${layer.id})`}
                  />
                ) : (
                  <rect
                    x={layer.x}
                    y={layer.y}
                    width={layer.width}
                    height={layer.height}
                    rx={layer.borderRadius ?? 8}
                    fill="#E2E8F0"
                    stroke="#94A3B8"
                    strokeDasharray="6 4"
                  />
                )}
              </g>
            );
          }

          // --- TEXT LAYER (WITH PLACEHOLDERS, OPTIONAL PILL BACKGROUND & AUTO-FIT) ---
          const interpolated = interpolateText(layer.text || '', data);
          const finalText = layer.textTransform === 'uppercase' ? interpolated.toUpperCase() : interpolated;
          const baseSize = layer.fontSize || 18;
          const align = layer.textAlign || 'left';
          const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
          const textX =
            align === 'center'
              ? layer.x + layer.width / 2
              : align === 'right'
              ? layer.x + layer.width - (layer.backgroundColor ? 12 : 0)
              : layer.x + (layer.backgroundColor ? 12 : 0);

          const isSingleLinePill = Boolean(layer.backgroundColor && !finalText.includes('\n'));
          const approxCharsPerLine = Math.max(14, Math.floor(layer.width / (baseSize * 0.56)));
          const isNameField = (layer.text || '').includes('{{full_name}}');
          const effectiveFontSize =
            isNameField && finalText.length > 26
              ? Math.max(22, Math.round(baseSize * (26 / finalText.length)))
              : baseSize;

          const lines = isSingleLinePill || isNameField
            ? [finalText]
            : wrapLines(finalText, approxCharsPerLine);

          return (
            <g key={layer.id} {...commonGroupProps}>
              {layer.backgroundColor && (
                <rect
                  x={layer.x}
                  y={layer.y}
                  width={layer.width}
                  height={layer.height}
                  rx={layer.borderRadius ?? 8}
                  ry={layer.borderRadius ?? 8}
                  fill={layer.backgroundColor}
                  stroke={layer.borderColor || 'none'}
                  strokeWidth={layer.borderWidth || 0}
                />
              )}
              {lines.map((line, idx) => {
                const lineY = isSingleLinePill
                  ? layer.y + layer.height / 2 + effectiveFontSize * 0.34
                  : layer.y + effectiveFontSize + idx * effectiveFontSize * (layer.lineHeight || 1.32);
                return (
                  <text
                    key={idx}
                    x={textX}
                    y={lineY}
                    textAnchor={anchor}
                    fill={layer.color || '#06143F'}
                    fontSize={effectiveFontSize}
                    fontWeight={layer.fontWeight || 700}
                    fontStyle={layer.fontStyle || 'normal'}
                    letterSpacing={layer.letterSpacing ?? 0}
                    fontFamily={layer.fontFamily || "'Inter', Arial, sans-serif"}
                    textLength={isNameField && finalText.length > 36 ? String(layer.width - 8) : undefined}
                    lengthAdjust={isNameField && finalText.length > 36 ? 'spacingAndGlyphs' : undefined}
                  >
                    {line}
                  </text>
                );
              })}
            </g>
          );
        })}

        {/* Card Outer Border */}
        {config.borderWidth > 0 && (
          <rect
            x={config.borderWidth / 2}
            y={config.borderWidth / 2}
            width={CR80_CANVAS.width - config.borderWidth}
            height={CR80_CANVAS.height - config.borderWidth}
            rx={radius}
            ry={radius}
            fill="none"
            stroke={config.borderColor || '#06143F'}
            strokeWidth={config.borderWidth}
          />
        )}

        {/* Editor-Only Safe Margin & Center Alignment Guides */}
        {interactive && showSafeGuides && (
          <g data-editor-only="true" pointerEvents="none">
            <rect
              x="35"
              y="35"
              width={CR80_CANVAS.width - 70}
              height={CR80_CANVAS.height - 70}
              rx="12"
              fill="none"
              stroke="#10B981"
              strokeWidth="1.5"
              strokeDasharray="6 6"
              opacity="0.7"
            />
            <line
              x1={CR80_CANVAS.width / 2}
              y1="0"
              x2={CR80_CANVAS.width / 2}
              y2={CR80_CANVAS.height}
              stroke="#38BDF8"
              strokeWidth="1"
              strokeDasharray="5 5"
              opacity="0.45"
            />
          </g>
        )}

        {/* Editor-Only Selection Box + Resize Handle */}
        {interactive &&
          selectedLayerId &&
          (() => {
            const sel = config.layers.find(l => l.id === selectedLayerId && l.visible);
            if (!sel) return null;
            return (
              <g data-editor-only="true">
                <rect
                  x={sel.x - 3}
                  y={sel.y - 3}
                  width={sel.width + 6}
                  height={sel.height + 6}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                  pointerEvents="none"
                />
                {!sel.locked && (
                  <rect
                    x={sel.x + sel.width - 7}
                    y={sel.y + sel.height - 7}
                    width="16"
                    height="16"
                    rx="4"
                    fill="#258BE8"
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                    style={{ cursor: 'nwse-resize' }}
                    onPointerDown={e => beginDrag(e, sel, 'resize')}
                  />
                )}
              </g>
            );
          })()}
      </g>
    </svg>
  );
};
