import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../components/AuthContext';
import { supabase } from '../lib/supabase';
import {
  Star,
  MessageSquare,
  CheckCircle2,
  User,
  RefreshCw,
  BookOpen,
  Users,
  Radio,
  FileText,
  Download,
  Printer,
  CreditCard,
  Clock
} from 'lucide-react';
import { StipendSlip } from '../types/stipends';
import { stipendService } from '../services/stipendService';
import { downloadStipendSlipPdf, printStipendSlip } from '../utils/stipendSlipPrinter';

export default function MentorDashboard() {
  const { profile, refreshProfile } = useAuth();
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [logs, setLogs] = useState<any[]>([]);
  const [assignedSessions, setAssignedSessions] = useState<any[]>([]);
  const [deliveredCount, setDeliveredCount] = useState<number>(0);
  const [mentorshipRequests, setMentorshipRequests] = useState<any[]>([]);
  const [mentorReviews, setMentorReviews] = useState<any[]>([]);
  const [stipendSlips, setStipendSlips] = useState<StipendSlip[]>([]);

  // Dynamic calculation from official stipend slips and approved logs
  const stipendsPaidTotal = stipendSlips
    .filter(s => s.status === 'completed' || s.status === 'processing')
    .reduce((sum, s) => sum + (Number(s.net_amount_received) || 0), 0);

  const approvedLogsTotal = logs
    .filter(l => l.admin_approved)
    .reduce((sum, l) => sum + (Number(l.amount_received) || 0), 0);

  const effectiveEarned = Math.max(
    Number(profile?.total_commission) || 0,
    approvedLogsTotal,
    stipendsPaidTotal
  );

  const effectivePaid = Math.max(
    Number(profile?.amount_paid) || 0,
    stipendsPaidTotal
  );

  const effectiveDue = Math.max(0, effectiveEarned - effectivePaid).toFixed(2);

  // Dynamically computed mentored students count
  const mentoredRequests = mentorshipRequests.filter(r =>
    ['accepted', 'completed', 'scheduled', 'in_progress'].includes(r.status)
  );
  const uniqueMenteeCount = new Set(
    mentoredRequests.map(r => r.requester_id || r.requester_name).filter(Boolean)
  ).size;
  const effectiveMentoredCount = Math.max(
    Number(profile?.mentored_count) || 0,
    uniqueMenteeCount,
    mentoredRequests.length,
    logs.length,
    deliveredCount
  );

  const averageRating =
    mentorReviews.length > 0
      ? (mentorReviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / mentorReviews.length).toFixed(1)
      : '—';

  const fetchStipends = useCallback(async () => {
    if (!profile) return;
    try {
      const slips = await stipendService.getStipendsForUser(profile.id, profile.email, profile.display_name);
      setStipendSlips(slips);
    } catch (err) {
      console.warn('Failed to fetch mentor stipend slips:', err);
    }
  }, [profile]);

  const fetchReviews = useCallback(async () => {
    if (!profile) return;
    try {
      const [revRes, profRes] = await Promise.all([
        supabase
          .from('mentor_reviews')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('profiles')
          .select('id, display_name, email, avatar_url')
      ]);

      const profileMap: Record<string, any> = {};
      (profRes.data || []).forEach((p: any) => {
        if (p?.id) profileMap[p.id] = p;
      });

      const dbReviews = (revRes.data || []).filter(
        (r: any) =>
          String(r.mentor_id || '') === String(profile.id) ||
          (!r.mentor_id && r.mentor_name && profile.display_name && r.mentor_name.toLowerCase() === profile.display_name.toLowerCase())
      );

      let localReviews: any[] = [];
      try {
        const raw = localStorage.getItem('yara_local_mentor_reviews');
        if (raw) {
          localReviews = JSON.parse(raw).filter(
            (lr: any) =>
              String(lr.mentor_id || '') === String(profile.id) ||
              (!lr.mentor_id && lr.mentor_name && profile.display_name && lr.mentor_name.toLowerCase() === profile.display_name.toLowerCase())
          );
        }
      } catch {}

      const dbIds = new Set(dbReviews.map((r: any) => String(r.id)));
      const merged = [
        ...dbReviews,
        ...localReviews.filter((lr: any) => !dbIds.has(String(lr.id)))
      ]
        .map((r: any) => {
          const stuProfile = profileMap[r.student_id] || profileMap[r.learner_id] || null;
          return {
            ...r,
            student: stuProfile,
            student_name:
              r.learner_name ||
              r.student_name ||
              stuProfile?.display_name ||
              'YARA Learner',
            comment: r.comment || r.review_text || ''
          };
        })
        .sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      setMentorReviews(merged);
    } catch (err) {
      console.error('Error fetching mentor reviews:', err);
    }
  }, [profile]);

  const fetchMentorshipRequests = useCallback(async () => {
    if (!profile) return;
    try {
      const { data, error } = await supabase
        .from('mentorship_requests')
        .select('*')
        .eq('mentor_id', profile.id)
        .order('created_at', { ascending: false });

      const dbReqs = !error && data ? data : [];

      let localReqs: any[] = [];
      try {
        const raw = localStorage.getItem('yara_local_mentorship_requests');
        if (raw) {
          localReqs = JSON.parse(raw).filter((lr: any) => String(lr.mentor_id || '') === String(profile.id));
        }
      } catch {}

      const dbIds = new Set(dbReqs.map((r: any) => String(r.id)));
      const merged = [
        ...dbReqs,
        ...localReqs.filter((lr: any) => !dbIds.has(String(lr.id)))
      ].sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      setMentorshipRequests(merged);
    } catch (err) {
      console.warn('Error fetching mentor mentorship requests:', err);
    }
  }, [profile]);

  const fetchLogs = useCallback(async () => {
    if (!profile) return;
    try {
      const { data, error } = await supabase
        .from('mentor_session_logs')
        .select('*')
        .eq('mentor_id', profile.id)
        .order('created_at', { ascending: false });

      const dbLogs = !error && data ? data : [];

      let localLogs: any[] = [];
      try {
        const raw = localStorage.getItem('yara_mentor_session_logs');
        if (raw) {
          localLogs = JSON.parse(raw).filter((ll: any) => String(ll.mentor_id || '') === String(profile.id));
        }
      } catch {}

      const dbIds = new Set(dbLogs.map((l: any) => String(l.id || l.session_id)));
      const merged = [
        ...dbLogs,
        ...localLogs.filter((ll: any) => !dbIds.has(String(ll.id || ll.session_id)))
      ].sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      setLogs(merged);
    } catch (err) {
      console.warn('Error fetching mentor session logs:', err);
    }
  }, [profile]);

  const fetchAssignedSessions = useCallback(async () => {
    if (!profile) return;
    try {
      const { data, error } = await supabase
        .from('session_assignments')
        .select('*, session:live_sessions(*)')
        .eq('mentor_id', profile.id)
        .order('created_at', { ascending: false });
      if (!error && data) {
        setAssignedSessions(data.filter((a: any) => ['assigned', 'pending'].includes(a.status)));
        setDeliveredCount(data.filter((a: any) => a.status === 'delivered').length);
      }
    } catch (err) {
      console.error('Error fetching assigned sessions', err);
    }
  }, [profile]);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      fetchLogs(),
      fetchAssignedSessions(),
      fetchMentorshipRequests(),
      fetchReviews(),
      fetchStipends()
    ]);
    setRefreshing(false);
  }, [fetchLogs, fetchAssignedSessions, fetchMentorshipRequests, fetchReviews, fetchStipends]);

  useEffect(() => {
    if (!profile) return;
    refreshAll();

    const reviewChannel = supabase
      .channel(`mentor-reviews-${profile.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mentor_reviews' }, () => {
        fetchReviews();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mentorship_requests' }, () => {
        fetchMentorshipRequests();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mentor_session_logs' }, () => {
        fetchLogs();
      })
      .subscribe();

    const stipendChannel = supabase
      .channel(`mentor-stipends-${profile.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stipend_slips' }, () => {
        fetchStipends();
        if (refreshProfile) refreshProfile();
      })
      .subscribe();

    const handleSync = () => {
      refreshAll();
      if (refreshProfile) refreshProfile();
    };
    window.addEventListener('yara_stipend_disbursed', handleSync);
    window.addEventListener('yara_mentor_review_updated', handleSync);
    window.addEventListener('yara_mentorship_updated', handleSync);

    return () => {
      supabase.removeChannel(reviewChannel);
      supabase.removeChannel(stipendChannel);
      window.removeEventListener('yara_stipend_disbursed', handleSync);
      window.removeEventListener('yara_mentor_review_updated', handleSync);
      window.removeEventListener('yara_mentorship_updated', handleSync);
    };
  }, [profile?.id]);

  // Keep profiles.mentored_count and profiles.rating synced when dynamic counts exceed stored values
  useEffect(() => {
    if (!profile) return;
    const computedAvg = mentorReviews.length > 0 ? parseFloat(averageRating) : Number(profile.rating || 0);
    const needsCountSync = effectiveMentoredCount > (Number(profile.mentored_count) || 0);
    const needsRatingSync = mentorReviews.length > 0 && Math.abs((Number(profile.rating) || 0) - computedAvg) > 0.05;

    if (needsCountSync || needsRatingSync) {
      supabase
        .from('profiles')
        .update({
          mentored_count: effectiveMentoredCount,
          rating: computedAvg,
          updated_at: new Date().toISOString()
        })
        .eq('id', profile.id)
        .then(() => {
          if (refreshProfile) refreshProfile().catch(() => {});
        });
    }
  }, [effectiveMentoredCount, mentorReviews.length, averageRating, profile?.id]);

  const handleUpdateRequestStatus = async (requestId: string, status: 'accepted' | 'completed' | 'declined') => {
    if (!profile) return;
    try {
      await supabase
        .from('mentorship_requests')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', requestId);

      const updatedReqs = mentorshipRequests.map(r => (r.id === requestId ? { ...r, status } : r));
      setMentorshipRequests(updatedReqs);

      try {
        const raw = localStorage.getItem('yara_local_mentorship_requests');
        if (raw) {
          const list = JSON.parse(raw).map((r: any) => (r.id === requestId ? { ...r, status } : r));
          localStorage.setItem('yara_local_mentorship_requests', JSON.stringify(list));
        }
      } catch {}

      if (status === 'accepted' || status === 'completed') {
        const acceptedTotal = updatedReqs.filter(r => ['accepted', 'completed', 'scheduled', 'in_progress'].includes(r.status)).length;
        const nextCount = Math.max(effectiveMentoredCount, acceptedTotal);
        await supabase
          .from('profiles')
          .update({ mentored_count: nextCount, updated_at: new Date().toISOString() })
          .eq('id', profile.id);
        if (refreshProfile) await refreshProfile();
        window.dispatchEvent(new Event('yara_mentorship_updated'));
      }
    } catch (err: any) {
      console.warn('Failed to update mentorship status:', err?.message || err);
    }
  };

  const markDelivered = async (assignmentId: string) => {
    if (!profile) return;
    try {
      const { error } = await supabase
        .from('session_assignments')
        .update({ status: 'delivered', mentor_marked_delivered_at: new Date().toISOString() })
        .eq('id', assignmentId);
      if (error) throw error;

      const nextCount = effectiveMentoredCount + 1;
      await supabase
        .from('profiles')
        .update({ mentored_count: nextCount, updated_at: new Date().toISOString() })
        .eq('id', profile.id);

      await fetchAssignedSessions();
      if (refreshProfile) await refreshProfile();
      window.dispatchEvent(new Event('yara_mentorship_updated'));
      alert('Session marked delivered and mentorship count updated.');
    } catch (err: any) {
      console.warn('Failed to mark delivered:', err?.message || err);
      alert(err?.message || 'Failed to mark delivered');
    }
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (!amount) return alert('Enter amount');
    setLoading(true);
    try {
      const newLog = {
        mentor_id: profile.id,
        session_id: profile.id + '-' + Date.now(),
        amount_received: parseFloat(amount),
        description,
        admin_approved: false,
        created_at: new Date().toISOString()
      };
      const { error } = await supabase.from('mentor_session_logs').insert([newLog]);
      if (error) throw error;

      const nextCount = effectiveMentoredCount + 1;
      await supabase
        .from('profiles')
        .update({ mentored_count: nextCount, updated_at: new Date().toISOString() })
        .eq('id', profile.id);

      setAmount('');
      setDescription('');
      await fetchLogs();
      if (refreshProfile) await refreshProfile();
      window.dispatchEvent(new Event('yara_mentorship_updated'));
      alert('Session & commission log submitted — mentored count updated and admin notified.');
    } catch (err: any) {
      console.warn('Failed to submit commission log:', err?.message || err);
      alert(err?.message || 'Failed to submit');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold">Mentor Dashboard</h1>
          <p className="text-slate-500 mt-1">Track your mentored students, live learner reviews, assigned sessions, and remuneration.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={refreshAll}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Sync Live</span>
          </button>
          <div className="text-sm text-slate-400">
            Balance due: <strong className="text-indigo-600 text-base">${effectiveDue}</strong>
          </div>
        </div>
      </div>

      {/* Live Mentor Impact Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-white rounded-3xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-indigo-600 mb-2">
            <Users className="w-5 h-5" />
            <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-50 px-2 py-0.5 rounded-full">Live</span>
          </div>
          <p className="text-3xl font-black text-slate-900">{effectiveMentoredCount}</p>
          <p className="text-xs font-semibold text-slate-500 mt-0.5">Students Mentored</p>
        </div>

        <div className="p-5 bg-white rounded-3xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-amber-500 mb-2">
            <Star className="w-5 h-5 fill-amber-400" />
            <span className="text-[10px] font-black uppercase tracking-wider bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">
              {mentorReviews.length} {mentorReviews.length === 1 ? 'Review' : 'Reviews'}
            </span>
          </div>
          <p className="text-3xl font-black text-slate-900">{averageRating}</p>
          <p className="text-xs font-semibold text-slate-500 mt-0.5">Average Learner Rating</p>
        </div>

        <div className="p-5 bg-white rounded-3xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-emerald-600 mb-2">
            <CheckCircle2 className="w-5 h-5" />
            <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full">Verified</span>
          </div>
          <p className="text-3xl font-black text-slate-900">{logs.length + deliveredCount + mentoredRequests.filter(r => r.status === 'completed').length}</p>
          <p className="text-xs font-semibold text-slate-500 mt-0.5">Sessions Delivered / Logged</p>
        </div>

        <div className="p-5 bg-white rounded-3xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-blue-600 mb-2">
            <CreditCard className="w-5 h-5" />
            <span className="text-[10px] font-black uppercase tracking-wider bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">USD</span>
          </div>
          <p className="text-3xl font-black text-slate-900">${effectiveEarned.toFixed(2)}</p>
          <p className="text-xs font-semibold text-slate-500 mt-0.5">Total Commission Earned</p>
        </div>
      </div>

      {/* Mentored Students & Mentorship Requests History */}
      <div className="p-6 bg-white rounded-3xl border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" />
              <span>Mentored Students &amp; Mentorship Requests</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Learners you are actively mentoring, completed sessions, and incoming requests.
            </p>
          </div>
          <Link
            to="/mentorship?tab=requests"
            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 underline"
          >
            Open Full Mentorship Hub →
          </Link>
        </div>

        {mentorshipRequests.length === 0 ? (
          <div className="py-10 text-center text-slate-400 bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-600">No mentorship requests recorded yet</p>
            <p className="text-xs text-slate-400 mt-1">When learners book you for mentorship or you complete a session, they will appear here automatically.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {mentorshipRequests.map((req) => (
              <div key={req.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{req.requester_name || 'YARA Learner'}</h4>
                    <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" />
                      {req.created_at ? new Date(req.created_at).toLocaleDateString() : 'Recent'}
                      {req.topic ? ` • ${req.topic}` : ''}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                      req.status === 'completed'
                        ? 'bg-emerald-100 text-emerald-700'
                        : req.status === 'accepted'
                        ? 'bg-indigo-100 text-indigo-700'
                        : req.status === 'pending'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {req.status}
                  </span>
                </div>

                {req.message && (
                  <p className="text-xs text-slate-600 bg-white p-2.5 rounded-xl border border-slate-100 line-clamp-2">
                    {req.message}
                  </p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  {req.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateRequestStatus(req.id, 'accepted')}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Accept Mentee
                    </button>
                  )}
                  {(req.status === 'pending' || req.status === 'accepted') && (
                    <button
                      type="button"
                      onClick={() => handleUpdateRequestStatus(req.id, 'completed')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Mark Mentored / Completed
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="p-6 bg-white rounded-3xl border shadow-sm">
        <h3 className="font-bold">Assigned Sessions</h3>
        <ul className="mt-4 space-y-3">
          {assignedSessions.length === 0 && (
            <div className="py-12 text-center text-slate-400">No pending assigned sessions.</div>
          )}
          {assignedSessions.map(a => (
            <li key={a.id} className="p-3 border rounded-lg">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-bold">{a.session?.title || a.session?.name || 'Untitled session'}</div>
                  <div className="text-xs text-slate-500">{a.session?.starts_at ? new Date(a.session.starts_at).toLocaleString() : ''}</div>
                  <div className="text-sm text-slate-600 mt-2">{a.admin_notes || ''}</div>
                </div>
                <div className="space-y-2 text-right">
                  <div className="text-sm font-semibold">Status: <span className="text-amber-600">{a.status}</span></div>
                  {a.status !== 'delivered' && (
                    <button onClick={() => markDelivered(a.id)} className="bg-emerald-600 text-white px-3 py-1 rounded-lg text-sm cursor-pointer">Mark Delivered</button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link to="/resources" className="group block p-6 bg-white rounded-3xl border border-slate-100 shadow hover:shadow-lg transform hover:-translate-y-1 transition">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl overflow-hidden bg-gradient-to-br from-indigo-50 to-indigo-100 flex items-center justify-center">
              <BookOpen className="w-8 h-8 text-indigo-600" />
            </div>
            <div>
              <h3 className="font-bold">Manage Resources</h3>
              <p className="text-sm text-slate-500 mt-1">Upload and manage study materials.</p>
            </div>
          </div>
        </Link>

        <Link to="/mentorship" className="group block p-6 bg-white rounded-3xl border border-slate-100 shadow hover:shadow-lg transform hover:-translate-y-1 transition">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl overflow-hidden bg-gradient-to-br from-emerald-50 to-emerald-100 flex items-center justify-center">
              <Users className="w-8 h-8 text-emerald-600" />
            </div>
            <div>
              <h3 className="font-bold">Mentee Requests</h3>
              <p className="text-sm text-slate-500 mt-1">Respond to mentorship requests from learners.</p>
            </div>
          </div>
        </Link>

        <Link to="/live" className="group block p-6 bg-white rounded-3xl border border-slate-100 shadow hover:shadow-lg transform hover:-translate-y-1 transition">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl overflow-hidden bg-gradient-to-br from-amber-50 to-amber-100 flex items-center justify-center">
              <Radio className="w-8 h-8 text-amber-600" />
            </div>
            <div>
              <h3 className="font-bold">Live Sessions</h3>
              <p className="text-sm text-slate-500 mt-1">Create and manage live teaching sessions.</p>
            </div>
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-6 bg-white rounded-3xl border shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-bold flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-emerald-600" />
              <span>Commission &amp; Stipend Summary</span>
            </h3>
            {stipendSlips.length > 0 && (
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                {stipendSlips.length} Verified {stipendSlips.length === 1 ? 'Slip' : 'Slips'}
              </span>
            )}
          </div>
          <div className="mt-4 space-y-2.5">
            <div className="flex justify-between items-center text-sm text-slate-500">
              <span>Total Commission Earned:</span>
              <strong className="text-emerald-600 font-bold">${effectiveEarned.toFixed(2)}</strong>
            </div>
            <div className="flex justify-between items-center text-sm text-slate-500">
              <span>Amount Paid / Disbursed:</span>
              <strong className="text-slate-900 font-bold">${effectivePaid.toFixed(2)}</strong>
            </div>
            <div className="flex justify-between items-center text-sm text-slate-500 pt-2 border-t border-slate-100">
              <span className="font-bold text-slate-700">Commission Due / Outstanding:</span>
              <strong className="text-indigo-600 font-black text-base">${effectiveDue}</strong>
            </div>
          </div>
        </div>

        <div className="p-6 bg-white rounded-3xl border shadow-sm">
          <h3 className="font-bold">Log Mentored Session &amp; Commission Request</h3>
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div>
              <label className="text-sm font-medium">Amount (USD)</label>
              <input value={amount} onChange={e => setAmount(e.target.value)} className="w-full mt-1 p-3 border rounded-lg" placeholder="e.g. 15" />
            </div>
            <div>
              <label className="text-sm font-medium">Student &amp; Session Description</label>
              <input value={description} onChange={e => setDescription(e.target.value)} className="w-full mt-1 p-3 border rounded-lg" placeholder="e.g. Mentored Tinashe on Arduino PID control" />
            </div>
            <div>
              <button type="submit" disabled={loading} className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-bold cursor-pointer">{loading ? 'Submitting...' : 'Submit Session Log'}</button>
            </div>
          </form>
        </div>
      </div>

      {/* Official Stipend & Remuneration Slips Section */}
      <div className="p-6 bg-white rounded-3xl border border-slate-100 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-indigo-600" />
              <span>Official Stipend &amp; Remuneration Slips</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified computer-generated payslips issued by YARA Treasury for your mentoring and training services.
            </p>
          </div>

          {stipendSlips.length > 0 && (
            <span className="text-xs font-bold text-slate-500">
              Total Disbursed: <strong className="text-emerald-600">${stipendsPaidTotal.toFixed(2)} USD</strong>
            </span>
          )}
        </div>

        {stipendSlips.length === 0 ? (
          <div className="py-10 text-center bg-slate-50/60 rounded-2xl border border-dashed border-slate-200 space-y-2">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">No Disbursed Stipend Slips Yet</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              When an administrator authorizes your session stipend or milestone payout in the Admin Console, your verifiable payslip will appear here for download.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-400 text-[10px] font-black uppercase tracking-widest border-b border-slate-100">
                  <th className="py-3 px-4">Slip Ref</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Remuneration Breakdown</th>
                  <th className="py-3 px-4">Net Disbursed</th>
                  <th className="py-3 px-4">Method &amp; Txn</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stipendSlips.map(slip => (
                  <tr key={slip.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{slip.id}</td>
                    <td className="py-3 px-4 text-slate-600">
                      <div className="font-medium text-slate-900">{slip.disbursement_date}</div>
                      {slip.reason_for_stipend && (
                        <p className="text-[10px] text-indigo-600 font-bold">{slip.reason_for_stipend}</p>
                      )}
                      {slip.location && (
                        <p className="text-[10px] text-slate-400">📍 {slip.location} {slip.number_of_days ? `(${slip.number_of_days}d)` : ''}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      Base: <span className="font-bold text-slate-800">${Number(slip.base_stipend).toFixed(2)}</span>
                      {Number(slip.allowance_amount) > 0 && ` + Allw: $${Number(slip.allowance_amount).toFixed(2)}`}
                      {Number(slip.travel_subsistence_ts) > 0 && ` + T&S: $${Number(slip.travel_subsistence_ts).toFixed(2)}`}
                    </td>
                    <td className="py-3 px-4 font-black text-emerald-600 text-sm">
                      ${Number(slip.net_amount_received).toFixed(2)} {slip.currency}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-700 capitalize">{slip.payment_method?.replace('_', ' ') || 'Direct'}</span>
                      <p className="text-[10px] text-slate-400 font-mono">{slip.payment_reference}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${slip.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                        {slip.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => printStipendSlip(slip)}
                          className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-all cursor-pointer"
                          title="Print Slip"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadStipendSlipPdf(slip)}
                          className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 transition-all cursor-pointer"
                          title="Download PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="p-6 bg-white rounded-3xl border shadow-sm">
        <h3 className="font-bold">Your Logged Mentorship &amp; Commission Sessions</h3>
        <ul className="mt-4 space-y-3">
          {logs.length === 0 && (
            <div className="py-12 text-center text-slate-400">No session logs yet — log one above or in the Mentorship Hub.</div>
          )}
          {logs.map(l => (
            <li key={l.id || l.session_id} className="p-3 border rounded-lg flex items-center justify-between">
              <div>
                <div className="font-bold">${l.amount_received} — {l.description || l.session_id}</div>
                <div className="text-xs text-slate-500">{l.created_at ? new Date(l.created_at).toLocaleString() : 'Recent'}</div>
              </div>
              <div className={`text-sm font-semibold ${l.admin_approved ? 'text-emerald-600' : 'text-amber-600'}`}>
                {l.admin_approved ? 'Approved' : 'Pending'}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Real-time Student Reviews & Ratings */}
      <div className="p-6 bg-white rounded-3xl border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 text-xs font-bold uppercase tracking-wider mb-1">
              <Star className="w-4 h-4 fill-current text-amber-400" />
              <span>Real-Time Feedback</span>
            </div>
            <h3 className="text-xl font-black text-slate-900">Student Reviews &amp; Ratings</h3>
            <p className="text-xs text-slate-500">Live evaluations and comments submitted by your mentees.</p>
          </div>

          <div className="flex items-center gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-100">
            <div className="text-center">
              <span className="text-2xl font-black text-slate-900">{averageRating}</span>
              <span className="text-xs text-amber-500 font-bold block">★ Rating</span>
            </div>
            <div className="w-px h-8 bg-slate-200" />
            <div className="text-center">
              <span className="text-2xl font-black text-indigo-600">{mentorReviews.length}</span>
              <span className="text-xs text-slate-500 font-bold block">Reviews</span>
            </div>
          </div>
        </div>

        {mentorReviews.length === 0 ? (
          <div className="py-12 text-center text-slate-400 space-y-2">
            <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium">No student reviews received yet.</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">When learners review or comment on you in the Mentorship Hub or Feedback Center, they will appear here in real time.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {mentorReviews.map((rev) => {
              const reviewBody = rev.comment || rev.review_text || '';
              return (
                <div key={rev.id} className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-xs overflow-hidden">
                        {rev.student?.avatar_url ? (
                          <img src={rev.student.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <span className="font-bold text-slate-900 text-xs block">{rev.student_name || rev.learner_name || rev.student?.display_name || 'YARA Learner'}</span>
                        <span className="text-[10px] text-slate-400">{rev.created_at ? new Date(rev.created_at).toLocaleDateString() : 'Recent'}</span>
                      </div>
                    </div>
                    <div className="flex items-center text-amber-400">
                      {Array.from({ length: Number(rev.rating) || 5 }).map((_, i) => (
                        <Star key={i} className="w-3.5 h-3.5 fill-current" />
                      ))}
                    </div>
                  </div>
                  {reviewBody && (
                    <p className="text-xs text-slate-700 leading-relaxed font-medium bg-white p-3 rounded-xl border border-slate-200/60 whitespace-pre-wrap">
                      "{reviewBody}"
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
