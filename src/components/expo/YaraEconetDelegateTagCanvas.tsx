import React, { useRef } from 'react';
import { jsPDF } from 'jspdf';
import { ASSETS } from '../../constants/assets';
import { useQrCode } from '../../utils/qrCodeHelper';
import { buildOfficialVerificationUrl } from '../../services/yaraCertificateStudioService';
import {
  ECONET_EXPO_DATES_LABEL,
  ECONET_EXPO_REGISTER_DISPLAY,
  ECONET_EXPO_VENUE
} from '../../utils/econetExpoCampaign';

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

async function renderTagSvgToCanvas(svgEl: SVGSVGElement, size = 1600): Promise<HTMLCanvasElement> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('width', String(size));
  clone.setAttribute('height', String(size));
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
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#03081C';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(image, 0, 0, size, size);
    return canvas;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function downloadDelegateTagPng(
  svgEl: SVGSVGElement,
  filename: string
): Promise<void> {
  const canvas = await renderTagSvgToCanvas(svgEl, 1620);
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
  const canvas = await renderTagSvgToCanvas(svgEl, 1620);
  const imgData = canvas.toDataURL('image/jpeg', 0.96);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [210, 210]
  });
  pdf.addImage(imgData, 'JPEG', 0, 0, 210, 210, undefined, 'FAST');
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

/**
 * December 2026 calendar grid:
 * 1 Dec 2026 is a Tuesday (index 2 in Sun..Sat).
 */
const DEC_2026_WEEKS: Array<Array<number | null>> = [
  [null, null, 1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10, 11, 12],
  [13, 14, 15, 16, 17, 18, 19],
  [20, 21, 22, 23, 24, 25, 26],
  [27, 28, 29, 30, 31, null, null]
];

export const YaraEconetDelegateTagCanvas: React.FC<Props> = ({
  data,
  svgRef,
  className = ''
}) => {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const activeRef = svgRef || internalRef;

  const verifyUrl = buildOfficialVerificationUrl(data.accreditationId);
  const qrDataUrl = useQrCode(verifyUrl, {
    width: 220,
    darkColor: '#06143F',
    lightColor: '#FFFFFF'
  });

  const displayName = (data.fullName || 'YARA Delegate Name').trim();
  const displayRole = (data.roleTitle || 'Official YARA Member & Delegate').trim();

  return (
    <svg
      ref={activeRef}
      viewBox="0 0 1080 1080"
      className={`w-full h-auto block select-none rounded-2xl shadow-2xl ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        {/* Stage Ambient Gradients */}
        <radialGradient id="stageGlowBlue" cx="50%" cy="22%" r="65%">
          <stop offset="0%" stopColor="#1245B5" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#06143F" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#020617" stopOpacity="1" />
        </radialGradient>
        <radialGradient id="stageGlowRedLeft" cx="10%" cy="32%" r="40%">
          <stop offset="0%" stopColor="#E51937" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#E51937" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="stageGlowRedRight" cx="92%" cy="68%" r="42%">
          <stop offset="0%" stopColor="#E51937" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#E51937" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="chromeTextGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor="#E2ECFF" />
          <stop offset="52%" stopColor="#B4C9EE" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>
        <linearGradient id="econetRedGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#B80D27" />
          <stop offset="50%" stopColor="#EE1E3A" />
          <stop offset="100%" stopColor="#B80D27" />
        </linearGradient>
        <linearGradient id="attendingBlueGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0B3E9E" />
          <stop offset="50%" stopColor="#1B6EF3" />
          <stop offset="100%" stopColor="#09296B" />
        </linearGradient>
        <linearGradient id="yaraGoldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#B88318" />
          <stop offset="50%" stopColor="#F5D77B" />
          <stop offset="100%" stopColor="#D9A52B" />
        </linearGradient>
        <linearGradient id="calendarCardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#111C38" />
          <stop offset="100%" stopColor="#060D21" />
        </linearGradient>
        <filter id="blueGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="8" floodColor="#258BE8" floodOpacity="0.75" />
        </filter>
        <filter id="redGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="10" floodColor="#E51937" floodOpacity="0.8" />
        </filter>
        <clipPath id="yaraBadgeLogoClip">
          <circle cx="140" cy="112" r="44" />
        </clipPath>
      </defs>

      {/* 1. STAGE BACKGROUND & NEON LIGHT BEAMS */}
      <rect x="0" y="0" width="1080" height="1080" fill="url(#stageGlowBlue)" />
      <rect x="0" y="0" width="1080" height="1080" fill="url(#stageGlowRedLeft)" />
      <rect x="0" y="0" width="1080" height="1080" fill="url(#stageGlowRedRight)" />

      {/* Subtle Arena Light Streaks */}
      <g opacity="0.16">
        <polygon points="0,120 260,300 220,340 0,210" fill="#E51937" />
        <polygon points="1080,140 810,330 845,365 1080,220" fill="#258BE8" />
        <rect x="40" y="250" width="6" height="360" rx="3" fill="#258BE8" />
        <rect x="1034" y="250" width="6" height="360" rx="3" fill="#E51937" />
      </g>

      {/* Reflective Exhibition Table Floor */}
      <rect x="0" y="885" width="1080" height="195" fill="#040A1C" opacity="0.92" />
      <line x1="0" y1="885" x2="1080" y2="885" stroke="#258BE8" strokeOpacity="0.35" strokeWidth="2" />

      {/* 2. TOP OFFICIAL YARA REPRESENTATION RIBBON + METALLIC ECONET E-NOVATE TITLE */}
      {/* Official YARA Emblem Top-Left */}
      <g>
        <circle cx="140" cy="112" r="48" fill="#06143F" stroke="url(#yaraGoldGrad)" strokeWidth="3.5" />
        <image
          href={ASSETS.LOGO}
          x="80"
          y="52"
          width="120"
          height="120"
          preserveAspectRatio="xMidYMid slice"
          clipPath="url(#yaraBadgeLogoClip)"
        />
      </g>

      {/* Top-Right YARA Member Tag Pill */}
      <g>
        <rect x="748" y="80" width="248" height="62" rx="16" fill="#06143F" stroke="url(#yaraGoldGrad)" strokeWidth="2.5" />
        <text x="872" y="106" textAnchor="middle" fill="#F5D77B" fontSize="13" fontWeight="900" letterSpacing="2" fontFamily="'Inter', Arial, sans-serif">
          OFFICIAL YARA TAG
        </text>
        <text x="872" y="128" textAnchor="middle" fill="#FFFFFF" fontSize="13.5" fontWeight="800" fontFamily="Consolas, monospace">
          {data.accreditationId}
        </text>
      </g>

      {/* Metallic ECONET E-NOVATE EXPO Header */}
      <g filter="url(#blueGlow)">
        <text
          x="472"
          y="112"
          textAnchor="middle"
          fill="url(#chromeTextGrad)"
          stroke="#0A3A9C"
          strokeWidth="3"
          paintOrder="stroke"
          fontSize="68"
          fontWeight="900"
          letterSpacing="3"
          fontFamily="'Inter', 'Arial Black', sans-serif"
        >
          ECONET
        </text>
        <text
          x="540"
          y="186"
          textAnchor="middle"
          fill="url(#chromeTextGrad)"
          stroke="#0A3A9C"
          strokeWidth="3.5"
          paintOrder="stroke"
          fontSize="74"
          fontWeight="900"
          letterSpacing="2.5"
          fontFamily="'Inter', 'Arial Black', sans-serif"
        >
          E-NOVATE EXPO
        </text>
      </g>

      {/* 3. CENTERPIECE DESK CALENDAR CARD (DECEMBER 2026 — 8 & 9 HIGHLIGHTED) */}
      <g>
        {/* Desk Stand Shadow */}
        <ellipse cx="540" cy="872" rx="430" ry="26" fill="#000000" opacity="0.55" />

        {/* Main Sleek Calendar Panel */}
        <rect
          x="130"
          y="218"
          width="820"
          height="642"
          rx="30"
          fill="url(#calendarCardGrad)"
          stroke="#2A4A8A"
          strokeWidth="3"
        />
        <rect
          x="140"
          y="228"
          width="800"
          height="622"
          rx="24"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.08"
          strokeWidth="1.5"
        />

        {/* Month Heading */}
        <text
          x="540"
          y="296"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="44"
          fontWeight="900"
          letterSpacing="3"
          fontFamily="'Inter', Arial, sans-serif"
        >
          DECEMBER <tspan fill="#F5D77B" fontWeight="400">2026</tspan>
        </text>

        {/* Weekday Headers */}
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, idx) => (
          <text
            key={day}
            x={216 + idx * 108}
            y="340"
            textAnchor="middle"
            fill="#94A3B8"
            fontSize="20"
            fontWeight="600"
            fontFamily="'Inter', Arial, sans-serif"
          >
            {day}
          </text>
        ))}

        {/* Calendar Dates Grid */}
        {DEC_2026_WEEKS.map((week, rIdx) =>
          week.map((day, cIdx) => {
            if (!day) return null;
            const cx = 216 + cIdx * 108;
            const cy = 386 + rIdx * 48;
            const isExpoDay = day === 8 || day === 9;
            return (
              <g key={`${rIdx}-${cIdx}`}>
                {isExpoDay && (
                  <rect
                    x={cx - 38}
                    y={cy - 28}
                    width="76"
                    height="40"
                    rx="12"
                    fill="url(#econetRedGrad)"
                    stroke="#60A5FA"
                    strokeWidth="2.5"
                    filter="url(#redGlow)"
                  />
                )}
                <text
                  x={cx}
                  y={cy}
                  textAnchor="middle"
                  fill={isExpoDay ? '#FFFFFF' : '#E2E8F0'}
                  fontSize={isExpoDay ? '26' : '22'}
                  fontWeight={isExpoDay ? '900' : '600'}
                  fontFamily="'Inter', Arial, sans-serif"
                >
                  {day}
                </text>
              </g>
            );
          })
        )}

        {/* 4. GLOWING "I'M ATTENDING" ATTENDEE & YARA ACCREDITATION PLATE */}
        <g filter="url(#blueGlow)">
          <rect
            x="176"
            y="608"
            width="728"
            height="218"
            rx="22"
            fill="url(#attendingBlueGrad)"
            stroke="#60A5FA"
            strokeWidth="3"
          />
        </g>

        <text
          x="540"
          y="654"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="31"
          fontWeight="900"
          letterSpacing="3.5"
          fontFamily="'Inter', Arial, sans-serif"
        >
          I&apos;M ATTENDING
        </text>

        {/* Crisp Luminous White Nameplate + QR Code */}
        <rect
          x="194"
          y="672"
          width="692"
          height="138"
          rx="16"
          fill="#FCFCFD"
        />

        {/* Left Side of Nameplate: Attendee Name + YARA Accreditation (Auto-sized so long names never overlap QR) */}
        <text
          x="218"
          y="714"
          textAnchor="start"
          fill="#06143F"
          fontSize={
            displayName.length > 34
              ? '19'
              : displayName.length > 26
              ? '23'
              : displayName.length > 20
              ? '26'
              : '30'
          }
          fontWeight="900"
          fontFamily="'Inter', Arial, sans-serif"
        >
          {displayName}
        </text>

        {/* YARA Gold Accreditation Badge */}
        <rect x="218" y="728" width="388" height="30" rx="15" fill="#06143F" stroke="#D9A52B" strokeWidth="1.8" />
        <text
          x="412"
          y="748"
          textAnchor="middle"
          fill="#F5D77B"
          fontSize="13.5"
          fontWeight="800"
          letterSpacing="0.8"
          fontFamily="'Inter', Arial, sans-serif"
        >
          REPRESENTING YOUNG AFRICANS ROBOTICS ASSOCIATION
        </text>

        <text
          x="218"
          y="778"
          textAnchor="start"
          fill="#1E3A8A"
          fontSize="14.5"
          fontWeight="700"
          fontFamily="'Inter', Arial, sans-serif"
        >
          {displayRole}
          {data.memberId ? `  •  Member ID: ${data.memberId}` : ''}
        </text>

        <text
          x="218"
          y="798"
          textAnchor="start"
          fill="#475569"
          fontSize="11.5"
          fontWeight="600"
          fontFamily="'Inter', Arial, sans-serif"
        >
          Accredited YARA Delegate • Econet E-Novate Expo 2026 Edition • Verified at www.yaria.tech
        </text>

        {/* Right Side of Nameplate: Live Scannable Verification QR */}
        <rect x="758" y="684" width="112" height="112" rx="12" fill="#FFFFFF" stroke="#D9A52B" strokeWidth="2.5" />
        {qrDataUrl && (
          <image
            href={qrDataUrl}
            x="764"
            y="690"
            width="100"
            height="100"
            preserveAspectRatio="xMidYMid meet"
          />
        )}
      </g>

      {/* 5. BOTTOM FOOTER BAR (MATCHING ECONET POSTER: DATE/VENUE + REGISTER FOR FREE) */}
      <g>
        {/* Red Location Pin Icon */}
        <g transform="translate(88, 932)" filter="url(#redGlow)">
          <path
            d="M22 0 C10 0 0 10 0 22 C0 38 22 60 22 60 C22 60 44 38 44 22 C44 10 34 0 22 0 Z"
            fill="#E51937"
          />
          <circle cx="22" cy="22" r="9" fill="#06143F" />
        </g>

        <text
          x="154"
          y="958"
          fill="#FFFFFF"
          fontSize="28"
          fontWeight="900"
          letterSpacing="1.2"
          fontFamily="'Inter', Arial, sans-serif"
        >
          {ECONET_EXPO_DATES_LABEL}
        </text>
        <text
          x="154"
          y="992"
          fill="#CBD5E1"
          fontSize="24"
          fontWeight="700"
          letterSpacing="2"
          fontFamily="'Inter', Arial, sans-serif"
        >
          {ECONET_EXPO_VENUE}
        </text>

        {/* Vertical Divider */}
        <line x1="556" y1="922" x2="556" y2="1008" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="2" />

        {/* Glowing Red REGISTER FOR FREE Pill */}
        <g filter="url(#redGlow)">
          <rect
            x="592"
            y="918"
            width="408"
            height="56"
            rx="28"
            fill="url(#econetRedGrad)"
            stroke="#FF6B81"
            strokeWidth="2"
          />
        </g>
        <text
          x="796"
          y="955"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="26"
          fontWeight="900"
          letterSpacing="1.5"
          fontFamily="'Inter', Arial, sans-serif"
        >
          REGISTER FOR FREE
        </text>
        <text
          x="796"
          y="1002"
          textAnchor="middle"
          fill="#E2E8F0"
          fontSize="22"
          fontWeight="700"
          letterSpacing="1.2"
          fontFamily="'Inter', Arial, sans-serif"
        >
          {ECONET_EXPO_REGISTER_DISPLAY}
        </text>

        {/* Subtle Bottom YARA Accreditation Footnote */}
        <text
          x="540"
          y="1054"
          textAnchor="middle"
          fill="#F5D77B"
          fontSize="14"
          fontWeight="700"
          letterSpacing="2.2"
          fontFamily="'Inter', Arial, sans-serif"
        >
          YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)  •  INNOVATE. EDUCATE. EMPOWER.  •  WWW.YARIA.TECH
        </text>
      </g>
    </svg>
  );
};
