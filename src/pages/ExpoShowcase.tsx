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
  Globe,
  ShieldCheck,
  Users,
  Sparkles,
  ArrowUpRight,
  CheckCircle2,
  Phone,
  Mail,
  QrCode,
  GraduationCap,
  MapPin,
  Rocket,
  HeartHandshake,
  Images,
  BookOpen,
  Building2,
  Compass
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ASSETS } from '../constants/assets';
import { useQrCode } from '../utils/qrCodeHelper';
import { YaraVectorCertificateRenderer } from '../components/certificates/YaraVectorCertificateRenderer';
import { createDefaultYaraDesign } from '../services/yaraCertificateStudioService';
import { YARA_OFFICIAL_BASE_URL, YARA_OFFICIAL_DOMAIN } from '../types/certificateDesigner';
import { HeyYaraVoiceAssistant } from '../components/expo/HeyYaraVoiceAssistant';

const TOTAL_SLIDES = 5;

export default function ExpoShowcase() {
  const [slide, setSlide] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Scannable QR codes for every key visitor action
  const siteQrUrl = useQrCode(YARA_OFFICIAL_BASE_URL, {
    width: 240,
    darkColor: '#06143F',
    lightColor: '#FFFFFF'
  });
  const impactGalleryQrUrl = useQrCode(`${YARA_OFFICIAL_BASE_URL}/impact-gallery`, {
    width: 220,
    darkColor: '#06143F',
    lightColor: '#FFFFFF'
  });
  const joinQrUrl = useQrCode(`${YARA_OFFICIAL_BASE_URL}/auth?mode=register`, {
    width: 220,
    darkColor: '#06143F',
    lightColor: '#FFFFFF'
  });
  const partnerQrUrl = useQrCode(`${YARA_OFFICIAL_BASE_URL}/partners`, {
    width: 220,
    darkColor: '#06143F',
    lightColor: '#FFFFFF'
  });
  const fundQrUrl = useQrCode(`${YARA_OFFICIAL_BASE_URL}/donate`, {
    width: 220,
    darkColor: '#06143F',
    lightColor: '#FFFFFF'
  });

  const demoCertificateDesign = useMemo(
    () =>
      createDefaultYaraDesign({
        category: 'robotics-embedded',
        certificateTitle: 'CERTIFICATE OF COMPLETION',
        programmeSubtitle: 'ONLINE ROBOTICS & ENGINEERING SHORT COURSE ACCREDITATION',
        recipientName: 'Rukarwa Kiriana',
        institution: 'Chinhoyi University of Technology (CUT) Chapter',
        province: 'Mashonaland West Province',
        achievement: 'Distinction in Applied Robotics & Embedded Engineering',
        certificateNumber: 'YARA-ROB-2026-0001',
        issueDate: '20 September 2026',
        hideInstitution: false
      }),
    []
  );

  // Keyboard navigation (Arrows + F for fullscreen, ignored while typing in voice input)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable) {
        return;
      }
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

  // Kiosk Auto-Play Mode (rotates every 10 seconds for booth screens)
  useEffect(() => {
    if (!autoPlay) return;
    const timer = setInterval(() => {
      setSlide(s => (s + 1) % TOTAL_SLIDES);
    }, 10000);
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
    } catch { }
  };

  const slideTitles = [
    'About YARA & CUT HQ',
    'How Our System Works',
    'Our Impact & Gallery',
    'The Future of YARA',
    'Join, Partner or Fund Us'
  ];

  return (
    <div className="min-h-screen bg-[#040B24] text-white flex flex-col justify-between relative overflow-hidden font-sans selection:bg-[#D9A52B] selection:text-[#06143F]">
      {/* Ambient Corporate Lighting */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_65%_at_50%_-15%,rgba(37,139,232,0.22),rgba(4,11,36,0))] pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-[520px] h-[520px] bg-[#D9A52B]/10 rounded-full blur-[160px] pointer-events-none" />
      <div className="absolute top-1/3 -left-32 w-[420px] h-[420px] bg-[#073B91]/25 rounded-full blur-[140px] pointer-events-none" />

      {/* ================= TOP EXHIBITION HEADER ================= */}
      <header className="relative z-20 px-4 sm:px-8 py-3 border-b border-white/10 bg-[#06143F]/85 backdrop-blur-md flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-full bg-white p-0.5 border border-[#D9A52B] overflow-hidden shadow-md">
              <img src={ASSETS.LOGO} alt="YARA" className="w-full h-full object-contain rounded-full" />
            </div>
            <div className="w-9 h-9 rounded-xl bg-white p-0.5 border border-blue-400/50 overflow-hidden shadow-md">
              <img
                src={ASSETS.CUT_LOGO}
                alt="Chinhoyi University of Technology (CUT)"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="hidden sm:block">
              <div className="text-sm font-black tracking-wider text-white leading-none">
                YARA <span className="text-[#F5D77B]">• CUT HQ</span>
              </div>
              <div className="text-[10px] font-bold text-cyan-300 tracking-widest uppercase mt-0.5">
                {YARA_OFFICIAL_DOMAIN}
              </div>
            </div>
          </Link>
        </div>

        {/* Slide Progress Pills */}
        <div className="hidden lg:flex items-center gap-1.5">
          {slideTitles.map((title, idx) => (
            <button
              key={title}
              type="button"
              onClick={() => setSlide(idx)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${slide === idx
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
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${autoPlay
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
              }`}
            title="Auto-rotate slides for exhibition screen"
          >
            {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{autoPlay ? 'Kiosk ON' : 'Kiosk Loop'}</span>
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
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-10 py-6 sm:py-8">
        <div className="w-full max-w-6xl">
          <AnimatePresence mode="wait">
            {/* ============================================================
                SLIDE 1: IDENTITY, CUT HEADQUARTERS & GROWTH BEYOND BORDERS
               ============================================================ */}
            {slide === 0 && (
              <motion.div
                key="slide-0"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.3 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-8 space-y-5">
                  {/* Official Headquarters & CUT Co-Brand Strip */}
                  <div className="inline-flex flex-wrap items-center gap-3 px-4 py-2 rounded-2xl bg-white/5 border border-[#D9A52B]/40">
                    <div className="w-11 h-11 rounded-xl bg-white p-1 flex items-center justify-center shadow-md shrink-0">
                      <img
                        src={ASSETS.CUT_LOGO}
                        alt="Chinhoyi University of Technology"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="text-left">
                      <div className="text-[10px] font-black uppercase tracking-widest text-[#F5D77B] flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        <span>Official Headquarters</span>
                      </div>
                      <div className="text-xs sm:text-sm font-black text-white">
                        Chinhoyi University of Technology (CUT) — Growing Across Zimbabwe &amp; Beyond
                      </div>
                    </div>
                  </div>

                  <h1 className="text-4xl sm:text-6xl font-black tracking-tight uppercase leading-[0.98]">
                    YOUNG AFRICANS<br />
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#258BE8] via-cyan-300 to-[#F5D77B]">
                      ROBOTICS ASSOCIATION
                    </span>
                  </h1>

                  <p className="text-base sm:text-lg text-slate-300 font-light max-w-2xl leading-relaxed">
                    Born and headquartered at <strong className="text-white font-semibold">Chinhoyi University of Technology (CUT)</strong>, YARA is expanding across <strong className="text-white font-semibold">every province of Zimbabwe and into Africa</strong> — equipping students, educators, and innovators with practical robotics, online engineering short courses, verified digital certificates, and school/university chapters.
                  </p>

                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-black tracking-widest uppercase text-[#F5D77B]">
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
                    <div className="flex items-center justify-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-white p-1 border-2 border-[#D9A52B] overflow-hidden">
                        <img src={ASSETS.LOGO} alt="YARA" className="w-full h-full object-contain rounded-full" />
                      </div>
                      <div className="w-12 h-12 rounded-xl bg-white p-1 border border-blue-400/50 overflow-hidden">
                        <img src={ASSETS.CUT_LOGO} alt="CUT" className="w-full h-full object-contain" />
                      </div>
                    </div>
                    <div className="bg-white p-3 rounded-2xl inline-block shadow-lg border-2 border-[#D9A52B]">
                      <img src={siteQrUrl} alt="Scan to open www.yaria.tech" className="w-40 h-40 object-contain" />
                    </div>
                    <div>
                      <div className="text-base font-black text-white flex items-center justify-center gap-1.5">
                        <QrCode className="w-4 h-4 text-[#F5D77B]" />
                        <span>{YARA_OFFICIAL_DOMAIN}</span>
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Scan to explore our platform, courses &amp; chapters live
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ============================================================
                SLIDE 2: HOW OUR SYSTEM WORKS (ONLINE SHORT COURSES, CERTIFICATES & CHAPTER ADVANTAGES)
               ============================================================ */}
            {slide === 1 && (
              <motion.div
                key="slide-1"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="space-y-1">
                  <span className="text-xs font-black uppercase tracking-widest text-[#F5D77B]">
                    02 • How Our System Works
                  </span>
                  <h2 className="text-2xl sm:text-4xl font-black tracking-tight">
                    Online Tech &amp; Engineering Short Courses, Verified Certificates &amp; YARA Chapters
                  </h2>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left: How It Works + Online Certificates */}
                  <div className="lg:col-span-6 space-y-4">
                    <div className="p-5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                      <div className="flex items-center gap-2 text-cyan-300 font-black text-xs uppercase tracking-wider">
                        <BookOpen className="w-4 h-4" />
                        <span>Earn Certificates Online (Tech &amp; Engineering Short Courses)</span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                        Learners, university students, and educators anywhere can register on <strong className="text-white">www.yaria.tech</strong>, complete self-paced <strong className="text-cyan-300">online tech &amp; engineering short courses</strong> (Robotics, Embedded Systems, Python/C++, IoT, and AI for Educators), pass practical quizzes, and earn <strong className="text-[#F5D77B]">official QR-verified certificates</strong> authenticated against our live database.
                      </p>
                      <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-bold text-center">
                        <div className="p-2 rounded-xl bg-blue-500/15 border border-blue-400/20 text-blue-200">
                          1. Sign Up Online
                        </div>
                        <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/20 text-cyan-200">
                          2. Complete Course
                        </div>
                        <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-400/20 text-[#F5D77B]">
                          3. Earn QR Cert
                        </div>
                      </div>
                    </div>

                    {/* Advantages of Having a YARA Chapter */}
                    <div className="p-5 rounded-2xl bg-gradient-to-br from-[#06143F] to-[#073B91]/40 border border-[#D9A52B]/40 space-y-3">
                      <div className="flex items-center gap-2 text-[#F5D77B] font-black text-xs uppercase tracking-wider">
                        <GraduationCap className="w-4 h-4" />
                        <span>Advantages of Having a YARA Chapter at Your School / University</span>
                      </div>
                      <ul className="space-y-2 text-xs text-slate-200">
                        {[
                          'Access to robotics starter kits, sensors, ESP32 boards & practical lab guidance',
                          '1-on-1 mentorship from YARA engineering mentors across chapters in Zimbabwe & beyond, plus accredited STEM trainers',
                          'Direct qualification into National Robotics Championships & innovation expos',
                          'Members earn globally verifiable online tech & engineering certificates',
                          '50/50 gender equity support & rural underserved scholarship access'
                        ].map(adv => (
                          <li key={adv} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{adv}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Right: Live Verified Vector Certificate Preview */}
                  <div className="lg:col-span-6 space-y-3">
                    <div className="p-2.5 rounded-2xl bg-[#06143F] border-2 border-[#D9A52B]/60 shadow-2xl">
                      <YaraVectorCertificateRenderer
                        design={demoCertificateDesign}
                        certificateNumber="YARA-ROB-2026-0001"
                      />
                    </div>
                    <div className="flex items-center justify-between px-1 text-[11px] text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span>Every online short-course certificate includes a live verification QR code</span>
                      </span>
                      <Link to="/verify" className="text-cyan-300 hover:underline font-bold">
                        Test Verify →
                      </Link>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ============================================================
                SLIDE 3: OUR IMPACT & DIRECT IMPACT GALLERY LINK + QR
               ============================================================ */}
            {slide === 2 && (
              <motion.div
                key="slide-2"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-xs font-black uppercase tracking-widest text-[#F5D77B]">
                      03 • Proven Real-World Impact
                    </span>
                    <h2 className="text-2xl sm:text-4xl font-black tracking-tight">
                      From Chinhoyi University of Technology to All of Zimbabwe
                    </h2>
                  </div>

                  <Link
                    to="/impact-gallery"
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] hover:brightness-105 text-[#06143F] font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shrink-0"
                  >
                    <Images className="w-4 h-4" />
                    <span>Visit Our Impact Gallery</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </Link>
                </div>

                {/* Metrics Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { value: 'Zimbabwe & Beyond', label: 'Active Chapter Network', sub: 'High Schools, Universities & Community Hubs' },
                    { value: 'Rural & Urban', label: 'Offline & Shared-PC Ready', sub: 'Zero smartphone or email needed in school labs' },
                    { value: '50 / 50', label: 'Gender Parity Standard', sub: 'Equal girl & boy engineering teams' },
                    { value: '100%', label: 'Verifiable Credentials', sub: 'Online short courses + QR validation' }
                  ].map(stat => (
                    <div
                      key={stat.label}
                      className="p-5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-1"
                    >
                      <div className="text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-[#F5D77B]">
                        {stat.value}
                      </div>
                      <div className="text-xs font-bold text-white">{stat.label}</div>
                      <div className="text-[11px] text-slate-400">{stat.sub}</div>
                    </div>
                  ))}
                </div>

                {/* Real Field Photos + Scannable Impact Gallery QR */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {ASSETS.OUTREACH.slice(0, 4).map((imgUrl, idx) => (
                      <Link
                        key={imgUrl}
                        to="/impact-gallery"
                        className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-white/15 bg-slate-900"
                      >
                        <img
                          src={imgUrl}
                          alt={`YARA Impact Field Session ${idx + 1}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                        <span className="absolute bottom-2 left-2 text-[10px] font-bold text-white">
                          Field Impact #{idx + 1}
                        </span>
                      </Link>
                    ))}
                  </div>

                  <div className="lg:col-span-4 p-4 rounded-2xl bg-[#06143F]/90 border border-[#D9A52B]/50 flex items-center gap-4">
                    <div className="bg-white p-2 rounded-xl border border-[#D9A52B] shrink-0">
                      <img
                        src={impactGalleryQrUrl}
                        alt="Scan for YARA Impact Gallery"
                        className="w-24 h-24 object-contain"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="text-xs font-black text-[#F5D77B] uppercase tracking-wider">
                        Scan for Impact Gallery
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        See real photos of our school outreaches, robotics builds &amp; workshops across Zimbabwe.
                      </p>
                      <Link
                        to="/impact-gallery"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-300 hover:underline"
                      >
                        <span>www.yaria.tech/impact-gallery</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ============================================================
                SLIDE 4: THE FUTURE OF YARA
               ============================================================ */}
            {slide === 3 && (
              <motion.div
                key="slide-3"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.3 }}
                className="space-y-8"
              >
                <div className="space-y-2">
                  <span className="text-xs font-black uppercase tracking-widest text-[#F5D77B]">
                    04 • The Future of YARA
                  </span>
                  <h2 className="text-3xl sm:text-5xl font-black tracking-tight">
                    From Chinhoyi University of Technology to All of Zimbabwe &amp; Beyond
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {[
                    {
                      phase: 'Phase 1 • Now',
                      title: 'CUT Headquarters & Online Academy',
                      icon: Building2,
                      accent: 'border-cyan-400/40 text-cyan-300',
                      points: [
                        'Anchored at Chinhoyi University of Technology (CUT) innovation hub',
                        'Scaling online engineering & tech short courses with instant QR certificates',
                        'Training educators nationwide through AI for Educators masterclasses'
                      ]
                    },
                    {
                      phase: 'Phase 2 • Nationwide',
                      title: 'A YARA Chapter in Every District of Zimbabwe',
                      icon: Compass,
                      accent: 'border-[#D9A52B]/50 text-[#F5D77B]',
                      points: [
                        'Chartered school & university chapters across all 10 provinces',
                        'Affordable local robotics kits & low-bandwidth offline learning access',
                        'Annual National Robotics Championship uniting urban & rural innovators'
                      ]
                    },
                    {
                      phase: 'Phase 3 • Beyond Borders',
                      title: 'Pan-African Robotics & Engineering Network',
                      icon: Rocket,
                      accent: 'border-emerald-400/40 text-emerald-300',
                      points: [
                        'Expanding university & youth chapters across SADC and continental Africa',
                        'Industry R&D pipelines connecting student hardware prototypes to markets',
                        'Globally trusted www.yaria.tech engineering micro-credentials'
                      ]
                    }
                  ].map(step => {
                    const Icon = step.icon;
                    return (
                      <div
                        key={step.phase}
                        className={`p-6 rounded-3xl bg-[#06143F]/75 border ${step.accent.split(' ')[0]} space-y-4`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-[11px] font-black uppercase tracking-widest ${step.accent.split(' ')[1]}`}>
                            {step.phase}
                          </span>
                          <Icon className={`w-5 h-5 ${step.accent.split(' ')[1]}`} />
                        </div>
                        <h3 className="text-xl font-black text-white leading-snug">{step.title}</h3>
                        <ul className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
                          {step.points.map(pt => (
                            <li key={pt} className="flex items-start gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {/* ============================================================
                SLIDE 5: JOIN, PARTNER OR FUND US — 3 SCANNABLE QR CODES
               ============================================================ */}
            {slide === 4 && (
              <motion.div
                key="slide-4"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="text-center space-y-2 max-w-3xl mx-auto">
                  <span className="text-xs font-black uppercase tracking-widest text-[#F5D77B]">
                    05 • Be Part of the Movement
                  </span>
                  <h2 className="text-3xl sm:text-5xl font-black tracking-tight">
                    Join Us, Partner With Us, or Fund the Next Generation
                  </h2>
                  <p className="text-sm text-slate-300">
                    Scan any QR code below with your phone camera right now to get involved with YARA (Headquartered at Chinhoyi University of Technology).
                  </p>
                </div>

                {/* 3 Scannable Action QR Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {[
                    {
                      title: 'Join YARA',
                      subtitle: 'Students, Educators & Innovators',
                      desc: 'Take online tech & engineering short courses, earn verified certificates, or launch a YARA Chapter.',
                      qr: joinQrUrl,
                      to: '/auth?mode=register',
                      cta: 'Join Free Now',
                      border: 'border-cyan-400/50',
                      btn: 'bg-cyan-500 hover:bg-cyan-400 text-slate-950',
                      icon: Users
                    },
                    {
                      title: 'Partner With Us',
                      subtitle: 'Universities, Schools & Corporates',
                      desc: 'Co-host robotics labs, connect mentors, integrate zero-rated STEM learning, or charter chapters.',
                      qr: partnerQrUrl,
                      to: '/partners',
                      cta: 'Become a Partner',
                      border: 'border-[#D9A52B]/60',
                      btn: 'bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] text-[#06143F]',
                      icon: HeartHandshake
                    },
                    {
                      title: 'Fund & Sponsor Impact',
                      subtitle: 'Donors, NGOs & CSR Programs',
                      desc: 'Sponsor robotics starter kits, rural school scholarships, and provincial hubs across Zimbabwe.',
                      qr: fundQrUrl,
                      to: '/donate',
                      cta: 'Fund a Chapter / Kit',
                      border: 'border-emerald-400/50',
                      btn: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
                      icon: Award
                    }
                  ].map(card => {
                    const Icon = card.icon;
                    return (
                      <div
                        key={card.title}
                        className={`p-5 rounded-3xl bg-[#06143F]/90 border-2 ${card.border} shadow-xl flex flex-col items-center text-center justify-between gap-4`}
                      >
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#F5D77B]">
                            <Icon className="w-4 h-4" />
                            <span>{card.title}</span>
                          </div>
                          <div className="text-[11px] font-semibold text-cyan-200">{card.subtitle}</div>
                        </div>

                        <div className="bg-white p-2.5 rounded-2xl border-2 border-[#D9A52B] shadow-md">
                          <img src={card.qr} alt={`Scan to ${card.title}`} className="w-36 h-36 object-contain" />
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed">{card.desc}</p>

                        <Link
                          to={card.to}
                          className={`w-full py-2.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition ${card.btn}`}
                        >
                          <span>{card.cta}</span>
                          <ArrowUpRight className="w-4 h-4" />
                        </Link>
                      </div>
                    );
                  })}
                </div>

                {/* Bottom Contact + CUT HQ Badge */}
                <div className="flex flex-wrap items-center justify-center gap-5 pt-1 text-xs text-slate-300 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#F5D77B]" />
                    HQ: Chinhoyi University of Technology (CUT), Zimbabwe
                  </span>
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
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* ================= LIVE "HEY YARA" HANDS-FREE VOICE ASSISTANT ================= */}
      <HeyYaraVoiceAssistant
        onNavigateSlide={(idx) => {
          setAutoPlay(false);
          setSlide(idx);
        }}
        onNextSlide={() => setSlide(s => (s + 1) % TOTAL_SLIDES)}
        onPrevSlide={() => setSlide(s => (s - 1 + TOTAL_SLIDES) % TOTAL_SLIDES)}
      />

      {/* ================= BOTTOM NAVIGATION BAR ================= */}
      <footer className="relative z-20 px-4 sm:px-8 py-3 border-t border-white/10 bg-[#06143F]/85 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          <Link to="/learn" className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-cyan-300 border border-white/10">
            Online Courses
          </Link>
          <Link to="/chapters" className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-[#F5D77B] border border-white/10">
            YARA Chapters
          </Link>
          <Link to="/impact-gallery" className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-emerald-300 border border-white/10">
            Impact Gallery
          </Link>
          <Link to="/partners" className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-blue-300 border border-white/10">
            Partner / Fund
          </Link>
        </div>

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
