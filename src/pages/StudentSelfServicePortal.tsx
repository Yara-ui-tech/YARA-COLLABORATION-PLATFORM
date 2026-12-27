import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  BookOpen,
  Calendar,
  Award,
  CreditCard,
  GraduationCap,
  Users,
  Trophy,
  FolderOpen,
  MessageSquare,
  HelpCircle,
  IdCard,
  ArrowRight,
  Loader2,
  ShieldCheck,
  Clock,
  FileText,
} from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { supabase } from '../lib/supabase';
import {
  AcademicCalendarEntry,
  FinancialStatementLine,
  StudentResultRecord,
  getStudentFinancialStatement,
  listAcademicCalendarEntries,
  listStudentPublishedResults,
} from '../services/yaraInstitutionService';

type PortalTab = 'overview' | 'programmes' | 'timetable' | 'results' | 'finance' | 'certificates';

const PROGRAMME_LEVELS = [
  { level: 'Level 1 – Foundation', desc: 'Digital literacy, computer skills, robotics basics & safety.' },
  { level: 'Level 2 – Intermediate', desc: 'Coding, Arduino, sensors, electronics & introductory AI.' },
  { level: 'Level 3 – Advanced', desc: 'IoT systems, embedded design, web/app engineering & data.' },
  { level: 'Level 4 – Specialisation & Innovation', desc: 'Autonomous robotics, research projects & entrepreneurship.' },
];

export default function StudentSelfServicePortal() {
  const { user, profile } = useAuth();
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [loading, setLoading] = useState(true);

  const [courses, setCourses] = useState<any[]>([]);
  const [calendar, setCalendar] = useState<AcademicCalendarEntry[]>([]);
  const [results, setResults] = useState<StudentResultRecord[]>([]);
  const [finance, setFinance] = useState<{
    lines: FinancialStatementLine[];
    totalCharges: number;
    totalPayments: number;
    balance: number;
  }>({ lines: [], totalCharges: 0, totalPayments: 0, balance: 0 });
  const [certificates, setCertificates] = useState<any[]>([]);

  const userEmail = profile?.email || user?.email || '';

  useEffect(() => {
    let active = true;
    async function loadPortalData() {
      setLoading(true);
      try {
        const [courseRes, calList, resultList, finData, certRes] = await Promise.all([
          supabase.from('courses').select('id, title, description, category, level').limit(24),
          listAcademicCalendarEntries(),
          listStudentPublishedResults(user?.id, userEmail),
          getStudentFinancialStatement(user?.id, userEmail),
          user?.id
            ? supabase
                .from('certificates')
                .select('id, certificate_number, course_title, issue_date, grade')
                .eq('user_id', user.id)
                .order('issue_date', { ascending: false })
            : Promise.resolve({ data: [] }),
        ]);

        if (!active) return;
        setCourses(Array.isArray(courseRes.data) ? courseRes.data : []);
        setCalendar(calList);
        setResults(resultList);
        setFinance(finData);
        setCertificates(Array.isArray((certRes as any)?.data) ? (certRes as any).data : []);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPortalData();
    return () => {
      active = false;
    };
  }, [user?.id, userEmail]);

  const quickLinks = [
    { label: 'My Profile', to: '/profile', icon: User },
    { label: 'E-Learning Academy', to: '/learn', icon: BookOpen },
    { label: 'Digital Library', to: '/resources', icon: FolderOpen },
    { label: 'Competitions', to: '/competitions', icon: Trophy },
    { label: 'Clubs & Chapters', to: '/chapters', icon: Users },
    { label: 'Mentorship', to: '/mentorship', icon: MessageSquare },
    { label: 'Alumni Network', to: '/alumni', icon: GraduationCap },
    { label: 'Helpdesk & Contact', to: '/contact', icon: HelpCircle },
  ];

  const tabs: { id: PortalTab; label: string; icon: any }[] = [
    { id: 'overview', label: 'Overview', icon: User },
    { id: 'programmes', label: 'Programmes', icon: BookOpen },
    { id: 'timetable', label: 'Timetable', icon: Calendar },
    { id: 'results', label: 'Results', icon: FileText },
    { id: 'finance', label: 'Finances', icon: CreditCard },
    { id: 'certificates', label: 'Certificates', icon: Award },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Header */}
      <div className="bg-[#06143F] text-white py-10 px-4 sm:px-6 lg:px-8 border-b border-blue-900">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-300">
              YARA Student &amp; Member Self-Service Portal
            </p>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Welcome{profile?.display_name ? `, ${profile.display_name}` : ''}
            </h1>
            <p className="text-xs text-blue-200">
              {profile?.member_id ? `Member ID: ${profile.member_id} • ` : ''}
              {profile?.school_institution || profile?.province || 'Young Africans Robotics Association'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to="/admissions"
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/20"
            >
              Admissions
            </Link>
            <Link
              to="/profile"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <IdCard className="w-3.5 h-3.5" />
              <span>Digital ID Card</span>
            </Link>
          </div>
        </div>

        {/* Clean Single-Row Navigation */}
        <div className="max-w-6xl mx-auto flex flex-wrap gap-2 mt-6 pt-4 border-t border-white/15">
          {tabs.map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  active ? 'bg-white text-[#06143F] shadow' : 'bg-white/10 text-blue-100 hover:bg-white/20'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-6">
        {!user && (
          <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-bold text-amber-900">
              Sign in to view your private academic results, financial statement, receipts, and certificates.
            </p>
            <Link
              to="/auth"
              className="px-4 py-2 rounded-xl bg-[#073B91] text-white text-xs font-bold"
            >
              Sign In
            </Link>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#073B91] mx-auto" />
            <p className="text-xs font-bold text-slate-500 mt-2">Loading your portal...</p>
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <p className="text-xs font-bold text-slate-500">Published Results</p>
                    <p className="text-2xl font-black text-slate-900 mt-1">{results.length}</p>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <p className="text-xs font-bold text-slate-500">Account Balance (USD)</p>
                    <p className="text-2xl font-black text-slate-900 mt-1">${finance.balance.toFixed(2)}</p>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <p className="text-xs font-bold text-slate-500">Certificates Earned</p>
                    <p className="text-2xl font-black text-slate-900 mt-1">{certificates.length}</p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-6">
                  <h2 className="text-sm font-black text-slate-900 mb-4">Quick Services</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {quickLinks.map(item => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 transition flex flex-col gap-2"
                        >
                          <Icon className="w-5 h-5 text-[#073B91]" />
                          <span className="text-xs font-bold text-slate-800">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'programmes' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {PROGRAMME_LEVELS.map(p => (
                    <div key={p.level} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-1.5">
                      <h3 className="text-xs font-black text-[#073B91]">{p.level}</h3>
                      <p className="text-xs text-slate-600">{p.desc}</p>
                    </div>
                  ))}
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-black text-slate-900">Available Courses &amp; Training</h2>
                    <Link to="/learn" className="text-xs font-bold text-[#073B91] hover:underline inline-flex items-center gap-1">
                      Open Academy <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                  {courses.length === 0 ? (
                    <p className="text-xs text-slate-500">No courses published yet. Visit the Academy to explore upcoming training.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {courses.map(c => (
                        <Link
                          key={c.id}
                          to="/learn"
                          className="p-4 rounded-xl border border-slate-200 hover:border-blue-300 bg-slate-50 transition space-y-1"
                        >
                          <p className="text-xs font-black text-slate-900">{c.title}</p>
                          <p className="text-[11px] text-slate-500 line-clamp-2">{c.description}</p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'timetable' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h2 className="text-sm font-black text-slate-900">Academic Calendar &amp; Schedule</h2>
                {calendar.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                    <Clock className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                    No scheduled sessions or deadlines posted yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {calendar.map(item => (
                      <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold text-slate-900">{item.title}</p>
                          <p className="text-slate-500">
                            {item.event_type.toUpperCase()} • {item.timezone}
                            {item.location_or_link ? ` • ${item.location_or_link}` : ''}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 font-bold">
                          {item.start_date}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'results' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-slate-900">My Published Results &amp; Transcript</h2>
                  <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Private to you — never public
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  Note: YARA training certificates and assessments recognise programme completion and practical skills; they are distinct from formally accredited university or school qualifications unless explicitly marked.
                </p>
                {results.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                    No published results are recorded for your account yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                          <th className="py-2 pr-4">Course / Programme</th>
                          <th className="py-2 pr-4">Assessment</th>
                          <th className="py-2 pr-4">Level</th>
                          <th className="py-2 pr-4">Score</th>
                          <th className="py-2">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {results.map(r => (
                          <tr key={r.id}>
                            <td className="py-3 pr-4 font-bold text-slate-900">{r.course_title}</td>
                            <td className="py-3 pr-4 text-slate-600">{r.assessment_title}</td>
                            <td className="py-3 pr-4 text-slate-500">{r.programme_level}</td>
                            <td className="py-3 pr-4 font-bold text-slate-900">
                              {r.score}/{r.max_score}
                            </td>
                            <td className="py-3 font-bold text-emerald-700">{r.grade || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'finance' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h2 className="text-sm font-black text-slate-900">Financial Statement &amp; Receipts</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500">Total Charges</span>
                    <p className="text-lg font-black text-slate-900 mt-0.5">${finance.totalCharges.toFixed(2)}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="text-emerald-700">Verified Payments</span>
                    <p className="text-lg font-black text-emerald-900 mt-0.5">${finance.totalPayments.toFixed(2)}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-blue-50 border border-blue-200">
                    <span className="text-blue-700">Outstanding Balance</span>
                    <p className="text-lg font-black text-blue-900 mt-0.5">${finance.balance.toFixed(2)}</p>
                  </div>
                </div>
                {finance.lines.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                    No financial charges or payment records found for your account.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                          <th className="py-2 pr-4">Date</th>
                          <th className="py-2 pr-4">Description</th>
                          <th className="py-2 pr-4">Reference</th>
                          <th className="py-2 pr-4">Charge</th>
                          <th className="py-2 pr-4">Paid</th>
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {finance.lines.map(l => (
                          <tr key={l.id}>
                            <td className="py-3 pr-4 text-slate-600">{l.date}</td>
                            <td className="py-3 pr-4 font-bold text-slate-900">{l.description}</td>
                            <td className="py-3 pr-4 font-mono text-[11px] text-slate-500">{l.reference}</td>
                            <td className="py-3 pr-4">${l.charge.toFixed(2)}</td>
                            <td className="py-3 pr-4 text-emerald-700 font-bold">${l.payment.toFixed(2)}</td>
                            <td className="py-3 capitalize font-bold text-slate-700">{l.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'certificates' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-slate-900">My Certificates</h2>
                  <Link to="/verify" className="text-xs font-bold text-[#073B91] hover:underline">
                    Verify a Certificate
                  </Link>
                </div>
                {certificates.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center border border-dashed border-slate-200 rounded-xl">
                    No certificates issued to your account yet. Complete a programme or workshop to earn one.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {certificates.map(c => (
                      <Link
                        key={c.id}
                        to={`/verify-certificate?id=${encodeURIComponent(c.certificate_number)}`}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:border-blue-300 transition space-y-1"
                      >
                        <p className="text-xs font-black text-slate-900">{c.course_title}</p>
                        <p className="text-[11px] font-mono text-blue-700">{c.certificate_number}</p>
                        <p className="text-[11px] text-slate-500">Issued: {c.issue_date}</p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
