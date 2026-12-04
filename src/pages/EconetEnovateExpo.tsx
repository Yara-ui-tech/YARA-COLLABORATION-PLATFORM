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
  ArrowRight,
  Lock,
  UserPlus,
  LogIn,
  CreditCard
} from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { ASSETS } from '../constants/assets';
import {
  ECONET_EXPO_DATES_LABEL,
  ECONET_EXPO_REGISTER_DISPLAY,
  ECONET_EXPO_REGISTER_URL,
  ECONET_EXPO_VENUE,
  getEconetExpoCountdown,
  isEconetCertificateAvailable,
  isEconetExpoActive
} from '../utils/econetExpoCampaign';
import {
  YaraEconetDelegateTagCanvas,
  YaraEconetDelegateTagData,
  EconetCredentialMode,
  downloadDelegateTagPng,
  downloadDelegateTagPdf
} from '../components/expo/YaraEconetDelegateTagCanvas';
import { YaraMemberIdCard } from '../components/membership/YaraMemberIdCard';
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

  // Automatic expiry after 9 Dec 2026; Certificate of Representation unlocks starting 8 Dec 2026
  const active = isEconetExpoActive();
  const certUnlocked = isEconetCertificateAvailable();
  const [countdown, setCountdown] = useState(() => getEconetExpoCountdown());
  const [activeMode, setActiveMode] = useState<EconetCredentialMode>(() =>
    certUnlocked ? 'certificate' : 'attending-tag'
  );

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

  const effectiveMode: EconetCredentialMode = certUnlocked ? activeMode : 'attending-tag';

  const handleGenerateCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!fullName.trim()) return;
    setGenerating(true);
    setNotice(null);

    try {
      const prefix = effectiveMode === 'certificate' ? 'ECONET-CERT' : 'ECONET-TAG';
      const accreditationId = await generateUniqueCertificateNumber(prefix, 2026);
      const cleanName = fullName.trim();
      const cleanRole = roleTitle.trim() || 'Full YARA Member';
      const cleanMemberId = memberId.trim() || profile?.member_id || undefined;

      const isCert = effectiveMode === 'certificate';

      const certDesign = createDefaultYaraDesign({
        category: 'competitions-arena',
        certificateTitle: isCert ? 'CERTIFICATE OF REPRESENTATION' : 'YARA ATTENDING DELEGATE TAG',
        programmeSubtitle: 'ECONET E-NOVATE EXPO 2026',
        recipientName: cleanName,
        institution: 'Young Africans Robotics Association (YARA)',
        province: '',
        achievement: isCert
          ? `Attended Econet E-Novate Expo 2026 Representing YARA — ${cleanRole}`
          : `Attending Econet E-Novate Expo 2026 on Behalf of YARA — ${cleanRole}`,
        certificateNumber: accreditationId,
        issueDate: '2026',
        hideInstitution: false
      });

      await saveStudioCertificate({
        certificate_number: accreditationId,
        recipient_name: cleanName,
        recipient_email: email.trim() || user.email || undefined,
        institution: 'Young Africans Robotics Association (YARA)',
        province: '',
        programme: isCert
          ? 'Econet E-Novate Expo 2026 — Representing YARA'
          : 'Econet E-Novate Expo 2026 — Attending on Behalf of YARA',
        category: 'competitions-arena',
        certificate_title: isCert ? 'CERTIFICATE OF REPRESENTATION' : 'YARA ATTENDING DELEGATE TAG',
        achievement: isCert
          ? `Attended Econet E-Novate Expo 2026 Representing YARA (${cleanRole})`
          : `Attending Econet E-Novate Expo 2026 on Behalf of YARA (${cleanRole})`,
        issue_date: '2026',
        status: 'valid',
        is_unlocked: true,
        design_json: certDesign
      });

      setGeneratedTag({
        fullName: cleanName,
        roleTitle: cleanRole,
        memberId: cleanMemberId,
        accreditationId
      });

      setNotice(
        isCert
          ? `Your official YARA Certificate of Representation (${accreditationId}) is ready and verifiable at www.yaria.tech/verify/${accreditationId}!`
          : `Your "I Am Attending on Behalf of YARA" Tag (${accreditationId}) is ready! Come back starting 8 December 2026 to also claim your official Certificate of Representation.`
      );
    } catch (err: any) {
      alert(err?.message || 'Could not generate your YARA credential. Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!tagSvgRef.current || !generatedTag) return;
    setDownloading('png');
    try {
      const safe = generatedTag.fullName.replace(/[^a-zA-Z0-9]/g, '_');
      const filePrefix =
        effectiveMode === 'certificate'
          ? 'YARA_Certificate_of_Representation_2026'
          : 'YARA_Attending_Econet_Expo_2026_Tag';
      await downloadDelegateTagPng(tagSvgRef.current, `${filePrefix}_${safe}.png`, effectiveMode);
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!tagSvgRef.current || !generatedTag) return;
    setDownloading('pdf');
    try {
      const safe = generatedTag.fullName.replace(/[^a-zA-Z0-9]/g, '_');
      const filePrefix =
        effectiveMode === 'certificate'
          ? 'YARA_Certificate_of_Representation_2026'
          : 'YARA_Attending_Econet_Expo_2026_Tag';
      await downloadDelegateTagPdf(tagSvgRef.current, `${filePrefix}_${safe}.pdf`, effectiveMode);
    } finally {
      setDownloading(null);
    }
  };

  const handleShareWhatsApp = () => {
    const text = generatedTag
      ? effectiveMode === 'certificate'
        ? `I proudly represented the Young Africans Robotics Association (YARA) at the Econet E-Novate Expo 2026! 🤖🇿🇼\n\nVerify my official YARA Certificate of Representation: https://www.yaria.tech/verify/${generatedTag.accreditationId}\n\nJoin YARA & get your 2-year Member ID Card: https://www.yaria.tech`
        : `I am attending the Econet E-Novate Expo 2026 on behalf of the Young Africans Robotics Association (YARA)! 🤖🇿🇼\n\nVerify my YARA Tag: https://www.yaria.tech/verify/${generatedTag.accreditationId}\n\nRegister FREE for the Expo: ${ECONET_EXPO_REGISTER_URL}\nBecome a Full YARA Member & claim your tag: https://www.yaria.tech/econet-expo`
      : `Join the Young Africans Robotics Association (YARA) at the Econet E-Novate Expo 2026! 🤖🇿🇼\n\nRegister FREE for the Expo: ${ECONET_EXPO_REGISTER_URL}\nBecome a Full YARA Member & claim your YARA Attending Tag: https://www.yaria.tech/econet-expo`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const previewData: YaraEconetDelegateTagData = generatedTag || {
    fullName: fullName.trim() || profile?.display_name || 'Your Full Name',
    roleTitle: roleTitle || ROLE_OPTIONS[0],
    memberId: memberId.trim() || profile?.member_id || 'YARA-2026-0001',
    accreditationId:
      effectiveMode === 'certificate'
        ? 'YARA-ECONET-CERT-2026-0001'
        : 'YARA-ECONET-TAG-2026-0001'
  };

  return (
    <div className="min-h-screen bg-[#03081C] text-white font-sans pb-20">
      {/* ================= HERO CAMPAIGN BANNER ================= */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_70%_at_50%_-15%,rgba(229,25,55,0.28),rgba(11,62,158,0.22),rgba(3,8,28,0))] pointer-events-none" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 relative z-10 text-center space-y-6">
          <div className="flex justify-center">
            <Link
              to="/events"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-blue-200 text-xs font-bold transition"
            >
              <span>Events</span>
              <span className="text-slate-400">/</span>
              <span className="text-white">Econet E-Novate Expo 2026</span>
            </Link>
          </div>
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
            ON BEHALF OF YARA!
          </h1>

          <p className="max-w-2xl mx-auto text-sm sm:text-base text-slate-300 leading-relaxed">
            Step 1: Register for <strong className="text-white">FREE</strong> on Econet’s portal. Step 2: Sign up as a <strong className="text-[#F5D77B]">Full YARA Member</strong> to claim your <strong className="text-cyan-300">“I Am Attending on Behalf of YARA” Tag</strong> right now — plus unlock your <strong className="text-[#F5D77B]">Certificate of Representation</strong> starting <strong className="text-white">8 December 2026</strong> and your official <strong className="text-emerald-300">2-Year YARA Digital Membership ID Card</strong>!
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
                  ? 'EXPO LIVE — CERTIFICATE UNLOCKED!'
                  : `${countdown.days}d ${countdown.hours}h ${countdown.minutes}m to Expo & Cert Unlock`}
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

      {/* ================= STEP 2: FULL YARA MEMBER GATE + TAG / CERTIFICATE GENERATOR ================= */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-10">
        {/* Release Timeline Switcher Banner */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setActiveMode('attending-tag')}
            className={`p-4 rounded-2xl border-2 text-left transition flex items-start justify-between gap-3 cursor-pointer ${
              effectiveMode === 'attending-tag'
                ? 'bg-[#073B91]/40 border-[#F5D77B] shadow-lg'
                : 'bg-white/[0.03] border-white/10 hover:border-white/25'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] font-black uppercase">
                  Available Now
                </span>
                <span className="text-xs font-black text-white">“I Am Attending on Behalf of YARA” Tag</span>
              </div>
              <p className="text-[11px] text-slate-300">
                Download and share your personalized YARA Attending Tag with your name and Member ID before the Expo begins.
              </p>
            </div>
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (certUnlocked) setActiveMode('certificate');
            }}
            className={`p-4 rounded-2xl border-2 text-left transition flex items-start justify-between gap-3 ${
              certUnlocked
                ? effectiveMode === 'certificate'
                  ? 'bg-[#073B91]/40 border-[#F5D77B] shadow-lg cursor-pointer'
                  : 'bg-white/[0.03] border-white/10 hover:border-white/25 cursor-pointer'
                : 'bg-slate-950/60 border-slate-800 opacity-85 cursor-not-allowed'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    certUnlocked
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : 'bg-amber-500/20 text-[#F5D77B] border border-amber-400/40'
                  }`}
                >
                  {certUnlocked ? 'Unlocked Now!' : 'Starts 8 December 2026'}
                </span>
                <span className="text-xs font-black text-white">Official Certificate of Representation</span>
              </div>
              <p className="text-[11px] text-slate-300">
                {certUnlocked
                  ? 'Now open! Claim your official A4 Certificate of Representation certifying you represented YARA at the Expo.'
                  : 'Unlocks automatically starting 8 December 2026 once the Econet E-Novate Expo opens.'}
              </p>
            </div>
            {certUnlocked ? (
              <Award className="w-5 h-5 text-[#F5D77B] shrink-0 mt-0.5" />
            ) : (
              <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Form or Full Member Sign-Up Gate */}
          <div className="lg:col-span-5 bg-[#06143F]/85 border border-blue-500/30 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
            {!user ? (
              /* REQUIRE FULL YARA MEMBER REGISTRATION */
              <div className="space-y-5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#F5D77B]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Step 2 • Full YARA Membership Required</span>
                </div>

                <h2 className="text-2xl font-black text-white leading-tight">
                  Sign Up to Become a Full YARA Member
                </h2>

                <p className="text-xs text-slate-300 leading-relaxed">
                  Everyone registering through our YARA Expo link becomes a registered <strong className="text-white">Full YARA Member</strong>. Creating your free account immediately unlocks:
                </p>

                <ul className="space-y-2.5 text-xs text-slate-200">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Your personalized <strong className="text-[#F5D77B]">“I Am Attending on Behalf of YARA” Tag</strong> right now</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Your official <strong className="text-white">Certificate of Representation</strong> unlocking <strong className="text-cyan-300">8 December 2026</strong></span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Your official <strong className="text-emerald-300">2-Year YARA Digital Membership ID Card</strong> (upload a clear passport photo; physical PVC card available at YARA Office for $5)</span>
                  </li>
                </ul>

                <div className="space-y-2.5 pt-2">
                  <Link
                    to="/auth?mode=register&redirect=/econet-expo"
                    className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] hover:brightness-105 text-[#06143F] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Register &amp; Become a Full YARA Member</span>
                  </Link>

                  <Link
                    to="/auth?redirect=/econet-expo"
                    className="w-full py-3 px-5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition"
                  >
                    <LogIn className="w-4 h-4 text-cyan-300" />
                    <span>Already a YARA Member? Sign In</span>
                  </Link>
                </div>
              </div>
            ) : (
              /* SIGNED-IN FULL YARA MEMBER FORM */
              <>
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#F5D77B]">
                    <Award className="w-4 h-4" />
                    <span>
                      {effectiveMode === 'certificate'
                        ? 'Step 2 • Official Certificate of Representation'
                        : 'Step 2 • Official YARA Attending Tag'}
                    </span>
                  </div>
                  <h2 className="text-xl font-black text-white">
                    {effectiveMode === 'certificate'
                      ? 'Claim Your Certificate of Representation'
                      : 'Create Your “I Am Attending on Behalf of YARA” Tag'}
                  </h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Signed in as Full YARA Member <strong className="text-white">{profile?.display_name || user.email}</strong>.{' '}
                    {!certUnlocked && (
                      <span className="text-[#F5D77B]">
                        Your official Certificate of Representation unlocks starting 8 December 2026!
                      </span>
                    )}
                  </p>
                </div>

                {notice && (
                  <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{notice}</span>
                  </div>
                )}

                <form onSubmit={handleGenerateCredential} className="space-y-4 text-xs">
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
                      <label className="font-bold text-slate-200 block mb-1.5">YARA Member ID</label>
                      <input
                        type="text"
                        value={memberId}
                        onChange={e => setMemberId(e.target.value)}
                        placeholder="YARA-2026-XXXX"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-cyan-400 text-white font-mono outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-200 block mb-1.5">Email</label>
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
                      I have registered at <strong className="text-white">{ECONET_EXPO_REGISTER_DISPLAY}</strong> and I am attending the <strong className="text-white">Econet E-Novate Expo 2026</strong> on behalf of the <strong className="text-[#F5D77B]">Young Africans Robotics Association (YARA)</strong>.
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
                        ? 'Issuing...'
                        : effectiveMode === 'certificate'
                        ? generatedTag
                          ? 'Issue Another Certificate of Representation'
                          : 'Generate My Certificate of Representation'
                        : generatedTag
                        ? 'Update My YARA Attending Tag'
                        : 'Generate My “I Am Attending on Behalf of YARA” Tag'}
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
                        <span>{downloading === 'png' ? 'Saving...' : 'Download PNG'}</span>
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
                        <span>QR Verification Active</span>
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
              </>
            )}
          </div>

          {/* Right Live Preview Column */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black uppercase tracking-wider text-[#F5D77B] flex items-center gap-1.5">
                <QrCode className="w-4 h-4" />
                <span>
                  {effectiveMode === 'certificate'
                    ? generatedTag
                      ? `Official Certificate of Representation (${generatedTag.accreditationId})`
                      : 'Live Certificate of Representation Preview'
                    : generatedTag
                    ? `Official YARA Attending Tag (${generatedTag.accreditationId})`
                    : 'Live “I Am Attending on Behalf of YARA” Tag Preview'}
                </span>
              </span>
              <span className="text-[11px] text-slate-400">
                {effectiveMode === 'certificate'
                  ? 'Official A4 Landscape • Starts 8 Dec 2026'
                  : 'Shareable HD Tag • Ready Now'}
              </span>
            </div>

            <div className="p-2 sm:p-3 rounded-3xl bg-[#06143F] border-2 border-[#D9A52B]/50 shadow-2xl">
              <YaraEconetDelegateTagCanvas
                svgRef={tagSvgRef}
                data={previewData}
                mode={effectiveMode}
              />
            </div>

            <p className="text-[11px] text-slate-400 text-center">
              {certUnlocked
                ? 'Your official Certificate of Representation is unlocked! Issued credentials remain permanently verifiable at www.yaria.tech/verify.'
                : 'Right now, download & share your "I Am Attending on Behalf of YARA" Tag. The official Certificate of Representation unlocks automatically starting 8 December 2026!'}
            </p>
          </div>
        </div>

        {/* ================= STEP 3: YOUR DIGITAL MEMBERSHIP ID CARD (FOR ALL SIGNED-IN MEMBERS) ================= */}
        {user ? (
          <div className="pt-4">
            <YaraMemberIdCard compact />
          </div>
        ) : (
          <div className="p-6 rounded-3xl bg-[#06143F]/75 border border-[#D9A52B]/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#F5D77B]">
                <CreditCard className="w-4 h-4" />
                <span>Included With Full YARA Membership</span>
              </div>
              <h3 className="text-lg font-black text-white">
                Official 2-Year YARA Digital &amp; Physical Membership ID Card
              </h3>
              <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                Every registered YARA member gets a <strong className="text-white">Digital Membership ID Card</strong> (simply upload a clear, professional passport-sized photo). Need a printed physical card? Visit the <strong className="text-white">YARA Office</strong> and pay <strong className="text-[#F5D77B]">$5 USD</strong> for your physical ID card valid for <strong className="text-white">2 years</strong>.
              </p>
            </div>
            <Link
              to="/auth?mode=register&redirect=/econet-expo"
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] text-[#06143F] font-black text-xs uppercase tracking-wider shrink-0 flex items-center gap-1.5"
            >
              <span>Become a Full Member</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
