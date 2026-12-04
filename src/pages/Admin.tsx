import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../components/AuthContext';
import { supabase, safeSignOut } from '../lib/supabase';
import { Users, Search, User, Mail, Hash, Save, Loader2, CheckCircle2, AlertCircle, Send, ShieldOff, ShieldCheck, UserPlus, UserX, Trash2, MessageSquare, Star, X as CloseIcon, DollarSign, Video, XCircle, Calendar, Trophy, Plus, Edit2, Link as LinkIcon, MapPin, Clock, ExternalLink, BookOpen, Zap, Brain, CreditCard, RefreshCw, Copy, Check, Building2, Award, ShoppingBag, Globe } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import CurriculumAdminTab from '../components/admin/CurriculumAdminTab';
import VirtualCompetitionAdminTab from '../components/admin/VirtualCompetitionAdminTab';
import FinanceAdminTab from '../components/admin/FinanceAdminTab';
import BrainstormingAdminTab from '../components/admin/BrainstormingAdminTab';
import CompetitionTeamsAdminTab from '../components/admin/CompetitionTeamsAdminTab';
import YaraCompetitionAdminTab from '../components/admin/YaraCompetitionAdminTab';
import CompetitionsAdminTab from '../components/admin/CompetitionsAdminTab';
import DonationsPartnersAdminTab from '../components/admin/DonationsPartnersAdminTab';
import OrganizationPostsAdminTab from '../components/admin/OrganizationPostsAdminTab';
import ChaptersAdminTab from '../components/admin/ChaptersAdminTab';
import { LmsAdminTab } from '../components/admin/LmsAdminTab';
import { LearningAcademyAdminCenter } from '../components/admin/LearningAcademyAdminCenter';
import EventRegistrationsAdminTab from '../components/admin/EventRegistrationsAdminTab';
import ImpactLedgerAdminTab from '../components/admin/ImpactLedgerAdminTab';
import AdminManagementSection from '../components/admin/AdminManagementSection';
import { SiteContentAdminTab } from '../components/admin/SiteContentAdminTab';
import YaraKidsAdminTab from '../components/admin/YaraKidsAdminTab';
import FeedbacksTestimonialsAdminTab from '../components/admin/FeedbacksTestimonialsAdminTab';
import IdCardManagementAdminTab from '../components/admin/IdCardManagementAdminTab';
import ImpactGalleryAdminTab from '../components/admin/ImpactGalleryAdminTab';
import { DataUploadManager } from '../components/admin/DataUploadManager';
import ImageUploader from '../components/ImageUploader';
import { deleteEventItem } from '../constants/eventsData';
import { deleteCompetition as deleteCompetitionService } from '../services/competitionsService';
import MemberDirectoryAdminTab from '../components/admin/MemberDirectoryAdminTab';
import EducationalResourcesAdminTab from '../components/admin/EducationalResourcesAdminTab';
import EquityInclusionAdminTab from '../components/admin/EquityInclusionAdminTab';
import ShopManagerAdminTab from '../components/admin/ShopManagerAdminTab';
import YaraCertificateStudioHub from '../components/admin/YaraCertificateStudioHub';
import { Sliders, Heart, Upload, HeartHandshake, Layers } from 'lucide-react';

interface UserProfile {
  id: string;
  display_name: string;
  email: string;
  member_id: string | null;
  avatar_url?: string;
  role: string;
  registration_paid: boolean;
  subscription_expires_at: string;
  is_halted: boolean;
  created_at: string;
  rating?: number;
  mentored_count?: number;
  total_commission?: number;
}

interface MentorshipRequest {
  id: string;
  requester_id: string;
  requester_name: string;
  mentor_id: string;
  mentor_name?: string;
  status: string;
  message: string;
  created_at: string;
}

interface MentorReview {
  id: string;
  mentor_id: string;
  mentor_name?: string;
  student_id: string;
  student_name?: string;
  rating: number;
  comment: string;
  created_at: string;
}

interface Event {
  id: string;
  title: string;
  description: string;
  date: string;
  location: string;
  image_url: string;
  registration_link: string;
  is_upcoming: boolean;
  category: string;
  created_at: string;
}

interface Competition {
  id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string;
  registration_link: string;
  image_url: string;
  status: string;
  created_at: string;
}

export default function Admin() {
  const { profile, user: authUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const isAdmin = profile?.role === 'admin' ||
    profile?.email === 'manongwasimbarashe394@gmail.com' ||
    profile?.email === 'goyaracorp@gmail.com' ||
    authUser?.email === 'manongwasimbarashe394@gmail.com' ||
    authUser?.email === 'goyaracorp@gmail.com' ||
    authUser?.user_metadata?.role === 'admin';

  const getHubForTab = (tab: string): AdminHub => {
    if (['site_content', 'shop_manager', 'org_posts', 'impact_gallery', 'feedbacks_testimonials'].includes(tab)) return 'webpage';
    if (['certificates_studio', 'learning_academy', 'resources_media', 'yara_kids', 'brainstorming', 'curriculum', 'lms_evaluations'].includes(tab)) return 'lms';
    if (['competitions', 'competition_teams', 'events', 'virtual_comp', 'yara_competition'].includes(tab)) return 'competitions';
    if (['event_registrations', 'members', 'id_card_designer', 'chapters', 'admin_management', 'equity_inclusion'].includes(tab)) return 'members';
    return 'platform';
  };

  const initialTab = searchParams.get('tab') || 'site_content';
  const [activeHub, setActiveHub] = useState<AdminHub>(() => getHubForTab(initialTab));
  const [activeTab, setActiveTab] = useState<string>(initialTab);

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param && param !== activeTab) {
      setActiveTab(param);
      setActiveHub(getHubForTab(param));
    }
  }, [searchParams]);

  const handleSelectHub = (hubId: AdminHub) => {
    setActiveHub(hubId);
    const defaultSub = HUBS.find(h => h.id === hubId)?.defaultSub || 'site_content';
    setActiveTab(defaultSub);
    setSearchParams({ tab: defaultSub }, { replace: true });
  };

  const handleSelectSubTab = (subId: string) => {
    setActiveTab(subId);
    setSearchParams({ tab: subId }, { replace: true });
  };

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [mentorshipRequests, setMentorshipRequests] = useState<MentorshipRequest[]>([]);
  const [mentorReviews, setMentorReviews] = useState<MentorReview[]>([]);
  const [pendingLiveSessions, setPendingLiveSessions] = useState<any[]>([]);
  const [autoMentorRequests, setAutoMentorRequests] = useState<any[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEventModal, setShowEventModal] = useState(false);
  const [showCompModal, setShowCompModal] = useState(false);

  // Settings State
  const [courseFee, setCourseFee] = useState({ amount: 0, currency: 'USD', message: 'Platform fees and subscription amounts are updated by administrators or confirmed upon inquiry.' });
  const [launchConfig, setLaunchConfig] = useState({
    duration_hours: 72,
    launch_date: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString().slice(0, 16),
    title: 'Official YARA Global Launch',
    is_enabled: true,
    banner_text: 'Countdown to the Official YARA Platform Launch — 72 Hours of Innovation & Robotics'
  });
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Form States
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('innovator');
  const [newMemberId, setNewMemberId] = useState('');

  const [eventForm, setEventForm] = useState({
    title: '',
    description: '',
    date: '',
    location: '',
    image_url: '',
    registration_link: '',
    is_upcoming: true,
    category: 'other'
  });

  const [compForm, setCompForm] = useState({
    title: '',
    description: '',
    start_date: '',
    end_date: '',
    registration_link: '',
    image_url: '',
    status: 'upcoming'
  });

  useEffect(() => {
    if (!isAdmin) return;
    if (activeTab === 'members') {
      fetchUsers();
      const handleSync = () => fetchUsers();
      window.addEventListener('yara_mentor_review_updated', handleSync);
      window.addEventListener('yara_mentorship_updated', handleSync);
      return () => {
        window.removeEventListener('yara_mentor_review_updated', handleSync);
        window.removeEventListener('yara_mentorship_updated', handleSync);
      };
    }
    if (activeTab === 'mentorship') {
      fetchMentorshipRequests();
      let ch: any = null;
      try {
        const topic = `admin_mentorship_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        ch = supabase
          .channel(topic)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'mentorship_requests' }, () => {
            fetchMentorshipRequests();
          })
          .subscribe();
      } catch { }
      const handleSync = () => fetchMentorshipRequests();
      window.addEventListener('yara_mentorship_updated', handleSync);
      return () => {
        window.removeEventListener('yara_mentorship_updated', handleSync);
        if (ch) {
          try { supabase.removeChannel(ch); } catch { }
        }
      };
    }
    if (activeTab === 'reviews') {
      fetchMentorReviews();
      let ch: any = null;
      try {
        const topic = `admin_reviews_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        ch = supabase
          .channel(topic)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'mentor_reviews' }, () => {
            fetchMentorReviews();
          })
          .subscribe();
      } catch { }
      const handleSync = () => fetchMentorReviews();
      window.addEventListener('yara_mentor_review_updated', handleSync);
      return () => {
        window.removeEventListener('yara_mentor_review_updated', handleSync);
        if (ch) {
          try { supabase.removeChannel(ch); } catch { }
        }
      };
    }
    if (activeTab === 'live') fetchPendingLiveSessions();
    if (activeTab === 'mentor_req') fetchAutoMentorRequests();
    if (activeTab === 'events') fetchEvents();
    if (activeTab === 'competitions') fetchCompetitions();
    if (activeTab === 'settings') fetchSettings();
  }, [activeTab, isAdmin]);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const { data: feeData } = await supabase
        .from('system_settings')
        .select('value')
        .eq('key', 'course_fee')
        .single();

      if (feeData?.value) {
        setCourseFee(feeData.value);
      }

      const { data: launchData } = await supabase
        .from('system_settings')
        .select('value')
        .eq('key', 'launch_time')
        .single();

      if (launchData?.value) {
        const val = launchData.value;
        setLaunchConfig({
          duration_hours: val.duration_hours || 72,
          launch_date: val.launch_date ? new Date(val.launch_date).toISOString().slice(0, 16) : new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString().slice(0, 16),
          title: val.title || 'Official YARA Global Launch',
          is_enabled: val.is_enabled !== false,
          banner_text: val.banner_text || 'Countdown to the Official YARA Platform Launch — 72 Hours of Innovation & Robotics'
        });
      }
    } catch (error: any) {
      console.error('Error fetching settings:', error);
      setErrorMessage('Failed to load settings.');
    } finally {
      setLoading(false);
    }
  };

  const saveSettings = async () => {
    setIsSavingSettings(true);
    try {
      const { error: feeError } = await supabase
        .from('system_settings')
        .upsert({
          key: 'course_fee',
          value: courseFee,
          updated_at: new Date().toISOString()
        });

      if (feeError) throw feeError;

      const { error: launchError } = await supabase
        .from('system_settings')
        .upsert({
          key: 'launch_time',
          value: {
            ...launchConfig,
            launch_date: new Date(launchConfig.launch_date).toISOString()
          },
          updated_at: new Date().toISOString()
        });

      if (launchError) throw launchError;

      setSuccessMessage('All settings and launch timer updated successfully.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    } finally {
      setIsSavingSettings(false);
    }
  };

  const reset72HoursLaunch = async () => {
    const newTarget = new Date(Date.now() + 72 * 60 * 60 * 1000);
    const updated = {
      ...launchConfig,
      duration_hours: 72,
      launch_date: newTarget.toISOString().slice(0, 16),
      is_enabled: true
    };
    setLaunchConfig(updated);

    try {
      await supabase
        .from('system_settings')
        .upsert({
          key: 'launch_time',
          value: {
            ...updated,
            launch_date: newTarget.toISOString()
          },
          updated_at: new Date().toISOString()
        });
      setSuccessMessage('Launch countdown has been officially reset to 72 hours!');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (e: any) {
      setErrorMessage('Could not reset timer: ' + e.message);
    }
  };

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const [usersRes, reviewsRes, reqsRes, logsRes, assignsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, display_name, email, member_id, role, registration_paid, subscription_expires_at, is_halted, created_at, rating, mentored_count, total_commission')
          .order('created_at', { ascending: false }),
        supabase.from('mentor_reviews').select('id, mentor_id, mentor_name, rating'),
        supabase.from('mentorship_requests').select('id, mentor_id, requester_id, requester_name, status'),
        supabase.from('mentor_session_logs').select('id, mentor_id, amount_received'),
        supabase.from('session_assignments').select('id, mentor_id, status').eq('status', 'delivered')
      ]);

      if (usersRes.error) {
        console.error('Error fetching users:', usersRes.error);
        setErrorMessage('Failed to load users.');
        setLoading(false);
        return;
      }

      let localRevs: any[] = [];
      let localReqs: any[] = [];
      let localLogs: any[] = [];
      try {
        const r1 = localStorage.getItem('yara_local_mentor_reviews');
        if (r1) localRevs = JSON.parse(r1);
        const r2 = localStorage.getItem('yara_local_mentorship_requests');
        if (r2) localReqs = JSON.parse(r2);
        const r3 = localStorage.getItem('yara_mentor_session_logs');
        if (r3) localLogs = JSON.parse(r3);
      } catch {}

      const dbRevs = reviewsRes.data || [];
      const dbRevIds = new Set(dbRevs.map((r: any) => String(r.id)));
      const allRevs = [...dbRevs, ...localRevs.filter((lr: any) => !dbRevIds.has(String(lr.id)))];

      const dbReqs = reqsRes.data || [];
      const dbReqIds = new Set(dbReqs.map((r: any) => String(r.id)));
      const allReqs = [...dbReqs, ...localReqs.filter((lr: any) => !dbReqIds.has(String(lr.id)))];

      const dbLogs = logsRes.data || [];
      const dbLogIds = new Set(dbLogs.map((l: any) => String(l.id)));
      const allLogs = [...dbLogs, ...localLogs.filter((ll: any) => !dbLogIds.has(String(ll.id)))];

      const deliveredAssigns = assignsRes.data || [];

      const enrichedUsers = (usersRes.data || []).map((u: any) => {
        if (u.role !== 'mentor') return u;

        const mRevs = allRevs.filter(
          (r: any) =>
            String(r.mentor_id || '') === String(u.id) ||
            (!r.mentor_id && r.mentor_name && u.display_name && r.mentor_name.toLowerCase() === u.display_name.toLowerCase())
        );
        const avgRating =
          mRevs.length > 0
            ? Number((mRevs.reduce((sum: number, r: any) => sum + Number(r.rating || 5), 0) / mRevs.length).toFixed(1))
            : Number(u.rating || 0);

        const mReqs = allReqs.filter(
          (r: any) =>
            String(r.mentor_id || '') === String(u.id) &&
            ['accepted', 'completed', 'scheduled', 'in_progress'].includes(r.status)
        );
        const mLogs = allLogs.filter((l: any) => String(l.mentor_id || '') === String(u.id));
        const mDelivered = deliveredAssigns.filter((a: any) => String(a.mentor_id || '') === String(u.id)).length;
        const uniqueMentees = new Set(mReqs.map((r: any) => r.requester_id || r.requester_name).filter(Boolean)).size;

        const computedMentored = Math.max(
          Number(u.mentored_count) || 0,
          uniqueMentees,
          mReqs.length,
          mLogs.length,
          mDelivered
        );

        const logsSum = mLogs.reduce((sum: number, l: any) => sum + (Number(l.amount_received) || 0), 0);
        const computedCommission = Math.max(Number(u.total_commission) || 0, logsSum);

        return {
          ...u,
          rating: avgRating,
          mentored_count: computedMentored,
          total_commission: Number(computedCommission.toFixed(2))
        };
      });

      setUsers(enrichedUsers);
    } catch (err) {
      console.error('Error enriching users:', err);
      setErrorMessage('Failed to load users.');
    }
    setLoading(false);
  };

  const fetchMentorshipRequests = async () => {
    setLoading(true);
    try {
      const [reqRes, profRes] = await Promise.all([
        supabase
          .from('mentorship_requests')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('profiles')
          .select('id, display_name')
      ]);

      const profileNameMap: Record<string, string> = {};
      (profRes.data || []).forEach((p: any) => {
        if (p?.id && p?.display_name) profileNameMap[p.id] = p.display_name;
      });

      let reqData: any[] = [];
      if (reqRes.error) {
        console.warn('DB error fetching mentorship requests:', reqRes.error);
      } else if (reqRes.data) {
        reqData = reqRes.data;
      }

      // Fallback to local storage if empty or network/RLS issues
      let localReqs: any[] = [];
      try {
        const raw = localStorage.getItem('yara_local_mentorship_requests');
        if (raw) localReqs = JSON.parse(raw);
      } catch { }

      const dbIds = new Set(reqData.map(r => r.id));
      const combined = [...reqData, ...localReqs.filter(lr => !dbIds.has(lr.id))];

      // Enrich with mentor and requester display names from profiles map if missing
      const formatted = combined.map((r: any) => ({
        ...r,
        mentor_name: r.mentor_name || (r.mentor_id && profileNameMap[r.mentor_id]) || r.mentor?.display_name || 'Assigned Mentor',
        requester_name: r.requester_name || (r.requester_id && profileNameMap[r.requester_id]) || 'Student / Learner'
      }));

      setMentorshipRequests(formatted);
    } catch (err: any) {
      console.error('Error fetching requests:', err);
      try {
        const raw = localStorage.getItem('yara_local_mentorship_requests');
        if (raw) {
          const localReqs = JSON.parse(raw);
          setMentorshipRequests(localReqs);
          setLoading(false);
          return;
        }
      } catch { }
      setErrorMessage('Failed to load mentorship requests.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminUpdateMentorshipStatus = async (req: MentorshipRequest, newStatus: 'accepted' | 'completed' | 'declined') => {
    try {
      await supabase
        .from('mentorship_requests')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', req.id);

      const updatedList = mentorshipRequests.map(r => r.id === req.id ? { ...r, status: newStatus } : r);
      setMentorshipRequests(updatedList);

      try {
        const raw = localStorage.getItem('yara_local_mentorship_requests');
        if (raw) {
          const parsed = JSON.parse(raw).map((r: any) => r.id === req.id ? { ...r, status: newStatus } : r);
          localStorage.setItem('yara_local_mentorship_requests', JSON.stringify(parsed));
        }
      } catch {}

      if ((newStatus === 'accepted' || newStatus === 'completed') && req.mentor_id) {
        const acceptedForMentor = updatedList.filter(
          r => String(r.mentor_id) === String(req.mentor_id) && ['accepted', 'completed'].includes(r.status)
        ).length;
        const { data: mProf } = await supabase
          .from('profiles')
          .select('mentored_count')
          .eq('id', req.mentor_id)
          .maybeSingle();
        const nextCount = Math.max(Number(mProf?.mentored_count || 0), acceptedForMentor);
        await supabase
          .from('profiles')
          .update({ mentored_count: nextCount, updated_at: new Date().toISOString() })
          .eq('id', req.mentor_id);
      }

      window.dispatchEvent(new Event('yara_mentorship_updated'));
      setSuccessMessage(`Mentorship status updated to ${newStatus.toUpperCase()}.`);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to update mentorship status.');
    }
  };

  const fetchAutoMentorRequests = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('live_session_mentor_requests')
      .select('*, session:live_sessions(*, mentor:profiles!mentor_id(display_name))')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching auto mentor requests:', error);
      setErrorMessage('Failed to load mentor requests.');
    } else {
      setAutoMentorRequests(data || []);
    }
    setLoading(false);
  };

  const resolveMentorRequest = async (requestId: string) => {
    setUpdatingId(requestId);
    try {
      const { error } = await supabase
        .from('live_session_mentor_requests')
        .update({ status: 'resolved' })
        .eq('id', requestId);

      if (error) throw error;

      setAutoMentorRequests(prev => prev.map(r => r.id === requestId ? { ...r, status: 'resolved' } : r));
      setSuccessMessage('Request marked as resolved.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const fetchPendingLiveSessions = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('live_sessions')
      .select('*, mentor:profiles!mentor_id(display_name)')
      .eq('is_approved', false)
      .eq('is_live', true)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching live sessions:', error);
      setErrorMessage('Failed to load live sessions.');
    } else {
      setPendingLiveSessions(data || []);
    }
    setLoading(false);
  };

  const approveLiveSession = async (sessionId: string) => {
    setUpdatingId(sessionId);
    try {
      const { error } = await supabase
        .from('live_sessions')
        .update({ is_approved: true })
        .eq('id', sessionId);

      if (error) throw error;

      setPendingLiveSessions(prev => prev.filter(s => s.id !== sessionId));
      setSuccessMessage('Live session approved.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const rejectLiveSession = async (sessionId: string) => {
    if (!window.confirm('Are you sure you want to reject and delete this live session?')) return;
    setUpdatingId(sessionId);
    try {
      const { error } = await supabase
        .from('live_sessions')
        .delete()
        .eq('id', sessionId);

      if (error) throw error;

      setPendingLiveSessions(prev => prev.filter(s => s.id !== sessionId));
      setSuccessMessage('Live session rejected.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    } finally {
      setUpdatingId(null);
    }
  };
  const fetchEvents = async () => {
    setLoading(true);
    let eventItems: any[] = [];
    try {
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data && data.length > 0) {
        eventItems = data;
      } else {
        // Fallback to system_settings catalog
        const { data: setVal } = await supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'yara_events_catalog')
          .maybeSingle();
        if (setVal?.value?.events && Array.isArray(setVal.value.events)) {
          eventItems = setVal.value.events;
        }
      }
      setEvents(eventItems);
    } catch (error) {
      console.error('Error fetching events:', error);
      setErrorMessage('Failed to load events.');
    } finally {
      setLoading(false);
    }
  };

  const fetchCompetitions = async () => {
    setLoading(true);
    let compItems: any[] = [];
    try {
      const { data, error } = await supabase
        .from('competitions')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data && data.length > 0) {
        compItems = data;
      } else {
        // Fallback to system_settings catalog
        const { data: setVal } = await supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'yara_competitions_catalog')
          .maybeSingle();
        if (setVal?.value?.competitions && Array.isArray(setVal.value.competitions)) {
          compItems = setVal.value.competitions;
        }
      }
      setCompetitions(compItems);
    } catch (error) {
      console.error('Error fetching competitions:', error);
      setErrorMessage('Failed to load competitions.');
    } finally {
      setLoading(false);
    }
  };

  const openCreateEventModal = () => {
    setEditingEventId(null);
    setEventForm({
      title: '',
      description: '',
      date: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
      location: '',
      image_url: '',
      registration_link: '',
      is_upcoming: true,
      category: 'other'
    });
    setShowEventModal(true);
  };

  const openEditEventModal = (event: Event) => {
    setEditingEventId(event.id);
    setEventForm({
      title: event.title || '',
      description: event.description || '',
      date: event.date ? new Date(event.date).toISOString().slice(0, 16) : '',
      location: event.location || '',
      image_url: event.image_url || '',
      registration_link: event.registration_link || '',
      is_upcoming: event.is_upcoming !== false,
      category: event.category || 'other'
    });
    setShowEventModal(true);
  };

  const openCreateCompModal = () => {
    setEditingCompId(null);
    setCompForm({
      title: '',
      description: '',
      start_date: new Date().toISOString().split('T')[0],
      end_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      registration_link: '',
      image_url: '',
      status: 'upcoming'
    });
    setShowCompModal(true);
  };

  const openEditCompModal = (comp: Competition) => {
    setEditingCompId(comp.id);
    setCompForm({
      title: comp.title || '',
      description: comp.description || '',
      start_date: comp.start_date ? new Date(comp.start_date).toISOString().split('T')[0] : '',
      end_date: comp.end_date ? new Date(comp.end_date).toISOString().split('T')[0] : '',
      registration_link: comp.registration_link || '',
      image_url: comp.image_url || '',
      status: comp.status || 'upcoming'
    });
    setShowCompModal(true);
  };

  const saveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const nowIso = new Date().toISOString();
      const eventPayload = {
        title: eventForm.title,
        description: eventForm.description,
        date: eventForm.date,
        event_date: eventForm.date && !isNaN(Date.parse(eventForm.date)) ? new Date(eventForm.date).toISOString() : nowIso,
        location: eventForm.location,
        venue: eventForm.location,
        image_url: eventForm.image_url,
        registration_link: eventForm.registration_link,
        is_upcoming: eventForm.is_upcoming ?? true,
        is_published: true,
        category: eventForm.category || 'other'
      };

      if (editingEventId) {
        const { error } = await supabase
          .from('events')
          .update({
            ...eventPayload,
            updated_at: nowIso
          })
          .eq('id', editingEventId);

        if (error) console.warn('Supabase event update notice:', error.message);
        setSuccessMessage('Event updated successfully.');
      } else {
        const newEventId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `evt_${Date.now()}`;
        const { error } = await supabase
          .from('events')
          .insert({
            id: newEventId,
            ...eventPayload,
            created_at: nowIso,
            updated_at: nowIso
          });

        if (error) console.warn('Supabase event insert notice:', error.message);
        setSuccessMessage('Event created successfully.');
      }

      // Also sync to system_settings yara_events_catalog for universal fallback reliability
      try {
        const currentEvents = [...events];
        const evtObj = { id: editingEventId || `evt_${Date.now()}`, ...eventPayload };
        const idx = currentEvents.findIndex(ev => ev.id === evtObj.id);
        if (idx >= 0) currentEvents[idx] = evtObj;
        else currentEvents.unshift(evtObj);

        await supabase
          .from('system_settings')
          .upsert({
            key: 'yara_events_catalog',
            value: { events: currentEvents, updated_at: nowIso },
            description: 'YARA Public Events Catalog'
          }, { onConflict: 'key' });
      } catch { }

      setShowEventModal(false);
      setEditingEventId(null);
      fetchEvents();
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const saveCompetition = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const nowIso = new Date().toISOString();
      const compSlug = compForm.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now().toString().slice(-4);
      const compPayload = {
        title: compForm.title,
        slug: compSlug,
        theme: compForm.title,
        description: compForm.description,
        venue: 'YARA National Arena',
        location: 'Harare, Zimbabwe',
        year: new Date().getFullYear(),
        start_date: compForm.start_date || nowIso,
        end_date: compForm.end_date || nowIso,
        competition_date: compForm.start_date || nowIso,
        registration_link: compForm.registration_link,
        image_url: compForm.image_url,
        banner_url: compForm.image_url,
        status: compForm.status || 'upcoming',
        is_published: true
      };

      if (editingCompId) {
        const { error } = await supabase
          .from('competitions')
          .update({
            ...compPayload,
            updated_at: nowIso
          })
          .eq('id', editingCompId);

        if (error) console.warn('Supabase comp update notice:', error.message);
        setSuccessMessage('Competition updated successfully.');
      } else {
        const newCompId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `comp_${Date.now()}`;
        const { error } = await supabase
          .from('competitions')
          .insert({
            id: newCompId,
            ...compPayload,
            created_at: nowIso,
            updated_at: nowIso
          });

        if (error) console.warn('Supabase comp insert notice:', error.message);
        setSuccessMessage('Competition created successfully.');
      }

      // Also sync to system_settings yara_competitions_catalog for universal fallback reliability
      try {
        const currentComps = [...competitions];
        const newObj = { id: editingCompId || `comp_${Date.now()}`, ...compPayload };
        const idx = currentComps.findIndex(c => c.id === newObj.id);
        if (idx >= 0) currentComps[idx] = newObj;
        else currentComps.unshift(newObj);

        await supabase
          .from('system_settings')
          .upsert({
            key: 'yara_competitions_catalog',
            value: { competitions: currentComps, updated_at: nowIso },
            description: 'YARA Robotics Competitions Catalog'
          }, { onConflict: 'key' });
      } catch { }

      setShowCompModal(false);
      setEditingCompId(null);
      fetchCompetitions();
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const deleteEvent = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this event?')) return;
    try {
      await deleteEventItem(id);
      setEvents(prev => prev.filter(e => e.id !== id));
      setSuccessMessage('Event deleted permanently.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    }
  };

  const deleteCompetition = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this competition?')) return;
    try {
      await deleteCompetitionService(id);
      setCompetitions(prev => prev.filter(c => c.id !== id));
      setSuccessMessage('Competition deleted permanently.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    }
  };

  const fetchMentorReviews = async () => {
    setLoading(true);
    try {
      const [revRes, profRes] = await Promise.all([
        supabase
          .from('mentor_reviews')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('profiles')
          .select('id, display_name')
      ]);

      const profileMap: Record<string, string> = {};
      (profRes.data || []).forEach((p: any) => {
        if (p?.id && p?.display_name) profileMap[p.id] = p.display_name;
      });

      const dbRevs = !revRes.error && revRes.data ? revRes.data : [];

      let localRevs: any[] = [];
      try {
        const raw = localStorage.getItem('yara_local_mentor_reviews');
        if (raw) localRevs = JSON.parse(raw);
      } catch {}

      const dbIds = new Set(dbRevs.map((r: any) => String(r.id)));
      const merged = [
        ...dbRevs,
        ...localRevs.filter((lr: any) => !dbIds.has(String(lr.id)))
      ];

      const formatted = merged
        .map((r: any) => ({
          ...r,
          mentor_name:
            r.mentor_name ||
            (r.mentor_id && profileMap[r.mentor_id]) ||
            'YARA Mentor',
          student_name:
            r.learner_name ||
            r.student_name ||
            (r.student_id && profileMap[r.student_id]) ||
            (r.learner_id && profileMap[r.learner_id]) ||
            'YARA Learner',
          rating: Number(r.rating) || 5,
          comment: r.comment || r.review_text || ''
        }))
        .sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      setMentorReviews(formatted);
    } catch (err) {
      console.error('Error fetching reviews:', err);
      setErrorMessage('Failed to load reviews.');
    }
    setLoading(false);
  };

  const addPreApprovedMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberEmail.trim()) return;

    setLoading(true);
    try {
      const { error } = await supabase
        .from('pre_approvals')
        .insert({
          email: newMemberEmail.toLowerCase().trim(),
          role: newMemberRole,
          member_id: newMemberId.trim() || null
        });

      if (error) throw error;

      setSuccessMessage(`User ${newMemberEmail} pre-approved. They will be automatically activated when they sign up.`);
      setShowAddModal(false);
      setNewMemberEmail('');
      setNewMemberId('');
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (error: any) {
      setErrorMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const toggleHalt = async (userId: string, currentHalt: boolean) => {
    setUpdatingId(userId);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_halted: !currentHalt })
        .eq('id', userId);

      if (error) throw error;

      setUsers(prev => prev.map(u => u.id === userId ? { ...u, is_halted: !currentHalt } : u));
      setSuccessMessage(`User ${!currentHalt ? 'halted' : 'unhalted'} successfully.`);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const updateSubscription = async (userId: string, newExpiry: string) => {
    setUpdatingId(userId);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ subscription_expires_at: newExpiry })
        .eq('id', userId);

      if (error) throw error;

      setUsers(prev => prev.map(u => u.id === userId ? { ...u, subscription_expires_at: newExpiry } : u));
      setSuccessMessage(`Subscription expiry updated.`);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const updateMemberId = async (userId: string, currentEmail: string, currentName: string, newMemberId: string) => {
    if (!newMemberId.trim()) return;

    setUpdatingId(userId);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          member_id: newMemberId,
          registration_paid: true, // Automatically mark as paid when ID is assigned
        })
        .eq('id', userId);

      if (error) throw error;

      setSuccessMessage(`Member ID assigned and account activated for ${currentName}. Please manually send the ID (${newMemberId}) to ${currentEmail}.`);

      // Update local state
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, member_id: newMemberId, registration_paid: true } : u));

      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (error: any) {
      console.error('Error updating member ID:', error);
      setErrorMessage(error.message || 'Failed to update Member ID.');
    } finally {
      setUpdatingId(null);
    }
  };

  const updateUserRole = async (userId: string, newRole: string) => {
    setUpdatingId(userId);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ role: newRole })
        .eq('id', userId);

      if (error) throw error;

      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
      setSuccessMessage(`User role updated to ${newRole}.`);

      // If a user was promoted to mentor, they are now "approved"
      if (newRole === 'mentor') {
        setSuccessMessage(`User has been approved as a Mentor.`);
      }

      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const revokeAccess = async (userId: string, currentName: string) => {
    if (!window.confirm(`Are you sure you want to revoke access for ${currentName}? This will clear their Member ID and deactivate their account.`)) return;

    setUpdatingId(userId);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          member_id: null,
          registration_paid: false,
        })
        .eq('id', userId);

      if (error) throw error;

      setUsers(prev => prev.map(u => u.id === userId ? { ...u, member_id: '', registration_paid: false } : u));
      setSuccessMessage(`Access revoked for ${currentName}.`);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      setErrorMessage(error.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const wipeAllData = async () => {
    if (!window.confirm("CRITICAL WARNING: This will delete ALL ideas, projects, mentorship requests, reviews, and user profiles. This action is irreversible. You will be logged out. Are you absolutely sure?")) return;

    const secondConfirm = window.confirm("FINAL CONFIRMATION: Are you REALLY sure you want to wipe the entire database?");
    if (!secondConfirm) return;

    setLoading(true);
    setErrorMessage(null);
    try {
      // 1. Clear Storage Buckets
      const buckets = ['avatars', 'materials', 'resources', 'event-banners', 'project-images'];
      for (const bucket of buckets) {
        try {
          const { data: files } = await supabase.storage.from(bucket).list();
          if (files && files.length > 0) {
            await supabase.storage.from(bucket).remove(files.map(f => f.name));
          }
        } catch (storageErr) {
          console.error(`Error clearing storage bucket ${bucket}:`, storageErr);
        }
      }

      // 2. Clear Database Tables
      // Profiles first (cascades to others due to ON DELETE CASCADE)
      // CRITICAL: Exclude current admin to prevent session crash
      const { error: profileError } = await supabase
        .from('profiles')
        .delete()
        .neq('id', authUser?.id || '00000000-0000-0000-0000-000000000000');

      if (profileError) throw profileError;

      // Pre-approvals
      await supabase
        .from('pre_approvals')
        .delete()
        .neq('email', 'dummy@example.com');

      setSuccessMessage("Database wiped successfully. Logging out...");

      setTimeout(async () => {
        await safeSignOut();
        window.location.href = '/auth';
      }, 2000);

    } catch (error: any) {
      console.error('Wipe error:', error);
      setErrorMessage(error.message || "Failed to wipe data. Check if RLS policies are deployed.");
    } finally {
      setLoading(false);
    }
  };

  const deletePastData = async () => {
    if (!window.confirm("Are you sure you want to remove all expired events and competitions?")) return;

    setLoading(true);
    setErrorMessage(null);
    try {
      const now = new Date().toISOString();

      // 1. Delete past events
      const { error: eventError } = await supabase
        .from('events')
        .delete()
        .lt('date', now);

      if (eventError) throw eventError;

      // 2. Delete past competitions
      const { error: compError } = await supabase
        .from('competitions')
        .delete()
        .lt('end_date', now);

      if (compError) throw compError;

      setSuccessMessage("Expired events and competitions removed successfully.");
      fetchEvents();
      fetchCompetitions();
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error: any) {
      console.error('Cleanup error:', error);
      setErrorMessage(error.message || "Failed to remove expired data.");
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = users.filter(u =>
    u.display_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.member_id?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  type AdminHub = 'webpage' | 'lms' | 'competitions' | 'members' | 'platform';

  interface SubTabItem {
    id: string;
    label: string;
    icon: any;
    badge?: string;
  }

  const HUBS: Array<{
    id: AdminHub;
    label: string;
    tagline: string;
    icon: any;
    color: string;
    defaultSub: string;
    badge?: string;
  }> = [
      {
        id: 'webpage',
        label: 'Webpage & Content Studio',
        tagline: 'Homepage sections, shop pricing & news',
        icon: Globe,
        color: 'from-blue-600 to-cyan-600',
        defaultSub: 'site_content',
        badge: 'Web Studio'
      },
      {
        id: 'lms',
        label: 'Robotics Academy & LMS',
        tagline: 'Courses, modules, tiers & certificates',
        icon: BookOpen,
        color: 'from-emerald-600 to-teal-600',
        defaultSub: 'learning_academy',
        badge: 'LMS'
      },
      {
        id: 'competitions',
        label: 'Competitions & Arena',
        tagline: 'Championships, teams (2B+2G) & arena',
        icon: Trophy,
        color: 'from-amber-500 to-amber-600',
        defaultSub: 'competitions'
      },
      {
        id: 'members',
        label: 'Members & Chapters',
        tagline: 'Directory, registrations & chapters',
        icon: Users,
        color: 'from-purple-600 to-indigo-600',
        defaultSub: 'members',
        badge: 'Directory'
      },
      {
        id: 'platform',
        label: 'Operations & Settings',
        tagline: 'Finance ledger, CSV import & settings',
        icon: Sliders,
        color: 'from-slate-700 to-slate-900',
        defaultSub: 'finance'
      }
    ];

  const HUB_SUBTABS: Record<AdminHub, SubTabItem[]> = {
    webpage: [
      { id: 'site_content', label: 'Dynamic Webpage Banners & CMS', icon: Layers, badge: 'Homepage' },
      { id: 'shop_manager', label: 'Hardware Shop & Pricing', icon: ShoppingBag, badge: 'Store' },
      { id: 'org_posts', label: 'News & Official Dispatches', icon: Send, badge: 'Press' },
      { id: 'impact_gallery', label: 'Media & Photo Galleries', icon: Award },
      { id: 'feedbacks_testimonials', label: 'Platform Feedback & Reviews', icon: Heart, badge: 'Live' },
    ],
    lms: [
      { id: 'certificates_studio', label: 'Certificates Designer & Unlock Hub', icon: Award, badge: 'Studio' },
      { id: 'learning_academy', label: 'Academy Courses & Tiers', icon: BookOpen, badge: 'Tiers 1–4' },
      { id: 'resources_media', label: 'Technical Datasheets & Schematics', icon: Upload, badge: 'Uploads' },
      { id: 'yara_kids', label: 'YARA Kids STEM (Ages 3–8)', icon: Star },
      { id: 'brainstorming', label: 'Critical Thinking Quizzes', icon: Brain },
    ],
    competitions: [
      { id: 'competitions', label: 'Competitions (YARA 2026)', icon: Trophy },
      { id: 'competition_teams', label: 'Teams & Rosters (2B + 2G)', icon: Users },
      { id: 'events', label: 'Events Schedule', icon: Calendar },
      { id: 'virtual_comp', label: 'Virtual Arena', icon: Zap },
    ],
    members: [
      { id: 'members', label: 'Member Directory & IDs', icon: Users },
      { id: 'id_card_designer', label: 'ID Card Designer & Cards', icon: CreditCard, badge: 'CR80 Studio' },
      { id: 'event_registrations', label: 'Bootcamp Registrations', icon: ShieldCheck, badge: '$10 Verified' },
      { id: 'chapters', label: 'Chapters & Clubs', icon: Building2 },
      { id: 'admin_management', label: 'Admins & Permissions', icon: UserPlus, badge: 'Council' },
      { id: 'equity_inclusion', label: 'Equity & Free Access', icon: HeartHandshake, badge: 'Leave No One Behind' },
    ],
    platform: [
      { id: 'finance', label: 'Finance & Payouts', icon: DollarSign },
      { id: 'donations_partners', label: 'Payment Gateways & Donations', icon: CreditCard },
      { id: 'data_uploads', label: 'Bulk Data Ingestion (CSV)', icon: Upload, badge: 'Staging' },
      { id: 'impact_ledger', label: 'M&E Audit Ledger (CSV)', icon: DollarSign, badge: 'Audited' },
      { id: 'mentorship', label: 'Mentorship Requests', icon: MessageSquare },
      { id: 'reviews', label: 'Mentor Reviews & Ratings', icon: Star, badge: 'Live' },
      { id: 'live', label: 'Live Session Approvals', icon: Video },
      { id: 'settings', label: 'Platform & Launch Settings', icon: Save },
    ],
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <div className="w-20 h-20 bg-red-50 rounded-3xl flex items-center justify-center text-red-600 mb-6">
          <AlertCircle className="w-10 h-10" />
        </div>
        <h2 className="text-3xl font-bold text-slate-900 mb-4">Access Denied</h2>
        <p className="text-slate-500 max-w-md">
          This section is reserved for YARA Administrators only.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-100 text-blue-700 text-xs font-bold uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>YARA Central Command &amp; Webpage Studio</span>
          </div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">Admin &amp; Webpage Content Studio</h2>
          <p className="text-slate-500 text-sm font-medium">
            Publish webpage banners, update hardware shop prices, build robotics curriculum, manage competitions, and govern registrations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/expo"
            className="flex items-center space-x-2 bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] hover:brightness-105 text-[#06143F] px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition cursor-pointer shadow-sm"
            title="Launch live exhibition presentation deck with Hey YARA voice assistant"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Launch Expo Deck</span>
          </a>
          <a
            href="/inclusion-fund"
            className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2.5 rounded-xl font-bold text-xs transition shadow-sm"
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            <span>Inclusion Fund</span>
          </a>
          <a
            href="/digital-hub"
            className="flex items-center space-x-1.5 bg-[#04183B] hover:bg-blue-900 text-white px-3.5 py-2.5 rounded-xl font-bold text-xs transition shadow-sm"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Digital Hubs</span>
          </a>
          <a
            href="/regional-portal"
            className="flex items-center space-x-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2.5 rounded-xl font-bold text-xs transition shadow-sm"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Regional Portals</span>
          </a>
          <a
            href="/ecosystem-demo"
            className="flex items-center space-x-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-3.5 py-2.5 rounded-xl font-black text-xs transition shadow-sm"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>8-Stage Demo</span>
          </a>
          <button
            onClick={deletePastData}
            disabled={loading}
            className="flex items-center space-x-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2.5 rounded-xl font-bold text-xs transition cursor-pointer border border-slate-200"
            title="Remove expired events and competitions"
          >
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>Clean Expired</span>
          </button>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center space-x-2 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 rounded-xl font-bold text-xs transition cursor-pointer border border-slate-200 shadow-xs"
            title="View public live website in new tab"
          >
            <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
            <span>View Public Site</span>
          </a>
        </div>
      </header>

      {/* ─── QUICK WEBPAGE CREATORS & ACTIONS ─── */}
      <div className="bg-slate-900 rounded-3xl p-6 text-white border border-slate-800 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-300">
              Webpage &amp; Content Quick Creators — Click to Add Instantly:
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">1-Click studio access</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Action 1: Webpage CMS Banner */}
          <button
            onClick={() => {
              setActiveHub('webpage');
              setActiveTab('site_content');
              setSearchParams({ tab: 'site_content' });
            }}
            className={cn(
              "p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-3 group cursor-pointer",
              activeTab === 'site_content'
                ? "bg-blue-600 text-white border-blue-500 shadow-md"
                : "bg-slate-800/80 hover:bg-slate-800 text-slate-200 border-slate-700/80 hover:border-blue-400"
            )}
          >
            <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black block text-white leading-tight">+ Webpage Banner</span>
              <span className="text-[10px] text-slate-400 block line-clamp-1 mt-0.5">Homepage CMS &amp; Hero</span>
            </div>
          </button>

          {/* Action 2: Shop Product & Price */}
          <button
            onClick={() => {
              setActiveHub('webpage');
              setActiveTab('shop_manager');
              setSearchParams({ tab: 'shop_manager' });
            }}
            className={cn(
              "p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-3 group cursor-pointer",
              activeTab === 'shop_manager'
                ? "bg-emerald-600 text-white border-emerald-500 shadow-md"
                : "bg-slate-800/80 hover:bg-slate-800 text-slate-200 border-slate-700/80 hover:border-emerald-400"
            )}
          >
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center group-hover:scale-110 transition-transform">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black block text-white leading-tight">+ Hardware &amp; Price</span>
              <span className="text-[10px] text-slate-400 block line-clamp-1 mt-0.5">Store kit / sensor</span>
            </div>
          </button>

          {/* Action 3: Press / News Dispatch */}
          <button
            onClick={() => {
              setActiveHub('webpage');
              setActiveTab('org_posts');
              setSearchParams({ tab: 'org_posts' });
            }}
            className={cn(
              "p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-3 group cursor-pointer",
              activeTab === 'org_posts'
                ? "bg-amber-600 text-white border-amber-500 shadow-md"
                : "bg-slate-800/80 hover:bg-slate-800 text-slate-200 border-slate-700/80 hover:border-amber-400"
            )}
          >
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black block text-white leading-tight">+ News / Dispatch</span>
              <span className="text-[10px] text-slate-400 block line-clamp-1 mt-0.5">Announcements &amp; press</span>
            </div>
          </button>

          {/* Action 4: Course & LMS Module */}
          <button
            onClick={() => {
              setActiveHub('lms');
              setActiveTab('learning_academy');
              setSearchParams({ tab: 'learning_academy' });
            }}
            className={cn(
              "p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-3 group cursor-pointer",
              activeTab === 'learning_academy'
                ? "bg-purple-600 text-white border-purple-500 shadow-md"
                : "bg-slate-800/80 hover:bg-slate-800 text-slate-200 border-slate-700/80 hover:border-purple-400"
            )}
          >
            <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center group-hover:scale-110 transition-transform">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black block text-white leading-tight">+ Robotics Course</span>
              <span className="text-[10px] text-slate-400 block line-clamp-1 mt-0.5">Tiers 1–4 curriculum</span>
            </div>
          </button>

          {/* Action 5: Competition & Arena */}
          <button
            onClick={() => {
              setActiveHub('competitions');
              setActiveTab('competitions');
              setSearchParams({ tab: 'competitions' });
            }}
            className={cn(
              "p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-3 group cursor-pointer",
              activeTab === 'competitions'
                ? "bg-amber-500 text-slate-950 font-black border-amber-400 shadow-md"
                : "bg-slate-800/80 hover:bg-slate-800 text-slate-200 border-slate-700/80 hover:border-amber-400"
            )}
          >
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black block text-white leading-tight">+ Competition</span>
              <span className="text-[10px] text-slate-400 block line-clamp-1 mt-0.5">Championship &amp; rules</span>
            </div>
          </button>

          {/* Action 6: Certificates Designer & Unlock Hub */}
          <button
            onClick={() => {
              setActiveHub('lms');
              setActiveTab('certificates_studio');
              setSearchParams({ tab: 'certificates_studio' });
            }}
            className={cn(
              "p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-3 group cursor-pointer",
              activeTab === 'certificates_studio'
                ? "bg-amber-500 text-slate-950 font-black border-amber-400 shadow-md"
                : "bg-slate-800/80 hover:bg-slate-800 text-slate-200 border-slate-700/80 hover:border-amber-400"
            )}
          >
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Award className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-black block text-white leading-tight">Certificates Studio</span>
              <span className="text-[10px] text-slate-400 block line-clamp-1 mt-0.5">Design, unlock &amp; bulk ZIP</span>
            </div>
          </button>
        </div>
      </div>

      {/* 1. 5 Core Admin Hubs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {HUBS.map(hub => {
          const HubIcon = hub.icon;
          const isSelected = activeHub === hub.id;
          return (
            <button
              key={hub.id}
              onClick={() => handleSelectHub(hub.id)}
              className={cn(
                "group relative text-left p-4 rounded-3xl transition-all duration-200 border flex flex-col justify-between cursor-pointer",
                isSelected
                  ? "bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-900/10 scale-[1.02]"
                  : "bg-white text-slate-800 border-slate-200 hover:border-slate-300 hover:bg-slate-50/80 shadow-xs"
              )}
            >
              <div className="flex items-center justify-between mb-3">
                <div
                  className={cn(
                    "w-10 h-10 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-105",
                    isSelected
                      ? "bg-gradient-to-tr " + hub.color + " text-white shadow-md"
                      : "bg-slate-100 text-slate-600"
                  )}
                >
                  <HubIcon className="w-5 h-5" />
                </div>
                {hub.badge && (
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider",
                      isSelected
                        ? "bg-white/20 text-white"
                        : "bg-indigo-50 text-indigo-600"
                    )}
                  >
                    {hub.badge}
                  </span>
                )}
              </div>
              <div>
                <h3 className={cn("font-black text-sm tracking-tight", isSelected ? "text-white" : "text-slate-900")}>
                  {hub.label}
                </h3>
                <p className={cn("text-[11px] font-medium line-clamp-1 mt-0.5", isSelected ? "text-slate-300" : "text-slate-500")}>
                  {hub.tagline}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* 2. Contextual Sub-Tab Pill Bar */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
        <span className="text-[11px] font-black uppercase tracking-widest text-slate-400 px-2 hidden sm:inline">
          {HUBS.find(h => h.id === activeHub)?.label}:
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {HUB_SUBTABS[activeHub].map(sub => {
            const SubIcon = sub.icon;
            const isCurrent = activeTab === sub.id ||
              (sub.id === 'learning_academy' && (activeTab === 'lms_evaluations' || activeTab === 'curriculum')) ||
              (sub.id === 'competitions' && activeTab === 'yara_competition');
            return (
              <button
                key={sub.id}
                onClick={() => handleSelectSubTab(sub.id)}
                className={cn(
                  "px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer shadow-xs",
                  isCurrent
                    ? "bg-indigo-600 text-white shadow-sm shadow-indigo-500/20"
                    : "bg-slate-50 text-slate-700 hover:text-slate-950 hover:bg-slate-100 border border-slate-200"
                )}
              >
                <SubIcon className={cn("w-3.5 h-3.5", isCurrent ? "text-white" : "text-slate-500")} />
                <span>{sub.label}</span>
                {sub.badge && (
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider",
                      isCurrent ? "bg-white/25 text-white" : "bg-white text-indigo-700 border border-indigo-100"
                    )}
                  >
                    {sub.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence>
        {showEventModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[2.5rem] p-10 max-w-2xl w-full shadow-2xl relative my-8"
            >
              <button
                onClick={() => {
                  setShowEventModal(false);
                  setEditingEventId(null);
                }}
                className="absolute top-6 right-6 p-2 text-slate-400 hover:bg-slate-50 rounded-xl transition-colors"
              >
                <CloseIcon className="w-6 h-6" />
              </button>

              <h3 className="text-2xl font-bold text-slate-900 mb-2">
                {editingEventId ? 'Edit Event Details' : 'Create New Event'}
              </h3>
              <p className="text-slate-500 text-sm mb-8">
                {editingEventId ? 'Update event information and registration link.' : 'Add an upcoming event or outreach program.'}
              </p>

              <form onSubmit={saveEvent} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Event Title</label>
                    <input
                      type="text"
                      required
                      value={eventForm.title}
                      onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900 placeholder:text-slate-400"
                      placeholder="e.g. Robotics Workshop"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Category</label>
                    <select
                      value={eventForm.category}
                      onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900"
                    >
                      <option value="competition">Competition</option>
                      <option value="workshop">Workshop</option>
                      <option value="outreach">Outreach</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Description</label>
                  <textarea
                    required
                    value={eventForm.description}
                    onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium min-h-[100px] text-slate-900 placeholder:text-slate-400"
                    placeholder="Tell us about the event..."
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Date & Time</label>
                    <input
                      type="datetime-local"
                      required
                      value={eventForm.date}
                      onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Location</label>
                    <input
                      type="text"
                      required
                      value={eventForm.location}
                      onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900 placeholder:text-slate-400"
                      placeholder="e.g. Harare, Zimbabwe"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <ImageUploader
                      value={eventForm.image_url}
                      onChange={(url) => setEventForm({ ...eventForm, image_url: url })}
                      bucket="flyers"
                      label="Event Flyer / Banner Image"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Registration Link</label>
                    <input
                      type="url"
                      value={eventForm.registration_link}
                      onChange={(e) => setEventForm({ ...eventForm, registration_link: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900 placeholder:text-slate-400"
                      placeholder="Google Form or Website link"
                    />
                  </div>
                </div>

                <div className="flex items-center space-x-3 p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <input
                    type="checkbox"
                    id="is_upcoming_event"
                    checked={eventForm.is_upcoming}
                    onChange={(e) => setEventForm({ ...eventForm, is_upcoming: e.target.checked })}
                    className="w-5 h-5 text-indigo-600 rounded-lg focus:ring-indigo-500 border-slate-300"
                  />
                  <label htmlFor="is_upcoming_event" className="text-sm font-bold text-slate-700 cursor-pointer">
                    Show in Upcoming Events section
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-indigo-600 text-white font-bold py-4 rounded-2xl shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center justify-center space-x-2"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>{editingEventId ? 'Save Event Changes' : 'Create Event'}</span>}
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {showCompModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[2.5rem] p-10 max-w-2xl w-full shadow-2xl relative my-8"
            >
              <button
                onClick={() => {
                  setShowCompModal(false);
                  setEditingCompId(null);
                }}
                className="absolute top-6 right-6 p-2 text-slate-400 hover:bg-slate-50 rounded-xl transition-colors"
              >
                <CloseIcon className="w-6 h-6" />
              </button>

              <h3 className="text-2xl font-bold text-slate-900 mb-2">
                {editingCompId ? 'Edit Competition Details' : 'Create New Competition'}
              </h3>
              <p className="text-slate-500 text-sm mb-8">
                {editingCompId ? 'Update dates, registration status, and guidelines.' : 'Add a new competition with registration links.'}
              </p>

              <form onSubmit={saveCompetition} className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Competition Title</label>
                  <input
                    type="text"
                    required
                    value={compForm.title}
                    onChange={(e) => setCompForm({ ...compForm, title: e.target.value })}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900 placeholder:text-slate-400"
                    placeholder="e.g. Micromouse 2026"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Description</label>
                  <textarea
                    required
                    value={compForm.description}
                    onChange={(e) => setCompForm({ ...compForm, description: e.target.value })}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium min-h-[100px] text-slate-900 placeholder:text-slate-400"
                    placeholder="Details about the competition..."
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Start Date</label>
                    <input
                      type="date"
                      required
                      value={compForm.start_date}
                      onChange={(e) => setCompForm({ ...compForm, start_date: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">End Date</label>
                    <input
                      type="date"
                      required
                      value={compForm.end_date}
                      onChange={(e) => setCompForm({ ...compForm, end_date: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Status</label>
                    <select
                      value={compForm.status}
                      onChange={(e) => setCompForm({ ...compForm, status: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900"
                    >
                      <option value="upcoming">Upcoming</option>
                      <option value="active">Active (Ongoing)</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <ImageUploader
                      value={compForm.image_url}
                      onChange={(url) => setCompForm({ ...compForm, image_url: url })}
                      bucket="flyers"
                      label="Competition Flyer / Banner Image"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Registration Link</label>
                    <input
                      type="url"
                      value={compForm.registration_link}
                      onChange={(e) => setCompForm({ ...compForm, registration_link: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900 placeholder:text-slate-400"
                      placeholder="Google Form link"
                    />
                  </div>
                </div>


                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-indigo-600 text-white font-bold py-4 rounded-2xl shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center justify-center space-x-2"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>{editingCompId ? 'Save Competition Changes' : 'Create Competition'}</span>}
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {showAddModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[2.5rem] p-10 max-w-md w-full shadow-2xl relative"
            >
              <button
                onClick={() => setShowAddModal(false)}
                className="absolute top-6 right-6 p-2 text-slate-400 hover:bg-slate-50 rounded-xl transition-colors"
              >
                <CloseIcon className="w-6 h-6" />
              </button>

              <h3 className="text-2xl font-bold text-slate-900 mb-2">Add New Member</h3>
              <p className="text-slate-500 text-sm mb-8">Pre-approve a member by email. They will be automatically activated when they sign up.</p>

              <form onSubmit={addPreApprovedMember} className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Email Address</label>
                  <input
                    type="email"
                    required
                    value={newMemberEmail}
                    onChange={(e) => setNewMemberEmail(e.target.value)}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900 placeholder:text-slate-400"
                    placeholder="member@example.com"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Role</label>
                  <select
                    value={newMemberRole}
                    onChange={(e) => setNewMemberRole(e.target.value)}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-medium text-slate-900"
                  >
                    <option value="innovator">Innovator</option>
                    <option value="mentor">Mentor</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">Member ID (Optional)</label>
                  <input
                    type="text"
                    value={newMemberId}
                    onChange={(e) => setNewMemberId(e.target.value)}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all font-mono text-slate-900 placeholder:text-slate-400"
                    placeholder="YARA-2026-XXXX"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-indigo-600 text-white font-bold py-4 rounded-2xl shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center justify-center space-x-2"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>Pre-approve Member</span>}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {successMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="bg-emerald-50 border-2 border-emerald-100 rounded-2xl p-4 flex items-center space-x-3 text-emerald-700 font-bold"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{successMessage}</span>
          </motion.div>
        )}
        {errorMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="bg-red-50 border-2 border-red-100 rounded-2xl p-4 flex items-center space-x-3 text-red-700 font-bold"
          >
            <AlertCircle className="w-5 h-5" />
            <span>{errorMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <section className="bg-white rounded-[2.5rem] border border-slate-100 shadow-xl shadow-indigo-50/50 overflow-hidden">
        {activeTab === 'yara_kids' && <YaraKidsAdminTab />}
        {activeTab === 'feedbacks_testimonials' && <FeedbacksTestimonialsAdminTab />}
        {activeTab === 'id_card_designer' && <IdCardManagementAdminTab />}
        {activeTab === 'events' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 text-slate-500 text-xs font-black uppercase tracking-widest">
                  <th className="px-8 py-4">Event</th>
                  <th className="px-8 py-4">Category</th>
                  <th className="px-8 py-4">Date</th>
                  <th className="px-8 py-4">Location</th>
                  <th className="px-8 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {loading ? (
                  <tr><td colSpan={5} className="p-12 text-center"><Loader2 className="animate-spin mx-auto" /></td></tr>
                ) : events.length === 0 ? (
                  <tr><td colSpan={5} className="p-12 text-center text-slate-400">No events found.</td></tr>
                ) : (
                  events.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-8 py-6">
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 rounded-xl bg-slate-100 overflow-hidden">
                            {e.image_url ? (
                              <img src={e.image_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <Calendar className="w-5 h-5 m-2.5 text-slate-400" />
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900">{e.title}</p>
                            <p className="text-xs text-slate-500 truncate max-w-[200px]">{e.description}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-8 py-6">
                        <span className="px-3 py-1 bg-indigo-50 text-indigo-600 rounded-full text-[10px] font-black uppercase tracking-widest">
                          {e.category}
                        </span>
                      </td>
                      <td className="px-8 py-6 text-sm font-medium text-slate-600">
                        {new Date(e.date).toLocaleDateString()}
                      </td>
                      <td className="px-8 py-6 text-sm text-slate-500">
                        <div className="flex items-center space-x-1">
                          <MapPin className="w-3 h-3" />
                          <span>{e.location}</span>
                        </div>
                      </td>
                      <td className="px-8 py-6 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            onClick={() => openEditEventModal(e)}
                            className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                            title="Edit Event"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteEvent(e.id)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                            title="Delete Event"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'event_registrations' && (
          <div className="p-6 md:p-8">
            <EventRegistrationsAdminTab />
          </div>
        )}

        {activeTab === 'impact_ledger' && (
          <div className="p-6 md:p-8">
            <ImpactLedgerAdminTab />
          </div>
        )}

        {activeTab === 'data_uploads' && (
          <div className="p-6 md:p-8">
            <DataUploadManager />
          </div>
        )}

        {activeTab === 'impact_gallery' && (
          <div className="p-6 md:p-8">
            <ImpactGalleryAdminTab />
          </div>
        )}

        {activeTab === 'admin_management' && (
          <div className="p-6 md:p-8">
            <AdminManagementSection
              users={users}
              onRefresh={fetchUsers}
            />
          </div>
        )}

        {activeTab === 'equity_inclusion' && (
          <div className="p-6 md:p-8">
            <EquityInclusionAdminTab />
          </div>
        )}

        {(activeTab === 'competitions' || activeTab === 'yara_competition') && (
          <div className="p-6 md:p-8">
            <CompetitionsAdminTab />
          </div>
        )}

        {activeTab === 'chapters' && (
          <div className="p-6 md:p-8">
            <ChaptersAdminTab />
          </div>
        )}

        {activeTab === 'competition_teams' && (
          <CompetitionTeamsAdminTab />
        )}

        {activeTab === 'donations_partners' && (
          <div className="p-6 md:p-8">
            <DonationsPartnersAdminTab />
          </div>
        )}

        {activeTab === 'shop_manager' && (
          <div className="p-6 md:p-8">
            <ShopManagerAdminTab />
          </div>
        )}

        {activeTab === 'org_posts' && (
          <OrganizationPostsAdminTab />
        )}

        {activeTab === 'settings' && (
          <div className="p-8 md:p-12 space-y-10">
            {/* Launch Timer Configuration */}
            <div className="max-w-3xl bg-slate-50/70 rounded-[2.5rem] p-8 md:p-10 border border-slate-200/80 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                <div>
                  <h3 className="text-2xl font-bold text-slate-900 flex items-center space-x-3">
                    <Clock className="w-6 h-6 text-indigo-600" />
                    <span>Official 72-Hour Platform Launch Countdown</span>
                  </h3>
                  <p className="text-slate-500 text-sm font-medium mt-1">
                    Control the global launch countdown timer displayed on the homepage.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={reset72HoursLaunch}
                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-5 py-2.5 rounded-2xl font-bold text-xs border border-indigo-200 transition-all flex items-center space-x-2 self-start md:self-auto"
                >
                  <Clock className="w-4 h-4" />
                  <span>Reset to 72 Hours from Now</span>
                </button>
              </div>

              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Launch Title</label>
                    <input
                      type="text"
                      value={launchConfig.title}
                      onChange={(e) => setLaunchConfig({ ...launchConfig, title: e.target.value })}
                      className="w-full bg-white border-2 border-slate-200 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all text-slate-900 font-bold"
                      placeholder="Official YARA Global Launch"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Target Launch Date & Time</label>
                    <input
                      type="datetime-local"
                      value={launchConfig.launch_date}
                      onChange={(e) => setLaunchConfig({ ...launchConfig, launch_date: e.target.value })}
                      className="w-full bg-white border-2 border-slate-200 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all text-slate-900 font-bold"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Banner Announcement Text</label>
                  <textarea
                    value={launchConfig.banner_text}
                    onChange={(e) => setLaunchConfig({ ...launchConfig, banner_text: e.target.value })}
                    className="w-full bg-white border-2 border-slate-200 rounded-2xl py-3 px-4 focus:outline-none focus:border-indigo-600 transition-all text-slate-900 font-medium min-h-[80px]"
                    placeholder="Announcement message displayed to users..."
                  />
                </div>

                <div className="flex items-center space-x-3 p-4 bg-white rounded-2xl border border-slate-200">
                  <input
                    type="checkbox"
                    id="launch_enabled"
                    checked={launchConfig.is_enabled}
                    onChange={(e) => setLaunchConfig({ ...launchConfig, is_enabled: e.target.checked })}
                    className="w-5 h-5 text-indigo-600 rounded-lg focus:ring-indigo-500 border-slate-300"
                  />
                  <label htmlFor="launch_enabled" className="text-sm font-bold text-slate-700 cursor-pointer">
                    Enable Launch Countdown Banner on Homepage
                  </label>
                </div>
              </div>
            </div>

            {/* Course & Platform Fees */}
            <div className="max-w-3xl bg-white rounded-[2.5rem] p-8 md:p-10 border border-slate-100 shadow-xl shadow-indigo-50/50">
              <h3 className="text-2xl font-bold text-slate-900 mb-8 flex items-center space-x-3">
                <DollarSign className="w-6 h-6 text-indigo-600" />
                <span>Course & Platform Fees</span>
              </h3>

              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Amount</label>
                    <div className="relative group">
                      <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                      <input
                        type="number"
                        value={courseFee.amount}
                        onChange={(e) => setCourseFee({ ...courseFee, amount: Number(e.target.value) })}
                        className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all text-slate-900 font-bold pl-12"
                        placeholder="Enter amount (or leave 0 for upon inquiry)"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Currency</label>
                    <input
                      type="text"
                      value={courseFee.currency}
                      onChange={(e) => setCourseFee({ ...courseFee, currency: e.target.value })}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all text-slate-900 font-bold"
                      placeholder="USD"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Popup Message</label>
                  <textarea
                    value={courseFee.message}
                    onChange={(e) => setCourseFee({ ...courseFee, message: e.target.value })}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl py-4 px-6 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all text-slate-900 font-medium min-h-[100px] resize-none"
                    placeholder="Enter the message users will see after signup..."
                  />
                  <p className="text-xs text-slate-400 font-medium ml-1">
                    Tip: This message appears in the "Welcome to YARA" popup immediately after a new user registers.
                  </p>
                </div>

                <div className="pt-4">
                  <button
                    onClick={saveSettings}
                    disabled={isSavingSettings}
                    className="w-full bg-indigo-600 text-white font-bold py-4 rounded-2xl shadow-xl shadow-indigo-200 hover:bg-indigo-700 transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
                  >
                    {isSavingSettings ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                    <span>Save All System Settings</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'members' && (
          <div className="p-6 md:p-8">
            <MemberDirectoryAdminTab />
          </div>
        )}

        {activeTab === 'mentorship' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 text-slate-500 text-xs font-black uppercase tracking-widest">
                  <th className="px-6 py-4">Student</th>
                  <th className="px-6 py-4">Mentor</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Message</th>
                  <th className="px-6 py-4">Date</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {loading ? (
                  <tr><td colSpan={6} className="p-12 text-center"><Loader2 className="animate-spin mx-auto" /></td></tr>
                ) : mentorshipRequests.length === 0 ? (
                  <tr><td colSpan={6} className="p-12 text-center text-slate-400">No mentorship requests yet.</td></tr>
                ) : (
                  mentorshipRequests.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-5 font-bold text-slate-900">{r.requester_name}</td>
                      <td className="px-6 py-5 font-bold text-indigo-600">{r.mentor_name}</td>
                      <td className="px-6 py-5">
                        <span className={cn(
                          "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest",
                          r.status === 'completed' ? "bg-emerald-100 text-emerald-700" :
                          r.status === 'accepted' ? "bg-indigo-50 text-indigo-600" :
                            r.status === 'pending' ? "bg-amber-50 text-amber-600" : "bg-slate-50 text-slate-600"
                        )}>
                          {r.status}
                        </span>
                      </td>
                      <td className="px-6 py-5 text-sm text-slate-600 max-w-md">{r.message}</td>
                      <td className="px-6 py-5 text-xs text-slate-400">{new Date(r.created_at).toLocaleDateString()}</td>
                      <td className="px-6 py-5 text-right space-x-2 whitespace-nowrap">
                        {r.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleAdminUpdateMentorshipStatus(r, 'accepted')}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold cursor-pointer"
                          >
                            Accept
                          </button>
                        )}
                        {r.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => handleAdminUpdateMentorshipStatus(r, 'completed')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold cursor-pointer"
                          >
                            Mark Mentored
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'reviews' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 text-slate-500 text-xs font-black uppercase tracking-widest">
                  <th className="px-8 py-4">Mentor</th>
                  <th className="px-8 py-4">Student / Reviewer</th>
                  <th className="px-8 py-4">Rating</th>
                  <th className="px-8 py-4">Comment</th>
                  <th className="px-8 py-4">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {loading ? (
                  <tr><td colSpan={5} className="p-12 text-center"><Loader2 className="animate-spin mx-auto" /></td></tr>
                ) : mentorReviews.length === 0 ? (
                  <tr><td colSpan={5} className="p-12 text-center text-slate-400">No mentor reviews yet.</td></tr>
                ) : (
                  mentorReviews.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-8 py-6 font-bold text-indigo-600">{r.mentor_name}</td>
                      <td className="px-8 py-6 font-bold text-slate-900">{r.student_name}</td>
                      <td className="px-8 py-6">
                        <div className="flex items-center text-amber-400">
                          {[...Array(5)].map((_, i) => (
                            <Star key={i} className={cn("w-3.5 h-3.5 fill-current", i >= r.rating && "text-slate-200")} />
                          ))}
                          <span className="ml-1.5 text-xs font-bold text-slate-700">{r.rating}.0</span>
                        </div>
                      </td>
                      <td className="px-8 py-6 text-sm text-slate-700 max-w-md whitespace-pre-wrap leading-relaxed">
                        {r.comment || <span className="text-slate-400 italic">(Rating only)</span>}
                      </td>
                      <td className="px-8 py-6 text-xs text-slate-400 whitespace-nowrap">{new Date(r.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
        {activeTab === 'live' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 text-slate-500 text-xs font-black uppercase tracking-widest">
                  <th className="px-8 py-4">Mentor</th>
                  <th className="px-8 py-4">Title</th>
                  <th className="px-8 py-4">Category</th>
                  <th className="px-8 py-4">Date</th>
                  <th className="px-8 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {loading ? (
                  <tr><td colSpan={5} className="p-12 text-center"><Loader2 className="animate-spin mx-auto" /></td></tr>
                ) : pendingLiveSessions.length === 0 ? (
                  <tr><td colSpan={5} className="p-12 text-center text-slate-400">No pending live sessions.</td></tr>
                ) : (
                  pendingLiveSessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-8 py-6 font-bold text-indigo-600">{s.mentor?.display_name || 'Unknown'}</td>
                      <td className="px-8 py-6">
                        <div className="flex flex-col">
                          <span className="font-bold text-slate-900">{s.title}</span>
                          {s.is_external && (
                            <span className="text-[10px] font-black text-amber-600 uppercase tracking-widest mt-1 flex items-center">
                              <ExternalLink className="w-3 h-3 mr-1" />
                              External Platform
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-8 py-6">
                        <span className="px-3 py-1 bg-slate-100 rounded-full text-[10px] font-black uppercase tracking-widest text-slate-600">
                          {s.category}
                        </span>
                      </td>
                      <td className="px-8 py-6 text-xs text-slate-400">{new Date(s.created_at).toLocaleString()}</td>
                      <td className="px-8 py-6 text-right">
                        <div className="flex items-center justify-end space-x-2">
                          <button
                            onClick={() => approveLiveSession(s.id)}
                            disabled={updatingId === s.id}
                            className="bg-emerald-600 text-white px-4 py-2 rounded-xl font-bold text-xs hover:bg-emerald-700 transition-all flex items-center space-x-1"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Approve</span>
                          </button>
                          <button
                            onClick={() => rejectLiveSession(s.id)}
                            disabled={updatingId === s.id}
                            className="bg-red-50 text-red-600 px-4 py-2 rounded-xl font-bold text-xs hover:bg-red-100 transition-all flex items-center space-x-1"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
        {activeTab === 'mentor_req' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 text-slate-500 text-xs font-black uppercase tracking-widest">
                  <th className="px-8 py-4">Session</th>
                  <th className="px-8 py-4">Mentor</th>
                  <th className="px-8 py-4">Students</th>
                  <th className="px-8 py-4">Required Skills</th>
                  <th className="px-8 py-4">Status</th>
                  <th className="px-8 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {loading ? (
                  <tr><td colSpan={6} className="p-12 text-center"><Loader2 className="animate-spin mx-auto" /></td></tr>
                ) : autoMentorRequests.length === 0 ? (
                  <tr><td colSpan={6} className="p-12 text-center text-slate-400">No automatic mentor requests.</td></tr>
                ) : (
                  autoMentorRequests.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-8 py-6 font-bold text-slate-900">{r.session?.title}</td>
                      <td className="px-8 py-6 text-indigo-600 font-bold">{r.session?.mentor?.display_name}</td>
                      <td className="px-8 py-6 font-black text-indigo-600">{r.student_count}</td>
                      <td className="px-8 py-6">
                        <div className="flex flex-wrap gap-1">
                          {r.session?.required_skills?.map((skill: string, idx: number) => (
                            <span key={idx} className="px-2 py-0.5 bg-slate-100 rounded-md text-[10px] font-bold text-slate-600">
                              {skill}
                            </span>
                          )) || <span className="text-slate-400 italic text-xs">None specified</span>}
                        </div>
                      </td>
                      <td className="px-8 py-6">
                        <span className={cn(
                          "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest",
                          r.status === 'pending' ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"
                        )}>
                          {r.status}
                        </span>
                      </td>
                      <td className="px-8 py-6 text-right">
                        {r.status === 'pending' && (
                          <button
                            onClick={() => resolveMentorRequest(r.id)}
                            disabled={updatingId === r.id}
                            className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold text-xs hover:bg-indigo-700 transition-all"
                          >
                            Mark Resolved
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
        {activeTab === 'site_content' && (
          <div className="p-6 md:p-8">
            <SiteContentAdminTab />
          </div>
        )}
        {activeTab === 'certificates_studio' && (
          <div className="p-6 md:p-8">
            <YaraCertificateStudioHub />
          </div>
        )}
        {activeTab === 'learning_academy' && (
          <div className="p-6 md:p-8">
            <LearningAcademyAdminCenter adminUserId={authUser?.id || 'admin'} />
          </div>
        )}
        {activeTab === 'lms_evaluations' && (
          <div className="p-6 md:p-8">
            <LearningAcademyAdminCenter adminUserId={authUser?.id || 'admin'} />
          </div>
        )}
        {activeTab === 'curriculum' && (
          <div className="p-6 md:p-8">
            <LearningAcademyAdminCenter adminUserId={authUser?.id || 'admin'} />
          </div>
        )}
        {activeTab === 'virtual_comp' && (
          <div className="p-8">
            <VirtualCompetitionAdminTab />
          </div>
        )}
        {activeTab === 'brainstorming' && (
          <div className="p-8">
            <BrainstormingAdminTab />
          </div>
        )}
        {activeTab === 'finance' && (
          <div className="p-8">
            <FinanceAdminTab />
          </div>
        )}
        {activeTab === 'resources_media' && (
          <div className="p-6 md:p-8">
            <EducationalResourcesAdminTab />
          </div>
        )}
      </section>
    </div>
  );
}

interface UserRowProps {
  key?: string;
  user: UserProfile;
  onUpdate: (id: string, email: string, name: string, newId: string) => Promise<void>;
  onToggleHalt: (id: string, currentHalt: boolean) => Promise<void>;
  onUpdateSubscription: (id: string, newExpiry: string) => Promise<void>;
  onUpdateRole: (id: string, role: string) => Promise<void>;
  onRevoke: (id: string, name: string) => Promise<void>;
  isUpdating: boolean;
}

function UserRow({ user, onUpdate, onToggleHalt, onUpdateSubscription, onUpdateRole, onRevoke, isUpdating }: UserRowProps) {
  const [newId, setNewId] = useState(user.member_id || '');
  const [copied, setCopied] = useState(false);
  const [expiryDate, setExpiryDate] = useState(user.subscription_expires_at ? new Date(user.subscription_expires_at).toISOString().split('T')[0] : '');

  // Synchronize internal newId state whenever user prop updates
  useEffect(() => {
    setNewId(user.member_id || '');
  }, [user.member_id]);

  const generateAutoId = () => {
    const year = new Date().getFullYear();
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const generated = `YARA-${year}-${randomDigits}`;
    setNewId(generated);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <tr className="hover:bg-slate-50/50 transition-colors group">
      <td className="px-8 py-6">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold text-lg overflow-hidden border-2 border-white shadow-sm">
            {user.avatar_url ? (
              <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
            ) : (
              user.display_name?.[0] || 'U'
            )}
          </div>
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="font-bold text-slate-900">{user.display_name}</p>
              {(() => {
                const resolvedGender = (user as any).gender || (user as any).social_links?.gender || (user as any).accessibility_preferences?.gender || 'boy';
                return (
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider inline-flex items-center gap-0.5 border ${resolvedGender === 'girl'
                    ? 'bg-pink-50 text-pink-700 border-pink-200'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}>
                    <span>{resolvedGender === 'girl' ? '👧 Girl' : '👦 Boy'}</span>
                  </span>
                );
              })()}
            </div>
            <p className="text-sm text-slate-500 flex items-center">
              <Mail className="w-3 h-3 mr-1" />
              {user.email}
            </p>
          </div>
        </div>
      </td>
      <td className="px-8 py-6">
        <select
          value={user.role}
          onChange={(e) => onUpdateRole(user.id, e.target.value)}
          disabled={isUpdating}
          className="bg-white border-2 border-slate-200 rounded-xl py-1.5 px-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-600 transition-all cursor-pointer"
        >
          <option value="innovator">Innovator</option>
          <option value="mentor">🎓 Mentor</option>
          <option value="teacher">🏫 Teacher</option>
          <option value="admin">🛡️ Admin</option>
        </select>
        {user.role === 'mentor' ? (
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Are you sure you want to remove ${user.display_name} as a mentor? Their role will be reverted to innovator.`)) {
                onUpdateRole(user.id, 'innovator');
              }
            }}
            disabled={isUpdating}
            className="mt-1.5 px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-[10px] font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
            title="Revoke mentor role and revert to innovator"
          >
            <UserX className="w-3 h-3 text-red-500" />
            <span>Remove Mentor</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Restore Mentor Status:\n\nSet ${user.display_name} as an active YARA Mentor? They will immediately be listed in the Mentorship directory and able to accept student mentorship requests.`)) {
                onUpdateRole(user.id, 'mentor');
              }
            }}
            disabled={isUpdating}
            className="mt-1.5 px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-[10px] font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
            title="Re-activate user as verified Mentor"
          >
            <Award className="w-3 h-3 text-purple-600" />
            <span>Put back as Mentor</span>
          </button>
        )}
      </td>
      <td className="px-8 py-6">
        {user.role === 'mentor' ? (
          <div className="space-y-1">
            <div className="flex items-center text-xs font-bold text-amber-500">
              <Star className="w-3 h-3 mr-1 fill-current" />
              <span>{user.rating || '0.0'}</span>
            </div>
            <div className="flex items-center text-[10px] font-bold text-slate-500">
              <Users className="w-3 h-3 mr-1" />
              <span>{user.mentored_count || 0} Mentees</span>
            </div>
            <div className="flex items-center text-[10px] font-bold text-emerald-600">
              <span className="mr-1">$</span>
              <span>{user.total_commission || '0.00'}</span>
            </div>
          </div>
        ) : (
          <span className="text-xs text-slate-400 italic">N/A</span>
        )}
      </td>
      <td className="px-8 py-6">
        <div className="flex items-center space-x-2">
          <input
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="bg-white border-2 border-slate-200 rounded-xl py-1.5 px-3 text-xs font-bold text-slate-700 focus:outline-none focus:border-indigo-600 transition-all"
          />
          <button
            onClick={() => onUpdateSubscription(user.id, new Date(expiryDate).toISOString())}
            disabled={isUpdating || expiryDate === (user.subscription_expires_at ? new Date(user.subscription_expires_at).toISOString().split('T')[0] : '')}
            className={cn(
              "p-1.5 rounded-lg transition-all",
              expiryDate === (user.subscription_expires_at ? new Date(user.subscription_expires_at).toISOString().split('T')[0] : '')
                ? "text-slate-300"
                : "text-indigo-600 hover:bg-indigo-50"
            )}
          >
            <Save className="w-4 h-4" />
          </button>
        </div>
      </td>
      <td className="px-8 py-6">
        <div className="space-y-1.5">
          {/* Active Member ID Status Badge */}
          <div className="flex items-center space-x-2">
            {user.member_id ? (
              <div className="flex items-center space-x-1.5 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-lg">
                <span className="font-mono text-[11px] font-black text-indigo-700">{user.member_id}</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(user.member_id!)}
                  className="text-indigo-400 hover:text-indigo-700 transition-colors"
                  title="Copy ID"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
            ) : (
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md">
                No ID Assigned
              </span>
            )}
          </div>

          {/* Edit / Assign ID input bar */}
          <div className="flex items-center space-x-1.5">
            <div className="relative group/input max-w-[150px]">
              <input
                type="text"
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                className="w-full bg-white border-2 border-slate-200 rounded-xl py-1.5 px-3 focus:outline-none focus:border-indigo-600 transition-all font-mono text-xs font-bold text-slate-900"
                placeholder="e.g. YARA-2026-..."
              />
            </div>
            <button
              type="button"
              onClick={generateAutoId}
              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-all"
              title="Generate Random ID"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onUpdate(user.id, user.email, user.display_name, newId)}
              disabled={isUpdating || newId === user.member_id || !newId.trim()}
              className={cn(
                "p-1.5 rounded-xl transition-all",
                newId === user.member_id || !newId.trim()
                  ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                  : "bg-indigo-600 text-white shadow-md shadow-indigo-100 hover:bg-indigo-700"
              )}
              title="Save Member ID"
            >
              <Save className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </td>
      <td className="px-8 py-6">
        <div className="flex items-center space-x-2">
          <button
            onClick={() => onToggleHalt(user.id, user.is_halted)}
            disabled={isUpdating}
            className={cn(
              "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all border shadow-sm",
              user.is_halted
                ? "bg-red-600 text-white border-red-700 hover:bg-red-700"
                : "bg-emerald-50 text-emerald-600 border-emerald-100 hover:bg-emerald-100"
            )}
          >
            {user.is_halted ? 'HALTED' : 'ACTIVE'}
          </button>
          {user.member_id && (
            <button
              onClick={() => onRevoke(user.id, user.display_name)}
              disabled={isUpdating}
              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
              title="Revoke Access"
            >
              <ShieldOff className="w-4 h-4" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

