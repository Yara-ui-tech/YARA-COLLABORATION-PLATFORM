import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  Download,
  FileText,
  CheckCircle2,
  AlertCircle,
  MapPin,
  CreditCard,
  Loader2,
  Sparkles,
  UserCheck,
  FlipHorizontal2,
  Printer,
  ShieldCheck
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { supabase } from '../../lib/supabase';
import {
  IdCardRenderData,
  IdCardSide,
  IdCardSideConfig,
  IdCardSystemSettings,
  IssuedIdCardRecord
} from '../../types/idCardDesigner';
import {
  DEFAULT_ID_CARD_SETTINGS,
  addMonthsToIsoDate,
  computeEffectiveCardStatus,
  createDefaultIdCardSides,
  formatIsoDate,
  getIdCardRoles,
  getIdCardSettings,
  getMemberActiveIdCard,
  issueIdCardForMember,
  listIdCardTemplates,
  mapProfileRoleToIdRole,
  uploadIdCardAsset
} from '../../services/idCardManagementService';
import {
  YaraIdCardRenderer,
  exportIdCardDoubleSidedPdf,
  exportIdCardPng,
  printIdCardDoubleSided
} from './YaraIdCardRenderer';

interface Props {
  compact?: boolean;
}

function isRealUploadedPhoto(url?: string | null): boolean {
  if (!url || !url.trim()) return false;
  const clean = url.trim().toLowerCase();
  return !clean.includes('placeholder') && !clean.includes('default') && !clean.endsWith('avatar.svg');
}

async function createPassportPortraitFile(file: File): Promise<File> {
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
      sw = img.height * targetRatio;
      sx = (img.width - sw) / 2;
    } else {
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

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Image conversion failed'))), 'image/jpeg', 0.92);
    });
    return new File([blob], `passport-${Date.now()}.jpg`, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const YaraMemberIdCard: React.FC<Props> = ({ compact = false }) => {
  const { user, profile, refreshProfile } = useAuth();
  const frontSvgRef = useRef<SVGSVGElement | null>(null);
  const backSvgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeSide, setActiveSide] = useState<IdCardSide>('front');
  const [issuedCard, setIssuedCard] = useState<IssuedIdCardRecord | null>(null);
  const [settings, setSettings] = useState<IdCardSystemSettings>(DEFAULT_ID_CARD_SETTINGS);
  const [frontCfg, setFrontCfg] = useState<IdCardSideConfig>(() => createDefaultIdCardSides().front);
  const [backCfg, setBackCfg] = useState<IdCardSideConfig>(() => createDefaultIdCardSides().back);
  const [roleColors, setRoleColors] = useState<{ bg: string; text: string }>({ bg: '#073B91', text: '#FFFFFF' });

  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [downloading, setDownloading] = useState<'png' | 'pdf' | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !profile) return;

    const loadCardContext = async () => {
      try {
        const [cfg, templates, roles, existingCard] = await Promise.all([
          getIdCardSettings(),
          listIdCardTemplates(),
          getIdCardRoles(),
          getMemberActiveIdCard(user.id)
        ]);

        setSettings(cfg);

        const localKey = `yara_passport_photo_${user.id}`;
        let localPhoto = '';
        try {
          localPhoto = localStorage.getItem(localKey) || '';
        } catch {}

        const resolvedPhoto = isRealUploadedPhoto(existingCard?.member_photo_url)
          ? existingCard!.member_photo_url!
          : isRealUploadedPhoto(profile.avatar_url)
          ? profile.avatar_url!
          : isRealUploadedPhoto(localPhoto)
          ? localPhoto
          : '';
        setPhotoUrl(resolvedPhoto);

        if (existingCard) {
          setIssuedCard(existingCard);
          setFrontCfg(existingCard.design_snapshot.front);
          setBackCfg(existingCard.design_snapshot.back);
          const roleObj = roles.find(
            r =>
              r.label.toUpperCase() === existingCard.membership_role.toUpperCase() ||
              r.role_key.toUpperCase() === existingCard.membership_role.toUpperCase()
          );
          if (roleObj) setRoleColors({ bg: roleObj.badge_bg_color, text: roleObj.badge_text_color });
        } else {
          // Use the Admin's current active default template (or role-specific template)
          const mappedRole = mapProfileRoleToIdRole(profile.role);
          const roleObj = roles.find(r => r.role_key === mappedRole) || roles[0];
          if (roleObj) setRoleColors({ bg: roleObj.badge_bg_color, text: roleObj.badge_text_color });

          const tpl =
            templates.find(t => t.role_key === mappedRole) ||
            templates.find(t => t.is_default) ||
            templates[0];
          if (tpl) {
            setFrontCfg(tpl.front_design_configuration);
            setBackCfg(tpl.back_design_configuration);
          }
        }
      } catch (err) {
        console.warn('Error loading member digital ID card:', err);
      }
    };

    loadCardContext();
    const onRefresh = () => loadCardContext();
    window.addEventListener('yara_id_card_updated', onRefresh);
    return () => window.removeEventListener('yara_id_card_updated', onRefresh);
  }, [user, profile]);

  const handlePassportPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !profile) return;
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
      const croppedFile = await createPassportPortraitFile(file);
      const uploadedUrl = await uploadIdCardAsset(croppedFile, 'photos');

      try {
        localStorage.setItem(`yara_passport_photo_${user.id}`, uploadedUrl);
      } catch {}

      await supabase
        .from('profiles')
        .update({ avatar_url: uploadedUrl, updated_at: new Date().toISOString() })
        .eq('id', user.id);

      setPhotoUrl(uploadedUrl);

      // Automatically issue a verifiable digital ID card with secure QR token if member doesn't have one yet
      if (!issuedCard) {
        const autoIssued = await issueIdCardForMember({
          memberId: user.id,
          memberFullName: profile.display_name || user.email?.split('@')[0] || 'YARA Member',
          memberPhotoUrl: uploadedUrl,
          existingCardNumber: profile.member_id || null,
          membershipRole: mapProfileRoleToIdRole(profile.role),
          admin: { id: user.id, name: 'Self-Service Member Issuance' }
        });
        setIssuedCard(autoIssued);
        setFrontCfg(autoIssued.design_snapshot.front);
        setBackCfg(autoIssued.design_snapshot.back);
      } else {
        await supabase
          .from('issued_id_cards')
          .update({ member_photo_url: uploadedUrl, updated_at: new Date().toISOString() })
          .eq('id', issuedCard.id);
        setIssuedCard(prev => (prev ? { ...prev, member_photo_url: uploadedUrl } : prev));
      }

      setStatusNotice('Passport photo saved! Your official double-sided YARA Digital Membership ID Card is unlocked.');
      if (refreshProfile) await refreshProfile().catch(() => {});
    } catch (err: any) {
      setErrorNotice(err?.message || 'Could not process your passport photo. Please try another clear image.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  if (!user || !profile) return null;

  const hasValidPhoto = isRealUploadedPhoto(photoUrl);
  const memberName = (issuedCard?.member_full_name || profile.display_name || user.email?.split('@')[0] || 'YARA Member').trim();
  const issueDateIso = issuedCard?.issue_date || (profile.created_at ? formatIsoDate(new Date(profile.created_at)) : formatIsoDate(new Date()));
  const expiryDateIso =
    issuedCard?.expiry_date || addMonthsToIsoDate(issueDateIso, settings.defaultValidityMonths || 24);
  const effectiveStatus = issuedCard ? computeEffectiveCardStatus(issuedCard) : 'ACTIVE';
  const validityYearsLabel =
    (settings.defaultValidityMonths || 24) % 12 === 0
      ? `${(settings.defaultValidityMonths || 24) / 12} Years`
      : `${settings.defaultValidityMonths} Months`;

  const renderData: IdCardRenderData = {
    fullName: memberName,
    memberId: issuedCard?.card_number || profile.member_id || 'YARA-M00001',
    roleLabel: issuedCard?.membership_role || mapProfileRoleToIdRole(profile.role),
    roleBadgeBg: roleColors.bg,
    roleBadgeText: roleColors.text,
    photoUrl: hasValidPhoto ? photoUrl : null,
    issueDate: issueDateIso,
    expiryDate: expiryDateIso,
    verificationToken: issuedCard?.verification_token || profile.member_id || user.id,
    website: issuedCard?.design_snapshot?.website || settings.website,
    email: issuedCard?.design_snapshot?.email || settings.email,
    organizationName: issuedCard?.design_snapshot?.organizationName || settings.organizationName,
    signatureUrl:
      issuedCard?.design_snapshot?.executiveDirectorSignatureUrl || settings.executiveDirectorSignatureUrl,
    logoUrl: settings.logoUrl
  };

  const handleDownloadPdf = async () => {
    if (!hasValidPhoto || !frontSvgRef.current || !backSvgRef.current) return;
    setDownloading('pdf');
    try {
      const safe = memberName.replace(/[^a-zA-Z0-9]/g, '_');
      await exportIdCardDoubleSidedPdf(
        frontSvgRef.current,
        backSvgRef.current,
        `YARA_Member_ID_${safe}_CR80.pdf`,
        {
          includeBleed: false,
          frontBg: frontCfg.backgroundColor,
          backBg: backCfg.backgroundColor
        }
      );
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadPng = async () => {
    const targetSvg = activeSide === 'front' ? frontSvgRef.current : backSvgRef.current;
    if (!hasValidPhoto || !targetSvg) return;
    setDownloading('png');
    try {
      const safe = memberName.replace(/[^a-zA-Z0-9]/g, '_');
      await exportIdCardPng(
        targetSvg,
        `YARA_Member_ID_${safe}_${activeSide.toUpperCase()}.png`,
        activeSide === 'front' ? frontCfg.backgroundColor : backCfg.backgroundColor
      );
    } finally {
      setDownloading(null);
    }
  };

  return (
    <section
      className={`rounded-3xl border-2 border-[#258BE8]/40 bg-gradient-to-br from-[#06143F] via-[#07266B] to-[#040B24] text-white shadow-2xl overflow-hidden ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
      }`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-[10px] font-black uppercase tracking-widest">
            <Sparkles className="w-3 h-3" />
            <span>Official Double-Sided CR80 Member ID • Status: {effectiveStatus}</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            Your YARA Digital Membership ID Card
          </h3>
          <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
            Every registered YARA member receives an official double-sided Digital Membership ID Card with a secure back-side verification QR code. Upload a <strong className="text-white">clear, professional, passport-sized photo</strong> to activate and download.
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
            {uploadingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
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

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Double-Sided CR80 Card Live Preview with Front / Back Switch */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <div className="inline-flex bg-slate-950/70 p-1 rounded-xl border border-white/15">
              <button
                type="button"
                onClick={() => setActiveSide('front')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                  activeSide === 'front' ? 'bg-[#258BE8] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                FRONT SIDE
              </button>
              <button
                type="button"
                onClick={() => setActiveSide('back')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                  activeSide === 'back' ? 'bg-[#258BE8] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                BACK SIDE (QR CODE)
              </button>
            </div>
            <span className="text-[11px] font-mono text-cyan-200 font-bold">
              CR80 • 85.60 × 53.98 mm
            </span>
          </div>

          <div className="p-2 rounded-2xl bg-slate-950/70 border border-white/15 shadow-2xl">
            <div className={activeSide === 'front' ? 'block' : 'hidden'}>
              <YaraIdCardRenderer side="front" config={frontCfg} data={renderData} svgRef={frontSvgRef} />
            </div>
            <div className={activeSide === 'back' ? 'block' : 'hidden'}>
              <YaraIdCardRenderer side="back" config={backCfg} data={renderData} svgRef={backSvgRef} />
            </div>
          </div>
        </div>

        {/* Right: Passport Photo Requirements, Export Actions & $5 Physical PVC Card Info */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-4 rounded-2xl bg-white/5 border border-white/15 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-[#F5D77B] flex items-center gap-1.5">
                <UserCheck className="w-4 h-4" />
                <span>Passport Photo Standards</span>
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
                <span>Passport-sized, clear front-facing headshot with plain background</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-300 shrink-0 mt-0.5" />
                <span>Professional appearance and good lighting (no sunglasses or group shots)</span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
                <span>Flip to the Back Side to scan your unique live verification QR code</span>
              </li>
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!hasValidPhoto || downloading !== null}
              className="col-span-2 py-3 px-4 rounded-xl bg-gradient-to-r from-[#258BE8] to-[#073B91] hover:brightness-110 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition"
            >
              <FlipHorizontal2 className="w-4 h-4" />
              <span>{downloading === 'pdf' ? 'Generating CR80 PDF...' : 'Download Print-Ready Double-Sided PDF (300 DPI)'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!hasValidPhoto || downloading !== null}
              className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PNG ({activeSide})</span>
            </button>

            <button
              type="button"
              onClick={() =>
                hasValidPhoto &&
                frontSvgRef.current &&
                backSvgRef.current &&
                printIdCardDoubleSided(frontSvgRef.current, backSvgRef.current, `YARA ID - ${memberName}`)
              }
              disabled={!hasValidPhoto}
              className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Card</span>
            </button>
          </div>

          {!hasValidPhoto && (
            <p className="text-[11px] text-amber-200 font-semibold text-center">
              Upload your clear, professional passport-sized photo above to unlock Digital ID downloads.
            </p>
          )}

          {/* Physical PVC Card Notice */}
          <div className="p-4 rounded-2xl bg-[#D9A52B]/15 border border-[#D9A52B]/50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-[#F5D77B] flex items-center gap-1.5">
                <CreditCard className="w-4 h-4" />
                <span>Physical PVC Membership ID Card</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#F5D77B] text-[#06143F] text-[10px] font-black">
                ${settings.physicalCardFeeUsd || 5} USD • {validityYearsLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-200 leading-relaxed">
              Your <strong className="text-white">Digital Membership ID Card</strong> is included free with your YARA account. To collect a printed physical PVC YARA Membership ID Card (valid for <strong className="text-white">{validityYearsLabel}</strong>), visit the <strong className="text-white">YARA Office</strong> and pay <strong className="text-[#F5D77B]">${settings.physicalCardFeeUsd || 5} USD</strong>.
            </p>
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-cyan-200 pt-0.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{settings.officeLocationNote}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
