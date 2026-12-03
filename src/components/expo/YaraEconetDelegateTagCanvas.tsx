import React, { useRef } from 'react';
import { jsPDF } from 'jspdf';
import { ASSETS } from '../../constants/assets';
import { useQrCode } from '../../utils/qrCodeHelper';
import { buildOfficialVerificationUrl } from '../../services/yaraCertificateStudioService';

export interface YaraEconetDelegateTagData {
  fullName: string;
  roleTitle: string;
  memberId?: string;
  accreditationId: string;
  chapterOrSchool?: string;
}

interface Props {
  data: YaraEconetDelegateTagData;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  className?: string;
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

async function renderTagSvgToCanvas(
  svgEl: SVGSVGElement,
  width = 2480,
  height = 1754
): Promise<HTMLCanvasElement> {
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
    ctx.fillStyle = '#FCFCFD';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function downloadDelegateTagPng(
  svgEl: SVGSVGElement,
  filename: string
): Promise<void> {
  const canvas = await renderTagSvgToCanvas(svgEl, 2480, 1754);
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadDelegateTagPdf(
  svgEl: SVGSVGElement,
  filename: string
): Promise<void> {
  const canvas = await renderTagSvgToCanvas(svgEl, 2480, 1754);
  const imgData = canvas.toDataURL('image/jpeg', 0.96);
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });
  pdf.addImage(imgData, 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

function getAutoFittedNameSize(name: string): number {
  const len = name.length;
  if (len <= 18) return 64;
  if (len <= 24) return 56;
  if (len <= 30) return 48;
  if (len <= 38) return 40;
  return 34;
}

export const YaraEconetDelegateTagCanvas: React.FC<Props> = ({
  data,
  svgRef,
  className = ''
}) => {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const activeRef = svgRef || internalRef;

  const verifyUrl = buildOfficialVerificationUrl(data.accreditationId);
  const qrDataUrl = useQrCode(verifyUrl, {
    width: 240,
    darkColor: '#06143F',
    lightColor: '#FFFFFF'
  });

  const displayName = (data.fullName || 'Your Full Name').trim();
  const displayRole = (data.roleTitle || 'Official YARA Representative').trim();
  const nameFontSize = getAutoFittedNameSize(displayName);
  const badgeText = data.memberId
    ? `${displayRole}  •  ID: ${data.memberId}`
    : displayRole;
  const badgeWidth = Math.min(760, Math.max(360, badgeText.length * 10.5 + 80));

  return (
    <svg
      ref={activeRef}
      viewBox="0 0 1400 990"
      className={`w-full h-auto block select-none rounded-xl shadow-2xl ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        {/* Corporate Metallic Gold & Navy Gradients */}
        <linearGradient id="expoCertGoldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#B88318" />
          <stop offset="35%" stopColor="#F5D77B" />
          <stop offset="65%" stopColor="#D9A52B" />
          <stop offset="100%" stopColor="#B88318" />
        </linearGradient>
        <linearGradient id="expoCertNavyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#06143F" />
          <stop offset="55%" stopColor="#073B91" />
          <stop offset="100%" stopColor="#06143F" />
        </linearGradient>
        <linearGradient id="expoRibbonBlue" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#06143F" />
          <stop offset="60%" stopColor="#0B47B0" />
          <stop offset="100%" stopColor="#258BE8" />
        </linearGradient>

        {/* Subtle Repeating YARA Microtext Security Watermark */}
        <pattern
          id="yaraExpoMicroWatermark"
          width="320"
          height="54"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-14)"
        >
          <text
            x="0"
            y="24"
            fill="#258BE8"
            fillOpacity="0.065"
            fontSize="11"
            fontWeight="700"
            letterSpacing="2.2"
            fontFamily="'Inter', Arial, sans-serif"
          >
            YARA  •  INNOVATE. EDUCATE. EMPOWER.
          </text>
          <text
            x="110"
            y="50"
            fill="#073B91"
            fillOpacity="0.05"
            fontSize="10"
            fontWeight="600"
            letterSpacing="2"
            fontFamily="'Inter', Arial, sans-serif"
          >
            YOUNG AFRICANS ROBOTICS ASSOCIATION
          </text>
        </pattern>

        {/* Circular Clips for Official Logo & Gold Seal */}
        <clipPath id="expoTagLogoClip">
          <circle cx="220" cy="158" r="64" />
        </clipPath>
        <clipPath id="expoTagSealClip">
          <circle cx="242" cy="828" r="70" />
        </clipPath>
      </defs>

      {/* 1. CLEAN OFF-WHITE CERTIFICATE BASE + SECURITY WATERMARK */}
      <rect x="0" y="0" width="1400" height="990" fill="#FCFCFD" />
      <rect x="44" y="44" width="1312" height="902" fill="url(#yaraExpoMicroWatermark)" />

      {/* Subtle Guilloché Wave Accents */}
      <g fill="none" stroke="#258BE8" strokeOpacity="0.08" strokeWidth="1.2">
        <path d="M 48,320 Q 170,220 260,360 T 420,280" />
        <path d="M 48,345 Q 185,245 275,385 T 435,305" />
        <path d="M 1352,660 Q 1230,560 1140,700 T 980,620" />
        <path d="M 1352,685 Q 1215,585 1125,725 T 965,645" />
      </g>

      {/* 2. PRESTIGIOUS NAVY & METALLIC GOLD OUTER BORDERS */}
      <rect
        x="18"
        y="18"
        width="1364"
        height="954"
        fill="none"
        stroke="#06143F"
        strokeWidth="14"
      />
      <rect
        x="34"
        y="34"
        width="1332"
        height="922"
        fill="none"
        stroke="url(#expoCertGoldGrad)"
        strokeWidth="4"
      />
      <rect
        x="46"
        y="46"
        width="1308"
        height="898"
        fill="none"
        stroke="#06143F"
        strokeOpacity="0.22"
        strokeWidth="1.2"
      />

      {/* 3. SWEEPING GOLD & NAVY CORNER RIBBONS */}
      {/* Top-Left Corner Ribbon */}
      <g>
        <path d="M 18,18 L 285,18 Q 165,78 18,225 Z" fill="url(#expoRibbonBlue)" />
        <path d="M 18,225 Q 165,78 285,18 L 312,18 Q 176,94 18,256 Z" fill="url(#expoCertGoldGrad)" />
      </g>
      {/* Bottom-Right Corner Ribbon */}
      <g>
        <path d="M 1382,972 L 1115,972 Q 1235,912 1382,765 Z" fill="url(#expoRibbonBlue)" />
        <path d="M 1382,765 Q 1235,912 1115,972 L 1088,972 Q 1224,896 1382,734 Z" fill="url(#expoCertGoldGrad)" />
      </g>

      {/* 4. OFFICIAL YARA HEADER (LOGO + ORGANISATION NAME & SLOGAN) */}
      <g>
        <circle cx="220" cy="158" r="68" fill="#06143F" stroke="url(#expoCertGoldGrad)" strokeWidth="4" />
        <image
          href={ASSETS.LOGO}
          x="150"
          y="88"
          width="140"
          height="140"
          preserveAspectRatio="xMidYMid slice"
          clipPath="url(#expoTagLogoClip)"
        />

        {/* Gold Vertical Divider */}
        <line x1="312" y1="106" x2="312" y2="210" stroke="url(#expoCertGoldGrad)" strokeWidth="3" />

        <text
          x="342"
          y="150"
          textAnchor="start"
          fill="#06143F"
          fontSize="31"
          fontWeight="900"
          letterSpacing="1.4"
          fontFamily="'Inter', Arial, sans-serif"
        >
          YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)
        </text>
        <text
          x="342"
          y="186"
          textAnchor="start"
          fill="#073B91"
          fontSize="16"
          fontWeight="800"
          letterSpacing="5.5"
          fontFamily="'Inter', Arial, sans-serif"
        >
          INNOVATE  •  EDUCATE  •  EMPOWER
        </text>
      </g>

      {/* 5. MAIN CERTIFICATE-STYLE CONTENT (CLEAN, UNCLUTTERED, NATIONWIDE YARA BRANDING) */}
      <text
        x="700"
        y="302"
        textAnchor="middle"
        fill="#06143F"
        fontSize="54"
        fontWeight="700"
        letterSpacing="3"
        fontFamily="Georgia, 'Times New Roman', serif"
      >
        YARA REPRESENTATIVE TAG
      </text>

      {/* Elegant Gold Divider Accent */}
      <g>
        <line x1="420" y1="326" x2="678" y2="326" stroke="url(#expoCertGoldGrad)" strokeWidth="2" />
        <polygon points="700,318 708,326 700,334 692,326" fill="#D9A52B" />
        <line x1="722" y1="326" x2="980" y2="326" stroke="url(#expoCertGoldGrad)" strokeWidth="2" />
      </g>

      {/* Gold Ribbon Banner: PROUDLY REPRESENTING YARA */}
      <g>
        <polygon
          points="480,354 920,354 904,376 920,398 480,398 496,376"
          fill="url(#expoCertGoldGrad)"
        />
        <text
          x="700"
          y="382"
          textAnchor="middle"
          fill="#06143F"
          fontSize="16"
          fontWeight="900"
          letterSpacing="3.8"
          fontFamily="'Inter', Arial, sans-serif"
        >
          PROUDLY REPRESENTING YARA
        </text>
      </g>

      {/* Recipient Name (Prominent, Auto-Fitted, Never Overlaps) */}
      <text
        x="700"
        y="482"
        textAnchor="middle"
        fill="#06143F"
        fontSize={nameFontSize}
        fontWeight="700"
        fontStyle="italic"
        fontFamily="Georgia, 'Times New Roman', serif"
        textLength={displayName.length > 42 ? '1140' : undefined}
        lengthAdjust={displayName.length > 42 ? 'spacingAndGlyphs' : undefined}
      >
        {displayName}
      </text>
      <line
        x1="360"
        y1="504"
        x2="1040"
        y2="504"
        stroke="url(#expoCertGoldGrad)"
        strokeWidth="2"
        strokeOpacity="0.7"
      />

      {/* Clean Attendance & Representation Statement (No Dates or Extra Clutter) */}
      <text
        x="700"
        y="550"
        textAnchor="middle"
        fill="#475569"
        fontSize="22"
        fontStyle="italic"
        fontFamily="Georgia, 'Times New Roman', serif"
      >
        Attended the
      </text>

      <text
        x="700"
        y="598"
        textAnchor="middle"
        fill="#073B91"
        fontSize="38"
        fontWeight="900"
        letterSpacing="2.2"
        fontFamily="'Inter', Arial, sans-serif"
      >
        ECONET E-NOVATE EXPO 2026
      </text>

      <text
        x="700"
        y="638"
        textAnchor="middle"
        fill="#06143F"
        fontSize="22"
        fontWeight="600"
        fontFamily="'Inter', Arial, sans-serif"
      >
        representing the Young Africans Robotics Association (YARA)
      </text>

      {/* Sleek YARA Role Pill */}
      <g>
        <rect
          x={700 - badgeWidth / 2}
          y="666"
          width={badgeWidth}
          height="46"
          rx="23"
          fill="url(#expoCertNavyGrad)"
          stroke="url(#expoCertGoldGrad)"
          strokeWidth="2.5"
        />
        <text
          x="700"
          y="695"
          textAnchor="middle"
          fill="#F5D77B"
          fontSize="17"
          fontWeight="800"
          letterSpacing="1"
          fontFamily="'Inter', Arial, sans-serif"
        >
          {badgeText}
        </text>
      </g>

      {/* 6. BALANCED FOOTER: OFFICIAL SEAL (LEFT) • TAG ID & YARA WEBSITE (CENTER) • QR VERIFICATION (RIGHT) */}
      <line x1="120" y1="736" x2="1280" y2="736" stroke="#CBD5E1" strokeWidth="1" />

      {/* Left: Official YARA Gold Seal */}
      <g>
        <circle cx="242" cy="828" r="73" fill="#FCFCFD" stroke="url(#expoCertGoldGrad)" strokeWidth="3.5" />
        <image
          href={ASSETS.OFFICIAL_GOLD_SEAL}
          x="167"
          y="753"
          width="150"
          height="150"
          preserveAspectRatio="xMidYMid slice"
          clipPath="url(#expoTagSealClip)"
        />
        <text
          x="242"
          y="922"
          textAnchor="middle"
          fill="#06143F"
          fontSize="11.5"
          fontWeight="800"
          letterSpacing="2"
          fontFamily="'Inter', Arial, sans-serif"
        >
          OFFICIAL YARA ACCREDITATION
        </text>
      </g>

      {/* Center: Credential Tag ID & Nationwide YARA Brand Callout */}
      <g>
        <text
          x="700"
          y="776"
          textAnchor="middle"
          fill="#64748B"
          fontSize="12"
          fontWeight="800"
          letterSpacing="2.4"
          fontFamily="'Inter', Arial, sans-serif"
        >
          REPRESENTATIVE TAG ID
        </text>
        <rect
          x="525"
          y="790"
          width="350"
          height="42"
          rx="21"
          fill="#FFFFFF"
          stroke="url(#expoCertGoldGrad)"
          strokeWidth="2.2"
        />
        <text
          x="700"
          y="817"
          textAnchor="middle"
          fill="#06143F"
          fontSize="18"
          fontWeight="900"
          fontFamily="Consolas, 'Courier New', monospace"
        >
          {data.accreditationId}
        </text>

        <text
          x="700"
          y="866"
          textAnchor="middle"
          fill="#475569"
          fontSize="14.5"
          fontWeight="600"
          fontFamily="'Inter', Arial, sans-serif"
        >
          Join Africa&apos;s Youth Robotics &amp; AI Movement
        </text>
        <text
          x="700"
          y="898"
          textAnchor="middle"
          fill="#073B91"
          fontSize="24"
          fontWeight="900"
          letterSpacing="1.6"
          fontFamily="'Inter', Arial, sans-serif"
        >
          www.yaria.tech
        </text>
      </g>

      {/* Right: Scannable Verification QR Code */}
      <g>
        <rect
          x="1096"
          y="756"
          width="124"
          height="124"
          rx="14"
          fill="#FFFFFF"
          stroke="url(#expoCertGoldGrad)"
          strokeWidth="2.5"
        />
        {qrDataUrl && (
          <image
            href={qrDataUrl}
            x="1104"
            y="764"
            width="108"
            height="108"
            preserveAspectRatio="xMidYMid meet"
          />
        )}
        <text
          x="1158"
          y="902"
          textAnchor="middle"
          fill="#06143F"
          fontSize="12"
          fontWeight="900"
          letterSpacing="1.8"
          fontFamily="'Inter', Arial, sans-serif"
        >
          SCAN TO VERIFY
        </text>
        <text
          x="1158"
          y="920"
          textAnchor="middle"
          fill="#073B91"
          fontSize="12"
          fontWeight="700"
          fontFamily="'Inter', Arial, sans-serif"
        >
          www.yaria.tech
        </text>
      </g>
    </svg>
  );
};
