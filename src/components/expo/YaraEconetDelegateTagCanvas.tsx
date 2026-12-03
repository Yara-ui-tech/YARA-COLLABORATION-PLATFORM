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

export type EconetCredentialMode = 'attending-tag' | 'certificate';

interface Props {
  data: YaraEconetDelegateTagData;
  mode?: EconetCredentialMode;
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

async function renderSvgToCanvas(
  svgEl: SVGSVGElement,
  width: number,
  height: number,
  bgColor: string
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
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function downloadDelegateTagPng(
  svgEl: SVGSVGElement,
  filename: string,
  mode: EconetCredentialMode = 'attending-tag'
): Promise<void> {
  const isTag = mode === 'attending-tag';
  const canvas = await renderSvgToCanvas(
    svgEl,
    isTag ? 1800 : 2480,
    isTag ? 1200 : 1754,
    isTag ? '#06143F' : '#FCFCFD'
  );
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
  filename: string,
  mode: EconetCredentialMode = 'attending-tag'
): Promise<void> {
  const isTag = mode === 'attending-tag';
  const canvas = await renderSvgToCanvas(
    svgEl,
    isTag ? 1800 : 2480,
    isTag ? 1200 : 1754,
    isTag ? '#06143F' : '#FCFCFD'
  );
  const imgData = canvas.toDataURL('image/jpeg', 0.96);
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: isTag ? [240, 160] : 'a4'
  });
  pdf.addImage(imgData, 'JPEG', 0, 0, isTag ? 240 : 297, isTag ? 160 : 210, undefined, 'FAST');
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

function getAutoFittedNameSize(name: string, maxBase = 64): number {
  const len = name.length;
  if (len <= 18) return maxBase;
  if (len <= 24) return Math.round(maxBase * 0.86);
  if (len <= 30) return Math.round(maxBase * 0.74);
  if (len <= 38) return Math.round(maxBase * 0.62);
  return Math.round(maxBase * 0.52);
}

export const YaraEconetDelegateTagCanvas: React.FC<Props> = ({
  data,
  mode = 'attending-tag',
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
  const displayRole = (data.roleTitle || 'Official YARA Member').trim();
  const badgeText = data.memberId
    ? `${displayRole}  •  Member ID: ${data.memberId}`
    : displayRole;

  // =========================================================================
  // MODE 1 (PRE-8 DEC): "I AM ATTENDING ON BEHALF OF YARA" SHAREABLE TAG
  // =========================================================================
  if (mode === 'attending-tag') {
    const tagNameSize = getAutoFittedNameSize(displayName, 54);
    const pillWidth = Math.min(720, Math.max(360, badgeText.length * 9.5 + 72));

    return (
      <svg
        ref={activeRef}
        viewBox="0 0 1200 800"
        className={`w-full h-auto block select-none rounded-2xl shadow-2xl ${className}`}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="attBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#040D2C" />
            <stop offset="50%" stopColor="#073B91" />
            <stop offset="100%" stopColor="#06143F" />
          </linearGradient>
          <linearGradient id="attGoldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#B88318" />
            <stop offset="45%" stopColor="#F5D77B" />
            <stop offset="100%" stopColor="#D9A52B" />
          </linearGradient>
          <radialGradient id="attGlowTop" cx="50%" cy="10%" r="60%">
            <stop offset="0%" stopColor="#258BE8" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#06143F" stopOpacity="0" />
          </radialGradient>
          <pattern
            id="attMicroBg"
            width="280"
            height="48"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-12)"
          >
            <text
              x="0"
              y="22"
              fill="#FFFFFF"
              fillOpacity="0.045"
              fontSize="11"
              fontWeight="700"
              letterSpacing="2.4"
              fontFamily="'Inter', Arial, sans-serif"
            >
              YARA  •  INNOVATE. EDUCATE. EMPOWER.
            </text>
          </pattern>
          <clipPath id="attLogoClip">
            <circle cx="136" cy="112" r="52" />
          </clipPath>
          <clipPath id="attSealClip">
            <circle cx="150" cy="676" r="54" />
          </clipPath>
        </defs>

        {/* Background */}
        <rect x="0" y="0" width="1200" height="800" fill="url(#attBgGrad)" />
        <rect x="0" y="0" width="1200" height="800" fill="url(#attGlowTop)" />
        <rect x="26" y="26" width="1148" height="748" fill="url(#attMicroBg)" />

        {/* Gold Corporate Outer Frame */}
        <rect
          x="18"
          y="18"
          width="1164"
          height="764"
          rx="26"
          fill="none"
          stroke="url(#attGoldGrad)"
          strokeWidth="4"
        />
        <rect
          x="30"
          y="30"
          width="1140"
          height="740"
          rx="20"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.18"
          strokeWidth="1.5"
        />

        {/* Top Header Bar: YARA Logo + Organization Name */}
        <circle cx="136" cy="112" r="56" fill="#06143F" stroke="url(#attGoldGrad)" strokeWidth="3.5" />
        <image
          href={ASSETS.LOGO}
          x="80"
          y="56"
          width="112"
          height="112"
          preserveAspectRatio="xMidYMid slice"
          clipPath="url(#attLogoClip)"
        />

        <line x1="212" y1="68" x2="212" y2="156" stroke="url(#attGoldGrad)" strokeWidth="2.5" />

        <text
          x="236"
          y="102"
          textAnchor="start"
          fill="#FFFFFF"
          fontSize="27"
          fontWeight="900"
          letterSpacing="1.2"
          fontFamily="'Inter', Arial, sans-serif"
        >
          YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)
        </text>
        <text
          x="236"
          y="134"
          textAnchor="start"
          fill="#F5D77B"
          fontSize="14.5"
          fontWeight="800"
          letterSpacing="4.5"
          fontFamily="'Inter', Arial, sans-serif"
        >
          INNOVATE  •  EDUCATE  •  EMPOWER
        </text>

        {/* Center Crisp White Attendee Card */}
        <rect
          x="74"
          y="194"
          width="1052"
          height="388"
          rx="26"
          fill="#FCFCFD"
          stroke="url(#attGoldGrad)"
          strokeWidth="3.5"
        />

        {/* Gold Top Ribbon inside Card */}
        <rect x="260" y="220" width="680" height="44" rx="22" fill="url(#attGoldGrad)" />
        <text
          x="600"
          y="248"
          textAnchor="middle"
          fill="#06143F"
          fontSize="18"
          fontWeight="900"
          letterSpacing="3"
          fontFamily="'Inter', Arial, sans-serif"
        >
          I AM ATTENDING ON BEHALF OF YARA
        </text>

        {/* Attendee Full Name (Prominent & Auto-Fitted) */}
        <text
          x="600"
          y="346"
          textAnchor="middle"
          fill="#06143F"
          fontSize={tagNameSize}
          fontWeight="900"
          fontFamily="Georgia, 'Times New Roman', serif"
          textLength={displayName.length > 38 ? '940' : undefined}
          lengthAdjust={displayName.length > 38 ? 'spacingAndGlyphs' : undefined}
        >
          {displayName}
        </text>
        <line x1="290" y1="368" x2="910" y2="368" stroke="url(#attGoldGrad)" strokeWidth="2.5" />

        {/* Event Representation Statement */}
        <text
          x="600"
          y="418"
          textAnchor="middle"
          fill="#073B91"
          fontSize="32"
          fontWeight="900"
          letterSpacing="1.8"
          fontFamily="'Inter', Arial, sans-serif"
        >
          ECONET E-NOVATE EXPO 2026
        </text>

        <text
          x="600"
          y="456"
          textAnchor="middle"
          fill="#334155"
          fontSize="20"
          fontWeight="600"
          fontFamily="'Inter', Arial, sans-serif"
        >
          Proudly representing the Young Africans Robotics Association (YARA)
        </text>

        {/* Member Role + Member ID Pill */}
        <rect
          x={600 - pillWidth / 2}
          y="486"
          width={pillWidth}
          height="46"
          rx="23"
          fill="#06143F"
          stroke="url(#attGoldGrad)"
          strokeWidth="2.2"
        />
        <text
          x="600"
          y="515"
          textAnchor="middle"
          fill="#F5D77B"
          fontSize="16"
          fontWeight="800"
          letterSpacing="0.8"
          fontFamily="'Inter', Arial, sans-serif"
        >
          {badgeText}
        </text>

        {/* Footer: Official Seal + Website Marketing Callout + Scannable QR */}
        <circle cx="150" cy="676" r="57" fill="#FFFFFF" stroke="url(#attGoldGrad)" strokeWidth="3" />
        <image
          href={ASSETS.OFFICIAL_GOLD_SEAL}
          x="92"
          y="618"
          width="116"
          height="116"
          preserveAspectRatio="xMidYMid slice"
          clipPath="url(#attSealClip)"
        />

        <text
          x="600"
          y="646"
          textAnchor="middle"
          fill="#93C5FD"
          fontSize="14"
          fontWeight="800"
          letterSpacing="2.4"
          fontFamily="'Inter', Arial, sans-serif"
        >
          JOIN AFRICA&apos;S YOUTH ROBOTICS &amp; AI MOVEMENT
        </text>
        <text
          x="600"
          y="686"
          textAnchor="middle"
          fill="#F5D77B"
          fontSize="32"
          fontWeight="900"
          letterSpacing="1.8"
          fontFamily="'Inter', Arial, sans-serif"
        >
          www.yaria.tech
        </text>
        <text
          x="600"
          y="718"
          textAnchor="middle"
          fill="#CBD5E1"
          fontSize="13.5"
          fontWeight="600"
          fontFamily="Consolas, monospace"
        >
          TAG REF: {data.accreditationId}
        </text>

        {/* Scannable QR Bottom-Right */}
        <rect
          x="1008"
          y="612"
          width="116"
          height="116"
          rx="14"
          fill="#FFFFFF"
          stroke="url(#attGoldGrad)"
          strokeWidth="2.5"
        />
        {qrDataUrl && (
          <image
            href={qrDataUrl}
            x="1016"
            y="620"
            width="100"
            height="100"
            preserveAspectRatio="xMidYMid meet"
          />
        )}
        <text
          x="1066"
          y="748"
          textAnchor="middle"
          fill="#F5D77B"
          fontSize="11"
          fontWeight="900"
          letterSpacing="1.8"
          fontFamily="'Inter', Arial, sans-serif"
        >
          SCAN TO VERIFY
        </text>
      </svg>
    );
  }

  // =========================================================================
  // MODE 2 (FROM 8 DEC 2026): OFFICIAL CERTIFICATE OF REPRESENTATION (A4)
  // =========================================================================
  const nameFontSize = getAutoFittedNameSize(displayName, 64);
  const certBadgeWidth = Math.min(760, Math.max(360, badgeText.length * 10.5 + 80));

  return (
    <svg
      ref={activeRef}
      viewBox="0 0 1400 990"
      className={`w-full h-auto block select-none rounded-xl shadow-2xl ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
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

        <clipPath id="expoTagLogoClip">
          <circle cx="220" cy="158" r="64" />
        </clipPath>
        <clipPath id="expoTagSealClip">
          <circle cx="242" cy="828" r="70" />
        </clipPath>
      </defs>

      <rect x="0" y="0" width="1400" height="990" fill="#FCFCFD" />
      <rect x="44" y="44" width="1312" height="902" fill="url(#yaraExpoMicroWatermark)" />

      <g fill="none" stroke="#258BE8" strokeOpacity="0.08" strokeWidth="1.2">
        <path d="M 48,320 Q 170,220 260,360 T 420,280" />
        <path d="M 48,345 Q 185,245 275,385 T 435,305" />
        <path d="M 1352,660 Q 1230,560 1140,700 T 980,620" />
        <path d="M 1352,685 Q 1215,585 1125,725 T 965,645" />
      </g>

      <rect x="18" y="18" width="1364" height="954" fill="none" stroke="#06143F" strokeWidth="14" />
      <rect x="34" y="34" width="1332" height="922" fill="none" stroke="url(#expoCertGoldGrad)" strokeWidth="4" />
      <rect x="46" y="46" width="1308" height="898" fill="none" stroke="#06143F" strokeOpacity="0.22" strokeWidth="1.2" />

      <g>
        <path d="M 18,18 L 285,18 Q 165,78 18,225 Z" fill="url(#expoRibbonBlue)" />
        <path d="M 18,225 Q 165,78 285,18 L 312,18 Q 176,94 18,256 Z" fill="url(#expoCertGoldGrad)" />
      </g>
      <g>
        <path d="M 1382,972 L 1115,972 Q 1235,912 1382,765 Z" fill="url(#expoRibbonBlue)" />
        <path d="M 1382,765 Q 1235,912 1115,972 L 1088,972 Q 1224,896 1382,734 Z" fill="url(#expoCertGoldGrad)" />
      </g>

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

      <text
        x="700"
        y="300"
        textAnchor="middle"
        fill="#06143F"
        fontSize="50"
        fontWeight="700"
        letterSpacing="2.8"
        fontFamily="Georgia, 'Times New Roman', serif"
      >
        CERTIFICATE OF REPRESENTATION
      </text>

      <g>
        <line x1="400" y1="324" x2="678" y2="324" stroke="url(#expoCertGoldGrad)" strokeWidth="2" />
        <polygon points="700,316 708,324 700,332 692,324" fill="#D9A52B" />
        <line x1="722" y1="324" x2="1000" y2="324" stroke="url(#expoCertGoldGrad)" strokeWidth="2" />
      </g>

      <g>
        <polygon
          points="515,352 885,352 870,374 885,396 515,396 530,374"
          fill="url(#expoCertGoldGrad)"
        />
        <text
          x="700"
          y="380"
          textAnchor="middle"
          fill="#06143F"
          fontSize="16"
          fontWeight="900"
          letterSpacing="4.2"
          fontFamily="'Inter', Arial, sans-serif"
        >
          THIS CERTIFIES THAT
        </text>
      </g>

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

      <text
        x="700"
        y="550"
        textAnchor="middle"
        fill="#475569"
        fontSize="22"
        fontStyle="italic"
        fontFamily="Georgia, 'Times New Roman', serif"
      >
        attended the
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

      <g>
        <rect
          x={700 - certBadgeWidth / 2}
          y="666"
          width={certBadgeWidth}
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

      <line x1="120" y1="736" x2="1280" y2="736" stroke="#CBD5E1" strokeWidth="1" />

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
          OFFICIAL YARA SEAL
        </text>
      </g>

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
          CREDENTIAL ID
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
