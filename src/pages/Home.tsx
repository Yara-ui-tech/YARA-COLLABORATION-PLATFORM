import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  BookOpen, 
  GraduationCap, 
  ArrowRight, 
  ChevronRight,
  Sparkles,
  ShieldCheck,
  ArrowUpRight,
  ShoppingBag,
  Bot,
  ThumbsUp,
  Presentation,
  Award,
  CheckCircle2,
  Building2,
  ExternalLink,
  Calendar,
  MapPin
} from 'lucide-react';
import {
  ECONET_EXPO_DATES_LABEL,
  ECONET_EXPO_REGISTER_DISPLAY,
  ECONET_EXPO_REGISTER_URL,
  ECONET_EXPO_VENUE,
  isEconetExpoActive
} from '../utils/econetExpoCampaign';
import { DynamicSectionRenderer } from '../components/DynamicSectionRenderer';
import { OrganizationPost } from '../types/organizationPosts';
import { getOrganizationPosts } from '../services/organizationPostsService';
import { getLiveTotalModulesCount } from '../services/unifiedCourseService';
import { supabase } from '../lib/supabase';
import { likesService } from '../services/likesService';
import { useAuth } from '../components/AuthContext';
import { YARA_OFFICIAL_DOMAIN } from '../types/certificateDesigner';

export default function Home() {
  const { user, profile } = useAuth();
  const [recentPosts, setRecentPosts] = useState<OrganizationPost[]>([]);
  const [moduleCount, setModuleCount] = useState<number>(0);
  const [liveStats, setLiveStats] = useState<{ members: number | null; chaptersAndHubs: number | null }>({
    members: null,
    chaptersAndHubs: null
  });
  const [likedPostIds, setLikedPostIds] = useState<string[]>([]);
  const showEconetExpo = isEconetExpoActive();
  const userEmail = (user?.email || profile?.email || '').toLowerCase().trim();
  const isAdmin =
    profile?.role === 'admin' ||
    userEmail === 'manongwasimbarashe394@gmail.com' ||
    userEmail === 'goyaracorp@gmail.com';

  useEffect(() => {
    async function loadFeed() {
      try {
        const posts = await getOrganizationPosts();
        if (posts && posts.length > 0) {
          const slice = posts.slice(0, 3);
          const liked: string[] = [];
          const hydrated = slice.map(p => {
            if (likesService.isLiked('post', p.id, profile?.id, profile?.email)) {
              liked.push(p.id);
            }
            const count = likesService.getLikeCount('post', p.id, p.likes_count || 0);
            return { ...p, likes_count: count };
          });
          setRecentPosts(hydrated);
          setLikedPostIds(liked);

          likesService.syncUserLikes('post', slice.map(p => p.id), profile?.id, profile?.email).then(() => {
            const recheck = slice.filter(p => likesService.isLiked('post', p.id, profile?.id, profile?.email)).map(p => p.id);
            setLikedPostIds(recheck);
          });
        }
      } catch {}
    }

    async function loadModuleStats() {
      try {
        const [count, profRes, chapRes, hubRes] = await Promise.all([
          getLiveTotalModulesCount(),
          supabase.from('profiles').select('id', { count: 'exact', head: true }),
          supabase.from('chapters').select('id', { count: 'exact', head: true }),
          supabase.from('school_digital_hubs').select('id', { count: 'exact', head: true })
        ]);
        setModuleCount(count);
        const membersCount = typeof profRes.count === 'number' ? profRes.count : null;
        const chCount = typeof chapRes.count === 'number' ? chapRes.count : 0;
        const hbCount = typeof hubRes.count === 'number' ? hubRes.count : 0;
        setLiveStats({
          members: membersCount,
          chaptersAndHubs: typeof chapRes.count === 'number' || typeof hubRes.count === 'number' ? chCount + hbCount : null
        });
      } catch {}
    }

    loadFeed();
    loadModuleStats();

    const unsubscribe = likesService.subscribeToLikes(({ contentType, contentId, isLiked, count }) => {
      if (contentType === 'post' || contentType === 'news') {
        setLikedPostIds(prev => isLiked ? Array.from(new Set([...prev, contentId])) : prev.filter(id => id !== contentId));
        setRecentPosts(prev => prev.map(p => p.id === contentId ? { ...p, likes_count: count } : p));
      }
    });

    return () => unsubscribe();
  }, [profile?.id]);

  const handleLikePost = async (postId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const post = recentPosts.find(p => p.id === postId);
    const initialCount = post?.likes_count || 0;
    const result = await likesService.toggleLike('post', postId, initialCount, profile?.id, profile?.email);
    setLikedPostIds(prev => result.isLiked ? Array.from(new Set([...prev, postId])) : prev.filter(id => id !== postId));
    setRecentPosts(prev => prev.map(p => p.id === postId ? { ...p, likes_count: result.count } : p));
  };

  return (
    <div className="bg-[#040B24] text-white font-sans selection:bg-[#D9A52B] selection:text-[#06143F]">
      
      {/* =========================================================================
          1. EXECUTIVE HERO — EXHIBITION & INVESTOR PRESENTATION GRADE
         ========================================================================= */}
      <section className="relative min-h-[86vh] flex items-center justify-center overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_75%_at_50%_-20%,rgba(37,139,232,0.24),rgba(4,11,36,0))] pointer-events-none" />
        <div className="absolute top-1/4 -left-32 w-96 h-96 bg-[#073B91]/25 rounded-full blur-[130px] pointer-events-none" />
        <div className="absolute bottom-10 -right-32 w-96 h-96 bg-[#D9A52B]/12 rounded-full blur-[140px] pointer-events-none" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-18 text-center relative z-10 space-y-8">
          
          {/* Featured Econet E-Novate Expo Pill (Auto-expires after 9 Dec 2026) */}
          {showEconetExpo && (
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Link
                to="/events/econet-enovate-expo"
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-[#C8102E]/90 to-[#073B91]/90 hover:brightness-110 border border-[#F5D77B]/60 text-white text-xs font-black tracking-wider uppercase transition shadow-lg shadow-red-600/20"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#F5D77B]" />
                <span>Econet E-Novate Expo • 8–9 Dec 2026 • Get Your YARA Tag</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* Primary High-Impact Headline */}
          <div className="space-y-4">
            <p className="text-xs font-black tracking-[0.26em] uppercase text-cyan-300">
              Young Africans Robotics Association • {YARA_OFFICIAL_DOMAIN}
            </p>
            <h1 className="text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-black tracking-tighter uppercase leading-[0.95] text-white">
              INNOVATE LOCAL.<br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#258BE8] via-cyan-300 to-[#F5D77B]">
                BUILD GLOBAL.
              </span>
            </h1>
            <p className="max-w-2xl mx-auto text-base sm:text-lg text-slate-300 font-light tracking-wide leading-relaxed pt-1">
              Africa’s full-stack ecosystem for <span className="text-white font-semibold">Robotics &amp; AI Education</span>,{' '}
              <span className="text-white font-semibold">Hardware Supply</span>, and{' '}
              <span className="text-white font-semibold">QR-Verified Technical Accreditation</span>.
            </p>
          </div>

          {/* Confident, Executive CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
            <Link
              to="/learn"
              className="w-full sm:w-auto px-8 py-4 rounded-full bg-gradient-to-r from-[#258BE8] to-[#073B91] hover:brightness-110 text-white font-black text-xs uppercase tracking-widest transition-all duration-300 shadow-xl shadow-blue-600/25 flex items-center justify-center gap-2 group cursor-pointer"
            >
              <Bot className="w-4 h-4 text-white" />
              <span>Enter Robotics Academy</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>

            {isAdmin && (
              <Link
                to="/expo"
                className="w-full sm:w-auto px-8 py-4 rounded-full bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] hover:brightness-105 text-[#06143F] font-black text-xs uppercase tracking-widest transition-all duration-300 shadow-xl shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Presentation className="w-4 h-4" />
                <span>Launch Expo Deck</span>
              </Link>
            )}

            <Link
              to="/verify"
              className="w-full sm:w-auto px-7 py-4 rounded-full bg-white/5 hover:bg-white/10 text-white border border-white/15 font-bold text-xs uppercase tracking-widest transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Verify Credential</span>
            </Link>
          </div>

          {/* Executive Impact Telemetry Strip (Real Live Database Metrics) */}
          <div className="pt-12 grid grid-cols-2 md:grid-cols-4 gap-6 max-w-4xl mx-auto border-t border-white/10 text-left">
            <div>
              <p className="text-3xl font-black text-white tracking-tight">
                {liveStats.members !== null ? liveStats.members : 'Live'}
              </p>
              <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold mt-0.5">Registered Members</p>
            </div>
            <div>
              <p className="text-3xl font-black text-white tracking-tight">
                {liveStats.chaptersAndHubs !== null ? liveStats.chaptersAndHubs : 'Live'}
              </p>
              <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold mt-0.5">Chapters &amp; Digital Hubs</p>
            </div>
            <div>
              <p className="text-3xl font-black text-[#F5D77B] tracking-tight">50 / 50</p>
              <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold mt-0.5">Gender Parity Rule</p>
            </div>
            <div>
              <p className="text-3xl font-black text-cyan-300 tracking-tight">
                {moduleCount > 0 ? `${moduleCount}` : 'QR'}
              </p>
              <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold mt-0.5">
                {moduleCount > 0 ? 'Accredited Modules' : 'Verified Credentials'}
              </p>
            </div>
          </div>

        </div>
      </section>

      {/* =========================================================================
          1B. ECONET E-NOVATE EXPO 2026 MARKETING & YARA TAG SPOTLIGHT
          (Automatically expires and disappears after 9 December 2026)
         ========================================================================= */}
      {showEconetExpo && (
        <section className="py-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-[#06143F] via-[#0B2A6B] to-[#3B0A1A] border-2 border-[#D9A52B]/50 p-6 sm:p-8 shadow-2xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-black uppercase tracking-wider">
                <span className="px-2.5 py-0.5 rounded-full bg-[#E51937] text-white">
                  Free Registration
                </span>
                <span className="text-[#F5D77B] flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> {ECONET_EXPO_DATES_LABEL}
                </span>
                <span className="text-slate-300 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-red-400" /> {ECONET_EXPO_VENUE}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Join YARA at the Econet E-Novate Expo 2026!
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Register for <strong className="text-white">FREE</strong> on <strong className="text-cyan-300">{ECONET_EXPO_REGISTER_DISPLAY}</strong>, sign up as a <strong className="text-white">Full YARA Member</strong> to claim your <strong className="text-[#F5D77B]">“I Am Attending on Behalf of YARA” Tag</strong> &amp; 2-year Digital Member ID Card now, and unlock your official <strong className="text-cyan-300">Certificate of Representation</strong> starting <strong className="text-white">8 December 2026</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={ECONET_EXPO_REGISTER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#C8102E] to-[#EE1E3A] hover:brightness-110 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-red-600/30"
              >
                <span>Register Free</span>
                <ExternalLink className="w-4 h-4" />
              </a>
              <Link
                to="/events/econet-enovate-expo"
                className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] hover:brightness-105 text-[#06143F] font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg"
              >
                <Award className="w-4 h-4" />
                <span>Get My YARA Tag</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* =========================================================================
          2. EASY 3-STEP START FOR STUDENTS (Especially Rural & First-Time Users)
         ========================================================================= */}
      <section className="pt-12 pb-4 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-white/5 border border-white/10 p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
            <div>
              <span className="text-[11px] font-black uppercase tracking-widest text-cyan-300">
                Simple &amp; Easy To Use
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white mt-0.5">
                New Here? Follow These 3 Simple Steps
              </h2>
            </div>
            <Link
              to="/digital-hub"
              className="text-xs font-bold text-[#F5D77B] hover:underline flex items-center gap-1"
            >
              <span>Using a shared school computer? Sign in with PIN here</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                step: '1',
                title: 'Join or Sign In Easily',
                desc: 'Create a free account with your school chapter, or sign in on a school lab computer using just your Student Number & 4-digit PIN.',
                cta: 'Sign In / Join',
                to: '/auth?mode=register'
              },
              {
                step: '2',
                title: 'Open Simple Lessons',
                desc: 'Learn step-by-step computer skills, coding, and robotics in plain language — works even with slow or offline school internet.',
                cta: 'Open Lessons',
                to: '/learn'
              },
              {
                step: '3',
                title: 'Ask Your Career Helper',
                desc: 'Get easy guidance on what skills to learn next, how to solve homework, and find real scholarships or internships.',
                cta: 'Open Career Helper',
                to: '/talent-passport'
              }
            ].map(item => (
              <Link
                key={item.step}
                to={item.to}
                className="p-5 rounded-2xl bg-[#06143F]/80 hover:bg-[#06143F] border border-white/10 hover:border-cyan-400/50 transition flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-2">
                  <span className="w-7 h-7 rounded-full bg-cyan-400 text-slate-950 font-black text-xs inline-flex items-center justify-center">
                    {item.step}
                  </span>
                  <h3 className="text-base font-black text-white">{item.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
                </div>
                <span className="text-xs font-bold text-cyan-300 inline-flex items-center gap-1 group-hover:gap-2 transition-all">
                  {item.cta} <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          2B. CORE ECOSYSTEM PILLARS (3 Clean Architectural Cards)
         ========================================================================= */}
      <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-[11px] font-black uppercase tracking-[0.22em] text-[#F5D77B]">
              Integrated STEM Infrastructure
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight mt-1">
              Built for Schools, Innovators &amp; Industry
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md">
            Role-secured Member, Mentor, and Executive Admin portals engineered for real-world African classrooms.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link
            to="/learn"
            className="group relative p-8 rounded-3xl bg-[#06143F]/60 border border-white/10 hover:border-[#258BE8]/60 hover:bg-[#06143F] transition-all duration-300 flex flex-col justify-between space-y-8"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#258BE8]/15 border border-[#258BE8]/30 flex items-center justify-center text-cyan-300">
                <BookOpen className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-black text-white tracking-tight group-hover:text-cyan-300 transition-colors">
                Robotics &amp; AI Academy
              </h3>
              <p className="text-xs text-slate-300 font-light leading-relaxed">
                Structured curriculum from foundational electronics to embedded MicroPython, C++, AI for Educators, and accredited graduation.
              </p>
            </div>
            <div className="pt-4 flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-cyan-300 group-hover:gap-2.5 transition-all">
              <span>Enter Academy</span>
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            to="/shop"
            className="group relative p-8 rounded-3xl bg-[#06143F]/60 border border-white/10 hover:border-emerald-400/60 hover:bg-[#06143F] transition-all duration-300 flex flex-col justify-between space-y-8"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-black text-white tracking-tight group-hover:text-emerald-300 transition-colors">
                Hardware &amp; Kits Supply
              </h3>
              <p className="text-xs text-slate-300 font-light leading-relaxed">
                Genuine robotics starter kits, ESP32 microcontrollers, ultrasonic sensors, actuators, and electronic lab kits for school clubs.
              </p>
            </div>
            <div className="pt-4 flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-emerald-300 group-hover:gap-2.5 transition-all">
              <span>Explore Shop</span>
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            to="/chapters"
            className="group relative p-8 rounded-3xl bg-[#06143F]/60 border border-white/10 hover:border-[#D9A52B]/60 hover:bg-[#06143F] transition-all duration-300 flex flex-col justify-between space-y-8"
          >
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#D9A52B]/15 border border-[#D9A52B]/30 flex items-center justify-center text-[#F5D77B]">
                <GraduationCap className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-black text-white tracking-tight group-hover:text-[#F5D77B] transition-colors">
                Chapters &amp; National Arena
              </h3>
              <p className="text-xs text-slate-300 font-light leading-relaxed">
                Charter an official robotics club at your school or university with mentorship, 50/50 gender equity, and national qualifiers.
              </p>
            </div>
            <div className="pt-4 flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#F5D77B] group-hover:gap-2.5 transition-all">
              <span>Explore Chapters</span>
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </Link>
        </div>
      </section>

      {/* =========================================================================
          3. STRATEGIC PARTNERSHIP & EXHIBITION CTA BANNER
         ========================================================================= */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-[#06143F] via-[#073B91] to-[#06143F] border border-[#D9A52B]/40 p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-2xl">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-[#F5D77B]">
              <Building2 className="w-3.5 h-3.5" />
              <span>Corporate, Telco &amp; Institutional Partnerships</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Scaling Robotics &amp; AI Education Across Zimbabwe
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
              Connect with our executive team to sponsor school robotics kits, provincial hubs, or zero-rated rural STEM learning across Zimbabwe.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isAdmin && (
              <Link
                to="/expo"
                className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] hover:brightness-105 text-[#06143F] font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg"
              >
                <Presentation className="w-4 h-4" />
                <span>Launch Expo Deck</span>
              </Link>
            )}
            <Link
              to="/partners"
              className="px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-bold text-xs uppercase tracking-wider flex items-center gap-2"
            >
              <span>Partner With Us</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* =========================================================================
          5. OFFICIAL DISPATCHES (Only if published)
         ========================================================================= */}
      {recentPosts && recentPosts.length > 0 && (
        <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <h2 className="text-xs font-black tracking-widest uppercase text-slate-400">Official Dispatches</h2>
            <Link to="/posts" className="text-xs font-bold text-cyan-300 hover:text-white flex items-center gap-1 transition-colors">
              <span>All News</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {recentPosts.map((post) => (
              <Link 
                key={post.id} 
                to="/posts"
                className="group p-6 rounded-2xl bg-[#06143F]/50 border border-white/10 hover:border-white/20 transition space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-bold text-[#F5D77B]">{post.category || 'Announcement'}</span>
                    <span>{new Date(post.created_at).toLocaleDateString()}</span>
                  </div>
                  <h3 className="text-sm font-bold text-white group-hover:text-cyan-300 transition-colors line-clamp-2">
                    {post.title}
                  </h3>
                  <p className="text-xs text-slate-400 line-clamp-2 font-light">
                    {post.content}
                  </p>
                </div>
                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                  <div className="group-hover:text-white flex items-center gap-1 transition-colors">
                    <span>Read update</span>
                    <ChevronRight className="w-3 h-3" />
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleLikePost(post.id, e)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      likedPostIds.includes(post.id)
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-white/5 text-slate-300 hover:text-white hover:bg-white/10'
                    }`}
                    title={likedPostIds.includes(post.id) ? 'Unlike post' : 'Like post'}
                  >
                    <ThumbsUp className={`w-3.5 h-3.5 ${likedPostIds.includes(post.id) ? 'fill-current' : ''}`} />
                    <span>{post.likes_count || 0}</span>
                  </button>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Dynamic Sections from Admin if configured */}
      <DynamicSectionRenderer page="home" />
    </div>
  );
}
