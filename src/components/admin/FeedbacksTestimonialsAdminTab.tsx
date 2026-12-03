import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../lib/supabase';
import { confirmAction } from '../../lib/confirmAction';
import {
  MessageSquare, Star, Trash2, Heart, RefreshCw, Users, Mail, Tag, Clock
} from 'lucide-react';

interface Testimonial {
  id: string;
  author_name: string;
  author_role: string;
  rating: number;
  category: string;
  content: string;
  is_featured: boolean;
  is_approved: boolean;
  created_at: string;
}

interface UserFeedback {
  id: string;
  user_id?: string | null;
  user_name?: string;
  user_email?: string;
  category?: string;
  rating?: number;
  message?: string;
  content?: string;
  created_at: string;
  _localOnly?: boolean;
}

interface MentorReviewAdmin {
  id: string;
  mentor_id?: string | null;
  mentor_name: string;
  student_name: string;
  rating: number;
  comment: string;
  category?: string;
  created_at: string;
  _localOnly?: boolean;
}

export default function FeedbacksTestimonialsAdminTab() {
  const [activeSubTab, setActiveSubTab] = useState<'feedback' | 'mentor_reviews' | 'testimonials'>('feedback');
  const [loading, setLoading] = useState(true);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [feedbacks, setFeedbacks] = useState<UserFeedback[]>([]);
  const [mentorReviews, setMentorReviews] = useState<MentorReviewAdmin[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [testRes, fbRes, revRes, profRes] = await Promise.all([
        supabase
          .from('testimonials')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('feedback')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('mentor_reviews')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('profiles')
          .select('id, display_name, email')
      ]);

      const profileMap: Record<string, { display_name?: string; email?: string }> = {};
      (profRes.data || []).forEach((p: any) => {
        if (p?.id) profileMap[p.id] = p;
      });

      // 1. Testimonials (no fake hardcoded defaults)
      setTestimonials((testRes.data || []) as Testimonial[]);

      // 2. Platform Feedback (merge DB + localStorage fallback, normalize message/content)
      const dbFeedbacks: UserFeedback[] = (fbRes.data || []).map((f: any) => ({
        ...f,
        message: f.message || f.content || '',
        content: f.content || f.message || '',
        user_name: f.user_name || (f.user_id && profileMap[f.user_id]?.display_name) || 'Anonymous User',
        user_email: f.user_email || (f.user_id && profileMap[f.user_id]?.email) || ''
      }));

      let localFeedbacks: UserFeedback[] = [];
      try {
        const raw = localStorage.getItem('yara_platform_feedback');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            localFeedbacks = parsed.map((lf: any, idx: number) => ({
              ...lf,
              id: String(lf.id || `local-fb-${idx}-${lf.created_at || Date.now()}`),
              message: lf.message || lf.content || '',
              content: lf.content || lf.message || '',
              _localOnly: true
            }));
          }
        }
      } catch {}

      const dbFbKeys = new Set(
        dbFeedbacks.map(f => `${(f.user_name || '').toLowerCase()}|${(f.message || '').trim().toLowerCase()}`)
      );
      const dbFbIds = new Set(dbFeedbacks.map(f => String(f.id)));
      const mergedFeedbacks = [
        ...dbFeedbacks,
        ...localFeedbacks.filter(lf => {
          const key = `${(lf.user_name || '').toLowerCase()}|${(lf.message || '').trim().toLowerCase()}`;
          return !dbFbIds.has(String(lf.id)) && !dbFbKeys.has(key);
        })
      ].sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      setFeedbacks(mergedFeedbacks);

      // 3. Mentor Reviews (merge DB + local fallback, resolve names via profileMap)
      const dbReviews: MentorReviewAdmin[] = (revRes.data || []).map((r: any) => ({
        id: String(r.id),
        mentor_id: r.mentor_id,
        mentor_name:
          r.mentor_name ||
          (r.mentor_id && profileMap[r.mentor_id]?.display_name) ||
          'YARA Mentor',
        student_name:
          r.learner_name ||
          r.student_name ||
          (r.student_id && profileMap[r.student_id]?.display_name) ||
          (r.learner_id && profileMap[r.learner_id]?.display_name) ||
          'YARA Learner',
        rating: Number(r.rating) || 5,
        comment: r.comment || r.review_text || '',
        category: r.category || 'Mentorship',
        created_at: r.created_at || new Date().toISOString()
      }));

      let localReviews: MentorReviewAdmin[] = [];
      try {
        const raw = localStorage.getItem('yara_local_mentor_reviews');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            localReviews = parsed.map((lr: any, idx: number) => ({
              id: String(lr.id || `local-rev-${idx}`),
              mentor_id: lr.mentor_id,
              mentor_name: lr.mentor_name || (lr.mentor_id && profileMap[lr.mentor_id]?.display_name) || 'YARA Mentor',
              student_name: lr.learner_name || lr.student_name || 'YARA Learner',
              rating: Number(lr.rating) || 5,
              comment: lr.comment || lr.review_text || '',
              category: lr.category || 'Mentorship',
              created_at: lr.created_at || new Date().toISOString(),
              _localOnly: true
            }));
          }
        }
      } catch {}

      const dbRevIds = new Set(dbReviews.map(r => r.id));
      const mergedReviews = [
        ...dbReviews,
        ...localReviews.filter(lr => !dbRevIds.has(lr.id))
      ].sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      setMentorReviews(mergedReviews);
    } catch (e) {
      console.warn('Error loading admin feedbacks:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();

    let channel: any = null;
    try {
      const topic = `admin_feedbacks_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      channel = supabase
        .channel(topic)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'testimonials' }, () => {
          loadData();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'feedback' }, () => {
          loadData();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'mentor_reviews' }, () => {
          loadData();
        })
        .subscribe();
    } catch {}

    const handleSync = () => loadData();
    window.addEventListener('yara_feedback_submitted', handleSync);
    window.addEventListener('yara_mentor_review_updated', handleSync);

    return () => {
      window.removeEventListener('yara_feedback_submitted', handleSync);
      window.removeEventListener('yara_mentor_review_updated', handleSync);
      if (channel) {
        try { supabase.removeChannel(channel); } catch {}
      }
    };
  }, [loadData]);

  const toggleApproveTestimonial = (id: string, currentApproved: boolean) => {
    setTestimonials(prev => prev.map(t => t.id === id ? { ...t, is_approved: !currentApproved } : t));
    void (async () => {
      try {
        const { error } = await supabase
          .from('testimonials')
          .update({ is_approved: !currentApproved })
          .eq('id', id);
        if (error) throw error;
      } catch (e) {
        console.error('Error toggling approval:', e);
        setTestimonials(prev => prev.map(t => t.id === id ? { ...t, is_approved: currentApproved } : t));
      }
    })();
  };

  const toggleFeatureTestimonial = (id: string, currentFeatured: boolean) => {
    setTestimonials(prev => prev.map(t => t.id === id ? { ...t, is_featured: !currentFeatured } : t));
    void (async () => {
      try {
        const { error } = await supabase
          .from('testimonials')
          .update({ is_featured: !currentFeatured })
          .eq('id', id);
        if (error) throw error;
      } catch (e) {
        console.error('Error toggling featured:', e);
        setTestimonials(prev => prev.map(t => t.id === id ? { ...t, is_featured: currentFeatured } : t));
      }
    })();
  };

  const handleDeleteTestimonial = async (id: string) => {
    if (!(await confirmAction('Are you sure you want to delete this testimonial?', { confirmLabel: 'Delete' }))) return;

    const removed = testimonials.find(t => t.id === id);
    setTestimonials(prev => prev.filter(t => t.id !== id));
    try {
      const { error } = await supabase.from('testimonials').delete().eq('id', id);
      if (error) throw error;
    } catch (e) {
      console.error('Error deleting testimonial:', e);
      if (removed) {
        setTestimonials(prev => (prev.some(t => t.id === id) ? prev : [removed, ...prev]));
      }
    }
  };

  const handleDeleteFeedback = async (fb: UserFeedback) => {
    if (!(await confirmAction('Delete this platform feedback entry permanently?', { confirmLabel: 'Delete' }))) return;
    setFeedbacks(prev => prev.filter(item => item.id !== fb.id));
    if (!fb._localOnly) {
      try {
        await supabase.from('feedback').delete().eq('id', fb.id);
      } catch (e) {
        console.error('Error deleting feedback:', e);
      }
    }
    try {
      const raw = localStorage.getItem('yara_platform_feedback');
      if (raw) {
        const list = JSON.parse(raw).filter((item: any) => String(item.id) !== String(fb.id));
        localStorage.setItem('yara_platform_feedback', JSON.stringify(list));
      }
    } catch {}
  };

  const handleDeleteMentorReview = async (rev: MentorReviewAdmin) => {
    if (!(await confirmAction('Delete this mentor review permanently?', { confirmLabel: 'Delete' }))) return;
    setMentorReviews(prev => prev.filter(item => item.id !== rev.id));
    if (!rev._localOnly) {
      try {
        await supabase.from('mentor_reviews').delete().eq('id', rev.id);
      } catch (e) {
        console.error('Error deleting mentor review:', e);
      }
    }
    try {
      const raw = localStorage.getItem('yara_local_mentor_reviews');
      if (raw) {
        const list = JSON.parse(raw).filter((item: any) => String(item.id) !== String(rev.id));
        localStorage.setItem('yara_local_mentor_reviews', JSON.stringify(list));
      }
    } catch {}
    window.dispatchEvent(new Event('yara_mentor_review_updated'));
  };

  return (
    <div className="space-y-6 p-6">
      <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 p-8 rounded-3xl text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xl">
        <div className="space-y-2">
          <div className="inline-flex items-center space-x-2 bg-indigo-500/30 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider text-indigo-200">
            <MessageSquare className="w-4 h-4" />
            <span>Community Feedback &amp; Reviews</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-black">Platform Feedback, Mentor Reviews &amp; Testimonials</h2>
          <p className="text-slate-300 text-xs md:text-sm max-w-xl">
            Monitor all incoming platform feedback, learner reviews for mentors, and approve community testimonials in real time.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer shrink-0 border border-white/15"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Live Feed</span>
        </button>
      </div>

      {/* Sub tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('feedback')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${activeSubTab === 'feedback' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'}`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Platform Feedback ({feedbacks.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('mentor_reviews')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${activeSubTab === 'mentor_reviews' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'}`}
        >
          <Users className="w-4 h-4" />
          <span>Mentor Reviews ({mentorReviews.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('testimonials')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 cursor-pointer ${activeSubTab === 'testimonials' ? 'bg-pink-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'}`}
        >
          <Heart className="w-4 h-4" />
          <span>User Testimonials ({testimonials.length})</span>
        </button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-400">Loading user feedbacks and reviews...</div>
      ) : activeSubTab === 'feedback' ? (
        <div className="space-y-4">
          {feedbacks.length === 0 ? (
            <div className="bg-white p-12 rounded-3xl text-center text-slate-400 border border-slate-200">
              No platform feedback submissions logged yet.
            </div>
          ) : (
            feedbacks.map((fb) => {
              const bodyText = fb.message || fb.content || '(No message body)';
              return (
                <div key={fb.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-indigo-700 font-black text-sm">{fb.user_name || 'Anonymous User'}</span>
                      {fb.category && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold uppercase">
                          <Tag className="w-3 h-3" />
                          {fb.category}
                        </span>
                      )}
                      {fb.user_email && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Mail className="w-3 h-3" />
                          {fb.user_email}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      {fb.rating ? (
                        <div className="flex items-center text-amber-400">
                          {Array.from({ length: Number(fb.rating) || 5 }).map((_, i) => (
                            <Star key={i} className="w-3.5 h-3.5 fill-current" />
                          ))}
                        </div>
                      ) : null}
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-medium">
                        <Clock className="w-3 h-3" />
                        {fb.created_at ? new Date(fb.created_at).toLocaleString() : 'Recent'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteFeedback(fb)}
                        className="p-1.5 text-red-500 hover:text-red-700 rounded-lg hover:bg-red-50 transition cursor-pointer"
                        title="Delete feedback"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-slate-800 text-sm font-medium leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-100 whitespace-pre-wrap">
                    {bodyText}
                  </p>
                </div>
              );
            })
          )}
        </div>
      ) : activeSubTab === 'mentor_reviews' ? (
        <div className="space-y-4">
          {mentorReviews.length === 0 ? (
            <div className="bg-white p-12 rounded-3xl text-center text-slate-400 border border-slate-200">
              No mentor reviews or comments submitted yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {mentorReviews.map((rev) => (
                <div key={rev.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Mentor Reviewed</p>
                      <h4 className="text-base font-black text-indigo-700">{rev.mentor_name}</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Reviewed by <strong className="text-slate-800">{rev.student_name}</strong> •{' '}
                        {rev.created_at ? new Date(rev.created_at).toLocaleDateString() : 'Recent'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center text-amber-400">
                        {Array.from({ length: rev.rating }).map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-current" />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteMentorReview(rev)}
                        className="p-1.5 text-red-500 hover:text-red-700 rounded-lg hover:bg-red-50 transition cursor-pointer"
                        title="Delete review"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-slate-700 text-xs font-medium leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-100 whitespace-pre-wrap">
                    {rev.comment || '(Star rating submitted without written comment)'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {testimonials.length === 0 ? (
            <div className="md:col-span-2 bg-white p-12 rounded-3xl text-center text-slate-400 border border-slate-200">
              No community testimonials submitted yet.
            </div>
          ) : (
            testimonials.map((item) => (
              <div
                key={item.id}
                className={`p-6 rounded-3xl bg-white border-2 transition-all space-y-4 shadow-sm ${item.is_featured ? 'border-indigo-400 bg-indigo-50/20' : 'border-slate-200'}`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900 text-base">{item.author_name}</h4>
                    <p className="text-slate-500 text-xs">{item.author_role}</p>
                  </div>
                  <div className="flex items-center text-amber-400">
                    {Array.from({ length: item.rating || 5 }).map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-current" />
                    ))}
                  </div>
                </div>

                <p className="text-slate-700 text-xs italic bg-slate-50 p-4 rounded-2xl border border-slate-100 leading-relaxed font-medium">
                  "{item.content}"
                </p>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => toggleApproveTestimonial(item.id, item.is_approved)}
                      className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase transition-all cursor-pointer ${item.is_approved ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-slate-100 text-slate-500'}`}
                    >
                      {item.is_approved ? 'Approved ✓' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFeatureTestimonial(item.id, item.is_featured)}
                      className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase transition-all cursor-pointer ${item.is_featured ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-500'}`}
                    >
                      {item.is_featured ? 'Featured on Home ⭐' : 'Feature'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteTestimonial(item.id)}
                    className="p-1.5 text-red-500 hover:text-red-700 rounded-lg hover:bg-red-50 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
