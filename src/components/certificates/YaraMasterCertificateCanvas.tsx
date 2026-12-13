import React, { useMemo, useRef } from 'react';
import { Award, Landmark, Lock, QrCode, RefreshCw, Upload, X, Check, RotateCcw } from 'lucide-react';
import { ASSETS } from '../../constants/assets';
import { useQrCode } from '../../utils/qrCodeHelper';

export interface MasterCertificateData {
  // System-generated fields (never manually forged)
  certificateNumber?: string;
  verificationUrl?: string;
  categoryPrefix?: string;

  // Fully editable branding & header
  organizationName?: string;
  mottoText?: string;
  logoUrl?: string;
  sealUrl?: string;

  // Fully editable titles
  certificateTitle?: string;
  certificateSubtitle?: string;
  certifyThatLabel?: string;
  connectorLabel?: string;
  programmeBannerTitle?: string;
  programmeBannerSubtitle?: string;
  recognitionParagraph?: string;
  datePrefixLabel?: string;
  isAiEducatorsOrder?: boolean;

  // Fully editable recipient & institution block
  awardedToLabel?: string;
  recipientName: string;
  representingLabel?: string;
  institutionName?: string;
  regionText?: string;

  // Fully editable distinction / honors pill
  distinctionBadge?: string;

  // Fully editable signatory block
  signerName?: string;
  signerTitle?: string;
  signerOrg?: string;
  signatureUrl?: string;

  // Fully editable issue date & verification display labels
  issueDate?: string;
  verifyHeading?: string;
  verifySubtext?: string;
  verifyDisplayUrl?: string;

  // Optional partner co-branding
  hasPartner?: boolean;
  partnerName?: string;
  partnerLogoUrl?: string;
}

/**
 * Generates a standardized system Credential ID (e.g. YARA-AI-EDU-2026-B744).
 */
export function generateSystemCertificateNumber(categoryPrefix = 'CERT'): string {
  const year = new Date().getFullYear();
  const cleanPrefix = (categoryPrefix || 'CERT')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 10);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `YARA-${cleanPrefix}-${year}-${suffix}`;
}

/**
 * Builds the official verification URL on www.yaria.tech encoded inside the certificate QR code.
 */
export function buildSystemVerificationUrl(certificateNumber: string): string {
  return `https://www.yaria.tech/verify/${encodeURIComponent(certificateNumber)}`;
}

interface MasterCanvasProps {
  data: MasterCertificateData;
  className?: string;
  innerRef?: React.RefObject<HTMLDivElement | null>;
  id?: string;
}

export const YaraMasterCertificateCanvas: React.FC<MasterCanvasProps> = ({
  data,
  className = '',
  innerRef,
  id = 'yara-master-certificate-canvas'
}) => {
  const systemFallbackNumber = useMemo(
    () => generateSystemCertificateNumber(data.categoryPrefix || 'CERT'),
    [data.categoryPrefix]
  );

  const resolvedCertNumber = (data.certificateNumber || '').trim() || systemFallbackNumber;
  const resolvedVerificationUrl =
    (data.verificationUrl || '').trim() || buildSystemVerificationUrl(resolvedCertNumber);

  const qrCodeDataUrl = useQrCode(resolvedVerificationUrl, {
    width: 180,
    darkColor: '#071d49',
    lightColor: '#ffffff'
  });

  const organizationName =
    data.organizationName?.trim() || 'YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)';
  const mottoText = data.mottoText?.trim() || 'INNOVATE  •  EDUCATE  •  EMPOWER';
  const logoUrl = data.logoUrl || ASSETS.LOGO;
  const sealUrl = data.sealUrl || ASSETS.OFFICIAL_GOLD_SEAL;
  const certificateTitle = data.certificateTitle?.trim() || 'CERTIFICATE OF COMPLETION';
  const certificateSubtitle =
    data.certificateSubtitle?.trim() || 'ROBOTICS & AI ENGINEERING ACCREDITATION';
  const awardedToLabel = data.awardedToLabel?.trim() || 'AWARDED TO';
  const recipientName = data.recipientName?.trim() || 'Recipient Full Name';
  const representingLabel = data.representingLabel?.trim() || 'Representing:';
  const institutionName = data.institutionName?.trim() || '';
  const regionText = data.regionText?.trim() || '';
  const distinctionBadge =
    data.distinctionBadge?.trim() || 'Distinction in Robotics & STEM Innovation';
  const signerName = data.signerName?.trim() || 'Mr. S.O. Manongwa';
  const signerTitle = data.signerTitle?.trim() || 'Founder & Lead Instructor';
  const signerOrg =
    data.signerOrg?.trim() || 'Young Africans Robotics Association (YARA)';
  const signatureUrl = data.signatureUrl || ASSETS.SIGNATURE_MANONGWA;
  const issueDate =
    data.issueDate?.trim() ||
    new Date().toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  const verifyHeading = data.verifyHeading?.trim() || 'VERIFY';
  const verifySubtext = data.verifySubtext?.trim() || 'Scan the QR Code or visit:';
  const verifyDisplayUrl = data.verifyDisplayUrl?.trim() || 'www.yaria.tech';

  // Split motto items cleanly if bullet/dot separated so we can render gold dots
  const mottoParts = mottoText
    .split(/[•|·]/)
    .map(p => p.trim())
    .filter(Boolean);

  return (
    <div
      ref={innerRef}
      id={id}
      className={`relative w-full aspect-[1.414/1] bg-[#fbfcfe] overflow-hidden select-none text-[#071d49] shadow-2xl mx-auto ${className}`}
      style={{
        maxWidth: '980px',
        minHeight: '520px',
        boxSizing: 'border-box',
        fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif"
      }}
    >
      {/* 1. SUBTLE GUILLOCHE WAVE & MICRO-SECURITY BACKGROUND */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        viewBox="0 0 1122 793"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="yaraMicroPattern" width="240" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
            <text
              x="0"
              y="16"
              fill="#258BE8"
              fillOpacity="0.07"
              fontSize="7.5"
              fontWeight="700"
              letterSpacing="1.3"
              fontFamily="sans-serif"
            >
              YARA • INNOVATE. EDUCATE. EMPOWER. •
            </text>
            <text
              x="92"
              y="33"
              fill="#258BE8"
              fillOpacity="0.065"
              fontSize="7.5"
              fontWeight="700"
              letterSpacing="1.3"
              fontFamily="sans-serif"
            >
              YARA • INNOVATE. EDUCATE. EMPOWER. •
            </text>
          </pattern>
        </defs>

        {/* Microtext Layer */}
        <rect width="1122" height="793" fill="url(#yaraMicroPattern)" />

        {/* Flowing Guilloche Security Wave Curves */}
        <g stroke="#1b4f9c" strokeOpacity="0.09" fill="none" strokeWidth="1.1">
          {Array.from({ length: 12 }).map((_, i) => (
            <path
              key={`wave-top-${i}`}
              d={`M -40 ${160 + i * 11} C 260 ${60 + i * 9}, 540 ${280 - i * 8}, 1160 ${70 + i * 10}`}
            />
          ))}
          {Array.from({ length: 12 }).map((_, i) => (
            <path
              key={`wave-bot-${i}`}
              d={`M -40 ${640 + i * 9} C 320 ${740 - i * 10}, 700 ${520 + i * 9}, 1160 ${670 - i * 8}`}
            />
          ))}
          {Array.from({ length: 10 }).map((_, i) => (
            <path
              key={`wave-right-${i}`}
              d={`M ${900 + i * 14} 140 C ${1040 + i * 6} 310, ${820 + i * 12} 490, ${1080 + i * 8} 640`}
            />
          ))}
        </g>
      </svg>

      {/* 2. DOUBLE NAVY & METALLIC GOLD BORDER FRAME */}
      <div
        className="absolute inset-2.5 sm:inset-3.5 pointer-events-none"
        style={{
          border: '3px solid #0b2d6b',
          boxShadow: 'inset 0 0 0 2px #ffffff, inset 0 0 0 4.5px #d4a63a'
        }}
      />

      {/* 3. TOP-LEFT & BOTTOM-RIGHT METALLIC ROYAL-BLUE & GOLD FLOWING RIBBONS */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none z-10"
        viewBox="0 0 1122 793"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="yaraBlueRibbonTL" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#021336" />
            <stop offset="45%" stopColor="#0e4db5" />
            <stop offset="78%" stopColor="#072b73" />
            <stop offset="100%" stopColor="#03163d" />
          </linearGradient>
          <linearGradient id="yaraGoldRibbonTL" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#9c6c10" />
            <stop offset="35%" stopColor="#f5db7d" />
            <stop offset="65%" stopColor="#d49e24" />
            <stop offset="100%" stopColor="#fceaa3" />
          </linearGradient>
          <linearGradient id="yaraBlueRibbonBR" x1="100%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#021336" />
            <stop offset="48%" stopColor="#0d46a8" />
            <stop offset="100%" stopColor="#041942" />
          </linearGradient>
          <linearGradient id="yaraGoldRibbonBR" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f8e391" />
            <stop offset="45%" stopColor="#d59e24" />
            <stop offset="80%" stopColor="#fae596" />
            <stop offset="100%" stopColor="#94650c" />
          </linearGradient>
        </defs>

        {/* Top-Left Corner Sweep */}
        <path d="M 0 0 L 245 0 C 145 38, 52 130, 0 245 Z" fill="url(#yaraBlueRibbonTL)" />
        <path
          d="M 0 185 C 48 92, 138 24, 240 0 L 210 0 C 115 26, 36 86, 0 156 Z"
          fill="url(#yaraGoldRibbonTL)"
        />
        <path
          d="M 0 248 C 44 134, 136 46, 260 0 L 244 0 C 122 44, 34 128, 0 226 Z"
          fill="url(#yaraGoldRibbonTL)"
          opacity="0.95"
        />
        <path
          d="M 0 226 C 36 126, 122 44, 244 0 L 214 0 C 102 42, 26 112, 0 194 Z"
          fill="url(#yaraBlueRibbonTL)"
          opacity="0.92"
        />

        {/* Bottom-Right Corner Sweep */}
        <path
          d="M 1122 793 L 850 793 C 962 762, 1068 688, 1122 575 Z"
          fill="url(#yaraBlueRibbonBR)"
        />
        <path
          d="M 1122 612 C 1062 706, 962 768, 845 793 L 888 793 C 992 766, 1076 706, 1122 642 Z"
          fill="url(#yaraGoldRibbonBR)"
        />
        <path
          d="M 1122 678 C 1076 734, 1004 774, 922 793 L 964 793 C 1032 772, 1086 738, 1122 702 Z"
          fill="url(#yaraGoldRibbonBR)"
          opacity="0.9"
        />
      </svg>

      {/* 4. MAIN CERTIFICATE CONTENT STACK */}
      <div className="relative z-20 h-full w-full px-8 sm:px-14 md:px-16 py-6 sm:py-8 md:py-9 flex flex-col justify-between">
        {/* ================= HEADER: LOGO + ORG NAME + MOTTO ================= */}
        <div className="flex items-center justify-center gap-4 sm:gap-5 pt-1">
          {/* Circular Official Logo */}
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#06143F] border-2 border-[#D9A52B] shadow-lg flex items-center justify-center overflow-hidden shrink-0">
            <img
              src={logoUrl}
              alt="YARA Logo"
              className="w-full h-full object-cover scale-[1.28] rounded-full"
              referrerPolicy="no-referrer"
            />
          </div>

          {/* Vertical Gold Hairline Divider */}
          <div
            className="w-[1.5px] h-12 sm:h-14 shrink-0"
            style={{
              background: 'linear-gradient(180deg, rgba(212,166,58,0.2), #d4a63a, rgba(212,166,58,0.2))'
            }}
          />

          {/* Organization Title & Motto */}
          <div className="text-center">
            <div className="text-xs sm:text-base md:text-lg font-black tracking-[0.06em] text-[#071d49] uppercase leading-tight">
              {organizationName}
            </div>
            <div className="flex items-center justify-center gap-2 sm:gap-3 mt-1.5">
              <span className="h-[1.5px] w-7 sm:w-12 bg-gradient-to-r from-transparent to-[#d4a63a]" />
              <div className="flex items-center gap-1.5 sm:gap-2.5 text-[9px] sm:text-[11px] font-bold tracking-[0.2em] text-[#1a3365] uppercase">
                {mottoParts.length > 1 ? (
                  mottoParts.map((part, idx) => (
                    <React.Fragment key={idx}>
                      <span>{part}</span>
                      {idx < mottoParts.length - 1 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#d4a63a] inline-block" />
                      )}
                    </React.Fragment>
                  ))
                ) : (
                  <span>{mottoText}</span>
                )}
              </div>
              <span className="h-[1.5px] w-7 sm:w-12 bg-gradient-to-l from-transparent to-[#d4a63a]" />
            </div>
          </div>

          {/* Optional Partner Logo */}
          {data.hasPartner && (data.partnerLogoUrl || data.partnerName) && (
            <div className="flex items-center gap-2 border-l border-[#d4a63a]/60 pl-3 ml-1 shrink-0">
              {data.partnerLogoUrl ? (
                <img
                  src={data.partnerLogoUrl}
                  alt={data.partnerName || 'Partner'}
                  className="h-10 sm:h-12 w-auto max-w-[90px] object-contain"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="text-[10px] font-bold text-[#071d49] max-w-[90px] leading-tight text-left">
                  {data.partnerName}
                </span>
              )}
            </div>
          )}
        </div>

        {/* ================= MAIN TITLE & CENTER SECTION ================= */}
        {data.isAiEducatorsOrder ? (
          <div className="text-center my-auto flex flex-col items-center space-y-1.5 sm:space-y-2 py-1">
            <h1
              className="text-2xl sm:text-4xl md:text-[42px] font-bold text-[#071d49] uppercase tracking-[0.06em] leading-none"
              style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
            >
              {data.certificateTitle?.trim() || 'CERTIFICATE'}
            </h1>

            {/* Gold Ribbon: OF COMPLETION */}
            <div className="flex items-center justify-center gap-3 w-full">
              <span className="h-[1.5px] w-10 sm:w-20 bg-gradient-to-r from-transparent to-[#d4a63a]" />
              <div
                className="relative px-8 sm:px-10 py-1 sm:py-1.5 text-[10px] sm:text-xs font-extrabold tracking-[0.2em] text-[#071d49] uppercase shadow-sm"
                style={{
                  background: 'linear-gradient(90deg, #d7a127 0%, #f7df85 50%, #d49d23 100%)',
                  clipPath: 'polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%)'
                }}
              >
                {awardedToLabel}
              </div>
              <span className="h-[1.5px] w-10 sm:w-20 bg-gradient-to-l from-transparent to-[#d4a63a]" />
            </div>

            {/* THIS IS TO CERTIFY THAT */}
            <p className="text-[10px] sm:text-xs font-bold tracking-[0.22em] text-[#071d49] uppercase pt-0.5">
              {data.certifyThatLabel || 'THIS IS TO CERTIFY THAT'}
            </p>

            {/* Soft pale-blue highlighted band with italicized serif bold navy Recipient Name */}
            <div className="w-[84%] max-w-[720px] bg-[#EBF2FC] py-1.5 sm:py-2 px-4 rounded-md">
              <h2
                className={`${
                  recipientName.length > 34
                    ? 'text-xl sm:text-2xl md:text-3xl'
                    : recipientName.length > 24
                    ? 'text-2xl sm:text-3xl md:text-[36px]'
                    : 'text-2xl sm:text-4xl md:text-[44px]'
                } font-bold italic text-[#06143F] leading-[1.12] tracking-tight break-words`}
                style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
              >
                {recipientName}
              </h2>
            </div>

            {/* has successfully completed the */}
            <p className="text-xs sm:text-sm font-semibold text-[#0c214a]">
              {data.connectorLabel || 'has successfully completed the'}
            </p>

            {/* Navy & Gold Pill Banner: AI FOR EDUCATORS / TRAINING PROGRAMME */}
            <div
              className="inline-flex items-center gap-3 sm:gap-4 px-5 sm:px-7 py-2 sm:py-2.5 rounded-full text-white shadow-md max-w-[78%]"
              style={{
                background: 'linear-gradient(180deg, #073B91 0%, #06143F 100%)',
                border: '2px solid #D9A52B',
                boxShadow: '0 4px 14px rgba(6, 20, 63, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.25)'
              }}
            >
              <svg viewBox="0 0 42 38" className="w-8 h-7 sm:w-9 sm:h-8 shrink-0" fill="none">
                <rect x="5" y="13" width="32" height="20" rx="2.5" stroke="#FFFFFF" strokeWidth="2.2" />
                <line x1="1" y1="35" x2="41" y2="35" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
                <text x="21" y="27" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily="sans-serif">
                  AI
                </text>
                <polygon points="21,0 38,6 21,11 4,6" fill="#FFFFFF" />
                <line x1="36" y1="7" x2="36" y2="14" stroke="#FFFFFF" strokeWidth="1.6" />
              </svg>
              <div className="w-[1.5px] h-8 bg-white/40 shrink-0" />
              <div className="text-center leading-tight">
                <div className="text-sm sm:text-lg font-black tracking-wider uppercase text-white">
                  {data.programmeBannerTitle || 'AI FOR EDUCATORS'}
                </div>
                <div className="text-[9px] sm:text-xs font-bold tracking-[0.26em] uppercase text-blue-100">
                  {data.programmeBannerSubtitle || 'TRAINING PROGRAMME'}
                </div>
              </div>
            </div>

            {/* Exact Recognition Description Paragraph */}
            <p className="text-[10px] sm:text-xs font-semibold text-[#0c214a] leading-snug max-w-[70%] sm:max-w-[66%] mx-auto pt-0.5">
              {data.recognitionParagraph ||
                'In recognition of their commitment to understanding and applying Artificial Intelligence in education, including AI-powered teaching tools, lesson planning, content development, learner engagement and the responsible use of AI in educational environments.'}
            </p>
          </div>
        ) : (
        <>
        <div className="text-center mt-2 sm:mt-3">
          <h1
            className="text-2xl sm:text-4xl md:text-[42px] font-bold text-[#071d49] uppercase tracking-[0.04em] leading-none"
            style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
          >
            {certificateTitle}
          </h1>

          <div className="flex items-center justify-center gap-3 mt-2">
            <span className="h-[1.5px] w-8 sm:w-16 bg-gradient-to-r from-transparent to-[#d4a63a]" />
            <p className="text-[10px] sm:text-xs md:text-[13px] font-semibold tracking-[0.14em] text-[#172e5c] uppercase">
              {certificateSubtitle}
            </p>
            <span className="h-[1.5px] w-8 sm:w-16 bg-gradient-to-l from-transparent to-[#d4a63a]" />
          </div>
        </div>

        {/* ================= AWARDED TO RIBBON + RECIPIENT + INSTITUTION + PILL ================= */}
        <div className="text-center my-auto py-2 sm:py-3 flex flex-col items-center">
          {/* Metallic Gold Notched Ribbon */}
          <div className="flex items-center justify-center gap-3 mb-2 sm:mb-3 w-full">
            <span className="h-[1.5px] w-10 sm:w-20 bg-gradient-to-r from-transparent to-[#d4a63a]" />
            <div
              className="relative px-7 sm:px-9 py-1 sm:py-1.5 text-[10px] sm:text-xs font-extrabold tracking-[0.18em] text-[#071d49] uppercase shadow-sm"
              style={{
                background: 'linear-gradient(90deg, #d7a127 0%, #f7df85 50%, #d49d23 100%)',
                clipPath: 'polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%)'
              }}
            >
              {awardedToLabel}
            </div>
            <span className="h-[1.5px] w-10 sm:w-20 bg-gradient-to-l from-transparent to-[#d4a63a]" />
          </div>

          {/* Recipient Full Name (Auto-sized so long names NEVER overlap borders, seal, or pills) */}
          <h2
            className={`${
              recipientName.length > 34
                ? 'text-xl sm:text-2xl md:text-3xl'
                : recipientName.length > 24
                ? 'text-2xl sm:text-3xl md:text-[38px]'
                : recipientName.length > 18
                ? 'text-2xl sm:text-4xl md:text-[44px]'
                : 'text-3xl sm:text-5xl md:text-[52px]'
            } font-bold italic text-[#06143F] leading-[1.15] px-6 max-w-[88%] mx-auto tracking-tight break-words`}
            style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
          >
            {recipientName}
          </h2>

          {/* Institution / Representing Line */}
          {(institutionName || regionText) && (
            <div className="mt-2 flex items-center justify-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-[#0c214a] max-w-[78%] mx-auto">
              <Landmark className="w-4 h-4 text-[#0b2d6b] shrink-0" />
              <p className="leading-snug truncate">
                {representingLabel && <span className="font-medium mr-1">{representingLabel}</span>}
                {institutionName && <strong className="font-extrabold text-[#06143F]">{institutionName}</strong>}
                {regionText && <span className="font-normal text-[#1e3561] ml-1">({regionText})</span>}
              </p>
            </div>
          )}

          {/* Royal-Blue Gold-Bordered Distinction Pill */}
          {distinctionBadge && (
            <div
              className="mt-3 inline-flex items-center gap-2 sm:gap-2.5 px-5 sm:px-7 py-1.5 sm:py-2 rounded-full text-white text-[11px] sm:text-xs md:text-sm font-bold shadow-md max-w-[72%]"
              style={{
                background: 'linear-gradient(180deg, #073B91 0%, #06143F 100%)',
                border: '2px solid #D9A52B',
                boxShadow: '0 4px 14px rgba(6, 20, 63, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.25)'
              }}
            >
              <Award className="w-4 h-4 sm:w-5 sm:h-5 text-[#F5D77B] shrink-0" />
              <span className="tracking-wide truncate">{distinctionBadge}</span>
            </div>
          )}
        </div>
        </>
        )}

        {/* Official Uploaded Gold Embossed Seal (Safe Lower-Right Zone — zero overlap) */}
        {sealUrl && (
          <div className="hidden sm:block absolute right-10 md:right-14 bottom-[26%] w-20 h-20 md:w-24 md:h-24 pointer-events-none z-20">
            <img
              src={sealUrl}
              alt="Official YARA Gold Seal"
              className="w-full h-full object-contain mix-blend-multiply drop-shadow-sm"
              referrerPolicy="no-referrer"
            />
          </div>
        )}

        {/* ================= FOOTER: 3-COLUMN SIGNATURE | CREDENTIAL ID | QR VERIFY ================= */}
        <div className="pt-2 sm:pt-3 pb-1 grid grid-cols-3 items-end gap-2 sm:gap-4">
          {/* Column 1: Signature & Signatory */}
          <div className="flex flex-col items-center text-center pr-2 sm:pr-4 border-r border-[#d4a63a]/70">
            <div className="h-10 sm:h-12 flex items-end justify-center w-full max-w-[155px] mb-0.5">
              {signatureUrl ? (
                <img
                  src={signatureUrl}
                  alt={`${signerName} Signature`}
                  className="max-h-10 sm:max-h-12 max-w-full object-contain"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <svg viewBox="0 0 180 48" className="h-10 w-36 text-[#071d49]" fill="none">
                  <path
                    d="M16 36 C 28 8, 42 8, 36 32 C 32 42, 54 14, 72 28 C 86 38, 108 16, 128 24 C 142 30, 152 22, 166 28"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </div>
            <div className="w-36 sm:w-44 border-t border-[#0b2d6b]/70 pt-1">
              <p className="text-[11px] sm:text-xs md:text-[13px] font-extrabold text-[#071d49] leading-tight">
                {signerName}
              </p>
              <p className="text-[9px] sm:text-[10px] font-semibold text-[#1e3561] leading-tight mt-0.5">
                {signerTitle}
              </p>
              {signerOrg && (
                <p className="text-[8px] sm:text-[9px] font-medium text-[#334b78] leading-tight">
                  {signerOrg}
                </p>
              )}
            </div>
          </div>

          {/* Column 2: System-Generated Credential ID & Issue Date */}
          <div className="flex flex-col items-center justify-center text-center px-1 sm:px-3 border-r border-[#d4a63a]/70 self-stretch">
            <span className="text-[10px] sm:text-xs font-bold text-[#071d49] mb-1">
              Credential ID:
            </span>
            <div
              className="px-3 sm:px-4 py-1 rounded-full bg-white text-[10px] sm:text-xs md:text-[13px] font-black tracking-wide text-[#071d49] font-mono shadow-xs max-w-full truncate"
              style={{ border: '1.8px solid #d4a63a' }}
              title={`System-Generated Credential ID: ${resolvedCertNumber}`}
            >
              {resolvedCertNumber}
            </div>
            <p className="text-[10px] sm:text-xs font-bold text-[#071d49] mt-1.5 leading-tight">
              {data.datePrefixLabel || (data.isAiEducatorsOrder ? 'Date of Completion:' : 'Issued:')}{' '}
              {data.isAiEducatorsOrder ? (
                <span className="block font-semibold text-[#1a3365] mt-0.5">{issueDate}</span>
              ) : (
                <span className="font-semibold text-[#1a3365]">{issueDate}</span>
              )}
            </p>
          </div>

          {/* Column 3: System-Generated QR Code & Verify Pill */}
          <div className="flex items-center justify-center gap-2 sm:gap-3 pl-1 sm:pl-3 self-stretch">
            <div
              className="p-1 bg-white rounded-lg shadow-xs shrink-0"
              style={{ border: '1.8px solid #d4a63a' }}
            >
              <img
                src={qrCodeDataUrl}
                alt={`Scan to verify ${resolvedCertNumber}`}
                className="w-14 h-14 sm:w-16 sm:h-16 md:w-[68px] md:h-[68px] object-contain block"
              />
            </div>
            <div className="text-left min-w-0">
              <div className="text-[11px] sm:text-xs md:text-sm font-black tracking-wider text-[#071d49] uppercase leading-tight">
                {verifyHeading}
              </div>
              <p className="text-[8px] sm:text-[10px] font-medium text-[#2c426b] leading-tight mt-0.5">
                {verifySubtext}
              </p>
              <div
                className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold text-white tracking-wide shadow-xs"
                style={{
                  background: 'linear-gradient(90deg, #0d3a84 0%, #07204f 100%)'
                }}
              >
                {verifyDisplayUrl}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * REUSABLE FULL LIVE EDITOR PANEL FOR ALL CERTIFICATE FIELDS
 * Every visible field is editable; Certificate Number & QR Code are strictly
 * system-generated.
 * ============================================================================ */
interface EditorPanelProps {
  value: MasterCertificateData;
  onChange: (updated: MasterCertificateData) => void;
  onSave?: () => void;
  onReset?: () => void;
  onClose?: () => void;
  allowRegenerateId?: boolean;
  saving?: boolean;
  saved?: boolean;
}

export const YaraCertificateEditorPanel: React.FC<EditorPanelProps> = ({
  value,
  onChange,
  onSave,
  onReset,
  onClose,
  allowRegenerateId = false,
  saving = false,
  saved = false
}) => {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const sigInputRef = useRef<HTMLInputElement>(null);

  const update = (field: keyof MasterCertificateData, val: any) => {
    onChange({ ...value, [field]: val });
  };

  const handleImageFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoUrl' | 'signatureUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = ev => {
      if (typeof ev.target?.result === 'string') {
        update(field, ev.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRegenerateSystemId = () => {
    const newId = generateSystemCertificateNumber(value.categoryPrefix || 'CERT');
    onChange({
      ...value,
      certificateNumber: newId,
      verificationUrl: buildSystemVerificationUrl(newId)
    });
  };

  const certNum = value.certificateNumber || generateSystemCertificateNumber(value.categoryPrefix || 'CERT');

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden text-left">
      {/* Header */}
      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
        <div>
          <h4 className="text-xs font-black uppercase tracking-wider text-amber-400">
            Edit All Certificate Fields
          </h4>
          <p className="text-[10px] text-slate-300">
            Changes update the live certificate instantly. Cert ID &amp; QR Code are system-generated.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              title="Reset to defaults"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              title="Close editor"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="p-4 space-y-4 max-h-[65vh] overflow-y-auto text-xs">
        {/* System-Generated Lock Banner */}
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            <div>
              <div className="font-bold text-amber-950 flex items-center gap-1.5">
                <span>System-Generated Credential ID &amp; QR Code</span>
                <QrCode className="w-3.5 h-3.5 text-amber-700" />
              </div>
              <div className="text-[11px] font-mono font-bold text-slate-800">{certNum}</div>
            </div>
          </div>
          {allowRegenerateId && (
            <button
              type="button"
              onClick={handleRegenerateSystemId}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Generate New ID</span>
            </button>
          )}
        </div>

        {/* 1. Organization & Header */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Organization Name</label>
            <input
              type="text"
              value={value.organizationName ?? ''}
              onChange={e => update('organizationName', e.target.value)}
              placeholder="YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-semibold focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Motto / Tagline</label>
            <input
              type="text"
              value={value.mottoText ?? ''}
              onChange={e => update('mottoText', e.target.value)}
              placeholder="INNOVATE • EDUCATE • EMPOWER"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-semibold focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
        </div>

        {/* 2. Certificate Title & Subtitle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Certificate Title</label>
            <input
              type="text"
              value={value.certificateTitle ?? ''}
              onChange={e => update('certificateTitle', e.target.value)}
              placeholder="CERTIFICATE OF COMPLETION"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-semibold focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Course / Program Subtitle</label>
            <input
              type="text"
              value={value.certificateSubtitle ?? ''}
              onChange={e => update('certificateSubtitle', e.target.value)}
              placeholder="AI FOR EDUCATORS MASTERCLASS & PEDAGOGY ACCREDITATION"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-semibold focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
        </div>

        {/* 3. Awarded To & Recipient */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Ribbon Label</label>
            <input
              type="text"
              value={value.awardedToLabel ?? ''}
              onChange={e => update('awardedToLabel', e.target.value)}
              placeholder="AWARDED TO"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-semibold focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="font-bold text-slate-700 block mb-1">Recipient Full Name</label>
            <input
              type="text"
              value={value.recipientName ?? ''}
              onChange={e => update('recipientName', e.target.value)}
              placeholder="e.g. Rukarwa Kiriana"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-bold focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
        </div>

        {/* 4. Representing / Institution / Region */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Institution Prefix</label>
            <input
              type="text"
              value={value.representingLabel ?? ''}
              onChange={e => update('representingLabel', e.target.value)}
              placeholder="Representing:"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">School / Institution / Chapter</label>
            <input
              type="text"
              value={value.institutionName ?? ''}
              onChange={e => update('institutionName', e.target.value)}
              placeholder="Chiedza Norton Primary School"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-semibold focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Province / Region</label>
            <input
              type="text"
              value={value.regionText ?? ''}
              onChange={e => update('regionText', e.target.value)}
              placeholder="Mashonaland West Province"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
        </div>

        {/* 5. Distinction Pill & Issue Date */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="font-bold text-slate-700 block mb-1">Distinction / Honors Ribbon Pill</label>
            <input
              type="text"
              value={value.distinctionBadge ?? ''}
              onChange={e => update('distinctionBadge', e.target.value)}
              placeholder="Distinction in Educational AI Pedagogy"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-semibold focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Issue Date</label>
            <input
              type="text"
              value={value.issueDate ?? ''}
              onChange={e => update('issueDate', e.target.value)}
              placeholder="20 September 2026"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-semibold focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
        </div>

        {/* 6. Signatory Details */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Signer Name</label>
            <input
              type="text"
              value={value.signerName ?? ''}
              onChange={e => update('signerName', e.target.value)}
              placeholder="Mr. S.O. Manongwa"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-semibold focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Signer Title</label>
            <input
              type="text"
              value={value.signerTitle ?? ''}
              onChange={e => update('signerTitle', e.target.value)}
              placeholder="Founder & Lead Instructor"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Signer Organization</label>
            <input
              type="text"
              value={value.signerOrg ?? ''}
              onChange={e => update('signerOrg', e.target.value)}
              placeholder="Young Africans Robotics Association (YARA)"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
        </div>

        {/* 7. Verification Labels */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Verify Heading</label>
            <input
              type="text"
              value={value.verifyHeading ?? ''}
              onChange={e => update('verifyHeading', e.target.value)}
              placeholder="VERIFY"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Verify Instruction</label>
            <input
              type="text"
              value={value.verifySubtext ?? ''}
              onChange={e => update('verifySubtext', e.target.value)}
              placeholder="Scan the QR Code or visit"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Verify Display Link</label>
            <input
              type="text"
              value={value.verifyDisplayUrl ?? ''}
              onChange={e => update('verifyDisplayUrl', e.target.value)}
              placeholder="www.yaria.tech"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
        </div>

        {/* 8. Logo & Signature Uploaders */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-bold text-slate-700">Organization Logo</div>
              <div className="text-[10px] text-slate-500">Upload custom logo PNG/SVG</div>
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={e => handleImageFile(e, 'logoUrl')}
            />
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-blue-500 text-slate-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Logo</span>
            </button>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-bold text-slate-700">Signature Image</div>
              <div className="text-[10px] text-slate-500">Transparent PNG recommended</div>
            </div>
            <input
              ref={sigInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={e => handleImageFile(e, 'signatureUrl')}
            />
            <button
              type="button"
              onClick={() => sigInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-blue-500 text-slate-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Signature</span>
            </button>
          </div>
        </div>

        {/* Save Bar */}
        {onSave && (
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            {saved && (
              <span className="text-emerald-600 font-bold flex items-center gap-1">
                <Check className="w-4 h-4" /> Saved!
              </span>
            )}
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default YaraMasterCertificateCanvas;
