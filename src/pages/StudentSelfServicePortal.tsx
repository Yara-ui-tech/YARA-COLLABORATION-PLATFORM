import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  ClipboardList,
  Wallet,
  Calendar,
  Users,
  Award,
  ArrowLeft,
  Loader2,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { supabase } from '../lib/supabase';
import { ASSETS } from '../constants/assets';
import { calculateUserOverallProgress } from '../services/yaraLmsService';
import {
  FinancialStatementLine,
  StudentResultRecord,
  getStudentFinancialStatement,
  listStudentPublishedResults,
} from '../services/yaraInstitutionService';

type ActiveSection = 'dashboard' | 'results' | 'finances' | 'certificates';

interface NotificationItem {
  id: string;
  title?: string;
  message?: string;
  is_read?: boolean;
  created_at?: string;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function StudentSelfServicePortal() {
  const { user, profile } = useAuth();
  const [section, setSection] = useState<ActiveSection>('dashboard');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showNotifs, setShowNotifs] = useState(false);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [results, setResults] = useState<StudentResultRecord[]>([]);
  const [finance, setFinance] = useState<{
    lines: FinancialStatementLine[];
    totalCharges: number;
    totalPayments: number;
    balance: number;
  }>({ lines: [], totalCharges: 0, totalPayments: 0, balance: 0 });
  const [certificates, setCertificates] = useState<any[]>([]);

  const userEmail = profile?.email || user?.email || '';
  const studentName =
    profile?.display_name?.trim() ||
    user?.user_metadata?.display_name ||
    user?.user_metadata?.full_name ||
    (userEmail ? userEmail.split('@')[0] : 'Student');

  const studentNumber = profile?.member_id?.trim() || (user ? 'Pending' : 'Not signed in');
  const membershipStatus = useMemo(() => {
    if (!user) return 'Guest';
    if (profile?.is_halted) return 'Suspended';
    if (profile?.approval_status === 'pending') return 'Pending';
    if (profile?.approval_status === 'rejected') return 'Inactive';
    return 'Active';
  }, [user, profile]);

  const lmsProgress = useMemo(() => {
    if (!user?.id) {
      return {
        completedCount: 0,
        totalSessions: 0,
        percentage: 0,
        currentLevelTitle: 'Level 0 — Curious Beginner',
      };
    }
    try {
      return calculateUserOverallProgress(user.id);
    } catch {
      return {
        completedCount: 0,
        totalSessions: 0,
        percentage: 0,
        currentLevelTitle: 'Level 0 — Curious Beginner',
      };
    }
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    async function loadPortal() {
      if (!user) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setErrorMsg(null);
      try {
        const [notifsRes, resultList, finData, certRes] = await Promise.all([
          supabase
            .from('notifications')
            .select('id, title, message, is_read, created_at')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(8),
          listStudentPublishedResults(user.id, userEmail),
          getStudentFinancialStatement(user.id, userEmail),
          supabase
            .from('certificates')
            .select('id, certificate_number, course_title, issue_date, grade')
            .eq('user_id', user.id)
            .order('issue_date', { ascending: false }),
        ]);

        if (!active) return;
        setNotifications(Array.isArray(notifsRes.data) ? notifsRes.data : []);
        setResults(resultList);
        setFinance(finData);
        setCertificates(Array.isArray(certRes.data) ? certRes.data : []);
      } catch (err: any) {
        if (active) {
          setErrorMsg(err?.message || 'Unable to load your student portal data right now.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPortal();
    return () => {
      active = false;
    };
  }, [user?.id, userEmail]);

  const unreadCount = notifications.filter(n => !n.is_read).length;

  const serviceTiles = [
    {
      title: 'My Courses',
      subtitle: 'Learning',
      icon: BookOpen,
      to: '/learn',
    },
    {
      title: 'My Results',
      subtitle: 'Assessments',
      icon: ClipboardList,
      action: () => setSection('results'),
    },
    {
      title: 'My Finances',
      subtitle: 'Statements',
      icon: Wallet,
      action: () => setSection('finances'),
    },
    {
      title: 'Events',
      subtitle: 'Upcoming',
      icon: Calendar,
      to: '/events',
    },
    {
      title: 'My Clubs',
      subtitle: 'Communities',
      icon: Users,
      to: '/chapters',
    },
    {
      title: 'Certificates',
      subtitle: 'Achievements',
      icon: Award,
      action: () => setSection('certificates'),
    },
  ];

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-14">
      {/* =================================================================
          1. COMPACT NAVY HEADER, WELCOME SECTION & STUDENT INFO PANEL
         ================================================================= */}
      <div className="bg-[#101E48] text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-7 space-y-6">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-4 relative">
            <Link to="/" className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shrink-0">
                <img
                  src={ASSETS.LOGO}
                  alt="YARA Logo"
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="leading-tight">
                <p className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                  YARA PORTAL
                </p>
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-widest text-blue-200/90">
                  STUDENT SELF-SERVICE
                </p>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setShowNotifs(prev => !prev)}
              aria-label="Notifications"
              className="relative p-2.5 rounded-xl bg-[#263C70] hover:bg-[#3475C8] text-white transition cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#3475C8] border-2 border-[#101E48] text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifs && (
              <div className="absolute right-0 top-14 w-80 max-w-[calc(100vw-2rem)] bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-xl z-40 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold text-[#101E48]">Notifications</span>
                  <button
                    type="button"
                    onClick={() => setShowNotifs(false)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500 text-center">No notifications yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {notifications.map(n => (
                      <div key={n.id} className="p-3.5 text-xs space-y-0.5">
                        <p className="font-bold text-[#101E48]">{n.title || 'Update'}</p>
                        {n.message && <p className="text-slate-600">{n.message}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Welcome Greeting */}
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
              {getTimeGreeting()}, {studentName}!
            </h1>
            <p className="text-sm sm:text-base text-blue-100/85">
              Welcome to your YARA digital campus.
            </p>
          </div>

          {/* Two Compact Student Info Boxes */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 max-w-xl">
            <div className="bg-[#263C70] rounded-xl px-4 py-3.5 border border-white/10">
              <p className="text-[11px] font-medium text-blue-200/85 uppercase tracking-wide">
                Student Number
              </p>
              <p className="text-sm sm:text-base font-bold text-white mt-0.5 truncate">
                {studentNumber}
              </p>
            </div>

            <div className="bg-[#263C70] rounded-xl px-4 py-3.5 border border-white/10">
              <p className="text-[11px] font-medium text-blue-200/85 uppercase tracking-wide">
                Membership Status
              </p>
              <p className="text-sm sm:text-base font-bold text-white mt-0.5 truncate">
                {membershipStatus}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* =================================================================
          2. MAIN WHITE DASHBOARD
         ================================================================= */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">
        {!user && (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-medium text-slate-700">
              Sign in to view your real courses, results, financial statements, and certificates.
            </p>
            <div className="flex items-center gap-2">
              <Link
                to="/admissions"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-[#101E48] hover:bg-slate-100"
              >
                Apply
              </Link>
              <Link
                to="/auth"
                className="px-4 py-2 rounded-xl bg-[#3475C8] hover:bg-[#263C70] text-white text-xs font-bold"
              >
                Sign In
              </Link>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#3475C8] mx-auto" />
            <p className="text-xs font-medium text-slate-500 mt-2">Loading your dashboard...</p>
          </div>
        ) : section === 'dashboard' ? (
          <>
            {/* Six Service Tiles — 2 columns on mobile, 3 columns on desktop */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-5">
              {serviceTiles.map(tile => {
                const Icon = tile.icon;
                const inner = (
                  <>
                    <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-3">
                      <Icon className="w-5 h-5 text-[#3475C8]" />
                    </div>
                    <h2 className="text-sm sm:text-base font-bold text-[#101E48] leading-snug">
                      {tile.title}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">{tile.subtitle}</p>
                  </>
                );

                const tileClass =
                  'bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-left hover:border-[#3475C8]/60 hover:bg-slate-50/70 transition cursor-pointer flex flex-col';

                return tile.to ? (
                  <Link key={tile.title} to={tile.to} className={tileClass}>
                    {inner}
                  </Link>
                ) : (
                  <button
                    key={tile.title}
                    type="button"
                    onClick={tile.action}
                    className={tileClass}
                  >
                    {inner}
                  </button>
                );
              })}
            </div>

            {/* Learning Progress Panel */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Learning Progress
                  </p>
                  <h3 className="text-base sm:text-lg font-bold text-[#101E48] mt-0.5">
                    YARA Robotics &amp; Innovation Academy
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lmsProgress.currentLevelTitle}
                    {lmsProgress.totalSessions > 0
                      ? ` • ${lmsProgress.completedCount} of ${lmsProgress.totalSessions} modules completed`
                      : ''}
                  </p>
                </div>
                <span className="text-xl sm:text-2xl font-extrabold text-[#3475C8]">
                  {lmsProgress.percentage}%
                </span>
              </div>

              <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#3475C8] transition-all duration-500"
                  style={{ width: `${Math.max(0, Math.min(100, lmsProgress.percentage))}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Calculated from completed modules and assessments.
                </span>
                <Link
                  to="/learn"
                  className="font-bold text-[#3475C8] hover:underline whitespace-nowrap"
                >
                  Continue Learning
                </Link>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-5">
            <button
              type="button"
              onClick={() => setSection('dashboard')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3475C8] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Dashboard</span>
            </button>

            {section === 'results' && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#101E48]">My Results</h2>
                  <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#3475C8]" />
                    Private to you
                  </span>
                </div>
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  YARA training assessments recognise programme completion and practical skills; they are distinct from formally accredited academic qualifications unless explicitly marked.
                </p>
                {results.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                    No published results are recorded for your account yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                          <th className="py-2 pr-4">Course</th>
                          <th className="py-2 pr-4">Assessment</th>
                          <th className="py-2 pr-4">Score</th>
                          <th className="py-2">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {results.map(r => (
                          <tr key={r.id}>
                            <td className="py-3 pr-4 font-bold text-[#101E48]">{r.course_title}</td>
                            <td className="py-3 pr-4 text-slate-600">{r.assessment_title}</td>
                            <td className="py-3 pr-4 font-bold">
                              {r.score}/{r.max_score}
                            </td>
                            <td className="py-3 font-bold text-[#3475C8]">{r.grade || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {section === 'finances' && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
                <h2 className="text-lg font-bold text-[#101E48]">My Finances</h2>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500">Charges</span>
                    <p className="text-base sm:text-lg font-bold text-[#101E48] mt-0.5">
                      ${finance.totalCharges.toFixed(2)}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500">Paid</span>
                    <p className="text-base sm:text-lg font-bold text-[#3475C8] mt-0.5">
                      ${finance.totalPayments.toFixed(2)}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-slate-500">Balance</span>
                    <p className="text-base sm:text-lg font-bold text-[#101E48] mt-0.5">
                      ${finance.balance.toFixed(2)}
                    </p>
                  </div>
                </div>
                {finance.lines.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                    No financial statements or payment records found for your account.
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
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {finance.lines.map(l => (
                          <tr key={l.id}>
                            <td className="py-3 pr-4 text-slate-600">{l.date}</td>
                            <td className="py-3 pr-4 font-bold text-[#101E48]">{l.description}</td>
                            <td className="py-3 pr-4 font-mono text-[11px] text-slate-500">{l.reference}</td>
                            <td className="py-3 pr-4">${l.charge.toFixed(2)}</td>
                            <td className="py-3 capitalize font-semibold text-slate-700">{l.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {section === 'certificates' && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#101E48]">My Certificates</h2>
                  <Link to="/verify" className="text-xs font-bold text-[#3475C8] hover:underline">
                    Verify a Certificate
                  </Link>
                </div>
                {certificates.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                    No certificates have been issued to your account yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {certificates.map(c => (
                      <Link
                        key={c.id}
                        to={`/verify-certificate?id=${encodeURIComponent(c.certificate_number)}`}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#3475C8]/60 transition space-y-1"
                      >
                        <p className="text-xs font-bold text-[#101E48]">{c.course_title}</p>
                        <p className="text-[11px] font-mono text-[#3475C8]">{c.certificate_number}</p>
                        <p className="text-[11px] text-slate-500">Issued: {c.issue_date}</p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
