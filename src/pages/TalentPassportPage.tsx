import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Award,
  BookOpen,
  Briefcase,
  Send,
  ShieldCheck,
  FileText,
  CreditCard,
  CheckCircle2,
  MapPin,
  Cpu,
  AlertCircle,
  Loader2,
  Compass
} from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import {
  CaimexRequestPayload,
  CaimexResponsePayload,
  RegionalTaskSubmission,
  YouthOpportunityRecord
} from '../types/yariaEcosystem';
import {
  listTaskSubmissions,
  listYouthOpportunities,
  requestCaimexGuidance
} from '../services/yariaEcosystemService';
import { fetchCoursesFromDatabase, getAllCourses } from '../services/unifiedCourseService';
import { ASSETS } from '../constants/assets';

const CAIMEX_FEATURES: Array<{
  id: CaimexRequestPayload['feature'];
  label: string;
  placeholder: string;
}> = [
  {
    id: 'career_guidance',
    label: 'Career Guidance',
    placeholder: 'Ask about becoming a robotics engineer, web developer, or IoT technician in Zimbabwe...'
  },
  {
    id: 'skills_gap',
    label: 'Skills Gap Analysis',
    placeholder: 'Which skills should I learn next to qualify for embedded systems or AI internships?'
  },
  {
    id: 'opportunity_match',
    label: 'Opportunity Match',
    placeholder: 'Match my current skills with real YARIA scholarships, internships, and hackathons.'
  },
  {
    id: 'digital_tutor',
    label: 'Digital Tutor',
    placeholder: 'Explain how an ESP32 reads a soil moisture sensor step by step.'
  },
  {
    id: 'assignment_help',
    label: 'Assignment Coach',
    placeholder: 'Help me structure my school smart-irrigation project report without writing fake results.'
  },
  {
    id: 'cv_builder',
    label: 'CV & Profile Builder',
    placeholder: 'Draft a concise youth CV summary highlighting my YARIA robotics projects and skills.'
  }
];

export default function TalentPassportPage() {
  const { user, profile } = useAuth();
  const [courses, setCourses] = useState<Array<{ id: string; title: string; category?: string }>>([]);
  const [opportunities, setOpportunities] = useState<YouthOpportunityRecord[]>([]);
  const [submissions, setSubmissions] = useState<RegionalTaskSubmission[]>([]);

  // CAIMEX AI State
  const [feature, setFeature] = useState<CaimexRequestPayload['feature']>('career_guidance');
  const [prompt, setPrompt] = useState('');
  const [customSkillsInput, setCustomSkillsInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResponse, setAiResponse] = useState<CaimexResponsePayload | null>(null);

  const loadPassportData = useCallback(async () => {
    const [oppList, subList] = await Promise.all([
      listYouthOpportunities(),
      listTaskSubmissions()
    ]);
    setOpportunities(oppList);
    setSubmissions(subList);

    let courseList = getAllCourses();
    if (courseList.length === 0) {
      try {
        courseList = await fetchCoursesFromDatabase();
      } catch {}
    }
    const grounded =
      courseList.length > 0
        ? courseList.slice(0, 12).map(c => ({ id: c.id, title: c.title, category: c.category }))
        : [
            { id: 'academy-digital-literacy', title: 'YARIA Digital Literacy & Computer Foundations', category: 'Digital Literacy' },
            { id: 'academy-python-coding', title: 'Python & Web Development Pathway', category: 'Coding' },
            { id: 'academy-robotics-iot', title: 'Robotics, Arduino, ESP32 & IoT Engineering', category: 'Robotics & IoT' },
            { id: 'academy-ai-data', title: 'Artificial Intelligence & Data Literacy for Youth', category: 'AI & Data' }
          ];
    setCourses(grounded);
  }, []);

  useEffect(() => {
    loadPassportData();
  }, [loadPassportData]);

  const memberSkills = React.useMemo(() => {
    const base = Array.isArray(profile?.skills) ? profile.skills : ['Digital Literacy', 'Robotics', 'Python'];
    const extra = customSkillsInput
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    return Array.from(new Set([...base, ...extra]));
  }, [profile?.skills, customSkillsInput]);

  const handleAskCaimex = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeMeta = CAIMEX_FEATURES.find(f => f.id === feature)!;
    const finalPrompt = prompt.trim() || activeMeta.placeholder;
    setAiLoading(true);
    try {
      const result = await requestCaimexGuidance({
        feature,
        prompt: finalPrompt,
        skills: memberSkills,
        interests: Array.isArray(profile?.interests) ? profile.interests : ['Robotics', 'AI', 'Web Development'],
        province: profile?.province || 'Zimbabwe',
        educationLevel: profile?.role || 'Youth Learner',
        groundedCourses: courses,
        groundedOpportunities: opportunities.map(o => ({
          id: o.id,
          title: o.title,
          organisation: o.organisation_name,
          type: o.opportunity_type,
          skills: o.required_skills,
          province: o.province
        }))
      });
      setAiResponse(result);
    } finally {
      setAiLoading(false);
    }
  };

  const recommendedOpps = React.useMemo(() => {
    if (!aiResponse) return [];
    const set = new Set(aiResponse.recommendedOpportunityIds);
    return opportunities.filter(o => set.has(o.id));
  }, [aiResponse, opportunities]);

  const recommendedCourses = React.useMemo(() => {
    if (!aiResponse) return [];
    const set = new Set(aiResponse.recommendedCourseIds);
    return courses.filter(c => set.has(c.id));
  }, [aiResponse, courses]);

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Hero */}
      <div className="bg-gradient-to-r from-[#04183B] via-[#0B2C6B] to-[#0E3F8A] text-white py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-400/20 border border-cyan-300/30 text-cyan-200 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              Your Potential · Your Pathway · Your Future
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
              YARIA Youth Talent Passport & CAIMEX AI Advisor
            </h1>
            <p className="text-blue-100 text-sm sm:text-base">
              Verified digital skills, chapter identity, completed projects, and grounded AI career coaching backed
              strictly by real YARIA Digital Academy courses and verified partner opportunities.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/profile"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/15 transition"
            >
              <CreditCard className="w-4 h-4" />
              Digital Membership ID
            </Link>
            <Link
              to="/learn"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-sm transition"
            >
              <BookOpen className="w-4 h-4" />
              YARIA Digital Academy
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Talent Passport Summary */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="relative h-44 overflow-hidden">
              <img
                src={ASSETS.YARIA_ECOSYSTEM.YOUTH_ROBOTICS_TEAM}
                alt="YARIA youth innovators collaborating on a robotics rover"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#04183B]/85 via-[#04183B]/20 to-transparent flex items-end p-4">
                <span className="text-xs font-bold text-cyan-200">
                  Hands-on Robotics, Coding &amp; Verified Skills Portfolio
                </span>
              </div>
            </div>
            <div className="p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider text-indigo-600">
                  Verified YARIA Skills Passport
                </div>
                <h2 className="text-xl font-black text-slate-900 mt-0.5">
                  {profile?.display_name || user?.email?.split('@')[0] || 'YARIA Youth Innovator'}
                </h2>
                <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {profile?.province || 'Zimbabwe'}
                  </span>
                  {(profile as any)?.chapter_name && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 font-bold">
                      Chapter: {(profile as any).chapter_name}
                    </span>
                  )}
                </div>
              </div>
              <ShieldCheck className="w-8 h-8 text-emerald-600 shrink-0" />
            </div>

            <div>
              <div className="text-xs font-bold text-slate-700 mb-2">Verified & Self-Reported Skills</div>
              <div className="flex flex-wrap gap-1.5">
                {memberSkills.map(sk => (
                  <span
                    key={sk}
                    className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 text-xs font-bold border border-indigo-100"
                  >
                    {sk}
                  </span>
                ))}
              </div>
              <input
                type="text"
                value={customSkillsInput}
                onChange={e => setCustomSkillsInput(e.target.value)}
                placeholder="Add skills to test CAIMEX matching (e.g., ESP32, HTML, Data)"
                className="mt-3 w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 text-center">
              <div className="p-3 rounded-xl bg-slate-50">
                <div className="text-lg font-black text-slate-900">{courses.length}</div>
                <div className="text-[11px] text-slate-500 font-semibold">Academy Courses</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <div className="text-lg font-black text-slate-900">{submissions.length}</div>
                <div className="text-[11px] text-slate-500 font-semibold">Lab Projects</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <div className="text-lg font-black text-slate-900">{opportunities.length}</div>
                <div className="text-[11px] text-slate-500 font-semibold">Live Opportunities</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Link
                to="/verify-certificate"
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold text-center inline-flex items-center justify-center gap-1.5"
              >
                <Award className="w-3.5 h-3.5" />
                Verify Certificates
              </Link>
              <Link
                to="/digital-hub"
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold text-center inline-flex items-center justify-center gap-1.5"
              >
                <Cpu className="w-3.5 h-3.5" />
                School Lab Portal
              </Link>
            </div>
            </div>
          </div>

          {/* Grounded Opportunities Quick List */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-blue-700" />
                Verified Opportunities Pool
              </h3>
              <Link to="/organisations" className="text-xs font-bold text-indigo-600 hover:underline">
                View All
              </Link>
            </div>
            {opportunities.slice(0, 4).map(o => (
              <div key={o.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                <div className="text-xs font-bold text-slate-900">{o.title}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {o.organisation_name} · {o.province}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: CAIMEX AI Youth Advisor */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-white flex items-center justify-center">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black text-slate-900">CAIMEX AI Career, Skills & Study Advisor</h2>
                <p className="text-xs text-slate-500">
                  Server-side privacy-minimized AI · Strictly grounded in real YARIA courses & opportunities
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 text-[11px] font-bold">
              PII-Minimized
            </span>
          </div>

          {/* Feature Mode Pills */}
          <div className="flex flex-wrap gap-2">
            {CAIMEX_FEATURES.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFeature(item.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  feature === item.id
                    ? 'bg-[#04183B] text-white border-[#04183B]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleAskCaimex} className="space-y-3">
            <textarea
              rows={3}
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              placeholder={CAIMEX_FEATURES.find(f => f.id === feature)?.placeholder}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                Safety filter active: personal emails, phone numbers, and IDs are stripped before AI calls.
              </span>
              <button
                type="submit"
                disabled={aiLoading}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm inline-flex items-center gap-2 transition disabled:opacity-60 shrink-0"
              >
                {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Ask CAIMEX
              </button>
            </div>
          </form>

          {aiResponse && (
            <div className="space-y-4 pt-3 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold ${
                    aiResponse.mode === 'caimex_live'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {aiResponse.mode === 'caimex_live' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5" />
                  )}
                  {aiResponse.mode === 'caimex_live'
                    ? 'Live CAIMEX API Response'
                    : 'Grounded Local Advisor (CAIMEX API Credentials Pending)'}
                </span>
                <span className="text-slate-400">{aiResponse.latencyMs} ms</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                {aiResponse.reply}
              </div>

              {aiResponse.disclaimer && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  {aiResponse.disclaimer}
                </p>
              )}

              {recommendedCourses.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-black uppercase tracking-wider text-slate-600">
                    Grounded Academy Courses Matched
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {recommendedCourses.map(c => (
                      <Link
                        key={c.id}
                        to="/learn"
                        className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/50 hover:bg-indigo-50 transition"
                      >
                        <div className="text-xs font-bold text-indigo-950">{c.title}</div>
                        <div className="text-[11px] text-indigo-700 mt-0.5">{c.category || 'YARIA Digital Academy'}</div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {recommendedOpps.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-black uppercase tracking-wider text-slate-600">
                    Grounded Verified Opportunities Matched
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {recommendedOpps.map(o => (
                      <div key={o.id} className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50">
                        <div className="text-xs font-bold text-emerald-950">{o.title}</div>
                        <div className="text-[11px] text-emerald-800 mt-0.5">
                          {o.organisation_name} · {o.opportunity_type}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
