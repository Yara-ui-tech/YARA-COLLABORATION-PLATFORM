import React, { useState, useRef, useEffect } from 'react';
import { Navigate, Link } from 'react-router-dom';
import {
  ExternalLink,
  Calendar,
  MapPin,
  Award,
  Download,
  FileText,
  Share2,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Clock,
  UserCheck,
  QrCode,
  ArrowRight
} from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { ASSETS } from '../constants/assets';
import {
  ECONET_EXPO_DATES_LABEL,
  ECONET_EXPO_REGISTER_DISPLAY,
  ECONET_EXPO_REGISTER_URL,
  ECONET_EXPO_VENUE,
  getEconetExpoCountdown,
  isEconetExpoActive
} from '../utils/econetExpoCampaign';
import {
  YaraEconetDelegateTagCanvas,
  YaraEconetDelegateTagData,
  downloadDelegateTagPng,
  downloadDelegateTagPdf
} from '../components/expo/YaraEconetDelegateTagCanvas';
import {
  createDefaultYaraDesign,
  generateUniqueCertificateNumber,
  saveStudioCertificate
} from '../services/yaraCertificateStudioService';

const ROLE_OPTIONS = [
  'YARA Member & Robotics Innovator',
  'YARA Chapter Ambassador',
  'YARA STEM Mentor & Trainer',
  'YARA Accredited Educator',
  'YARA Exhibition Delegate',
  'YARA Executive Council'
];

export default function EconetEnovateExpo() {
  const { user, profile } = useAuth();
  const tagSvgRef = useRef<SVGSVGElement | null>(null);

  // Automatic expiry enforcement after 9 December 2026
  const active = isEconetExpoActive();
  const [countdown, setCountdown] = useState(() => getEconetExpoCountdown());

  const [fullName, setFullName] = useState(profile?.display_name || '');
  const [roleTitle, setRoleTitle] = useState(ROLE_OPTIONS[0]);
  const [memberId, setMemberId] = useState(profile?.member_id || '');
  const [email, setEmail] = useState(user?.email || profile?.email || '');
  const [confirmedEconetReg, setConfirmedEconetReg] = useState(false);

  const [generatedTag, setGeneratedTag] = useState<YaraEconetDelegateTagData | null>(null);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState<'png' | 'pdf' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.display_name && !fullName) setFullName(profile.display_name);
    if (profile?.member_id && !memberId) setMemberId(profile.member_id);
    if ((user?.email || profile?.email) && !email) setEmail(user?.email || profile?.email || '');
  }, [profile, user]);

  useEffect(() => {
    const timer = setInterval(() => setCountdown(getEconetExpoCountdown()), 60000);
    return () => clearInterval(timer);
  }, []);

  if (!active) {
    return <Navigate to="/" replace />;
  }

  const handleGenerateAccreditationTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setGenerating(true);
    setNotice(null);

    try {
      const accreditationId = await generateUniqueCertificateNumber('ECONET', 2026);
      const cleanName = fullName.trim();
      const cleanRole = roleTitle.trim() || 'YARA Official Delegate';

      // Build matching verifiable certificate record in YARA registry (www.yaria.tech/verify/<ID>)
      const certDesign = createDefaultYaraDesign({
        category: 'competitions-arena',
        certificateTitle: 'CERTIFICATE OF ACCREDITATION',
        programmeSubtitle: 'ECONET E-NOVATE EXPO — 2026 EDITION (HICC, HARARE)',
        recipientName: cleanName,
        institution: 'Young Africans Robotics Association (YARA)',
        province: 'HICC, Harare • 8–9 December 2026',
        achievement: `Accredited YARA Delegate — ${cleanRole}`,
        certificateNumber: accreditationId,
        issueDate: '8–9 December 2026',
        hideInstitution: false
      });

      await saveStudioCertificate({
        certificate_number: accreditationId,
        recipient_name: cleanName,
        recipient_email: email.trim() || undefined,
        institution: 'Young Africans Robotics Association (YARA)',
        province: 'HICC, Harare',
        programme: 'Econet E-Novate Expo — 2026 Edition (Representing YARA)',
        category: 'competitions-arena',
        certificate_title: 'CERTIFICATE OF ACCREDITATION',
        achievement: `Attended Econet E-Novate Expo 2026 Representing YARA (${cleanRole})`,
        issue_date: '8–9 December 2026',
        status: 'valid',
        is_unlocked: true,
        design_json: certDesign
      });

      setGeneratedTag({
        fullName: cleanName,
        roleTitle: cleanRole,
        memberId: memberId.trim() || undefined,
        accreditationId
      });

      setNotice(
        `Your official YARA × Econet E-Novate Expo 2026 Tag (${accreditationId}) is ready and verifiable at www.yaria.tech/verify/${accreditationId}!`
      );
    } catch (err: any) {
      alert(err?.message || 'Could not generate your delegate tag. Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!tagSvgRef.current || !generatedTag) return;
    setDownloading('png');
    try {
      const safe = generatedTag.fullName.replace(/[^a-zA-Z0-9]/g, '_');
      await downloadDelegateTagPng(tagSvgRef.current, `YARA_Econet_Expo_2026_${safe}.png`);
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!tagSvgRef.current || !generatedTag) return;
    setDownloading('pdf');
    try {
      const safe = generatedTag.fullName.replace(/[^a-zA-Z0-9]/g, '_');
      await downloadDelegateTagPdf(tagSvgRef.current, `YARA_Econet_Expo_2026_${safe}.pdf`);
    } finally {
      setDownloading(null);
    }
  };

  const handleShareWhatsApp = () => {
    const text = generatedTag
      ? `I'm attending the ECONET E-NOVATE EXPO 2026 (8–9 December 2026, HICC Harare) proudly representing the Young Africans Robotics Association (YARA)! 🤖🇿🇼\n\nVerify my YARA Delegate Tag: https://www.yaria.tech/verify/${generatedTag.accreditationId}\n\nRegister FREE for the Expo here: ${ECONET_EXPO_REGISTER_URL}\nGet your YARA Delegate Tag: https://www.yaria.tech/econet-expo`
      : `Join the Young Africans Robotics Association (YARA) at the ECONET E-NOVATE EXPO 2026 (8–9 December 2026, HICC Harare)! 🤖🇿🇼\n\nRegister FREE at: ${ECONET_EXPO_REGISTER_URL}\nClaim your official YARA Delegate Tag: https://www.yaria.tech/econet-expo`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const previewData: YaraEconetDelegateTagData = generatedTag || {
    fullName: fullName.trim() || 'Your Full Name',
    roleTitle: roleTitle || ROLE_OPTIONS[0],
    memberId: memberId.trim() || undefined,
    accreditationId: 'YARA-ECONET-2026-0001'
  };

  return (
    <div className="min-h-screen bg-[#03081C] text-white font-sans pb-20">
      {/* ================= HERO CAMPAIGN BANNER ================= */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_70%_at_50%_-15%,rgba(229,25,55,0.28),rgba(11,62,158,0.22),rgba(3,8,28,0))] pointer-events-none" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 relative z-10 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-black uppercase tracking-widest">
            <Sparkles className="w-3.5 h-3.5 text-[#F5D77B]" />
            <span>Limited Campaign • Active Until 9 December 2026</span>
          </div>

          <div className="flex items-center justify-center gap-4">
            <div className="w-12 h-12 rounded-full bg-white p-1 border-2 border-[#D9A52B] shadow-lg overflow-hidden">
              <img src={ASSETS.LOGO} alt="YARA" className="w-full h-full object-contain rounded-full" />
            </div>
            <span className="text-slate-400 font-black text-lg">×</span>
            <span className="px-4 py-1.5 rounded-xl bg-blue-600/20 border border-blue-400/40 text-white font-black tracking-widest text-sm uppercase">
              ECONET E-NOVATE EXPO
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight uppercase leading-[1.02]">
            ATTEND <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-blue-200 to-[#F5D77B]">ECONET E-NOVATE EXPO</span><br />
            WITH YARA!
          </h1>

          <p className="max-w-2xl mx-auto text-sm sm:text-base text-slate-300 leading-relaxed">
            YARA is proudly helping promote Zimbabwe’s premier innovation showcase. Register for <strong className="text-white">FREE</strong> on Econet’s official portal, then generate your official <strong className="text-[#F5D77B]">YARA × Econet E-Novate Expo 2026 Delegate Tag &amp; Attendance Accreditation</strong> to share on social media and verify on <strong className="text-cyan-300">www.yaria.tech</strong>.
          </p>

          {/* Event Details & Countdown Strip */}
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-bold">
            <span className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-red-400" />
              <span>{ECONET_EXPO_DATES_LABEL}</span>
            </span>
            <span className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-red-400" />
              <span>{ECONET_EXPO_VENUE}</span>
            </span>
            <span className="px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-400/30 text-[#F5D77B] flex items-center gap-2">
              <Clock className="w-4 h-4" />
              <span>
                {countdown.isLive
                  ? 'LIVE NOW AT HICC HARARE!'
                  : `${countdown.days}d ${countdown.hours}h ${countdown.minutes}m to Expo`}
              </span>
            </span>
          </div>

          {/* Primary Official Econet Registration CTA */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <a
              href={ECONET_EXPO_REGISTER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto px-8 py-4 rounded-full bg-gradient-to-r from-[#C8102E] via-[#EE1E3A] to-[#B80D27] hover:brightness-110 text-white font-black text-xs uppercase tracking-widest shadow-xl shadow-red-600/30 border border-red-400/40 flex items-center justify-center gap-2 transition"
            >
              <span>1. Register Free on {ECONET_EXPO_REGISTER_DISPLAY}</span>
              <ExternalLink className="w-4 h-4" />
            </a>

            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="w-full sm:w-auto px-7 py-4 rounded-full bg-white/10 hover:bg-white/15 text-white border border-white/15 font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Share2 className="w-4 h-4 text-emerald-400" />
              <span>Invite Friends on WhatsApp</span>
            </button>
          </div>
        </div>
      </section>

      {/* ================= STEP 2: YARA DELEGATE TAG & ACCREDITATION GENERATOR ================= */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Form Column */}
          <div className="lg:col-span-5 bg-[#06143F]/80 border border-blue-500/30 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#F5D77B]">
                <Award className="w-4 h-4" />
                <span>Step 2 • Official YARA Accreditation Tag</span>
              </div>
              <h2 className="text-xl font-black text-white">
                Create Your YARA × Econet Expo Tag
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Already registered at <a href={ECONET_EXPO_REGISTER_URL} target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline font-bold">{ECONET_EXPO_REGISTER_DISPLAY}</a>? Claim your official YARA Member &amp; Delegate Tag accrediting your attendance at the 2026 Edition representing YARA.
              </p>
            </div>

            {notice && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            <form onSubmit={handleGenerateAccreditationTag} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-200 block mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="e.g. Simbarashe Obvious Manongwa"
                  className="w-full px-4 py-3 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-cyan-400 text-white font-bold outline-none"
                />
              </div>

              <div>
                <label className="font-bold text-slate-200 block mb-1.5">Role Representing YARA *</label>
                <select
                  value={roleTitle}
                  onChange={e => setRoleTitle(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-cyan-400 text-white font-semibold outline-none"
                >
                  {ROLE_OPTIONS.map(r => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-200 block mb-1.5">YARA Member ID (Optional)</label>
                  <input
                    type="text"
                    value={memberId}
                    onChange={e => setMemberId(e.target.value)}
                    placeholder="YARA-2026-XXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-cyan-400 text-white font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-200 block mb-1.5">Email (Optional)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-cyan-400 text-white outline-none"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={confirmedEconetReg}
                  onChange={e => setConfirmedEconetReg(e.target.checked)}
                  className="mt-0.5 accent-[#D9A52B]"
                />
                <span className="text-[11px] text-slate-300 leading-relaxed">
                  I have registered at <strong className="text-white">{ECONET_EXPO_REGISTER_DISPLAY}</strong> and I am attending the <strong className="text-white">Econet E-Novate Expo 2026 Edition</strong> representing the <strong className="text-[#F5D77B]">Young Africans Robotics Association (YARA)</strong>.
                </span>
              </label>

              <button
                type="submit"
                disabled={generating}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] hover:brightness-105 text-[#06143F] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
              >
                <UserCheck className="w-4 h-4" />
                <span>
                  {generating
                    ? 'Issuing YARA Accreditation Tag...'
                    : generatedTag
                    ? 'Issue Another YARA Delegate Tag'
                    : 'Generate My YARA Delegate Tag & Accreditation'}
                </span>
              </button>
            </form>

            {generatedTag && (
              <div className="pt-4 border-t border-white/10 space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    disabled={downloading !== null}
                    className="py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>{downloading === 'png' ? 'Saving...' : 'Download HD Tag (PNG)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={downloading !== null}
                    className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{downloading === 'pdf' ? 'Saving...' : 'Download PDF'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] bg-slate-950/80 border border-slate-800 rounded-xl px-3.5 py-2.5">
                  <span className="flex items-center gap-1.5 text-emerald-300 font-bold">
                    <ShieldCheck className="w-4 h-4" />
                    <span>QR Accreditation Active</span>
                  </span>
                  <Link
                    to={`/verify/${encodeURIComponent(generatedTag.accreditationId)}`}
                    className="text-cyan-300 hover:underline font-bold flex items-center gap-1"
                  >
                    <span>Verify Online</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Right Live Preview Column */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black uppercase tracking-wider text-[#F5D77B] flex items-center gap-1.5">
                <QrCode className="w-4 h-4" />
                <span>
                  {generatedTag
                    ? `Official Issued YARA Tag (${generatedTag.accreditationId})`
                    : 'Live YARA × Econet Expo Tag Preview'}
                </span>
              </span>
              <span className="text-[11px] text-slate-400">1080 × 1080 Social &amp; Print Ready</span>
            </div>

            <div className="p-2 sm:p-3 rounded-3xl bg-[#06143F] border-2 border-[#D9A52B]/50 shadow-2xl">
              <YaraEconetDelegateTagCanvas svgRef={tagSvgRef} data={previewData} />
            </div>

            <p className="text-[11px] text-slate-400 text-center">
              This promotional campaign automatically concludes after <strong className="text-slate-200">9 December 2026</strong>. Issued YARA Delegate Accreditation QR codes remain permanently verifiable at <strong className="text-cyan-300">www.yaria.tech/verify</strong>.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
