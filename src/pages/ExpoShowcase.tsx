import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  Home,
  Award,
  Cpu,
  Globe,
  ShieldCheck,
  Users,
  ShoppingBag,
  Sparkles,
  ArrowUpRight,
  CheckCircle2,
  Phone,
  Mail,
  QrCode,
  Layers,
  Bot,
  Trophy,
  Building2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ASSETS } from '../constants/assets';
import { useQrCode } from '../utils/qrCodeHelper';
import { YaraVectorCertificateRenderer } from '../components/certificates/YaraVectorCertificateRenderer';
import { createDefaultYaraDesign } from '../services/yaraCertificateStudioService';
import { YARA_OFFICIAL_BASE_URL, YARA_OFFICIAL_DOMAIN } from '../types/certificateDesigner';
import { isEconetExpoActive } from '../utils/econetExpoCampaign';

const TOTAL_SLIDES = 6;

export default function ExpoShowcase() {
  const [slide, setSlide] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const siteQrUrl = useQrCode(YARA_OFFICIAL_BASE_URL, {
    width: 240,
    darkColor: '#06143F',
    lightColor: '#FFFFFF'
  });

  const partnerQrUrl = useQrCode(`${YARA_OFFICIAL_BASE_URL}/partners`, {
    width: 240,
    darkColor: '#06143F',
    lightColor: '#FFFFFF'
  });

  const demoCertificateDesign = useMemo(
    () =>
      createDefaultYaraDesign({
        category: 'ai-for-educators',
        certificateTitle: 'CERTIFICATE OF COMPLETION',
        programmeSubtitle: 'AI FOR EDUCATORS MASTERCLASS & PEDAGOGY ACCREDITATION',
        recipientName: 'Rukarwa Kiriana',
        achievement: 'Distinction in Educational AI Pedagogy',
        certificateNumber: 'YARA-AI-EDU-2026-0001',
        issueDate: '20 September 2026',
        hideInstitution: true
      }),
    []
  );

  // Keyboard navigation (Left/Right arrows, Space for kiosk autoplay, F for fullscreen)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        setSlide(s => (s + 1) % TOTAL_SLIDES);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        setSlide(s => (s - 1 + TOTAL_SLIDES) % TOTAL_SLIDES);
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Kiosk Auto-Play Mode (rotates every 9 seconds for unattended booth TVs)
  useEffect(() => {
    if (!autoPlay) return;
    const timer = setInterval(() => {
      setSlide(s => (s + 1) % TOTAL_SLIDES);
    }, 9000);
    return () => clearInterval(timer);
  }, [autoPlay]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {}
  };

  const slideTitles = [
    'Executive Overview',
    'The African STEM Gap',
    'YARA Ecosystem Platform',
    'Anti-Fraud QR Accreditation',
    'Impact & Governance',
    'Partner With YARA'
  ];

  return (
    <div className="min-h-screen bg-[#040B24] text-white flex flex-col justify-between relative overflow-hidden font-sans selection:bg-[#D9A52B] selection:text-[#06143F]">
      {/* Ambient Corporate Lighting */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_65%_at_50%_-15%,rgba(37,139,232,0.22),rgba(4,11,36,0))] pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-[520px] h-[520px] bg-[#D9A52B]/10 rounded-full blur-[160px] pointer-events-none" />
      <div className="absolute top-1/3 -left-32 w-[420px] h-[420px] bg-[#073B91]/25 rounded-full blur-[140px] pointer-events-none" />

      {/* ================= TOP EXHIBITION CONTROL BAR ================= */}
      <header className="relative z-20 px-4 sm:px-8 py-3.5 border-b border-white/10 bg-[#06143F]/80 backdrop-blur-md flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-full bg-white p-0.5 border border-[#D9A52B] overflow-hidden shadow-md">
              <img src={ASSETS.LOGO} alt="YARA" className="w-full h-full object-contain rounded-full" />
            </div>
            <div>
              <div className="text-sm font-black tracking-wider text-white leading-none">YARA</div>
              <div className="text-[10px] font-bold text-[#F5D77B] tracking-widest uppercase">
                {YARA_OFFICIAL_DOMAIN}
              </div>
            </div>
          </Link>

          <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-200 text-[11px] font-bold">
            <Sparkles className="w-3.5 h-3.5 text-[#F5D77B]" />
            <span>{isEconetExpoActive() ? 'Econet E-Novate Expo 2026 Showcase' : 'YARA Official Exhibition Showcase'}</span>
          </span>
        </div>

        {/* Slide Progress Pills */}
        <div className="hidden lg:flex items-center gap-1.5">
          {slideTitles.map((title, idx) => (
            <button
              key={title}
              type="button"
              onClick={() => setSlide(idx)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                slide === idx
                  ? 'bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] text-[#06143F] shadow-md'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {idx + 1}. {title}
            </button>
          ))}
        </div>

        {/* Kiosk & Fullscreen Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoPlay(!autoPlay)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
              autoPlay
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
            }`}
            title="Auto-rotate slides for booth TV display"
          >
            {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{autoPlay ? 'Kiosk Loop ON' : 'Kiosk Loop'}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 cursor-pointer"
            title="Toggle Fullscreen (F)"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <Link
            to="/"
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Home className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </Link>
        </div>
      </header>

      {/* ================= SLIDE STAGE ================= */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-10 py-8">
        <div className="w-full max-w-6xl">
          <AnimatePresence mode="wait">
            {/* SLIDE 0: EXECUTIVE COVER */}
            {slide === 0 && (
              <motion.div
                key="slide-0"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.3 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-8 space-y-6">
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#D9A52B]/15 border border-[#D9A52B]/40 text-[#F5D77B] text-xs font-black tracking-widest uppercase">
                    <span className="w-2 h-2 rounded-full bg-[#F5D77B] animate-pulse" />
                    <span>{isEconetExpoActive() ? 'Official Exhibition • Econet E-Novate Expo 2026' : 'Official Continental STEM Showcase'}</span>
                  </div>

                  <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight uppercase leading-[0.98]">
                    YOUNG AFRICANS<br />
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#258BE8] via-cyan-300 to-[#F5D77B]">
                      ROBOTICS ASSOCIATION
                    </span>
                  </h1>

                  <p className="text-base sm:text-xl text-slate-300 font-light max-w-2xl leading-relaxed">
                    Africa’s integrated digital infrastructure for <strong className="text-white font-semibold">Robotics &amp; AI Education</strong>,{' '}
                    <strong className="text-white font-semibold">Hardware Supply</strong>,{' '}
                    <strong className="text-white font-semibold">National STEM Competitions</strong>, and{' '}
                    <strong className="text-white font-semibold">Cryptographically Verifiable Digital Credentials</strong>.
                  </p>

                  <div className="flex flex-wrap items-center gap-4 pt-2 text-xs font-black tracking-widest uppercase text-[#F5D77B]">
                    <span>INNOVATE</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9A52B]" />
                    <span>EDUCATE</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D9A52B]" />
                    <span>EMPOWER</span>
                    <span className="text-slate-600">|</span>
                    <span className="text-cyan-300">{YARA_OFFICIAL_DOMAIN}</span>
                  </div>
                </div>

                {/* Live Booth Scan QR Card */}
                <div className="lg:col-span-4">
                  <div className="p-6 rounded-3xl bg-[#06143F]/90 border-2 border-[#D9A52B]/60 shadow-2xl text-center space-y-4">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-[#F5D77B]">
                      <QrCode className="w-4 h-4" />
                      <span>Scan at Our Booth</span>
                    </div>
                    <div className="bg-white p-3 rounded-2xl inline-block shadow-lg border-2 border-[#D9A52B]">
                      <img src={siteQrUrl} alt="Scan to open www.yaria.tech" className="w-44 h-44 object-contain" />
                    </div>
                    <div>
                      <div className="text-base font-black text-white">{YARA_OFFICIAL_DOMAIN}</div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Experience the live platform on your phone right now
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* SLIDE 1: THE PROBLEM & OPPORTUNITY */}
            {slide === 1 && (
              <motion.div
                key="slide-1"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.3 }}
                className="space-y-8"
              >
                <div className="space-y-2">
                  <span className="text-xs font-black uppercase tracking-widest text-[#F5D77B]">
                    02 • The Challenge &amp; Solution
                  </span>
                  <h2 className="text-3xl sm:text-5xl font-black tracking-tight">
                    Bridging Africa’s Practical Robotics &amp; AI Divide
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {[
                    {
                      tag: 'Challenge 01',
                      problem: 'Theory-Heavy STEM',
                      solution: 'Structured Hands-On Robotics LMS',
                      detail:
                        'Multi-tier progression from foundational circuits & Arduino/ESP32 to MicroPython, C++, Edge AI, and autonomous navigation — optimized for low-bandwidth schools.',
                      icon: Cpu
                    },
                    {
                      tag: 'Challenge 02',
                      problem: 'Fragmented Hardware & Mentorship',
                      solution: 'Integrated Kit Shop & Mentor Portal',
                      detail:
                        'Schools charter official chapters, source genuine starter kits and sensors directly, and connect 1-on-1 with verified STEM mentors tracked via audited stipends.',
                      icon: ShoppingBag
                    },
                    {
                      tag: 'Challenge 03',
                      problem: 'Unverifiable Paper Certificates',
                      solution: 'QR-Verified Vector Accreditation',
                      detail:
                        'Every learner and educator receives a tamper-resistant digital diploma with repeating microtext security watermarks and live database verification at www.yaria.tech/verify.',
                      icon: ShieldCheck
                    }
                  ].map(card => {
                    const Icon = card.icon;
                    return (
                      <div
                        key={card.tag}
                        className="p-7 rounded-3xl bg-white/[0.04] border border-white/10 space-y-4 flex flex-col justify-between"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-widest text-[#F5D77B]">
                              {card.tag}
                            </span>
                            <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-400/30 flex items-center justify-center text-cyan-300">
                              <Icon className="w-5 h-5" />
                            </div>
                          </div>
                          <div className="text-xs font-bold text-rose-300 line-through opacity-80">
                            {card.problem}
                          </div>
                          <h3 className="text-xl font-black text-white">{card.solution}</h3>
                          <p className="text-sm text-slate-300 leading-relaxed">{card.detail}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {/* SLIDE 2: FULL-STACK ARCHITECTURE */}
            {slide === 2 && (
              <motion.div
                key="slide-2"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.3 }}
                className="space-y-8"
              >
                <div className="space-y-2">
                  <span className="text-xs font-black uppercase tracking-widest text-[#F5D77B]">
                    03 • Production Platform Architecture
                  </span>
                  <h2 className="text-3xl sm:text-5xl font-black tracking-tight">
                    3 Role-Secured Portals. One Unified Cloud Ecosystem.
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="p-7 rounded-3xl bg-gradient-to-b from-blue-950/70 to-[#06143F] border border-blue-500/30 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-blue-500/20 text-cyan-300 flex items-center justify-center">
                      <Bot className="w-6 h-6" />
                    </div>
                    <h3 className="text-xl font-black">1. General Member Portal</h3>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Email or Member ID login (`YARA-2026-XXXX`). Grants access to interactive Robotics &amp; AI Academy modules, quizzes, AI for Educators Bootcamp, and downloadable credentials.
                    </p>
                  </div>

                  <div className="p-7 rounded-3xl bg-gradient-to-b from-amber-950/40 to-[#06143F] border border-[#D9A52B]/40 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#D9A52B]/20 text-[#F5D77B] flex items-center justify-center">
                      <Users className="w-6 h-6" />
                    </div>
                    <h3 className="text-xl font-black">2. Verified Mentor Portal</h3>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Dedicated workspace for STEM engineers &amp; trainers: mentee requests, live session logging, transparent stipend tracking, and official downloadable stipend slips.
                    </p>
                  </div>

                  <div className="p-7 rounded-3xl bg-gradient-to-b from-emerald-950/40 to-[#06143F] border border-emerald-500/30 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                      <Layers className="w-6 h-6" />
                    </div>
                    <h3 className="text-xl font-black">3. Executive Admin Console</h3>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Role-isolated governance console hidden from regular members: visual SVG Certificate Designer, categorized unlock hub, bulk CSV→ZIP generation, chapters, competitions &amp; finance audit ledger.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}

            {/* SLIDE 3: LIVE FLAGSHIP FEATURE — VECTOR CERTIFICATES & QR VERIFICATION */}
            {slide === 3 && (
              <motion.div
                key="slide-3"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.3 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-5 space-y-5">
                  <span className="text-xs font-black uppercase tracking-widest text-[#F5D77B]">
                    04 • Live Flagship Innovation
                  </span>
                  <h2 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight">
                    Tamper-Proof Vector Credentials &amp; Live QR Verification
                  </h2>
                  <ul className="space-y-3 text-sm text-slate-300">
                    {[
                      '19-layer interactive SVG Designer with drag, resize, layers, undo/redo & 300 DPI PDF export',
                      'Continuous microtext security watermark (“YARA • INNOVATE. EDUCATE. EMPOWER.”)',
                      'Zero-duplicate sequential Credential IDs stored in Supabase with Valid / Revoked / Expired status',
                      'Instant public verification at www.yaria.tech/verify with full scan audit logging',
                      'One-click Bulk CSV upload → automated ZIP archive of print-ready A4 PDFs'
                    ].map(item => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <Link
                      to="/verify"
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Test Live Verification</span>
                    </Link>
                    <Link
                      to="/admin?tab=certificates_studio"
                      className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 border border-white/15"
                    >
                      <Award className="w-4 h-4 text-[#F5D77B]" />
                      <span>Open Designer Studio</span>
                    </Link>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <div className="p-3 rounded-2xl bg-[#06143F] border-2 border-[#D9A52B]/60 shadow-2xl">
                    <YaraVectorCertificateRenderer
                      design={demoCertificateDesign}
                      certificateNumber="YARA-AI-EDU-2026-0001"
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {/* SLIDE 4: IMPACT & INSTITUTIONAL GOVERNANCE */}
            {slide === 4 && (
              <motion.div
                key="slide-4"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.3 }}
                className="space-y-8"
              >
                <div className="space-y-2">
                  <span className="text-xs font-black uppercase tracking-widest text-[#F5D77B]">
                    05 • National Footprint &amp; Governance
                  </span>
                  <h2 className="text-3xl sm:text-5xl font-black tracking-tight">
                    Built for Scale, Accountability &amp; Inclusive Impact
                  </h2>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { value: '1,200+', label: 'Youth & Educators Reached', sub: 'Across Zimbabwe & SADC' },
                    { value: '14+', label: 'Provincial STEM Hubs', sub: 'Harare, Chinhoyi & Rural Chapters' },
                    { value: '50 / 50', label: 'Gender Parity Mandate', sub: '2 Boys + 2 Girls Competition Rule' },
                    { value: '100%', label: 'Audited & Safeguarded', sub: 'Treasury Ledger + Child Protection' }
                  ].map(stat => (
                    <div
                      key={stat.label}
                      className="p-6 rounded-3xl bg-white/[0.04] border border-white/10 space-y-2"
                    >
                      <div className="text-3xl sm:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-[#F5D77B]">
                        {stat.value}
                      </div>
                      <div className="text-sm font-bold text-white">{stat.label}</div>
                      <div className="text-xs text-slate-400">{stat.sub}</div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-5 rounded-2xl bg-[#06143F]/80 border border-blue-500/20 space-y-1.5">
                    <div className="font-black text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Trophy className="w-4 h-4" /> National Championships
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      Micromouse Autonomous Maze &amp; National Robotics Arena with live digital judging and verified certificates.
                    </p>
                  </div>
                  <div className="p-5 rounded-2xl bg-[#06143F]/80 border border-blue-500/20 space-y-1.5">
                    <div className="font-black text-[#F5D77B] uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 className="w-4 h-4" /> AI for Educators Bootcamp
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      Equipping primary &amp; secondary teachers with practical AI pedagogy tools and nationally verifiable accreditation.
                    </p>
                  </div>
                  <div className="p-5 rounded-2xl bg-[#06143F]/80 border border-blue-500/20 space-y-1.5">
                    <div className="font-black text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" /> Safeguarding &amp; Equity
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      Dedicated Child Safeguarding reporting portal and underserved rural school scholarship access built into onboarding.
                    </p>
                  </div>
                </div>
              </motion.div>
            )}

            {/* SLIDE 5: PARTNER WITH YARA AT ECONET E-NOVATION EXPO */}
            {slide === 5 && (
              <motion.div
                key="slide-5"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.3 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-8 space-y-6">
                  <span className="text-xs font-black uppercase tracking-widest text-[#F5D77B]">
                    06 • Strategic Collaboration
                  </span>
                  <h2 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
                    Partner With YARA to Power Zimbabwe’s Next Generation of Engineers
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    {[
                      {
                        title: 'Telecom & Connectivity Partners',
                        desc: 'Zero-rated STEM LMS access for rural schools & EcoCash-enabled kit procurement.'
                      },
                      {
                        title: 'Corporate Sponsors & CSR',
                        desc: 'Sponsor regional school robotics chapters, hardware starter kits & Arena 2026.'
                      },
                      {
                        title: 'Schools & Universities',
                        desc: 'Charter an accredited YARA chapter and upskill teachers via AI for Educators.'
                      },
                      {
                        title: 'Development Agencies',
                        desc: 'Transparent M&E impact ledger with 50/50 gender parity & rural equity tracking.'
                      }
                    ].map(p => (
                      <div key={p.title} className="p-4 rounded-2xl bg-white/[0.04] border border-white/10">
                        <div className="font-black text-white">{p.title}</div>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">{p.desc}</p>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-slate-300 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-cyan-400" />
                      {YARA_OFFICIAL_DOMAIN}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-emerald-400" />
                      inforyaraorg@gmail.com
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Phone className="w-4 h-4 text-[#F5D77B]" />
                      +263 78 895 3986
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-4">
                  <div className="p-6 rounded-3xl bg-[#06143F]/90 border-2 border-[#D9A52B]/60 shadow-2xl text-center space-y-4">
                    <div className="text-[11px] font-black uppercase tracking-widest text-[#F5D77B]">
                      Partner / Connect Instantly
                    </div>
                    <div className="bg-white p-3 rounded-2xl inline-block border-2 border-[#D9A52B]">
                      <img src={partnerQrUrl} alt="Partner with YARA" className="w-44 h-44 object-contain" />
                    </div>
                    <Link
                      to="/partners"
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] text-[#06143F] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5"
                    >
                      <span>Open Partnership Portal</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* ================= BOTTOM NAVIGATION & LIVE DEMO LAUNCHER ================= */}
      <footer className="relative z-20 px-4 sm:px-8 py-3.5 border-t border-white/10 bg-[#06143F]/85 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-3">
        {/* Quick Live Demo Links for Booth Presenters */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          <span className="text-slate-400 uppercase tracking-wider text-[10px] mr-1">Live Demo:</span>
          <Link to="/learn" className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-cyan-300 border border-white/10">
            Academy LMS
          </Link>
          <Link to="/verify" className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-emerald-300 border border-white/10">
            Verify QR Cert
          </Link>
          <Link to="/shop" className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-amber-300 border border-white/10">
            Hardware Shop
          </Link>
          <Link to="/events/ai-for-educators" className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-blue-300 border border-white/10">
            AI for Educators
          </Link>
        </div>

        {/* Prev / Slide Counter / Next */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSlide(s => (s - 1 + TOTAL_SLIDES) % TOTAL_SLIDES)}
            className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>

          <span className="text-xs font-mono font-bold text-[#F5D77B]">
            {slide + 1} / {TOTAL_SLIDES}
          </span>

          <button
            type="button"
            onClick={() => setSlide(s => (s + 1) % TOTAL_SLIDES)}
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#258BE8] to-[#073B91] hover:brightness-110 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
}
