import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Cpu,
  Code,
  Brain,
  Wifi,
  BookOpen,
  Zap,
  Users,
  Trophy,
  GraduationCap,
  Award,
  Calendar,
  Building2,
  Handshake,
} from 'lucide-react';
import { OrganizationPost } from '../types/organizationPosts';
import { getOrganizationPosts } from '../services/organizationPostsService';
import { getLiveTotalModulesCount } from '../services/unifiedCourseService';
import { supabase } from '../lib/supabase';
import { ASSETS } from '../constants/assets';

export default function Home() {
  const [recentPosts, setRecentPosts] = useState<OrganizationPost[]>([]);
  const [moduleCount, setModuleCount] = useState<number>(0);
  const [liveStats, setLiveStats] = useState<{
    members: number | null;
    chapters: number | null;
    hubs: number | null;
  }>({ members: null, chapters: null, hubs: null });

  useEffect(() => {
    let active = true;
    async function loadHomeData() {
      try {
        const [posts, count, profRes, chapRes, hubRes] = await Promise.all([
          getOrganizationPosts().catch(() => []),
          getLiveTotalModulesCount().catch(() => 0),
          supabase.from('profiles').select('id', { count: 'exact', head: true }),
          supabase.from('chapters').select('id', { count: 'exact', head: true }),
          supabase.from('school_digital_hubs').select('id', { count: 'exact', head: true }),
        ]);

        if (!active) return;
        setRecentPosts(Array.isArray(posts) ? posts.slice(0, 3) : []);
        setModuleCount(count);
        setLiveStats({
          members: typeof profRes.count === 'number' ? profRes.count : null,
          chapters: typeof chapRes.count === 'number' ? chapRes.count : null,
          hubs: typeof hubRes.count === 'number' ? hubRes.count : null,
        });
      } catch {}
    }
    loadHomeData();
    return () => {
      active = false;
    };
  }, []);

  const programmes = [
    { title: 'Robotics & Automation', desc: 'Hands-on building, control systems, and mechanical design.', icon: Cpu },
    { title: 'Electronics & Embedded', desc: 'Circuits, sensors, microcontrollers, and practical labs.', icon: Zap },
    { title: 'Programming & Software', desc: 'Coding foundations, web apps, and problem solving.', icon: Code },
    { title: 'Artificial Intelligence', desc: 'Responsible AI, data literacy, and classroom tools.', icon: Brain },
    { title: 'Internet of Things', desc: 'Connected devices solving local community challenges.', icon: Wifi },
    { title: 'Digital Literacy', desc: 'Essential computer skills for first-time learners.', icon: BookOpen },
  ];

  const opportunities = [
    { title: 'Mentorship Network', desc: 'Connect with experienced engineers and STEM educators.', icon: Users, to: '/mentorship' },
    { title: 'Competitions & Challenges', desc: 'Participate in online and national robotics challenges.', icon: Trophy, to: '/competitions' },
    { title: 'Workshops & Events', desc: 'Join bootcamps, exhibitions, and chapter training.', icon: Calendar, to: '/events' },
    { title: 'Scholarships & Hubs', desc: 'Free digital access for underserved rural schools.', icon: GraduationCap, to: '/digital-hub' },
  ];

  return (
    <div className="bg-[#FFFFFF] text-[#18243A]">
      {/* 1. INSTITUTIONAL HERO */}
      <section className="bg-[#101E48] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2.5 bg-white/10 border border-white/15 rounded-full px-3.5 py-1.5 text-xs font-medium text-blue-100">
                <img src={ASSETS.LOGO} alt="YARA" className="w-5 h-5 rounded-full bg-white p-0.5 object-contain" />
                <span>Young Africans Robotics Association</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight text-white">
                Empowering Africa&apos;s Next Generation of Innovators.
              </h1>

              <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed max-w-2xl">
                A connected digital campus where school students, university learners, teachers, mentors, and alumni across Zimbabwe and Africa learn robotics, collaborate in chapters, and build solutions for the future.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/auth?mode=register"
                  className="px-6 py-3 rounded-lg bg-[#3475C8] hover:bg-[#174A9C] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <span>Join YARA</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/programs"
                  className="px-6 py-3 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-semibold transition-colors"
                >
                  Explore Programmes
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden border border-white/15 bg-[#263C70] aspect-[4/3]">
                <img
                  src="/images/yaria-rural-hub-1.jpg"
                  alt="YARA students learning robotics and computing"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = ASSETS.HERO_BG;
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ABOUT YARA */}
      <section className="bg-[#FFFFFF] py-14 sm:py-16 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#3475C8]">About YARA</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#101E48] mt-1">
              One Connected STEM Ecosystem
            </h2>
          </div>
          <div className="lg:col-span-8 space-y-4 text-sm sm:text-base text-[#68758B] leading-relaxed">
            <p>
              The Young Africans Robotics Association (YARA) equips young people with practical skills in robotics, engineering, coding, and artificial intelligence—regardless of location or background.
            </p>
            <p>
              Through school chapters, university hubs, mentor networks, and our self-service Student Portal, learners progress from first-time computer literacy to building real innovations and mentoring the next generation.
            </p>
            <div className="pt-1">
              <Link to="/about" className="text-sm font-semibold text-[#174A9C] hover:underline inline-flex items-center gap-1">
                <span>Read more about our mission</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 3. PROGRAMMES */}
      <section className="bg-[#F5F7FB] py-14 sm:py-16 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#3475C8]">YARA Academy</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#101E48] mt-1">Programmes</h2>
            </div>
            <Link to="/learn" className="text-sm font-semibold text-[#174A9C] hover:underline inline-flex items-center gap-1">
              <span>Open Learning Academy</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {programmes.map(p => {
              const Icon = p.icon;
              return (
                <div
                  key={p.title}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5"
                >
                  <Icon className="w-5 h-5 text-[#3475C8]" />
                  <h3 className="text-base font-bold text-[#101E48]">{p.title}</h3>
                  <p className="text-sm text-[#68758B] leading-relaxed">{p.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. OPPORTUNITIES */}
      <section className="bg-[#FFFFFF] py-14 sm:py-16 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#3475C8]">Get Involved</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#101E48] mt-1">Opportunities</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {opportunities.map(item => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.title}
                  to={item.to}
                  className="bg-white border border-slate-200 hover:border-[#3475C8] rounded-xl p-5 space-y-2 transition-colors"
                >
                  <Icon className="w-5 h-5 text-[#3475C8]" />
                  <h3 className="text-sm font-bold text-[#101E48]">{item.title}</h3>
                  <p className="text-xs text-[#68758B] leading-relaxed">{item.desc}</p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. VERIFIED LIVE IMPACT (real database counts only) */}
      <section className="bg-[#F5F7FB] py-14 sm:py-16 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#3475C8]">Live Database Records</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#101E48] mt-1">Our Network Impact</h2>
            </div>
            <Link to="/impact" className="text-sm font-semibold text-[#174A9C] hover:underline inline-flex items-center gap-1">
              <span>View Impact Report</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-[#68758B]">Registered Members</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#101E48] mt-1">
                {liveStats.members !== null ? liveStats.members.toLocaleString() : '—'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-[#68758B]">Chapters</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#101E48] mt-1">
                {liveStats.chapters !== null ? liveStats.chapters.toLocaleString() : '—'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-[#68758B]">School Digital Hubs</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#101E48] mt-1">
                {liveStats.hubs !== null ? liveStats.hubs.toLocaleString() : '—'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-[#68758B]">Learning Modules</p>
              <p className="text-2xl sm:text-3xl font-bold text-[#101E48] mt-1">
                {moduleCount > 0 ? moduleCount.toLocaleString() : '—'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. RECENT ANNOUNCEMENTS & NEWS (only when real posts exist) */}
      {recentPosts.length > 0 && (
        <section className="bg-[#FFFFFF] py-14 sm:py-16 border-b border-slate-200/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#3475C8]">Updates</p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#101E48] mt-1">News &amp; Announcements</h2>
              </div>
              <Link to="/posts" className="text-sm font-semibold text-[#174A9C] hover:underline inline-flex items-center gap-1">
                <span>View All Updates</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {recentPosts.map(post => (
                <Link
                  key={post.id}
                  to="/posts"
                  className="bg-white border border-slate-200 hover:border-[#3475C8] rounded-xl overflow-hidden transition-colors flex flex-col"
                >
                  {post.image_url && (
                    <img
                      src={post.image_url}
                      alt={post.title}
                      className="w-full h-44 object-cover bg-[#F5F7FB]"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <div className="p-5 space-y-2">
                    <h3 className="text-sm font-bold text-[#101E48] line-clamp-2">{post.title}</h3>
                    <p className="text-xs text-[#68758B] line-clamp-3">{post.content}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7. QUICK INSTITUTIONAL LINKS */}
      <section className="bg-[#FFFFFF] py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-3 gap-5">
          <Link to="/chapters" className="flex items-start gap-3 p-5 rounded-xl border border-slate-200 hover:border-[#3475C8] transition-colors">
            <Building2 className="w-5 h-5 text-[#3475C8] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-[#101E48]">Chapters Directory</h3>
              <p className="text-xs text-[#68758B] mt-0.5">Find or establish a school, university, or community chapter.</p>
            </div>
          </Link>
          <Link to="/verify" className="flex items-start gap-3 p-5 rounded-xl border border-slate-200 hover:border-[#3475C8] transition-colors">
            <Award className="w-5 h-5 text-[#3475C8] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-[#101E48]">Verify a Certificate</h3>
              <p className="text-xs text-[#68758B] mt-0.5">Confirm authenticity of official YARA credentials online.</p>
            </div>
          </Link>
          <Link to="/partners" className="flex items-start gap-3 p-5 rounded-xl border border-slate-200 hover:border-[#3475C8] transition-colors">
            <Handshake className="w-5 h-5 text-[#3475C8] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-[#101E48]">Partners &amp; Sponsors</h3>
              <p className="text-xs text-[#68758B] mt-0.5">Collaborate with YARA to expand STEM access across Africa.</p>
            </div>
          </Link>
        </div>
      </section>

      {/* 8. FINAL CALL TO ACTION */}
      <section className="bg-[#174A9C] text-white py-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Ready to Start Your Innovation Journey?
          </h2>
          <p className="text-sm sm:text-base text-blue-100">
            Join YARA as a student, educator, mentor, or institutional partner.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              to="/admissions"
              className="px-6 py-3 rounded-lg bg-white text-[#101E48] hover:bg-blue-50 text-sm font-semibold transition-colors"
            >
              Apply for Membership
            </Link>
            <Link
              to="/chapters"
              className="px-6 py-3 rounded-lg bg-[#101E48] hover:bg-[#101E48]/90 text-white text-sm font-semibold transition-colors"
            >
              Establish a Chapter
            </Link>
            <Link
              to="/contact"
              className="px-6 py-3 rounded-lg border border-white/40 hover:bg-white/10 text-white text-sm font-semibold transition-colors"
            >
              Partner With Us
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
