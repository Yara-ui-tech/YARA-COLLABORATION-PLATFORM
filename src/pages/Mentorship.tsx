import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../components/AuthContext';
import { supabase } from '../lib/supabase';
import { stipendService } from '../services/stipendService';
import {
  Users,
  Search,
  MessageSquare,
  CheckCircle2,
  XCircle,
  Clock,
  Star,
  Loader2,
  Send,
  DollarSign,
  Award,
  Video,
  Play,
  ExternalLink,
  Calendar,
  Plus,
  FileText,
  Info,
  Save,
  ChevronDown,
  ChevronUp,
  Zap,
  Brain,
  Compass,
  ShieldCheck,
  Check,
  Phone,
  Link as LinkIcon,
  MessageCircle,
  AlertTriangle,
  Sparkles,
  Copy,
  ExternalLink as ExtLinkIcon,
  Trash2,
  UserX,
  ArrowRight
} from 'lucide-react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { ASSETS } from '../constants/assets';
import PlaceholderImage from '../components/PlaceholderImage';


export interface MentorReviewItem {
  id: string;
  student_name: string;
  rating: number;
  date: string;
  comment: string;
}

export interface EnhancedMentor {
  id: string;
  display_name: string;
  title?: string;
  bio?: string;
  rating?: number;
  review_count?: number;
  mentored_count?: number;
  skills?: string[] | string;
  strengths?: string[];
  avatar_url?: string;
  reviews?: MentorReviewItem[];
  email?: string;
  role?: string;
}

export default function Mentorship() {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const isUserAdmin = Boolean(
    profile?.role === 'admin' ||
    profile?.email === 'manongwasimbarashe394@gmail.com' ||
    profile?.email === 'goyaracorp@gmail.com' ||
    user?.email === 'manongwasimbarashe394@gmail.com' ||
    user?.email === 'goyaracorp@gmail.com'
  );

  const [activeTab, setActiveTab] = useState<'mentors' | 'requests' | 'live' | 'materials'>('mentors');
  const [mentors, setMentors] = useState<any[]>([]);
  const [isRemovingMentorId, setIsRemovingMentorId] = useState<string | null>(null);

  const handleRemoveMentor = async (mentor: any) => {
    const mentorName = mentor.display_name || mentor.name || 'this mentor';
    const confirmed = window.confirm(
      `Remove Mentor Confirmation:\n\nAre you sure you want to remove ${mentorName} from active mentors?\n\nTheir role will be reverted to innovator, and they will immediately be removed from the public mentors directory.`
    );
    if (!confirmed) return;

    setIsRemovingMentorId(mentor.id);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ 
          role: 'innovator',
          updated_at: new Date().toISOString()
        })
        .eq('id', mentor.id);

      if (error) throw error;

      // Remove immediately from state
      setMentors(prev => prev.filter(m => m.id !== mentor.id));
      alert(`Successfully removed "${mentorName}" as a mentor. Their role was reverted to innovator.`);
    } catch (err: any) {
      console.error('Failed to remove mentor:', err);
      alert(`Failed to remove mentor: ${err.message || 'Unknown error'}`);
    } finally {
      setIsRemovingMentorId(null);
    }
  };
  const [requests, setRequests] = useState<any[]>([]);
  const [liveSessions, setLiveSessions] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isRequesting, setIsRequesting] = useState<string | null>(null);
  const [isReviewing, setIsReviewing] = useState<any | null>(null);
  const [showLiveModal, setShowLiveModal] = useState(false);
  const [liveTitle, setLiveTitle] = useState('');
  const [liveCategory, setLiveCategory] = useState<'junior' | 'intermediate' | 'senior' | 'teachers'>('junior');
  const [liveVideoUrl, setLiveVideoUrl] = useState('');
  const [liveSkills, setLiveSkills] = useState('');
  const [isExternal, setIsExternal] = useState(false);
  const [externalAnnouncement, setExternalAnnouncement] = useState('');
  const [externalLink, setExternalLink] = useState('');
  const [requestMessage, setRequestMessage] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewGuestName, setReviewGuestName] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedLiveCategory, setSelectedLiveCategory] = useState<'all' | 'junior' | 'intermediate' | 'senior' | 'teachers'>('all');
  const [studyMaterials, setStudyMaterials] = useState<any[]>([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadUrl, setUploadUrl] = useState('');
  const [uploadType, setUploadType] = useState<'pdf' | 'doc' | 'video' | 'other'>('pdf');
  const [showLogSessionModal, setShowLogSessionModal] = useState(false);
  const [logSessionId, setLogSessionId] = useState('');
  const [logAmount, setLogAmount] = useState('');
  const [logDescription, setLogDescription] = useState('');
  const [selectedLinkedRequestId, setSelectedLinkedRequestId] = useState<string | null>(null);
  const [messagesMap, setMessagesMap] = useState<Record<string, any[]>>({});

  // Smart Mentor Matcher & Review Visibility States
  const [smartGoalQuery, setSmartGoalQuery] = useState('');
  const [matchedMentor, setMatchedMentor] = useState<EnhancedMentor | null>(null);
  const [matchScore, setMatchScore] = useState<number>(0);
  const [matchReasons, setMatchReasons] = useState<string[]>([]);
  const [expandedReviewsMentorId, setExpandedReviewsMentorId] = useState<string | null>(null);
  const [bookingSessionType, setBookingSessionType] = useState('Code & Architecture Review');
  const [bookingDate, setBookingDate] = useState(new Date(Date.now() + 86400000).toISOString().split('T')[0]);
  const [bookingTimeSlot, setBookingTimeSlot] = useState('14:00 - 15:30 CAT');
  const [bookingSuccess, setBookingSuccess] = useState(false);

  const [searchParams] = useSearchParams();
  const [meetingLinks, setMeetingLinks] = useState<Record<string, string>>({});
  const [replyInputs, setReplyInputs] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Dynamic Live Mentor Stats (dynamically computed from sessions, requests, reviews and slips)
  const [mentorStats, setMentorStats] = useState<{
    mentoredCount: number;
    commission: string;
    rating: string;
    reviewCount: number;
  }>({
    mentoredCount: 0,
    commission: '0.00',
    rating: '0.0',
    reviewCount: 0
  });

  const computeMentorStats = useCallback(async () => {
    if (!user) return;
    try {
      // 1. Fetch real reviews for this mentor from mentor_reviews (merge with local backup)
      const { data: revsData } = await supabase
        .from('mentor_reviews')
        .select('*')
        .eq('mentor_id', user.id);

      let localRevs: any[] = [];
      try {
        const raw = localStorage.getItem('yara_local_mentor_reviews');
        if (raw) {
          localRevs = JSON.parse(raw).filter((lr: any) => lr.mentor_id === user.id);
        }
      } catch {}

      const dbRevList = revsData || [];
      const dbRevIds = new Set(dbRevList.map((r: any) => String(r.id)));
      const revList = [...dbRevList, ...localRevs.filter((lr: any) => !dbRevIds.has(String(lr.id)))];
      const reviewCount = revList.length;
      let calculatedRating = '0.0';
      if (reviewCount > 0) {
        const totalRating = revList.reduce((sum: number, r: any) => sum + Number(r.rating || 5), 0);
        calculatedRating = (totalRating / reviewCount).toFixed(1);
      }

      // 2. Fetch completed/accepted requests for this mentor (both state & DB)
      let dbMentorReqs: any[] = [];
      try {
        const { data: reqRows } = await supabase
          .from('mentorship_requests')
          .select('*')
          .eq('mentor_id', user.id);
        if (reqRows) dbMentorReqs = reqRows;
      } catch {}

      const reqIdSeen = new Set(dbMentorReqs.map((r: any) => String(r.id)));
      const combinedMentorReqs = [
        ...dbMentorReqs,
        ...requests.filter((r: any) => (r.mentor_id === user.id || r.mentor_id === profile?.id) && !reqIdSeen.has(String(r.id)))
      ];
      const acceptedOrCompleted = combinedMentorReqs.filter(r =>
        ['accepted', 'completed', 'scheduled', 'in_progress'].includes(r.status)
      );
      const uniqueRequesters = new Set(
        acceptedOrCompleted.map(r => r.requester_id || r.requester_name).filter(Boolean)
      );

      // 3. Fetch logged sessions from mentor_session_logs & localStorage
      let sessionLogs: any[] = [];
      try {
        const { data: dbLogs } = await supabase
          .from('mentor_session_logs')
          .select('*')
          .eq('mentor_id', user.id);
        if (dbLogs) sessionLogs = dbLogs;
      } catch {}

      try {
        const rawLocal = localStorage.getItem('yara_mentor_session_logs');
        if (rawLocal) {
          const parsed = JSON.parse(rawLocal);
          const userLocalLogs = parsed.filter((l: any) => l.mentor_id === user.id);
          const existingIds = new Set(sessionLogs.map(l => l.id));
          userLocalLogs.forEach((l: any) => {
            if (!existingIds.has(l.id)) sessionLogs.push(l);
          });
        }
      } catch {}

      // 3b. Fetch delivered session assignments
      let deliveredAssignmentsCount = 0;
      try {
        const { data: assignData } = await supabase
          .from('session_assignments')
          .select('id, status')
          .eq('mentor_id', user.id)
          .eq('status', 'delivered');
        deliveredAssignmentsCount = (assignData || []).length;
      } catch {}

      // 4. Fetch stipend slips received by this mentor
      let slips: any[] = [];
      try {
        slips = await stipendService.getStipendsForUser(user.id, user.email, profile?.display_name);
      } catch {}

      const slipTotal = slips.reduce((sum: number, s: any) => sum + (Number(s.net_amount_received) || Number(s.gross_amount) || Number(s.base_stipend) || 0), 0);
      const sessionTotal = sessionLogs.reduce((sum: number, s: any) => sum + (Number(s.amount_received) || Number(s.amount) || 0), 0);
      
      const computedCommission = Math.max(
        slipTotal,
        sessionTotal,
        parseFloat(String(profile?.total_commission || '0'))
      );

      const totalStudents = Math.max(
        uniqueRequesters.size,
        acceptedOrCompleted.length,
        sessionLogs.length,
        deliveredAssignmentsCount,
        Number(profile?.mentored_count) || 0
      );

      const finalStats = {
        mentoredCount: totalStudents,
        commission: computedCommission.toFixed(2),
        rating: reviewCount > 0 ? calculatedRating : (profile?.rating && Number(profile.rating) > 0 ? Number(profile.rating).toFixed(1) : '0.0'),
        reviewCount: reviewCount
      };

      setMentorStats(finalStats);

      // Keep Supabase profiles table in sync so other views also see fresh numbers
      if (
        profile && (
          profile.mentored_count !== totalStudents ||
          Math.abs(Number(profile.total_commission || 0) - computedCommission) > 0.01 ||
          (reviewCount > 0 && String(profile.rating) !== calculatedRating)
        )
      ) {
        supabase
          .from('profiles')
          .update({
            mentored_count: totalStudents,
            total_commission: computedCommission,
            rating: reviewCount > 0 ? parseFloat(calculatedRating) : (profile.rating || 0),
            updated_at: new Date().toISOString()
          })
          .eq('id', user.id)
          .then(() => {
            if (refreshProfile) refreshProfile().catch(() => {});
          });
      }
    } catch (err) {
      console.warn('Error computing mentor dynamic stats:', err);
    }
  }, [user, profile, requests, refreshProfile]);

  useEffect(() => {
    if (profile?.role === 'mentor' && user) {
      computeMentorStats();
      const handleDisbursed = () => {
        computeMentorStats();
      };
      window.addEventListener('yara_stipend_disbursed', handleDisbursed);
      return () => {
        window.removeEventListener('yara_stipend_disbursed', handleDisbursed);
      };
    }
  }, [user, profile, requests, computeMentorStats]);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && ['mentors', 'requests', 'live', 'materials'].includes(tabParam)) {
      setActiveTab(tabParam as any);
    }
  }, [searchParams]);

  const runSmartMentorMatcher = (queryText: string) => {
    const q = queryText.trim().toLowerCase();
    if (!q) {
      setMatchedMentor(null);
      return;
    }

    if (!mentors || mentors.length === 0) {
      setMatchedMentor(null);
      setMatchScore(0);
      setMatchReasons(['No registered mentors available on the platform yet.']);
      return;
    }

    let bestScore = 0;
    let bestMentor: EnhancedMentor | null = null;
    let bestReasons: string[] = [];

    mentors.forEach(m => {
      let score = 50;
      const reasons: string[] = [];

      const mSkills: string[] = Array.isArray(m.skills)
        ? m.skills
        : (typeof m.skills === 'string' && m.skills.trim()
            ? m.skills.split(',').map((s: string) => s.trim())
            : []);
      const mStrengths: string[] = Array.isArray(m.strengths) ? m.strengths : [];
      const mTitle = (m.title || '').toLowerCase();
      const mBio = (m.bio || '').toLowerCase();
      const mName = (m.display_name || '').toLowerCase();

      const allKeywords = [...mSkills, ...mStrengths, mTitle, mBio, mName].map(k => (k || '').toLowerCase());
      const qWords = q.split(/\s+/).filter(w => w.length > 2);
      let matchCount = 0;

      qWords.forEach(word => {
        if (allKeywords.some(kw => kw.includes(word))) {
          matchCount++;
          score += 15;
        }
      });

      const directMatchedSkills = mSkills.filter(skill => {
        const s = skill.toLowerCase();
        return qWords.some(w => s.includes(w) || w.includes(s));
      });

      if (directMatchedSkills.length > 0) {
        score += directMatchedSkills.length * 20;
        reasons.push(`Direct skill match: ${directMatchedSkills.slice(0, 3).join(', ')}`);
      }
      if (m.mentored_count && m.mentored_count > 0) {
        reasons.push(`Experienced mentor with ${m.mentored_count}+ students successfully guided`);
      }
      if (m.rating && Number(m.rating) >= 4.5) {
        reasons.push(`Top student rating (${Number(m.rating).toFixed(1)} ★)`);
      }
      if (reasons.length === 0) {
        reasons.push('Verified engineering mentor open to 1-on-1 technical advisory sessions');
      }

      const finalScore = Math.min(99, Math.max(65, score));
      if (finalScore > bestScore || !bestMentor) {
        bestScore = finalScore;
        bestMentor = m;
        bestReasons = reasons;
      }
    });

    if (bestMentor) {
      setMatchedMentor(bestMentor);
      setMatchScore(bestScore);
      setMatchReasons(bestReasons.slice(0, 3));
    }
  };

  const fetchMessagesForRequest = async (requestId: string) => {
    try {
      const { data, error } = await supabase
        .from('mentorship_messages')
        .select('*')
        .eq('request_id', requestId)
        .order('created_at', { ascending: true });
      if (!error && data) {
        setMessagesMap(prev => ({ ...prev, [requestId]: data }));
      }
    } catch (err) {
      console.warn('Error fetching messages:', err);
    }
  };

  const fetchMentors = useCallback(async () => {
    try {
      const [mentorsRes, reviewsRes, allProfilesRes, reqsRes, logsRes, assignsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('*')
          .eq('role', 'mentor')
          .order('created_at', { ascending: false }),
        supabase
          .from('mentor_reviews')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('profiles')
          .select('id, display_name'),
        supabase
          .from('mentorship_requests')
          .select('id, mentor_id, requester_id, requester_name, status'),
        supabase
          .from('mentor_session_logs')
          .select('id, mentor_id'),
        supabase
          .from('session_assignments')
          .select('id, mentor_id, status')
          .eq('status', 'delivered')
      ]);

      const mentorsData = mentorsRes.data;
      if (mentorsRes.error || !mentorsData) {
        setMentors([]);
        return;
      }

      const profileNameMap: Record<string, string> = {};
      (allProfilesRes.data || []).forEach((p: any) => {
        if (p?.id && p?.display_name) profileNameMap[p.id] = p.display_name;
      });

      // Merge DB + local reviews
      let localReviews: any[] = [];
      try {
        const raw = localStorage.getItem('yara_local_mentor_reviews');
        if (raw) localReviews = JSON.parse(raw);
      } catch {}
      const dbRevs = reviewsRes.data || [];
      const dbRevIds = new Set(dbRevs.map((r: any) => String(r.id)));
      const allReviews = [
        ...dbRevs,
        ...localReviews.filter((lr: any) => !dbRevIds.has(String(lr.id)))
      ].sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      // Merge DB + local mentorship requests
      let localReqs: any[] = [];
      try {
        const raw = localStorage.getItem('yara_local_mentorship_requests');
        if (raw) localReqs = JSON.parse(raw);
      } catch {}
      const dbReqs = reqsRes.data || [];
      const dbReqIds = new Set(dbReqs.map((r: any) => String(r.id)));
      const allReqs = [
        ...dbReqs,
        ...localReqs.filter((lr: any) => !dbReqIds.has(String(lr.id)))
      ];

      // Merge DB + local session logs
      let localLogs: any[] = [];
      try {
        const raw = localStorage.getItem('yara_mentor_session_logs');
        if (raw) localLogs = JSON.parse(raw);
      } catch {}
      const dbLogs = logsRes.data || [];
      const dbLogIds = new Set(dbLogs.map((l: any) => String(l.id)));
      const allLogs = [
        ...dbLogs,
        ...localLogs.filter((ll: any) => !dbLogIds.has(String(ll.id)))
      ];

      const deliveredAssigns = assignsRes.data || [];

      const enriched = mentorsData.map((m: any) => {
        const mentorReviews = allReviews.filter(
          (r: any) =>
            String(r.mentor_id || '') === String(m.id) ||
            (!r.mentor_id && r.mentor_name && m.display_name && r.mentor_name.toLowerCase() === m.display_name.toLowerCase())
        );
        const reviewCount = mentorReviews.length;
        const totalScore = mentorReviews.reduce((sum: number, r: any) => sum + Number(r.rating || 5), 0);
        const avgRating = reviewCount > 0 ? Number((totalScore / reviewCount).toFixed(1)) : null;

        const mentorReqs = allReqs.filter(
          (r: any) =>
            String(r.mentor_id || '') === String(m.id) &&
            ['accepted', 'completed', 'scheduled', 'in_progress'].includes(r.status)
        );
        const uniqueMentees = new Set(mentorReqs.map((r: any) => r.requester_id || r.requester_name).filter(Boolean));
        const mentorLogsCount = allLogs.filter((l: any) => String(l.mentor_id || '') === String(m.id)).length;
        const mentorDeliveredCount = deliveredAssigns.filter((a: any) => String(a.mentor_id || '') === String(m.id)).length;

        const computedMentoredCount = Math.max(
          Number(m.mentored_count) || 0,
          uniqueMentees.size,
          mentorReqs.length,
          mentorLogsCount,
          mentorDeliveredCount
        );

        return {
          ...m,
          mentored_count: computedMentoredCount,
          rating: avgRating,
          review_count: reviewCount,
          reviews: mentorReviews.map((r: any) => ({
            id: r.id,
            student_name:
              r.learner_name ||
              r.student_name ||
              (r.student_id && profileNameMap[r.student_id]) ||
              (r.learner_id && profileNameMap[r.learner_id]) ||
              'Verified Learner',
            rating: Number(r.rating) || 5,
            date: r.created_at ? new Date(r.created_at).toLocaleDateString() : 'Recent',
            comment: r.comment || r.review_text || ''
          }))
        };
      });

      setMentors(enriched);
    } catch (err) {
      console.warn('Error fetching mentors:', err);
      setMentors([]);
    }
  }, []);

  useEffect(() => {

    const fetchRequests = async () => {
      if (!user) return;
      try {
        let dbRequests: any[] = [];
        const isUserMentor = profile?.role === 'mentor';

        let query = supabase.from('mentorship_requests').select('*');
        if (!isUserAdmin) {
          if (isUserMentor) {
            // Target mentor ONLY: query requests where mentor_id is user.id
            query = query.eq('mentor_id', user.id);
          } else {
            // Requester ONLY: query requests where requester_id is user.id
            query = query.eq('requester_id', user.id);
          }
        }
        const { data, error } = await query.order('created_at', { ascending: false });
        if (!error && data) {
          dbRequests = data;
        }

        // Merge with local persistent requests ONLY if the current user is strictly permitted:
        // - Admin can see all
        // - Target mentor can ONLY see requests specifically addressed to them (mentor_id === user.id)
        // - Requester can see their own request (requester_id === user.id)
        let localRequests: any[] = [];
        try {
          const raw = localStorage.getItem('yara_local_mentorship_requests');
          if (raw) localRequests = JSON.parse(raw);
        } catch { }

        const dbIds = new Set(dbRequests.map(r => r.id));
        const filteredLocal = localRequests.filter(lr => {
          if (dbIds.has(lr.id)) return false;
          if (isUserAdmin) return true;
          if (isUserMentor && lr.mentor_id && (lr.mentor_id === user.id || lr.mentor_id === profile?.id)) return true;
          if (lr.requester_id === user.id) return true;
          return false;
        });

        // Enforce strict privacy filter on all merged requests:
        // Only target mentor, requester, and admin can ever see the request!
        const strictlyAuthorized = [...dbRequests, ...filteredLocal].filter(r => {
          if (isUserAdmin) return true;
          if (r.requester_id === user.id) return true;
          if (r.mentor_id && (r.mentor_id === user.id || r.mentor_id === profile?.id)) return true;
          return false;
        });

        setRequests(strictlyAuthorized);
        strictlyAuthorized.forEach((r: any) => fetchMessagesForRequest(r.id));
      } catch (err) {
        console.warn('Error fetching requests:', err);
      }
    };

    const fetchRequestsAndMessages = async () => {
      await fetchRequests();
    };


    const fetchLiveSessions = async () => {
      let query = supabase
        .from('live_sessions')
        .select('*, mentor:profiles!mentor_id(display_name)')
        .eq('is_live', true);

      // Non-admins only see approved sessions, or their own
      if (profile?.role !== 'admin') {
        query = query.or(`is_approved.eq.true,mentor_id.eq.${user?.id}`);
      }

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) console.error('Error fetching live sessions:', error);
      else {
        const clean = (data || []).filter((s: any) => s.title !== 'Nkan' && s.title !== 'Jakk' && s.title?.trim()?.length > 0);
        setLiveSessions(clean);
      }
    };

    const fetchStudyMaterials = async () => {
      const { data, error } = await supabase
        .from('study_materials')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) console.error('Error fetching materials:', error);
      else setStudyMaterials(data || []);
    };

    fetchMentors();
    fetchRequestsAndMessages();
    fetchLiveSessions();
    fetchStudyMaterials();

    let requestsSubscription: any = null;
    try {
      const uniqueTopic = `mentorship_changes_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      requestsSubscription = supabase
        .channel(uniqueTopic)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'mentorship_requests' }, () => {
          fetchRequests();
          fetchMentors();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'mentor_reviews' }, () => {
          fetchMentors();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'mentor_session_logs' }, () => {
          fetchMentors();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'mentorship_messages' }, (payload: any) => {
          try {
            const reqId = payload?.new?.request_id || payload?.old?.request_id;
            if (reqId) fetchMessagesForRequest(reqId);
          } catch (err: any) {
            console.warn('Realtime message update notice:', err?.message || err);
          }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'live_sessions' }, () => {
          fetchLiveSessions();
        })
        .subscribe();
    } catch (e) {
      console.warn('Mentorship realtime subscription notice:', e);
    }

    const handleLocalSync = () => {
      fetchMentors();
      fetchRequests();
    };
    window.addEventListener('yara_mentor_review_updated', handleLocalSync);
    window.addEventListener('yara_mentorship_updated', handleLocalSync);

    return () => {
      window.removeEventListener('yara_mentor_review_updated', handleLocalSync);
      window.removeEventListener('yara_mentorship_updated', handleLocalSync);
      if (requestsSubscription) {
        try {
          supabase.removeChannel(requestsSubscription);
        } catch { }
      }
    };
  }, [user, profile?.role, fetchMentors]);

  const startLiveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !liveTitle.trim()) return;

    setLoading(true);
    try {
      const roomId = Math.random().toString(36).substring(2, 12);
      const { data, error } = await supabase.from('live_sessions').insert({
        mentor_id: user.id,
        title: liveTitle,
        category: liveCategory,
        room_id: roomId,
        video_url: isExternal ? externalLink.trim() : (liveVideoUrl.trim() || null),
        required_skills: liveSkills.split(',').map(s => s.trim()).filter(s => s),
        is_live: true,
        is_approved: profile?.role === 'admin', // Admins are auto-approved
        description: isExternal ? externalAnnouncement : null, // Assuming description exists or adding it
        is_external: isExternal
      }).select().single();

      if (error) throw error;

      setShowLiveModal(false);
      setLiveTitle('');
      setLiveVideoUrl('');
      setLiveSkills('');
      setIsExternal(false);
      setExternalAnnouncement('');
      setExternalLink('');

      if (profile?.role === 'admin') {
        navigate(`/live/${roomId}`);
      } else {
        alert('Your live session request has been sent to admins for approval.');
      }
    } catch (error) {
      console.error('Error starting live session:', error);
    } finally {
      setLoading(false);
    }
  };

  const endLiveSession = async (sessionId: string) => {
    try {
      const { error } = await supabase
        .from('live_sessions')
        .update({ is_live: false, ended_at: new Date().toISOString() })
        .eq('id', sessionId);
      if (error) throw error;
      setLiveSessions(prev => prev.filter(s => s.id !== sessionId));
    } catch (error) {
      console.error('Error ending session:', error);
    }
  };

  const deleteLiveSession = async (sessionId: string) => {
    if (!window.confirm('Are you sure you want to remove this live session? This will permanently remove it from the platform.')) {
      return;
    }
    try {
      const { error } = await supabase
        .from('live_sessions')
        .delete()
        .eq('id', sessionId);

      if (error) {
        // Fallback to closing session if delete is restricted by RLS
        await supabase
          .from('live_sessions')
          .update({ is_live: false, ended_at: new Date().toISOString() })
          .eq('id', sessionId);
      }
      setLiveSessions(prev => prev.filter(s => s.id !== sessionId));
    } catch (error) {
      console.error('Error deleting live session:', error);
      setLiveSessions(prev => prev.filter(s => s.id !== sessionId));
    }
  };

  const handleRequest = async (mentorId: string) => {
    if (!user) return;
    setLoading(true);
    try {
      if (!whatsapp?.trim()) {
        throw new Error('Please provide your WhatsApp number for mentorship contact.');
      }

      const targetMentor = mentors.find(m => m.id === mentorId);
      const mentorDisplayName = targetMentor?.display_name || 'Industrial Mentor';
      const formattedMessage = `[Session: ${bookingSessionType} | Date: ${bookingDate} | Slot: ${bookingTimeSlot}] ${requestMessage}`;
      const newReqId = typeof crypto !== 'undefined' && crypto.randomUUID 
        ? crypto.randomUUID() 
        : '00000000-0000-4000-8000-' + Date.now().toString(16).padStart(12, '0');

      const newLocalRequest = {
        id: newReqId,
        requester_id: user.id,
        requester_name: profile?.display_name || user.email?.split('@')[0] || 'Student',
        mentor_id: mentorId,
        mentor_name: mentorDisplayName,
        status: 'pending',
        message: formattedMessage,
        whatsapp_number: whatsapp.trim(),
        session_type: bookingSessionType,
        session_date: bookingDate,
        session_time_slot: bookingTimeSlot,
        topic: bookingSessionType,
        created_at: new Date().toISOString()
      };

      try {
        const { data: dbData, error: dbErr } = await supabase.from('mentorship_requests').insert({
          id: newReqId,
          requester_id: user.id,
          requester_name: newLocalRequest.requester_name,
          mentor_id: mentorId,
          mentor_name: mentorDisplayName,
          status: 'pending',
          message: formattedMessage,
          whatsapp_number: whatsapp.trim(),
          session_type: bookingSessionType,
          session_date: bookingDate,
          session_time_slot: bookingTimeSlot,
          topic: bookingSessionType
        }).select().single();

        if (dbData?.id) {
          newLocalRequest.id = dbData.id;
        }
      } catch (err) {
        console.warn('Supabase request insert notice:', err);
      }

      // Persist to local storage
      try {
        const raw = localStorage.getItem('yara_local_mentorship_requests');
        const existing = raw ? JSON.parse(raw) : [];
        localStorage.setItem('yara_local_mentorship_requests', JSON.stringify([newLocalRequest, ...existing]));
      } catch { }

      setRequests(prev => [newLocalRequest, ...prev]);

      setBookingSuccess(true);
      setTimeout(() => {
        setIsRequesting(null);
        setBookingSuccess(false);
        setRequestMessage('');
        setWhatsapp('');
        // Automatically switch to requests tab so user sees their active request
        setActiveTab('requests');
      }, 1500);
    } catch (error: any) {
      console.error('Error requesting mentorship:', error);
      alert(error.message || 'Error booking mentorship.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (requestId: string, status: 'accepted' | 'declined' | 'completed') => {
    try {
      await supabase
        .from('mentorship_requests')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', requestId);

      const targetReq = requests.find(r => r.id === requestId);
      const updatedRequests = requests.map(r => r.id === requestId ? { ...r, status } : r);
      setRequests(updatedRequests);

      try {
        const raw = localStorage.getItem('yara_local_mentorship_requests');
        if (raw) {
          const list = JSON.parse(raw);
          const updated = list.map((r: any) => r.id === requestId ? { ...r, status } : r);
          localStorage.setItem('yara_local_mentorship_requests', JSON.stringify(updated));
        }
      } catch { }

      // When a mentor accepts or completes a mentorship session, persist their updated mentored_count immediately
      const targetMentorId = targetReq?.mentor_id || (profile?.role === 'mentor' ? user?.id : null);
      if ((status === 'accepted' || status === 'completed') && targetMentorId) {
        try {
          const acceptedForMentor = updatedRequests.filter(
            r => String(r.mentor_id) === String(targetMentorId) && ['accepted', 'completed', 'scheduled', 'in_progress'].includes(r.status)
          );
          const existingMentor = mentors.find(m => String(m.id) === String(targetMentorId));
          const newMentoredCount = Math.max(
            Number(existingMentor?.mentored_count || 0),
            Number(profile?.id === targetMentorId ? profile?.mentored_count || 0 : 0),
            acceptedForMentor.length
          );

          await supabase
            .from('profiles')
            .update({ mentored_count: newMentoredCount, updated_at: new Date().toISOString() })
            .eq('id', targetMentorId);

          setMentors(prev => prev.map(m => String(m.id) === String(targetMentorId) ? { ...m, mentored_count: newMentoredCount } : m));
          if (profile?.id === targetMentorId) {
            setMentorStats(prev => ({ ...prev, mentoredCount: Math.max(prev.mentoredCount, newMentoredCount) }));
            if (refreshProfile) refreshProfile().catch(() => {});
          }
          window.dispatchEvent(new Event('yara_mentorship_updated'));
        } catch (cntErr) {
          console.warn('Notice syncing mentored_count:', cntErr);
        }
      }

      // Add system message to the request conversation
      await supabase.from('mentorship_messages').insert({
        request_id: requestId,
        sender_id: user?.id,
        sender_name: profile?.display_name || 'System',
        sender_role: 'system',
        message: `Mentorship session request marked as ${status.toUpperCase()}.`
      });

      fetchMessagesForRequest(requestId);
      fetchMentors();
    } catch (error) {
      console.error('Error updating status:', error);
    }
  };

  const handleSaveMeetingLink = async (requestId: string, link: string) => {
    if (!link.trim()) return;
    try {
      const cleanLink = link.trim();
      await supabase.from('mentorship_requests').update({ meeting_link: cleanLink }).eq('id', requestId);
      setRequests(prev => prev.map(r => r.id === requestId ? { ...r, meeting_link: cleanLink } : r));

      try {
        const raw = localStorage.getItem('yara_local_mentorship_requests');
        if (raw) {
          const list = JSON.parse(raw);
          const updated = list.map((r: any) => r.id === requestId ? { ...r, meeting_link: cleanLink } : r);
          localStorage.setItem('yara_local_mentorship_requests', JSON.stringify(updated));
        }
      } catch { }

      await supabase.from('mentorship_messages').insert({
        request_id: requestId,
        sender_id: user?.id,
        sender_name: profile?.display_name || 'Mentor',
        sender_role: 'mentor',
        message: `Virtual Meeting Link: ${cleanLink}`
      });

      fetchMessagesForRequest(requestId);
      alert('Virtual Meeting Link updated and shared with mentee.');
    } catch (err) {
      console.warn('Error saving meeting link:', err);
    }
  };

  const handleSendReply = async (requestId: string, messageText: string) => {
    if (!messageText.trim() || !user) return;
    try {
      const targetReq = requests.find(r => r.id === requestId);
      const isTargetMentor = Boolean(targetReq?.mentor_id && (user?.id === targetReq.mentor_id || profile?.id === targetReq.mentor_id));
      const isAdmin = Boolean(profile?.role === 'admin' || profile?.is_admin);
      const senderRole = isTargetMentor ? 'mentor' : (isAdmin ? 'admin' : 'mentee');

      const newMsg = {
        id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'msg_' + Date.now(),
        request_id: requestId,
        sender_id: user.id,
        sender_name: profile?.display_name || (isTargetMentor ? 'Assigned Mentor' : (isAdmin ? 'Administrator' : 'Mentee')),
        sender_role: senderRole,
        message: messageText.trim(),
        created_at: new Date().toISOString()
      };

      try {
        await supabase.from('mentorship_messages').insert({
          request_id: requestId,
          sender_id: user.id,
          sender_name: newMsg.sender_name,
          sender_role: newMsg.sender_role,
          message: messageText.trim()
        });
      } catch { }

      if (isTargetMentor) {
        try {
          await supabase.from('mentorship_requests').update({ mentor_response: messageText.trim() }).eq('id', requestId);
        } catch { }
      }

      setMessagesMap(prev => ({
        ...prev,
        [requestId]: [...(prev[requestId] || []), newMsg]
      }));

      setReplyInputs(prev => ({ ...prev, [requestId]: '' }));
    } catch (err: any) {
      console.error('Error sending message:', err);
    }
  };


  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || (!uploadFile && !uploadUrl.trim()) || !uploadTitle.trim()) return;

    setLoading(true);
    try {
      let finalUrl = uploadUrl.trim();

      if (uploadFile) {
        // Check file size (limit to 5MB)
        if (uploadFile.size > 5 * 1024 * 1024) {
          throw new Error('File is too large. Maximum size is 5MB.');
        }

        const fileExt = uploadFile.name.split('.').pop();
        const fileName = `${user.id}-${Math.random().toString(36).substring(2)}.${fileExt}`;
        const filePath = `${fileName}`; // Simplified path

        const { error: uploadError } = await supabase.storage
          .from('materials')
          .upload(filePath, uploadFile, {
            upsert: true
          });

        if (uploadError) {
          // Check if error is the cryptic JSON parsing error
          if (uploadError.message?.includes("Unexpected token 'T'") || uploadError.message?.includes("is not valid JSON")) {
            throw new Error('Storage service returned an invalid response. This usually means the "materials" bucket does not exist or is not public. Please create it in your Supabase dashboard.');
          }
          throw uploadError;
        }

        const { data: { publicUrl } } = supabase.storage
          .from('materials')
          .getPublicUrl(filePath);

        finalUrl = publicUrl;
      }

      const { error } = await supabase.from('study_materials').insert({
        mentor_id: user.id,
        mentor_name: profile?.display_name || 'Anonymous',
        title: uploadTitle,
        description: uploadDescription,
        file_url: finalUrl,
        file_type: uploadType
      });

      if (error) throw error;

      setShowUploadModal(false);
      setUploadTitle('');
      setUploadDescription('');
      setUploadFile(null);
      setUploadUrl('');
      // fetchStudyMaterials();
    } catch (error: any) {
      console.error('Detailed material upload error:', error);
      alert(`Upload failed: ${error.message || 'Unknown error'}. 
      
Possible causes:
1. The "materials" storage bucket does not exist in your Supabase project.
2. The "materials" bucket is not set to "Public".
3. Row Level Security (RLS) policies for the "materials" bucket are missing or restrictive.`);
    } finally {
      setLoading(false);
    }
  };
  const handleSubmitReview = async () => {
    if (!isReviewing) return;
    setLoading(true);
    try {
      const reviewerName = profile?.display_name || user?.email?.split('@')[0] || reviewGuestName.trim() || 'Verified Learner';
      const nowIso = new Date().toISOString();
      const localRevId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `mrev-${Date.now()}`;
      const cleanReqId = isReviewing.id?.startsWith('rev-') ? null : isReviewing.id;

      const insertRecord: any = {
        mentor_id: isReviewing.mentor_id,
        student_id: user?.id || null,
        request_id: cleanReqId,
        mentor_name: isReviewing.mentor_name || 'Mentor',
        learner_id: user?.id || null,
        learner_name: reviewerName,
        rating: reviewRating,
        comment: reviewComment.trim(),
        review_text: reviewComment.trim(),
        is_approved: true
      };

      let { data: insertedRow, error } = await supabase
        .from('mentor_reviews')
        .insert(insertRecord)
        .select()
        .maybeSingle();

      if (error) {
        // Fallback retry with core columns if extended columns are not migrated on DB yet
        const coreRecord: any = {
          mentor_id: isReviewing.mentor_id,
          student_id: user?.id || null,
          request_id: cleanReqId,
          rating: reviewRating,
          comment: reviewComment.trim()
        };
        const retryRes = await supabase
          .from('mentor_reviews')
          .insert(coreRecord)
          .select()
          .maybeSingle();
        insertedRow = retryRes.data;
        error = retryRes.error;
      }

      const savedReview = {
        ...(insertedRow || {}),
        id: insertedRow?.id || localRevId,
        mentor_id: isReviewing.mentor_id,
        student_id: user?.id || null,
        mentor_name: isReviewing.mentor_name || 'Mentor',
        learner_name: reviewerName,
        student_name: reviewerName,
        rating: reviewRating,
        comment: reviewComment.trim(),
        review_text: reviewComment.trim(),
        created_at: insertedRow?.created_at || nowIso
      };

      // Persist local backup if DB write hit RLS/schema warning so it never disappears
      if (error) {
        console.warn('DB error inserting review, storing locally:', error);
        try {
          const existing = JSON.parse(localStorage.getItem('yara_local_mentor_reviews') || '[]');
          localStorage.setItem('yara_local_mentor_reviews', JSON.stringify([savedReview, ...existing]));
        } catch {}
      }

      // Recompute target mentor's real rating in profiles table
      try {
        const { data: mReviews } = await supabase
          .from('mentor_reviews')
          .select('rating')
          .eq('mentor_id', isReviewing.mentor_id);
        if (mReviews && mReviews.length > 0) {
          const avg = Number((mReviews.reduce((sum: number, r: any) => sum + Number(r.rating || 5), 0) / mReviews.length).toFixed(1));
          await supabase
            .from('profiles')
            .update({ rating: avg, updated_at: nowIso })
            .eq('id', isReviewing.mentor_id);
        }
      } catch (rErr) {
        console.warn('Notice updating mentor rating profile:', rErr);
      }

      if (profile?.role === 'mentor' && isReviewing.mentor_id === user?.id) {
        computeMentorStats();
      }

      // Re-fetch mentor records and auto-expand the reviewed mentor's reviews accordion
      await fetchMentors();
      setExpandedReviewsMentorId(isReviewing.mentor_id);
      window.dispatchEvent(new Event('yara_mentor_review_updated'));

      alert('Thank you! Your rating and review have been submitted successfully.');
      setIsReviewing(null);
      setReviewRating(5);
      setReviewComment('');
      setReviewGuestName('');
    } catch (error) {
      console.error('Error submitting review:', error);
      alert('Failed to submit review. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const openLogSessionModal = (targetReq?: any) => {
    let matched = targetReq;
    if (!matched) {
      // Find the most appropriate request belonging to or assigned to this mentor
      matched = requests.find(r =>
        (r.status === 'accepted' || r.status === 'completed') &&
        (r.mentor_id === user?.id || r.mentor_name === profile?.display_name || profile?.role === 'admin')
      ) || requests.find(r => r.mentor_id === user?.id || profile?.role === 'admin') || requests[0];
    }

    const defaultStandardCommission = 15.00;
    const commission = (
      profile?.commission_rate && profile.commission_rate > 0
        ? Math.max(10, profile.commission_rate * 100)
        : defaultStandardCommission
    ).toFixed(2);

    const nowStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

    if (matched) {
      setSelectedLinkedRequestId(matched.id);
      const student = matched.requester_name || 'Mentee';
      const topic = matched.topic || 'Robotics & AI Advisory';
      setLogSessionId(`Session: ${topic} (${student}) - ${nowStr}`);
      setLogAmount(commission);
      setLogDescription(
        `1-on-1 Technical Mentorship completed with ${student}.\nTopic: ${topic}\nDate: ${nowStr}\nSession delivered & verified on YARA Platform.`
      );
    } else {
      setSelectedLinkedRequestId(null);
      const sessionNum = (profile?.mentored_count || 0) + 1;
      setLogSessionId(`Session ${sessionNum}: Advanced Robotics & Embedded Systems - ${nowStr}`);
      setLogAmount(commission);
      setLogDescription(
        `Technical advisory and practical robotics guidance delivered to student.\nDate: ${nowStr}\nVerified by YARA Industrial Mentor.`
      );
    }

    setShowLogSessionModal(true);
  };

  const handleLogSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !logSessionId.trim() || !logAmount) return;

    setLoading(true);
    try {
      const amountVal = parseFloat(logAmount) || 0;
      const newLog = {
        mentor_id: user.id,
        session_id: logSessionId.trim(),
        amount_received: amountVal,
        description: logDescription.trim(),
        admin_approved: true,
        created_at: new Date().toISOString()
      };

      // 1. Insert into mentor_session_logs table in Supabase
      const { error: logErr } = await supabase.from('mentor_session_logs').insert(newLog);
      if (logErr) {
        console.warn('Supabase mentor_session_logs note:', logErr.message);
      }

      // 2. Cache in localStorage for offline & immediate access
      try {
        const existingLogs = JSON.parse(localStorage.getItem('yara_mentor_session_logs') || '[]');
        localStorage.setItem('yara_mentor_session_logs', JSON.stringify([newLog, ...existingLogs]));
      } catch { }

      // 3. If linked to a request, mark it as completed
      if (selectedLinkedRequestId) {
        await supabase.from('mentorship_requests').update({
          status: 'completed',
          notes: `Session verified & logged with $${amountVal.toFixed(2)} commission.`
        }).eq('id', selectedLinkedRequestId);

        setRequests(prev => prev.map(r => r.id === selectedLinkedRequestId ? {
          ...r,
          status: 'completed',
          notes: `Session verified & logged with $${amountVal.toFixed(2)} commission.`
        } : r));

        try {
          const raw = localStorage.getItem('yara_local_mentorship_requests');
          if (raw) {
            const localList = JSON.parse(raw);
            const updated = localList.map((r: any) => r.id === selectedLinkedRequestId ? {
              ...r,
              status: 'completed'
            } : r);
            localStorage.setItem('yara_local_mentorship_requests', JSON.stringify(updated));
          }
        } catch { }
      }

      // 4. Update profile stats: mentored_count and total_commission
      const currentCount = mentorStats.mentoredCount || profile?.mentored_count || 0;
      const currentCommission = parseFloat(mentorStats.commission || String(profile?.total_commission || '0'));
      const newCount = currentCount + 1;
      const newCommission = parseFloat((currentCommission + amountVal).toFixed(2));

      await supabase.from('profiles').update({
        mentored_count: newCount,
        total_commission: newCommission,
        updated_at: new Date().toISOString()
      }).eq('id', user.id);

      // Immediately update local mentorStats state!
      setMentorStats(prev => ({
        ...prev,
        mentoredCount: newCount,
        commission: newCommission.toFixed(2)
      }));

      if (refreshProfile) {
        await refreshProfile();
      }

      await fetchMentors();
      window.dispatchEvent(new Event('yara_mentorship_updated'));

      alert(`✨ Session Logged Successfully!\n\nSubject: ${logSessionId}\nCommission Earned: +$${amountVal.toFixed(2)} USD\nUpdated Total Mentored: ${newCount} students\n\nYour dashboard metrics and balance have been automatically updated in real-time.`);
      setShowLogSessionModal(false);
      setLogSessionId('');
      setLogAmount('');
      setLogDescription('');
      setSelectedLinkedRequestId(null);
    } catch (error: any) {
      console.error('Error logging session:', error);
      alert('Failed to log session: ' + (error.message || 'Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  const filteredMentors = mentors.filter(mentor => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    const nameMatch = (mentor.display_name || '').toLowerCase().includes(q);
    const titleMatch = (mentor.title || '').toLowerCase().includes(q);
    const bioMatch = (mentor.bio || '').toLowerCase().includes(q);
    const skillsList: string[] = Array.isArray(mentor.skills)
      ? mentor.skills
      : (typeof mentor.skills === 'string' && mentor.skills.trim()
          ? mentor.skills.split(',').map((s: string) => s.trim())
          : []);
    const skillMatch = skillsList.some(skill => (skill || '').toLowerCase().includes(q));
    return nameMatch || titleMatch || bioMatch || skillMatch;
  });

  return (
    <div className="space-y-8 pb-12">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Mentorship Hub</h2>
          <p className="text-slate-500 font-medium">Connect with industry experts and accelerate your growth.</p>
        </div>
        <div className="flex items-center space-x-4">
          <div className="relative group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
            <input
              type="text"
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-white border-2 border-slate-100 rounded-2xl py-3 pl-12 pr-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium w-full md:w-64 shadow-sm"
            />
          </div>
          {(profile?.role === 'mentor' || profile?.role === 'admin') && (
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setShowUploadModal(true)}
                className="bg-white text-indigo-600 border-2 border-indigo-50 px-6 py-3 rounded-2xl font-bold shadow-sm hover:bg-indigo-50 transition-all flex items-center space-x-2"
              >
                <Plus className="w-4 h-4" />
                <span>Upload Doc</span>
              </button>
              <button
                onClick={() => setShowLiveModal(true)}
                className="bg-indigo-600 text-white px-6 py-3 rounded-2xl font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center space-x-2"
              >
                <Video className="w-4 h-4" />
                <span>Go Live</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Prominent Mentorship Requests Station Banner */}
      <section className="bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white border border-indigo-500/30 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="space-y-2 max-w-2xl relative z-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-400/20 text-cyan-300 border border-cyan-400/40 text-[10px] font-black uppercase tracking-wider">
              Mentorship Command Station
            </span>
            {requests.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[10px] font-bold">
                {requests.filter(r => r.status === 'pending').length} Pending • {requests.filter(r => r.status === 'accepted').length} Accepted
              </span>
            )}
          </div>
          <h3 className="text-xl sm:text-2xl font-black text-white">
            {profile?.role === 'mentor'
              ? 'Mentor Response & Session Console'
              : 'My Mentorship Requests & Active Sessions'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-normal">
            {profile?.role === 'mentor'
              ? 'Review incoming mentee submissions, accept or decline sessions, send meeting links (Google Meet, Zoom, WhatsApp), and respond with engineering guidance.'
              : 'Track mentor response statuses, access meeting room links, message your assigned mentor directly, and rate completed sessions.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0 relative z-10">
          <button
            onClick={() => setActiveTab('requests')}
            className={cn(
              "px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all shadow-lg",
              activeTab === 'requests'
                ? "bg-cyan-400 text-slate-950 shadow-cyan-400/20"
                : "bg-white/10 hover:bg-white/20 text-white border border-white/20"
            )}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Open Requests Console ({requests.length})</span>
          </button>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-2xl w-fit">
        <button
          onClick={() => setActiveTab('mentors')}
          className={cn(
            "px-6 py-2.5 rounded-xl font-bold text-sm transition-all",
            activeTab === 'mentors' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          <div className="flex items-center space-x-2">
            <Users className="w-4 h-4" />
            <span>Industrial Mentors</span>
          </div>
        </button>
        <button
          onClick={() => setActiveTab('requests')}
          className={cn(
            "px-6 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center space-x-2",
            activeTab === 'requests' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Active Requests &amp; Responses</span>
          {requests.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs font-black bg-indigo-100 text-indigo-700 ml-1">
              {requests.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('live')}
          className={cn(
            "px-6 py-2.5 rounded-xl font-bold text-sm transition-all",
            activeTab === 'live' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          <div className="flex items-center space-x-2">
            <div className="relative">
              <Video className="w-4 h-4" />
              {liveSessions.length > 0 && (
                <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full animate-pulse" />
              )}
            </div>
            <span>Live Sessions</span>
          </div>
        </button>
      </div>

      {profile?.role === 'mentor' && (
        <section className="bg-indigo-600 rounded-[2.5rem] p-8 text-white shadow-xl shadow-indigo-100 flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="flex items-center space-x-6">
            <div className="w-16 h-16 bg-white/20 rounded-3xl flex items-center justify-center">
              <Award className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-2xl font-bold">Mentor Dashboard</h3>
              <p className="text-indigo-100 font-medium">You've mentored {mentorStats.mentoredCount} {mentorStats.mentoredCount === 1 ? 'student' : 'students'} total.</p>
            </div>
          </div>
          <div className="flex flex-col items-end space-y-4">
            <div className="flex flex-wrap gap-4 bg-white/10 px-8 py-4 rounded-3xl backdrop-blur-sm">
              <div className="text-center">
                <p className="text-xs font-bold uppercase tracking-widest opacity-70">Commission</p>
                <p className="text-2xl font-bold flex items-center justify-center">
                  <DollarSign className="w-5 h-5 mr-1" />
                  {mentorStats.commission}
                </p>
              </div>
              <div className="w-px h-10 bg-white/20 hidden md:block" />
              <div className="text-center">
                <p className="text-xs font-bold uppercase tracking-widest opacity-70">Rating</p>
                <p className="text-2xl font-bold flex items-center justify-center">
                  <Star className="w-5 h-5 mr-1 fill-white" />
                  {mentorStats.rating}
                </p>
                <span className="text-[10px] text-indigo-200 block">
                  {mentorStats.reviewCount > 0 ? `(${mentorStats.reviewCount} ${mentorStats.reviewCount === 1 ? 'review' : 'reviews'})` : '(0 reviews)'}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/profile"
                className="bg-indigo-700/80 hover:bg-indigo-700 text-white border border-indigo-300/30 px-4 py-2.5 rounded-xl font-semibold transition-colors text-sm flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <span>Edit Bio &amp; Skills</span>
              </Link>
              <button
                onClick={() => openLogSessionModal()}
                className="bg-white text-indigo-600 px-6 py-2.5 rounded-xl font-bold hover:bg-slate-50 transition-colors shadow-sm text-sm flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Log Session &amp; Commission</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'mentors' && (
        <div className="space-y-10">
          {/* Great Learning AI Smart Mentor Matcher Hero Section */}
          <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 rounded-[2.5rem] p-8 md:p-10 text-white shadow-2xl relative overflow-hidden border border-indigo-900/50">
            <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-bold uppercase tracking-wider mb-3 border border-indigo-400/20">
                    <Brain className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Intelligent Advisory Matching Engine</span>
                  </div>
                  <h3 className="text-2xl md:text-3xl font-extrabold tracking-tight">
                    Smart Mentor Matcher
                  </h3>
                  <p className="text-slate-300 text-sm md:text-base max-w-2xl mt-1">
                    Search or describe what mentorship you want. Our system analyzes verified industrial track records, faculty strengths, and student ratings to match the right mentor for you.
                  </p>
                </div>

                <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md px-4 py-2 rounded-2xl border border-white/10 self-start md:self-auto">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                  <span className="text-xs font-semibold text-slate-200">100% Accredited Faculty</span>
                </div>
              </div>

              {/* Search & Matching Input */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Brain className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      type="text"
                      value={smartGoalQuery}
                      onChange={(e) => {
                        setSmartGoalQuery(e.target.value);
                        runSmartMentorMatcher(e.target.value);
                      }}
                      placeholder="e.g., I want mentorship on ROS2 SLAM navigation and robotics hardware design..."
                      className="w-full bg-slate-800/80 border border-slate-700/80 rounded-2xl py-3.5 pl-12 pr-4 text-white placeholder-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/20 font-medium text-sm transition-all"
                    />
                  </div>
                  <button
                    onClick={() => runSmartMentorMatcher(smartGoalQuery)}
                    className="bg-indigo-500 hover:bg-indigo-600 text-white font-bold px-6 py-3.5 rounded-2xl shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center space-x-2 shrink-0"
                  >
                    <Zap className="w-4 h-4 text-amber-300" />
                    <span>Find Right Mentor</span>
                  </button>
                </div>

                {/* Quick Prompt Chips */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-slate-400 font-medium">Quick match:</span>
                  {[
                    { label: 'Autonomous Mobile Robots & ROS2', q: 'Autonomous Mobile Robots ROS2 SLAM Navigation' },
                    { label: 'Embedded Systems & Multi-Layer PCB', q: 'Embedded Systems PCB Design Altium STM32 Circuits' },
                    { label: 'Computer Vision & Jetson Edge AI', q: 'Edge AI Jetson YOLO Computer Vision Robotic Arm' },
                    { label: 'Industrial Automation & PLC/SCADA', q: 'Industrial Automation PLC SCADA Manufacturing Safety' },
                  ].map(chip => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        setSmartGoalQuery(chip.q);
                        runSmartMentorMatcher(chip.q);
                      }}
                      className="text-xs bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white px-3 py-1.5 rounded-xl border border-white/10 transition-colors"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Matched Mentor Result Card */}
              {matchedMentor && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-gradient-to-r from-indigo-900/80 via-slate-900/90 to-indigo-950/90 border-2 border-indigo-400/40 rounded-3xl p-6 backdrop-blur-md mt-4 shadow-xl"
                >
                  <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
                    <div className="flex items-center space-x-4">
                      <div className="w-16 h-16 rounded-2xl bg-indigo-600/30 border-2 border-indigo-400 flex items-center justify-center overflow-hidden shrink-0">
                        {matchedMentor.avatar_url ? (
                          <img src={matchedMentor.avatar_url} alt={matchedMentor.display_name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-2xl font-black text-indigo-300">{matchedMentor.display_name.charAt(0)}</span>
                        )}
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/30">
                            {matchScore}% Match
                          </span>
                          <span className="text-xs text-slate-400">Recommended for your goals</span>
                        </div>
                        <h4 className="text-lg font-bold text-white mt-1">{matchedMentor.display_name}</h4>
                        <p className="text-xs text-indigo-200">{matchedMentor.title}</p>
                      </div>
                    </div>

                    <div className="space-y-1.5 flex-1 max-w-lg">
                      {matchReasons.map((r, i) => (
                        <div key={i} className="flex items-center space-x-2 text-xs text-slate-300">
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>{r}</span>
                        </div>
                      ))}
                    </div>

                    <button
                      onClick={() => setIsRequesting(matchedMentor.id)}
                      className="w-full lg:w-auto bg-emerald-500 hover:bg-emerald-600 text-white font-bold px-6 py-3 rounded-2xl shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center space-x-2 shrink-0"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>Select & Book {matchedMentor.display_name.split(' ')[0]}</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </div>
          </div>

          {/* Mentors Catalog */}
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center space-x-3">
                  <Star className="w-6 h-6 text-indigo-600" />
                  <span>Accredited Industrial Mentors</span>
                </h3>
                <p className="text-slate-500 text-sm mt-0.5">Explore faculty profiles, verified student reviews, strengths, and mentorship track record.</p>
              </div>
              <span className="text-xs font-bold bg-slate-100 text-slate-600 px-3.5 py-1.5 rounded-full border border-slate-200 w-fit">
                {filteredMentors.length} Faculty Mentors Available
              </span>
            </div>

            {filteredMentors.length === 0 ? (
              <div className="bg-white rounded-[2.5rem] border border-slate-100 p-12 text-center max-w-xl mx-auto shadow-sm space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                  <Users className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-lg font-bold text-slate-900">
                    {searchTerm ? 'No Mentors Match Search' : 'No Mentors Currently Registered'}
                  </h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                    {searchTerm
                      ? `No registered mentors found matching "${searchTerm}". Try searching by another skill or mentor name.`
                      : 'Only verified registered mentors and their actual skills are displayed here. Qualified educators and robotics professionals can sign up as mentors.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {filteredMentors.map((mentor, index) => (
                  <motion.div
                    key={mentor.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: index * 0.05 }}
                    className="bg-white rounded-[2.5rem] border border-slate-200/80 p-7 hover:shadow-2xl hover:shadow-indigo-100/50 transition-all group flex flex-col justify-between"
                  >
                    <div className="space-y-5">
                      {/* Header: Avatar, Status & Mentored Count */}
                      <div className="flex items-start justify-between">
                        <div className="relative">
                          <div className="w-20 h-20 rounded-3xl bg-indigo-50 flex items-center justify-center overflow-hidden border-2 border-slate-100 shadow-md group-hover:scale-105 transition-transform">
                            {mentor.avatar_url ? (
                              <img src={mentor.avatar_url} alt={mentor.display_name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                            ) : (
                              <PlaceholderImage type="avatar" text={mentor.display_name} />
                            )}
                          </div>
                          <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-emerald-500 rounded-full border-2 border-white flex items-center justify-center shadow-sm">
                            <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                          </div>
                        </div>

                        {/* Mentored count badge & Real Star rating */}
                        <div className="text-right space-y-1.5">
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-100 shadow-xs">
                            <Users className="w-3.5 h-3.5 mr-1 text-indigo-600" />
                            {mentor.mentored_count || 0} Mentored
                          </span>
                          <div className="flex items-center justify-end">
                            {mentor.review_count > 0 ? (
                              <div className="flex items-center text-amber-500 font-bold text-xs">
                                <Star className="w-3.5 h-3.5 fill-amber-400 mr-1" />
                                <span className="text-slate-800">
                                  {Number(mentor.rating).toFixed(1)}
                                </span>
                                <span className="text-slate-400 font-normal ml-1">
                                  ({mentor.review_count} {mentor.review_count === 1 ? 'review' : 'reviews'})
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                                No reviews yet
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Mentor Name & Title */}
                      <div>
                        <h4 className="text-xl font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                          {mentor.display_name}
                        </h4>
                        {mentor.title && (
                          <p className="text-xs font-bold text-indigo-600 mt-1 line-clamp-1">
                            {mentor.title}
                          </p>
                        )}
                      </div>

                      {mentor.bio ? (
                        <p className="text-slate-600 text-xs leading-relaxed line-clamp-3">
                          {mentor.bio}
                        </p>
                      ) : (
                        <p className="text-slate-400 text-xs italic">
                          No bio provided yet.
                        </p>
                      )}

                      {/* Registered Skills & Strengths */}
                      {(() => {
                        const skillsList: string[] = Array.isArray(mentor.skills)
                          ? mentor.skills
                          : (typeof mentor.skills === 'string' && mentor.skills.trim()
                              ? mentor.skills.split(',').map((s: string) => s.trim()).filter(Boolean)
                              : []);
                        const strengthsList: string[] = Array.isArray(mentor.strengths)
                          ? mentor.strengths
                          : skillsList.slice(0, 3);

                        return (
                          <div className="space-y-3 pt-3 border-t border-slate-100">
                            {strengthsList.length > 0 && (
                              <div className="space-y-1.5">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center">
                                  <Zap className="w-3 h-3 text-amber-500 mr-1" />
                                  Core Strengths
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {strengthsList.map((st: string) => (
                                    <span key={st} className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-lg text-xs font-semibold border border-emerald-100">
                                      {st}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div className="space-y-1.5">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                                Registered Skills
                              </span>
                              {skillsList.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {skillsList.map((skill: string) => (
                                    <span key={skill} className="px-2.5 py-0.5 bg-slate-100 text-slate-700 rounded-md text-[11px] font-semibold border border-slate-200">
                                      {skill}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400 italic">No specific skills listed yet</span>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Reviews Accordion & Booking Action */}
                    <div className="space-y-3 pt-4 border-t border-slate-100 mt-5">
                      {/* Rate & Review Button */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsReviewing({
                            mentor_id: mentor.id,
                            mentor_name: mentor.display_name,
                            id: `rev-${Date.now()}`
                          });
                        }}
                        className="w-full py-2 px-3 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-900 font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        <span>Rate &amp; Review This Mentor</span>
                      </button>

                      {/* Reviews Accordion */}
                      <div className="border border-slate-100 rounded-2xl p-2 bg-slate-50/50">
                        <button
                          type="button"
                          onClick={() => setExpandedReviewsMentorId(expandedReviewsMentorId === mentor.id ? null : mentor.id)}
                          className="w-full flex items-center justify-between text-xs font-bold text-indigo-600 hover:text-indigo-700 py-1.5 px-2 rounded-xl hover:bg-indigo-50 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center space-x-1.5">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            <span>
                              {mentor.review_count > 0 
                                ? `Student Reviews (${mentor.review_count})` 
                                : 'Student Reviews (0)'}
                            </span>
                          </span>
                          {expandedReviewsMentorId === mentor.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>

                        {expandedReviewsMentorId === mentor.id && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            className="space-y-2 mt-2 pt-2 border-t border-slate-200/60 text-left"
                          >
                            {mentor.reviews && mentor.reviews.length > 0 ? (
                              mentor.reviews.map((rev: MentorReviewItem) => (
                                <div key={rev.id} className="bg-white rounded-xl p-3 border border-slate-100 shadow-xs text-xs space-y-1">
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-slate-800">{rev.student_name}</span>
                                    <div className="flex items-center text-amber-500">
                                      <Star className="w-3 h-3 fill-amber-400" />
                                      <span className="text-[11px] font-bold ml-1">{rev.rating}</span>
                                    </div>
                                  </div>
                                  <p className="text-slate-600 italic">"{rev.comment}"</p>
                                  <span className="text-[10px] text-slate-400 block">{rev.date}</span>
                                </div>
                              ))
                            ) : (
                              <div className="p-3 text-center text-xs text-slate-500">
                                <p className="font-medium">No reviews submitted yet.</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">Click "Rate &amp; Review This Mentor" above to leave the first review!</p>
                              </div>
                            )}
                          </motion.div>
                        )}
                      </div>

                      <button
                        onClick={() => setIsRequesting(mentor.id)}
                        disabled={profile?.role === 'mentor' || mentor.id === user?.id}
                        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 px-4 rounded-2xl shadow-lg shadow-indigo-100 hover:-translate-y-0.5 transition-all flex items-center justify-center space-x-2 disabled:opacity-50 disabled:hover:translate-y-0 cursor-pointer"
                      >
                        <Calendar className="w-4 h-4" />
                        <span>Select &amp; Book Mentor</span>
                      </button>

                      {/* Admin Remove Mentor Button */}
                      {isUserAdmin && (
                        <button
                          type="button"
                          onClick={() => handleRemoveMentor(mentor)}
                          disabled={isRemovingMentorId === mentor.id}
                          className="w-full py-2.5 px-4 rounded-2xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs transition-all flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                          title="Remove this mentor (reverts user role to innovator)"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-red-500" />
                          <span>{isRemovingMentorId === mentor.id ? 'Removing Mentor...' : 'Remove Mentor (Admin)'}</span>
                        </button>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'requests' && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-2xl font-black text-slate-900 tracking-tight flex items-center space-x-3">
                <MessageSquare className="w-6 h-6 text-indigo-600" />
                <span>Mentorship Sessions &amp; Requests Console</span>
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-1">
                {profile?.role === 'mentor'
                  ? 'Private console. Only mentorship requests specifically assigned to you (or general sessions approved by admin) are visible here.'
                  : 'Track your requested mentorship sessions, access virtual meeting rooms, and chat directly with your assigned mentor.'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                {(() => {
                  const isAdmin = Boolean(isUserAdmin || profile?.role === 'admin');
                  const count = requests.filter(r => {
                    if (isAdmin) return true;
                    if (r.requester_id === user?.id) return true;
                    if (r.mentor_id && (r.mentor_id === user?.id || r.mentor_id === profile?.id)) return true;
                    return false;
                  }).length;
                  return `${count} ${count === 1 ? 'Session' : 'Sessions'}`;
                })()}
              </span>
            </div>
          </div>

          <div className="space-y-6">
            {(() => {
              const isAdmin = Boolean(isUserAdmin || profile?.role === 'admin');
              const visibleRequests = requests.filter(r => {
                if (isAdmin) return true;
                if (r.requester_id === user?.id) return true;
                if (r.mentor_id && (r.mentor_id === user?.id || r.mentor_id === profile?.id)) return true;
                return false;
              });

              if (visibleRequests.length === 0) {
                return (
                  <div className="bg-white p-12 rounded-[2.5rem] border border-slate-100 text-center space-y-4 shadow-sm">
                    <div className="w-16 h-16 rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                      <MessageSquare className="w-8 h-8" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-base font-bold text-slate-900">
                        {profile?.role === 'mentor'
                          ? 'No Requests Directed To You'
                          : 'No Active Mentorship Requests Yet'}
                      </h4>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        {profile?.role === 'mentor'
                          ? 'Mentorship inquiries are strictly confidential. Only students who specifically select you as their target mentor will appear here.'
                          : 'Explore verified industrial mentors and book your first 1-on-1 code or hardware review session!'}
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveTab('mentors')}
                      className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer"
                    >
                      Browse Industrial Mentors
                    </button>
                  </div>
                );
              }

              return visibleRequests.map((request) => {
                const isTargetMentor = Boolean(request.mentor_id && (user?.id === request.mentor_id || profile?.id === request.mentor_id));
                const isRequester = user?.id === request.requester_id;
                const isMentorOfSession = isTargetMentor; // Strictly target mentor, never other mentors
                const canRespond = isTargetMentor || isRequester || isAdmin;
                const messages = messagesMap[request.id] || [];

                return (
                  <motion.div
                    key={request.id}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-3xl border border-slate-200/90 shadow-lg overflow-hidden flex flex-col"
                  >
                    {/* Header Bar */}
                    <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center space-x-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-cyan-300 font-black text-lg">
                          {request.requester_name?.[0] || 'S'}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-bold text-base text-white">
                              {request.requester_name || 'Student Innovator'}
                            </h4>
                            <span className="text-xs text-slate-400">•</span>
                            <span className="text-xs text-amber-300 font-semibold">
                              Target Mentor: {request.mentor_name || 'Industrial Specialist'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 mt-1">
                            {request.session_type && (
                              <span className="text-cyan-300 font-semibold">
                                📌 {request.session_type}
                              </span>
                            )}
                            {request.session_date && (
                              <span className="text-slate-300 font-medium">
                                📅 {request.session_date} {request.session_time_slot ? `(${request.session_time_slot})` : ''}
                              </span>
                            )}
                            <span className="text-slate-400 text-[11px]">
                              Submitted {new Date(request.created_at).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Status Pill & Action Buttons */}
                      <div className="flex items-center gap-2 shrink-0">
                        <div className={cn(
                          "px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center space-x-1.5 border shadow-xs",
                          request.status === 'pending' ? "bg-amber-500/20 text-amber-300 border-amber-500/40" :
                            request.status === 'accepted' ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" :
                              request.status === 'completed' ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/40" : "bg-red-500/20 text-red-300 border-red-500/40"
                        )}>
                          {request.status === 'pending' && <Clock className="w-3.5 h-3.5" />}
                          {request.status === 'accepted' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {request.status === 'completed' && <Award className="w-3.5 h-3.5" />}
                          {request.status === 'declined' && <XCircle className="w-3.5 h-3.5" />}
                          <span>{request.status}</span>
                        </div>

                        {/* WhatsApp Mentee Button */}
                        {request.whatsapp_number && (
                          <a
                            href={`https://wa.me/${request.whatsapp_number.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello ${request.requester_name || ''}, this is your YARA Robotics Mentor reaching out regarding your mentorship request.`)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all"
                            title="Chat with Mentee on WhatsApp"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">WhatsApp</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Main Content Grid: 2 Columns */}
                    <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
                      {/* Left Column: Request Details & Mentor Controls */}
                      <div className="lg:col-span-5 space-y-4">
                        <div>
                          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            Student Inquiry / Engineering Need
                          </span>
                          <div className="mt-1.5 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 leading-relaxed font-medium">
                            {request.message}
                          </div>
                        </div>

                        {/* Virtual Meeting Link Section */}
                        <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-black uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                              <Video className="w-3.5 h-3.5 text-indigo-600" />
                              Virtual Meeting Room Link
                            </span>
                            {request.meeting_link && (
                              <button
                                onClick={() => {
                                  navigator.clipboard.writeText(request.meeting_link);
                                  setCopiedId(request.id);
                                  setTimeout(() => setCopiedId(null), 2000);
                                }}
                                className="text-[10px] font-bold text-indigo-600 hover:underline flex items-center gap-1"
                              >
                                {copiedId === request.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span className="text-emerald-600">Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          {request.meeting_link ? (
                            <div className="space-y-2">
                              <a
                                href={request.meeting_link.startsWith('http') ? request.meeting_link : `https://${request.meeting_link}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full py-2.5 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white rounded-xl font-bold text-xs flex items-center justify-center space-x-2 shadow-md transition-all"
                              >
                                <Video className="w-4 h-4" />
                                <span>Join Virtual Meeting Room</span>
                                <ExtLinkIcon className="w-3 h-3" />
                              </a>
                              <p className="text-[10px] text-slate-500 font-mono truncate">
                                {request.meeting_link}
                              </p>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500 italic">
                              No meeting link provided yet. Mentor will set Google Meet / Zoom link upon acceptance.
                            </p>
                          )}

                          {/* Mentor Meeting Link Input */}
                          {(isMentorOfSession || isAdmin) && (
                            <div className="pt-2 border-t border-indigo-200/60 space-y-1.5">
                              <span className="text-[10px] font-bold text-indigo-900">
                                Set or Update Meeting Link:
                              </span>
                              <div className="flex gap-1.5">
                                <input
                                  type="url"
                                  placeholder="https://meet.google.com/xyz or Zoom link"
                                  value={meetingLinks[request.id] !== undefined ? meetingLinks[request.id] : (request.meeting_link || '')}
                                  onChange={(e) => setMeetingLinks(prev => ({ ...prev, [request.id]: e.target.value }))}
                                  className="flex-1 bg-white border border-indigo-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-indigo-600"
                                />
                                <button
                                  onClick={() => {
                                    const val = meetingLinks[request.id] !== undefined ? meetingLinks[request.id] : request.meeting_link;
                                    handleSaveMeetingLink(request.id, val || '');
                                  }}
                                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors shrink-0"
                                >
                                  Save Link
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Mentor Decision Controls */}
                        {(isMentorOfSession || isAdmin) && (
                          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                              Mentor Session Actions
                            </span>

                            <div className="flex flex-wrap gap-2">
                              {request.status === 'pending' && (
                                <>
                                  <button
                                    onClick={() => handleUpdateStatus(request.id, 'accepted')}
                                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs shadow-sm flex items-center space-x-1.5 transition-all"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Accept Session</span>
                                  </button>
                                  <button
                                    onClick={() => handleUpdateStatus(request.id, 'declined')}
                                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl font-bold text-xs shadow-sm flex items-center space-x-1.5 transition-all"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Decline</span>
                                  </button>
                                </>
                              )}

                              {request.status === 'accepted' && (
                                <>
                                  <button
                                    onClick={() => handleUpdateStatus(request.id, 'completed')}
                                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold text-xs shadow-sm flex items-center space-x-1.5 transition-all cursor-pointer"
                                  >
                                    <Award className="w-3.5 h-3.5" />
                                    <span>Mark Session as Completed</span>
                                  </button>
                                  <button
                                    onClick={() => openLogSessionModal(request)}
                                    className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl font-bold text-xs shadow-sm flex items-center space-x-1.5 transition-all cursor-pointer"
                                    title="Auto-detect session details and log commission"
                                  >
                                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                                    <span>Log Session (+$15.00)</span>
                                  </button>
                                </>
                              )}

                              {request.status === 'completed' && (
                                <button
                                  onClick={() => openLogSessionModal(request)}
                                  className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs flex items-center space-x-1.5 transition-all cursor-pointer"
                                  title="Review or log additional commission for this session"
                                >
                                  <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Log Session Record</span>
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Mentee Review Option */}
                        {isRequester && (request.status === 'completed' || request.status === 'accepted') && (
                          <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 flex items-center justify-between">
                            <div className="space-y-0.5">
                              <h5 className="text-xs font-bold text-amber-900">How was your session?</h5>
                              <p className="text-[11px] text-amber-700">Submit your feedback and mentor rating.</p>
                            </div>
                            <button
                              onClick={() => setIsReviewing(request)}
                              className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-xs shadow-xs transition-colors flex items-center space-x-1.5"
                            >
                              <Star className="w-3.5 h-3.5 fill-white" />
                              <span>Leave Review</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Right Column: Two-Way Message / Discussion Console */}
                      <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl bg-slate-50 border border-slate-200/80 p-4 min-h-[320px]">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                              <MessageCircle className="w-4 h-4 text-indigo-600" />
                              <span>Direct Mentor-Mentee Discussion</span>
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium">
                              {messages.length} messages
                            </span>
                          </div>

                          {/* Message List */}
                          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                            {messages.length === 0 ? (
                              <div className="text-center py-8 text-xs text-slate-400">
                                No direct messages yet. Write a note or meeting instructions below.
                              </div>
                            ) : (
                              messages.map((m: any) => {
                                const isSelf = m.sender_id === user?.id;
                                const isSystem = m.sender_role === 'system';

                                if (isSystem) {
                                  return (
                                    <div key={m.id} className="text-center py-1">
                                      <span className="px-3 py-1 rounded-full bg-slate-200/70 text-slate-600 text-[10px] font-bold">
                                        ⚡ {m.message}
                                      </span>
                                    </div>
                                  );
                                }

                                return (
                                  <div
                                    key={m.id}
                                    className={cn(
                                      "flex flex-col text-xs space-y-0.5",
                                      isSelf ? "items-end" : "items-start"
                                    )}
                                  >
                                    <div className="text-[10px] text-slate-400 flex items-center gap-1.5 px-1">
                                      <span className="font-bold text-slate-600">
                                        {isSelf ? 'You' : (m.sender_name || (m.sender_role === 'mentor' ? 'Mentor' : 'Mentee'))}
                                      </span>
                                      <span>•</span>
                                      <span>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                    </div>
                                    <div
                                      className={cn(
                                        "p-3 rounded-2xl max-w-md leading-relaxed",
                                        isSelf
                                          ? "bg-indigo-600 text-white rounded-tr-none shadow-sm"
                                          : "bg-white border border-slate-200 text-slate-800 rounded-tl-none shadow-xs"
                                      )}
                                    >
                                      {m.message}
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>

                        {/* Input Box */}
                        {canRespond && (
                          <div className="pt-3 border-t border-slate-200 mt-3">
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const text = replyInputs[request.id] || '';
                                handleSendReply(request.id, text);
                              }}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="text"
                                placeholder={isMentorOfSession ? "Write advice, meeting instructions or guidance..." : "Reply to your mentor..."}
                                value={replyInputs[request.id] || ''}
                                onChange={(e) => setReplyInputs(prev => ({ ...prev, [request.id]: e.target.value }))}
                                className="flex-1 bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-600 shadow-xs"
                              />
                              <button
                                type="submit"
                                disabled={!replyInputs[request.id]?.trim()}
                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 transition-colors shrink-0"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Send</span>
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              });
            })()}
          </div>
        </section>
      )}

      {activeTab === 'live' && (
        <section className="space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center space-x-3">
              <div className="w-10 h-10 bg-red-50 rounded-xl flex items-center justify-center text-red-500">
                <Video className="w-6 h-6" />
              </div>
              <span>Live Training Sessions</span>
            </h3>

            <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-2xl">
              {[
                { id: 'all', label: 'All Classes' },
                { id: 'junior', label: 'Junior' },
                { id: 'intermediate', label: 'Intermediate' },
                { id: 'senior', label: 'Senior' },
                { id: 'teachers', label: 'Teachers' }
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedLiveCategory(cat.id as any)}
                  className={cn(
                    "px-4 py-2 rounded-xl text-xs font-bold transition-all",
                    selectedLiveCategory === cat.id
                      ? "bg-white text-indigo-600 shadow-sm"
                      : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {liveSessions.filter(s => selectedLiveCategory === 'all' || s.category === selectedLiveCategory).length === 0 ? (
              <div className="col-span-full bg-white p-12 rounded-[2.5rem] border border-slate-100 text-center">
                <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto mb-4 text-slate-300">
                  <Video className="w-8 h-8" />
                </div>
                <p className="text-slate-400 font-medium italic">No live sessions currently active.</p>
              </div>
            ) : (
              liveSessions
                .filter(s => selectedLiveCategory === 'all' || s.category === selectedLiveCategory)
                .map((session) => (
                  <motion.div
                    key={session.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-white rounded-[2.5rem] border border-slate-100 overflow-hidden hover:shadow-2xl hover:shadow-indigo-50 transition-all group"
                  >
                    <div className="aspect-video bg-slate-900 relative flex items-center justify-center overflow-hidden">
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 to-transparent z-10" />
                      <div className="absolute top-4 left-4 z-20 flex items-center space-x-2">
                        <div className={cn(
                          "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center space-x-1.5",
                          session.is_approved ? "bg-red-500 text-white animate-pulse" : "bg-amber-500 text-white"
                        )}>
                          <span className="w-1.5 h-1.5 bg-white rounded-full" />
                          <span>{session.is_approved ? 'Live Now' : 'Pending Approval'}</span>
                        </div>
                        <div className="bg-white/20 backdrop-blur-md text-white px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                          {session.category === 'junior' ? 'Junior (Form 1-2)' :
                            session.category === 'intermediate' ? 'Intermediate (Form 3-4)' :
                              session.category === 'senior' ? 'Senior (Form 5-6)' : 'Teachers'}
                        </div>
                      </div>
                      <Video className="w-12 h-12 text-white/20 relative z-0" />
                      <div className="absolute bottom-4 left-4 right-4 z-20">
                        <p className="text-white font-bold text-lg line-clamp-1">{session.title}</p>
                        <p className="text-white/70 text-sm font-medium">by {session.mentor?.display_name}</p>
                      </div>
                    </div>
                    <div className="p-6 space-y-4">
                      {session.is_external && session.description && (
                        <div className="bg-amber-50 border border-amber-100 p-4 rounded-2xl">
                          <p className="text-amber-800 text-[10px] font-black uppercase tracking-widest flex items-center mb-1">
                            <Info className="w-3 h-3 mr-1" />
                            External Announcement
                          </p>
                          <p className="text-amber-700 text-sm font-medium leading-relaxed">
                            {session.description}
                          </p>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center text-slate-500 font-medium">
                          <Calendar className="w-4 h-4 mr-2" />
                          {new Date(session.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                        <div className="flex items-center text-indigo-600 font-bold">
                          <Users className="w-4 h-4 mr-2" />
                          {session.is_external ? 'External' : 'Active'}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {session.is_external ? (
                          <a
                            href={session.video_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 bg-amber-500 text-white py-3 rounded-xl font-bold hover:bg-amber-600 transition-all flex items-center justify-center space-x-2"
                          >
                            <ExternalLink className="w-4 h-4" />
                            <span>Join External Session</span>
                          </a>
                        ) : (
                          <>
                            <button
                              onClick={() => navigate(`/live/${session.room_id}`)}
                              className="flex-1 bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all flex items-center justify-center space-x-2"
                            >
                              <Play className="w-4 h-4 fill-current" />
                              <span>Join Session</span>
                            </button>
                            {session.video_url && (
                              <a
                                href={session.video_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-3 bg-slate-50 text-slate-600 rounded-xl hover:bg-slate-100 transition-all"
                              >
                                <ExternalLink className="w-5 h-5" />
                              </a>
                            )}
                          </>
                        )}
                      </div>
                      {/* Admin or Session Creator Controls */}
                      {isUserAdmin ? (
                        <button
                          onClick={() => deleteLiveSession(session.id)}
                          className="w-full py-2.5 bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 border border-red-200 cursor-pointer shadow-xs"
                          title="Remove live session as Administrator"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Session (Admin)</span>
                        </button>
                      ) : (
                        profile?.role === 'mentor' && session.mentor_id === user?.id && (
                          <button
                            onClick={() => endLiveSession(session.id)}
                            className="w-full py-2 text-red-600 font-bold text-xs hover:bg-red-50 rounded-lg transition-all"
                          >
                            End Session
                          </button>
                        )
                      )}
                    </div>
                  </motion.div>
                ))
            )}
          </div>
        </section>
      )}

      {/* Live Session Modal */}
      <AnimatePresence>
        {showLiveModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight">Start Live Session</h3>
                <button onClick={() => setShowLiveModal(false)} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl transition-colors">
                  <XCircle className="w-6 h-6" />
                </button>
              </div>
              <form onSubmit={startLiveSession} className="p-8 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Session Title</label>
                    <input
                      type="text"
                      required
                      value={liveTitle}
                      onChange={(e) => setLiveTitle(e.target.value)}
                      placeholder="e.g., Advanced Robotics Workshop"
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Class Category</label>
                    <select
                      value={liveCategory}
                      onChange={(e) => setLiveCategory(e.target.value as any)}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium"
                    >
                      <option value="junior">Junior (Form 1 - 2)</option>
                      <option value="intermediate">Intermediate (Form 3 - 4)</option>
                      <option value="senior">Senior (Form 5 - 6)</option>
                      <option value="teachers">Teachers</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">External Video URL (Optional)</label>
                  <input
                    type="url"
                    value={liveVideoUrl}
                    onChange={(e) => setLiveVideoUrl(e.target.value)}
                    placeholder="https://youtube.com/live/..."
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Required Skills for Additional Mentors (Comma separated)</label>
                  <input
                    type="text"
                    value={liveSkills}
                    onChange={(e) => setLiveSkills(e.target.value)}
                    placeholder="e.g., Robotics, Python, Electronics"
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium"
                  />
                </div>

                <div className="p-6 bg-slate-50 rounded-[2rem] border-2 border-slate-100 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-slate-900">External Session?</h4>
                      <p className="text-xs text-slate-500">Is this session taking place on another platform?</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsExternal(!isExternal)}
                      className={cn(
                        "w-12 h-6 rounded-full transition-all relative",
                        isExternal ? "bg-indigo-600" : "bg-slate-300"
                      )}
                    >
                      <div className={cn(
                        "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                        isExternal ? "left-7" : "left-1"
                      )} />
                    </button>
                  </div>

                  {isExternal && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="space-y-4 pt-2"
                    >
                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-2">Announcement / Platform Info</label>
                        <textarea
                          value={externalAnnouncement}
                          onChange={(e) => setExternalAnnouncement(e.target.value)}
                          placeholder="e.g., This session will be held on Zoom. Please join using the link below."
                          className="w-full bg-white border-2 border-slate-100 rounded-xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-sm min-h-[80px] resize-none"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-slate-700 mb-2">Invite / Platform Link</label>
                        <input
                          type="url"
                          required={isExternal}
                          value={externalLink}
                          onChange={(e) => setExternalLink(e.target.value)}
                          placeholder="https://zoom.us/j/..."
                          className="w-full bg-white border-2 border-slate-100 rounded-xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-sm"
                        />
                      </div>
                    </motion.div>
                  )}
                </div>

                <div className="flex justify-end space-x-4">
                  <button
                    type="button"
                    onClick={() => setShowLiveModal(false)}
                    className="px-8 py-4 rounded-2xl font-bold text-slate-600 hover:bg-slate-50 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading || !liveTitle.trim()}
                    className="bg-indigo-600 text-white px-10 py-4 rounded-2xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:-translate-y-0.5 transition-all flex items-center space-x-2 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (
                      <>
                        <span>Start Session</span>
                        <Video className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Upload Modal */}
      <AnimatePresence>
        {showUploadModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight">Upload Study Material</h3>
                <button onClick={() => setShowUploadModal(false)} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl transition-colors">
                  <XCircle className="w-6 h-6" />
                </button>
              </div>
              <form onSubmit={handleUploadMaterial} className="p-8 space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Title</label>
                  <input
                    type="text"
                    required
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="e.g., Intro to Robotics PDF"
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Description</label>
                  <textarea
                    value={uploadDescription}
                    onChange={(e) => setUploadDescription(e.target.value)}
                    placeholder="Briefly describe the content..."
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium min-h-[100px] resize-none"
                  />
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Resource URL (Optional)</label>
                    <input
                      type="url"
                      value={uploadUrl}
                      onChange={(e) => setUploadUrl(e.target.value)}
                      placeholder="https://example.com/resource"
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium"
                    />
                  </div>
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-100"></div>
                    </div>
                    <div className="relative flex justify-center text-[10px] uppercase tracking-widest font-bold">
                      <span className="bg-white px-4 text-slate-400">Or Upload File</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">File</label>
                    <input
                      type="file"
                      onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                      className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                    />
                  </div>
                </div>
                <div className="flex justify-end space-x-4">
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(false)}
                    className="px-8 py-4 rounded-2xl font-bold text-slate-600 hover:bg-slate-50 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading || (!uploadFile && !uploadUrl.trim())}
                    className="bg-indigo-600 text-white px-10 py-4 rounded-2xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:-translate-y-0.5 transition-all flex items-center space-x-2 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (
                      <>
                        <span>Upload</span>
                        <Send className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Great Learning Mentorship Booking Modal */}
      <AnimatePresence>
        {isRequesting && (() => {
          const selectedMentor = mentors.find(m => m.id === isRequesting);
          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="bg-white w-full max-w-xl rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-100 my-8"
              >
                {/* Header */}
                <div className="p-7 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400 block mb-1">
                      Industrial Mentorship Booking
                    </span>
                    <h3 className="text-xl font-bold tracking-tight">
                      Schedule 1-on-1 Mentorship
                    </h3>
                  </div>
                  <button
                    onClick={() => { setIsRequesting(null); setBookingSuccess(false); }}
                    className="p-2 text-slate-400 hover:text-white rounded-xl transition-colors"
                  >
                    <XCircle className="w-6 h-6" />
                  </button>
                </div>

                {bookingSuccess ? (
                  <div className="p-10 text-center space-y-4">
                    <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-10 h-10" />
                    </div>
                    <h4 className="text-2xl font-bold text-slate-900">Mentorship Booked!</h4>
                    <p className="text-slate-600 text-sm max-w-md mx-auto">
                      Your session request has been confirmed and dispatched to <strong>{selectedMentor?.display_name || 'your mentor'}</strong>. You will receive session reminders and Google Meet links via WhatsApp.
                    </p>
                  </div>
                ) : (
                  <div className="p-7 space-y-6 max-h-[80vh] overflow-y-auto">
                    {/* Mentor Summary Banner */}
                    {selectedMentor && (
                      <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex items-center space-x-4">
                        <div className="w-12 h-12 rounded-xl bg-indigo-600 text-white font-bold flex items-center justify-center text-lg shrink-0">
                          {selectedMentor.display_name?.charAt(0) || 'M'}
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm">{selectedMentor.display_name}</h4>
                          <p className="text-xs text-indigo-600 font-semibold">{selectedMentor.title}</p>
                          <div className="flex items-center space-x-2 text-[11px] text-slate-500 mt-0.5">
                            {selectedMentor.rating ? (
                              <span className="flex items-center text-amber-500 font-bold">
                                <Star className="w-3 h-3 fill-amber-400 mr-0.5" />
                                {Number(selectedMentor.rating).toFixed(1)} ({selectedMentor.review_count || 0} reviews)
                              </span>
                            ) : (
                              <span className="text-slate-400 font-medium">New Mentor (No reviews yet)</span>
                            )}
                            <span>•</span>
                            <span>{selectedMentor.mentored_count || 0} Students Mentored</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Session Type */}
                    <div className="space-y-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                        Mentorship Format & Focus
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {[
                          'Code & Architecture Review',
                          'Hardware Lab Consultation',
                          'Career & Industry Roadmap',
                          'Capstone Project Defense'
                        ].map(type => (
                          <button
                            key={type}
                            type="button"
                            onClick={() => setBookingSessionType(type)}
                            className={cn(
                              "text-left p-3 rounded-xl border text-xs font-bold transition-all",
                              bookingSessionType === type
                                ? "border-indigo-600 bg-indigo-50/70 text-indigo-700 shadow-xs"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            )}
                          >
                            {type}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Date & Time Slot */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                          Preferred Session Date
                        </label>
                        <input
                          type="date"
                          value={bookingDate}
                          min={new Date().toISOString().split('T')[0]}
                          onChange={(e) => setBookingDate(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 px-3 text-xs font-semibold focus:outline-none focus:border-indigo-600 focus:bg-white"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                          Preferred Time Slot (CAT)
                        </label>
                        <select
                          value={bookingTimeSlot}
                          onChange={(e) => setBookingTimeSlot(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 px-3 text-xs font-semibold focus:outline-none focus:border-indigo-600 focus:bg-white"
                        >
                          <option value="10:00 - 11:30 CAT">Morning (10:00 - 11:30 CAT)</option>
                          <option value="14:00 - 15:30 CAT">Afternoon (14:00 - 15:30 CAT)</option>
                          <option value="17:00 - 18:30 CAT">Evening (17:00 - 18:30 CAT)</option>
                        </select>
                      </div>
                    </div>

                    {/* WhatsApp Number */}
                    <div className="space-y-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                        WhatsApp Contact Number
                      </label>
                      <input
                        type="tel"
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="+263 77 123 4567 or international format"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 px-4 text-xs font-semibold focus:outline-none focus:border-indigo-600 focus:bg-white transition-all"
                      />
                      <p className="text-[11px] text-slate-400">
                        Used for session calendar invitation, WhatsApp reminder, and Google Meet/Zoom link.
                      </p>
                    </div>

                    {/* Guidance / Project description */}
                    <div className="space-y-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                        What would you like guidance on?
                      </label>
                      <textarea
                        value={requestMessage}
                        onChange={(e) => setRequestMessage(e.target.value)}
                        placeholder="Briefly describe your project, technical blocker, or topics you want to cover with your mentor..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 px-4 text-xs font-medium focus:outline-none focus:border-indigo-600 focus:bg-white transition-all min-h-[90px] resize-none"
                      />
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setIsRequesting(null)}
                        className="px-6 py-3 rounded-xl font-bold text-xs text-slate-600 hover:bg-slate-100 transition-all"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequest(isRequesting)}
                        disabled={loading || !requestMessage.trim() || !whatsapp.trim()}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-3 rounded-xl font-bold text-xs shadow-md shadow-indigo-100 transition-all flex items-center space-x-2 disabled:opacity-50"
                      >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : (
                          <>
                            <span>Confirm & Book Mentorship</span>
                            <Send className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* Review Modal */}
      <AnimatePresence>
        {isReviewing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight">Rate Your Mentor</h3>
                <button onClick={() => setIsReviewing(null)} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl transition-colors">
                  <XCircle className="w-6 h-6" />
                </button>
              </div>
              <div className="p-8 space-y-6">
                <div className="flex justify-center space-x-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      onClick={() => setReviewRating(star)}
                      className={cn(
                        "p-2 rounded-xl transition-all",
                        reviewRating >= star ? "text-amber-400 bg-amber-50" : "text-slate-300 bg-slate-50"
                      )}
                    >
                      <Star className={cn("w-10 h-10", reviewRating >= star && "fill-amber-400")} />
                    </button>
                  ))}
                </div>

                {!user && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                      Your Name / School or Organization (Optional)
                    </label>
                    <input
                      type="text"
                      value={reviewGuestName}
                      onChange={(e) => setReviewGuestName(e.target.value)}
                      placeholder="e.g. Tendai M. (St. George's College) or Harare High Student"
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 text-sm font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all"
                    />
                  </div>
                )}

                <textarea
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="How was your session? What did you learn?"
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all font-medium min-h-[120px] resize-none"
                />
                <div className="flex justify-end space-x-4">
                  <button
                    onClick={() => setIsReviewing(null)}
                    className="px-8 py-4 rounded-2xl font-bold text-slate-600 hover:bg-slate-50 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSubmitReview}
                    disabled={loading || !reviewComment.trim()}
                    className="bg-amber-500 text-white px-10 py-4 rounded-2xl font-bold shadow-lg shadow-amber-100 hover:bg-amber-600 hover:-translate-y-0.5 transition-all flex items-center space-x-2 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (
                      <>
                        <span>Submit Review</span>
                        <Star className="w-5 h-5 fill-white" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {/* Log Session Modal — Automatic Detection & Real-Time Sync */}
        {showLogSessionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 16 }}
              className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden text-left border border-slate-100"
            >
              {/* Header */}
              <div className="p-6 sm:p-7 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 via-white to-indigo-50/30">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-200">
                    <Sparkles className="w-5 h-5 text-amber-300" />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-slate-900 tracking-tight">Log Session</h3>
                    <p className="text-xs text-slate-500 font-medium">Automatic Detection & Real-Time Commission Sync</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowLogSessionModal(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-xl transition-colors cursor-pointer"
                >
                  <XCircle className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={handleLogSession} className="p-6 sm:p-7 space-y-5">
                {/* Auto-Detection Status Indicator */}
                <div className="p-3.5 bg-gradient-to-r from-indigo-50 via-blue-50 to-emerald-50 border border-indigo-100 rounded-2xl flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-slate-900 block truncate">
                        {selectedLinkedRequestId ? 'Linked to Platform Session' : 'Auto-Detected Session Active'}
                      </span>
                      <span className="text-[10px] text-slate-500 block truncate">
                        {selectedLinkedRequestId
                          ? 'Session details and commission automatically extracted from your mentorship record.'
                          : 'Fields auto-populated with standard mentor session remuneration.'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openLogSessionModal()}
                    className="px-2.5 py-1 bg-white hover:bg-slate-50 border border-indigo-200 rounded-lg text-[11px] font-bold text-indigo-700 shadow-2xs transition-colors shrink-0 cursor-pointer"
                  >
                    Re-detect
                  </button>
                </div>

                {/* Session Selector (If requests exist) */}
                {requests.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                      Select / Switch Detected Session
                    </label>
                    <select
                      value={selectedLinkedRequestId || 'custom'}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'custom') {
                          setSelectedLinkedRequestId(null);
                        } else {
                          const req = requests.find(r => r.id === val);
                          if (req) openLogSessionModal(req);
                        }
                      }}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-2.5 px-3.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-600 transition-all cursor-pointer"
                    >
                      <option value="custom">⚡ Auto-Detected Standard Session</option>
                      {requests.map(r => (
                        <option key={r.id} value={r.id}>
                          {r.topic || r.message || 'Mentorship Session'} — {r.requester_name} ({(r.status || 'PENDING').toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* 1. Session Subject / ID */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Session Subject / ID
                    </label>
                    <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded-md">
                      Auto-Detected
                    </span>
                  </div>
                  <input
                    type="text"
                    value={logSessionId}
                    onChange={(e) => setLogSessionId(e.target.value)}
                    placeholder="e.g., Session 1, Programming Intro"
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-semibold text-xs text-slate-900"
                    required
                  />
                </div>

                {/* 2. Commission Earned (USD) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Commission Earned (USD)
                    </label>
                    <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      ✨ Auto-Calculated
                    </span>
                  </div>
                  <div className="relative">
                    <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600" />
                    <input
                      type="number"
                      step="0.01"
                      value={logAmount}
                      onChange={(e) => setLogAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 pl-10 pr-4 focus:outline-none focus:border-indigo-600 transition-all font-black text-sm text-emerald-700"
                      required
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Standard 1-on-1 session remuneration is $15.00 USD. You can customize the amount if a different fee was arranged.
                  </p>
                </div>

                {/* 3. Additional Notes (Optional) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Additional Notes (Optional)
                    </label>
                    <span className="text-[10px] text-slate-400 font-medium">
                      Auto-Generated Summary
                    </span>
                  </div>
                  <textarea
                    value={logDescription}
                    onChange={(e) => setLogDescription(e.target.value)}
                    placeholder="Any details about the session..."
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-2.5 px-3.5 focus:outline-none focus:border-indigo-600 transition-all text-xs font-medium text-slate-800 min-h-[90px] resize-none leading-relaxed"
                  />
                </div>

                {/* Submit Session Log */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-bold py-3.5 rounded-2xl shadow-xl shadow-indigo-200 transition-all flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Submit Session Log</span>
                    </>
                  )}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
