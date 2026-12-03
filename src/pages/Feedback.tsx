import React, { useState, useEffect } from 'react';
import { useAuth } from '../components/AuthContext';
import { supabase } from '../lib/supabase';
import { 
  MessageSquare, Send, Star, Loader2, CheckCircle2, User, Clock, 
  Users, Heart, Award, Sparkles, ShieldCheck, ThumbsUp, Building2,
  Mail, Phone
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

export default function Feedback() {
  const { user, profile } = useAuth();
  const [activeType, setActiveType] = useState<'feedback' | 'mentor_review' | 'testimonial'>('feedback');
  
  // Feedback / Testimonial / Mentor Review State
  const [content, setContent] = useState('');
  const [rating, setRating] = useState(5);
  const [category, setCategory] = useState('General Platform');
  const [selectedMentorId, setSelectedMentorId] = useState('');
  const [mentorCustomName, setMentorCustomName] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  
  // Guest submission fields (for non-authenticated visitors)
  const [guestName, setGuestName] = useState('');
  const [guestContact, setGuestContact] = useState('');
  const [guestRole, setGuestRole] = useState('Learner');

  // Loaded Data
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [mentorReviewsList, setMentorReviewsList] = useState<any[]>([]);
  const [testimonials, setTestimonials] = useState<any[]>([]);
  const [mentorsList, setMentorsList] = useState<any[]>([]);
  const [fetching, setFetching] = useState(true);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      setFetching(true);
      try {
        // 1. Fetch Platform Feedback (merge Supabase + local fallback)
        const { data: fbData } = await supabase
          .from('feedback')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(50);

        let localFbs: any[] = [];
        try {
          const raw = localStorage.getItem('yara_platform_feedback');
          if (raw) localFbs = JSON.parse(raw);
        } catch {}

        const dbFbList = fbData || [];
        const dbFbIds = new Set(dbFbList.map((f: any) => String(f.id)));
        const mergedFbs = [
          ...dbFbList,
          ...localFbs.filter((lf: any) => !dbFbIds.has(String(lf.id)))
        ].sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
        setFeedbacks(mergedFbs);

        // 2. Fetch Approved Testimonials
        const { data: testData } = await supabase
          .from('testimonials')
          .select('*')
          .eq('is_approved', true)
          .order('created_at', { ascending: false })
          .limit(50);

        if (testData && testData.length > 0) {
          setTestimonials(testData);
        } else {
          setTestimonials([]);
        }

        // 3. Fetch Mentors List for Mentor Reviews
        const { data: mentorData } = await supabase
          .from('profiles')
          .select('id, display_name, role, chapter_position, avatar_url')
          .or('role.eq.mentor,role.eq.teacher,role.eq.admin')
          .limit(50);

        const mentorMap: Record<string, string> = {};
        if (mentorData && mentorData.length > 0) {
          setMentorsList(mentorData);
          setSelectedMentorId(prev => prev || mentorData[0].id);
          mentorData.forEach((m: any) => {
            if (m.id) mentorMap[m.id] = m.display_name || 'YARA Mentor';
          });
        }

        // 4. Fetch Mentor Reviews (merge Supabase + local fallback)
        const { data: revData } = await supabase
          .from('mentor_reviews')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(50);

        let localRevs: any[] = [];
        try {
          const raw = localStorage.getItem('yara_local_mentor_reviews');
          if (raw) localRevs = JSON.parse(raw);
        } catch {}

        const dbRevs = revData || [];
        const dbRevIds = new Set(dbRevs.map((r: any) => String(r.id)));
        const mergedRevs = [
          ...dbRevs,
          ...localRevs.filter((lr: any) => !dbRevIds.has(String(lr.id)))
        ].map((r: any) => ({
          ...r,
          mentor_name: r.mentor_name || (r.mentor_id ? mentorMap[r.mentor_id] : null) || 'YARA Mentor',
          learner_name: r.learner_name || r.student_name || 'YARA Learner',
          comment: r.comment || r.review_text || ''
        })).sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

        setMentorReviewsList(mergedRevs);
      } catch (err) {
        console.error('Error fetching feedback/testimonials:', err);
      } finally {
        setFetching(false);
      }
    };

    fetchData();

    let channel: any = null;
    try {
      const topic = `feedback_center_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      channel = supabase
        .channel(topic)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'testimonials' }, () => {
          fetchData();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'feedback' }, () => {
          fetchData();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'mentor_reviews' }, () => {
          fetchData();
        })
        .subscribe();
    } catch {}

    const handleSync = () => fetchData();
    window.addEventListener('yara_feedback_submitted', handleSync);
    window.addEventListener('yara_mentor_review_updated', handleSync);

    return () => {
      window.removeEventListener('yara_feedback_submitted', handleSync);
      window.removeEventListener('yara_mentor_review_updated', handleSync);
      if (channel) {
        try { supabase.removeChannel(channel); } catch {}
      }
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSubmitError(null);

    const authorName = user 
      ? (profile?.display_name || user.email?.split('@')[0] || 'YARA Member') 
      : (guestName.trim() || 'Community Innovator');

    const authorEmail = user?.email || guestContact.trim() || '';
    
    const authorRole = user
      ? ((profile as any)?.chapter_position || (profile?.role === 'teacher' ? 'STEM Educator' : profile?.role === 'mentor' ? 'YARA Mentor' : 'Robotics Innovator'))
      : (guestRole || 'Community Guest');

    const cleanText = !user && guestContact.trim()
      ? `[Contact: ${guestContact.trim()}] ${content.trim()}`
      : content.trim();

    setLoading(true);
    try {
      if (activeType === 'feedback') {
        const localId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `fb-${Date.now()}`;
        const nowIso = new Date().toISOString();
        const fullPayload: any = {
          user_id: user?.id || null,
          user_name: authorName,
          user_email: authorEmail || null,
          category: category || 'General Platform',
          rating,
          message: cleanText,
          content: cleanText
        };

        let { data: insertedRow, error } = await supabase.from('feedback').insert(fullPayload).select().maybeSingle();
        if (error) {
          // Retry with core columns if extended columns (e.g. content) are not present in DB
          const corePayload: any = {
            user_id: user?.id || null,
            user_name: authorName,
            user_email: authorEmail || null,
            category: category || 'General Platform',
            rating,
            message: cleanText
          };
          const retryRes = await supabase.from('feedback').insert(corePayload).select().maybeSingle();
          insertedRow = retryRes.data;
          error = retryRes.error;
        }

        const recordForState = insertedRow || {
          id: localId,
          user_id: user?.id || null,
          user_name: authorName,
          user_email: authorEmail,
          category: category || 'General Platform',
          rating,
          message: cleanText,
          content: cleanText,
          created_at: nowIso
        };

        // Always persist local backup if DB insert had a warning/RLS error, or keep synced
        if (error) {
          console.warn('Feedback Supabase insert fallback:', error);
          try {
            const stored = JSON.parse(localStorage.getItem('yara_platform_feedback') || '[]');
            localStorage.setItem('yara_platform_feedback', JSON.stringify([recordForState, ...stored]));
          } catch {}
        }

        setFeedbacks(prev => [recordForState, ...prev]);
        window.dispatchEvent(new Event('yara_feedback_submitted'));

      } else if (activeType === 'mentor_review') {
        const targetMentor = mentorsList.find(m => m.id === selectedMentorId);
        const mentorName = targetMentor ? targetMentor.display_name : (mentorCustomName.trim() || 'Assigned Mentor');
        const nowIso = new Date().toISOString();
        const localRevId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `mrev-${Date.now()}`;

        const fullReviewPayload: any = {
          mentor_id: selectedMentorId || null,
          student_id: user?.id || null,
          mentor_name: mentorName,
          learner_id: user?.id || null,
          learner_name: authorName,
          rating,
          comment: content.trim(),
          review_text: content.trim(),
          category: category || 'General Mentorship',
          is_approved: true
        };

        let { data: insertedRev, error: revErr } = await supabase
          .from('mentor_reviews')
          .insert(fullReviewPayload)
          .select()
          .maybeSingle();

        if (revErr) {
          // Retry with core columns if extended columns are not yet migrated
          const coreRevPayload: any = {
            mentor_id: selectedMentorId || null,
            student_id: user?.id || null,
            rating,
            comment: content.trim()
          };
          const retryRev = await supabase
            .from('mentor_reviews')
            .insert(coreRevPayload)
            .select()
            .maybeSingle();
          insertedRev = retryRev.data;
          revErr = retryRev.error;
        }

        const reviewRecord = {
          ...(insertedRev || {}),
          id: insertedRev?.id || localRevId,
          mentor_id: selectedMentorId || null,
          student_id: user?.id || null,
          mentor_name: mentorName,
          learner_name: authorName,
          student_name: authorName,
          rating,
          comment: content.trim(),
          review_text: content.trim(),
          category: category || 'General Mentorship',
          created_at: insertedRev?.created_at || nowIso
        };

        if (revErr) {
          console.warn('mentor_reviews Supabase fallback:', revErr);
          try {
            const existing = JSON.parse(localStorage.getItem('yara_local_mentor_reviews') || '[]');
            localStorage.setItem('yara_local_mentor_reviews', JSON.stringify([reviewRecord, ...existing]));
          } catch {}
        }

        // Recompute target mentor's average rating in profiles table
        if (selectedMentorId) {
          try {
            const { data: mReviews } = await supabase
              .from('mentor_reviews')
              .select('rating')
              .eq('mentor_id', selectedMentorId);
            if (mReviews && mReviews.length > 0) {
              const avg = Number((mReviews.reduce((sum: number, r: any) => sum + Number(r.rating || 5), 0) / mReviews.length).toFixed(1));
              await supabase
                .from('profiles')
                .update({ rating: avg, updated_at: nowIso })
                .eq('id', selectedMentorId);
            }
          } catch {}
        }

        // Also log into feedback table with BOTH message and content so admins see it immediately
        const fbMessage = `[Mentor Review: ${mentorName}] ${content.trim()}`;
        const { error: fbErr } = await supabase.from('feedback').insert({
          user_id: user?.id || null,
          user_name: authorName,
          user_email: authorEmail || null,
          category: 'Mentor Review',
          rating,
          message: fbMessage,
          content: fbMessage
        });
        if (fbErr) {
          await supabase.from('feedback').insert({
            user_id: user?.id || null,
            user_name: authorName,
            user_email: authorEmail || null,
            category: 'Mentor Review',
            rating,
            message: fbMessage
          });
        }

        setMentorReviewsList(prev => [reviewRecord, ...prev]);
        setFeedbacks(prev => [{
          id: `fb-${Date.now()}`,
          user_name: authorName,
          category: 'Mentor Review',
          message: fbMessage,
          content: fbMessage,
          rating,
          created_at: nowIso
        }, ...prev]);

        window.dispatchEvent(new Event('yara_mentor_review_updated'));
        window.dispatchEvent(new Event('yara_feedback_submitted'));

      } else {
        // Testimonial (omit user_id if column does not exist on testimonials table)
        const testPayload: any = {
          author_name: authorName,
          author_role: authorRole,
          category: category || 'general',
          content: content.trim(),
          rating,
          is_approved: false,
          is_featured: false
        };
        const { error } = await supabase.from('testimonials').insert(testPayload);
        if (error) throw error;
        window.dispatchEvent(new Event('yara_feedback_submitted'));
      }

      setSubmitted(true);
      setContent('');
      setGuestContact('');
      setMentorCustomName('');
      setRating(5);
    } catch (error: any) {
      console.error('Error submitting form:', error);
      setSubmitError(error?.message || 'Unable to submit right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-16 px-4 sm:px-6 pt-6 text-slate-100">
      {/* Page Header */}
      <header className="space-y-3">
        <div className="inline-flex items-center space-x-2 bg-blue-500/10 border border-blue-500/30 text-blue-400 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider">
          <MessageSquare className="w-4 h-4 text-blue-400" />
          <span>Learner, Educator &amp; Community Voice</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight">
          Community Feedback &amp; Mentor Reviews
        </h1>
        <p className="text-slate-300 font-normal text-sm md:text-base max-w-2xl leading-relaxed">
          Your feedback shapes YARA’s robotics hardware kits, LMS courses, mentor sessions, and continental competitions. Everyone—students, teachers, patrons, and guests—is welcome to submit.
        </p>
      </header>

      {/* Switcher Pills */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        <button
          onClick={() => setActiveType('feedback')}
          className={cn(
            "px-4 py-2.5 rounded-2xl font-bold text-xs flex items-center space-x-2 transition-all cursor-pointer",
            activeType === 'feedback' 
              ? "bg-blue-600 text-white shadow-md shadow-blue-600/20" 
              : "bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800"
          )}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Platform Feedback</span>
        </button>

        <button
          onClick={() => setActiveType('mentor_review')}
          className={cn(
            "px-4 py-2.5 rounded-2xl font-bold text-xs flex items-center space-x-2 transition-all cursor-pointer",
            activeType === 'mentor_review' 
              ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20" 
              : "bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800"
          )}
        >
          <Users className="w-4 h-4" />
          <span>Review a Mentor / Educator</span>
        </button>

        <button
          onClick={() => setActiveType('testimonial')}
          className={cn(
            "px-4 py-2.5 rounded-2xl font-bold text-xs flex items-center space-x-2 transition-all cursor-pointer",
            activeType === 'testimonial' 
              ? "bg-pink-600 text-white shadow-md shadow-pink-600/20" 
              : "bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800"
          )}
        >
          <Heart className="w-4 h-4 text-pink-200" />
          <span>Share a Story / Testimonial</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Form Column */}
        <div className="lg:col-span-1">
          <AnimatePresence mode="wait">
            {submitted ? (
              <motion.div 
                key="success"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="bg-white p-8 rounded-[2.5rem] border border-slate-200/80 shadow-xl text-center sticky top-8"
              >
                <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600 mx-auto mb-4 border border-emerald-200">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-2xl font-bold text-slate-900 mb-2">Thank You!</h3>
                <p className="text-slate-500 text-xs font-medium leading-relaxed mb-6">
                  {activeType === 'testimonial' 
                    ? 'Your testimonial has been submitted. Our administrators will review and showcase it publicly.' 
                    : activeType === 'mentor_review'
                    ? 'Your mentor review has been logged in real-time. Thank you for helping our mentors improve!'
                    : 'Your feedback has been received and synchronized with the YARA engineering & executive secretariat.'}
                </p>
                <button 
                  onClick={() => setSubmitted(false)}
                  className="w-full bg-indigo-600 text-white font-bold py-3.5 rounded-2xl hover:bg-indigo-700 transition-all text-xs cursor-pointer shadow-md"
                >
                  Submit Another Entry
                </button>
              </motion.div>
            ) : (
              <motion.section 
                key="form"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                className="bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-800 shadow-xl sticky top-8 space-y-5 text-white"
              >
                <div className="space-y-1">
                  <h3 className="text-lg font-black text-white">
                    {activeType === 'feedback' 
                      ? 'Submit Platform Feedback' 
                      : activeType === 'mentor_review'
                      ? 'Review a Mentor'
                      : 'Share Your Story'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {activeType === 'feedback' 
                      ? 'Tell us what features you want or report an issue.' 
                      : activeType === 'mentor_review'
                      ? 'Rate your session with a YARA mentor or patron.'
                      : 'How has YARA impacted your school or learning?'}
                  </p>
                </div>

                {/* Logged in indicator or Guest form */}
                {user ? (
                  <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-2xl flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {profile?.display_name?.[0] || 'U'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        Posting as: {profile?.display_name || user.email}
                      </p>
                      <p className="text-[10px] text-blue-400 truncate">
                        {(profile as any)?.chapter_position || profile?.role || 'Member'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 p-3.5 bg-slate-950 border border-slate-800 rounded-2xl">
                    <p className="text-[11px] font-bold text-slate-300">Guest Submitter Details</p>
                    <div>
                      <input
                        type="text"
                        required
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Your Full Name *"
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-white placeholder:text-slate-500 focus:outline-blue-500"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={guestContact}
                        onChange={(e) => setGuestContact(e.target.value)}
                        placeholder="Email / Phone (Optional)"
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-white placeholder:text-slate-500 focus:outline-blue-500"
                      />
                      <select
                        value={guestRole}
                        onChange={(e) => setGuestRole(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-2 text-xs font-semibold text-white focus:outline-blue-500"
                      >
                        <option value="Learner">Learner</option>
                        <option value="STEM Teacher">STEM Teacher</option>
                        <option value="Parent">Parent</option>
                        <option value="School Head">School Head</option>
                        <option value="Sponsor/Partner">Sponsor/Partner</option>
                        <option value="Visitor">Visitor</option>
                      </select>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Rating Stars */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                      Rating ({rating} of 5 Stars)
                    </label>
                    <div className="flex space-x-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          className={cn(
                            "p-2 rounded-xl transition-all cursor-pointer border",
                            rating >= star ? "text-amber-400 bg-amber-500/10 border-amber-500/40" : "text-slate-600 bg-slate-950 border-slate-800 hover:text-slate-400"
                          )}
                        >
                          <Star className={cn("w-5 h-5", rating >= star && "fill-amber-400")} />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Mentor Selector if in mentor_review mode */}
                  {activeType === 'mentor_review' && (
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                        Select Mentor
                      </label>
                      {mentorsList.length > 0 ? (
                        <select
                          value={selectedMentorId}
                          onChange={(e) => setSelectedMentorId(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-bold text-white focus:outline-emerald-500"
                        >
                          {mentorsList.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.display_name} ({m.chapter_position || m.role})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          required
                          value={mentorCustomName}
                          onChange={(e) => setMentorCustomName(e.target.value)}
                          placeholder="Name of Mentor or Instructor *"
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-medium text-white placeholder:text-slate-500 focus:outline-emerald-500"
                        />
                      )}
                    </div>
                  )}

                  {/* Category */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-medium focus:outline-blue-500 text-white"
                    >
                      {activeType === 'mentor_review' ? (
                        <>
                          <option value="Hardware Capstone Review">Hardware Capstone Review</option>
                          <option value="Coding & Firmware Debugging">Coding &amp; Firmware Debugging</option>
                          <option value="Bootcamp Mentorship">Bootcamp Mentorship</option>
                          <option value="Career & Robotics Guidance">Career &amp; Robotics Guidance</option>
                        </>
                      ) : activeType === 'testimonial' ? (
                        <>
                          <option value="Student Journey">Student Journey &amp; Growth</option>
                          <option value="Robotics Competitions">Robotics Competitions</option>
                          <option value="Teacher & Patron Experience">Teacher &amp; Patron Experience</option>
                          <option value="Rural Chapter Impact">Rural Chapter Impact</option>
                        </>
                      ) : (
                        <>
                          <option value="General Platform">General Platform</option>
                          <option value="LMS & Courses">LMS &amp; Courses</option>
                          <option value="Simulator & IDE">Simulator &amp; IDE</option>
                          <option value="Events & Bootcamps">Events &amp; Bootcamps</option>
                          <option value="Hardware Kits">Hardware Kits &amp; Store</option>
                        </>
                      )}
                    </select>
                  </div>

                  {/* Message Input */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                      Your Message *
                    </label>
                    <textarea
                      required
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder={
                        activeType === 'mentor_review'
                          ? 'How did your mentor assist your project or coding questions? What did they do well?'
                          : activeType === 'feedback'
                          ? 'Share your suggestions, recommendations, or bugs encountered...'
                          : 'Tell the community how YARA helped your school or robotics skills...'
                      }
                      className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-3.5 focus:outline-blue-500 font-normal min-h-[120px] text-xs leading-relaxed text-white placeholder:text-slate-500"
                    />
                  </div>

                  {submitError && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-medium">
                      {submitError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !content.trim() || (!user && !guestName.trim())}
                    className={cn(
                      "w-full text-white font-bold py-3.5 rounded-2xl shadow-lg transition-all flex items-center justify-center space-x-2 disabled:opacity-50 text-xs uppercase tracking-wider cursor-pointer",
                      activeType === 'mentor_review'
                        ? "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20"
                        : activeType === 'testimonial'
                        ? "bg-pink-600 hover:bg-pink-500 shadow-pink-600/20"
                        : "bg-blue-600 hover:bg-blue-500 shadow-blue-600/20"
                    )}
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>
                          {activeType === 'mentor_review' 
                            ? 'Submit Mentor Review' 
                            : activeType === 'testimonial'
                            ? 'Post Testimonial'
                            : 'Send Feedback'}
                        </span>
                        <Send className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        {/* Display List Column */}
        <div className="lg:col-span-2 space-y-6">
          {activeType === 'testimonial' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold text-white">Community Stories &amp; Testimonials</h3>
                  <p className="text-xs text-slate-400">Inspiring experiences from schools and innovators across Africa.</p>
                </div>
                <span className="text-xs bg-pink-500/20 text-pink-300 font-bold px-3 py-1 rounded-full border border-pink-500/30">
                  {testimonials.length} Stories
                </span>
              </div>

              {testimonials.length === 0 ? (
                <div className="p-12 text-center text-slate-400 bg-slate-900 rounded-3xl border border-slate-800">
                  <Heart className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-300">No testimonials published yet</p>
                  <p className="text-xs text-slate-500">Approved community stories and success spotlights will appear here.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {testimonials.map((t) => (
                  <div key={t.id} className="bg-slate-900 p-6 rounded-3xl border border-slate-800 shadow-sm space-y-3 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-pink-400 uppercase bg-pink-500/10 px-2.5 py-0.5 rounded-full border border-pink-500/30">
                          {t.category || 'Testimonial'}
                        </span>
                        <div className="flex items-center text-amber-400">
                          {Array.from({ length: t.rating || 5 }).map((_, i) => (
                            <Star key={i} className="w-3.5 h-3.5 fill-current" />
                          ))}
                        </div>
                      </div>
                      <p className="text-slate-300 text-xs italic font-normal leading-relaxed bg-slate-950 p-3.5 rounded-2xl border border-slate-800/80">
                        "{t.content}"
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-white">{t.author_name}</p>
                        <p className="text-[10px] text-slate-400">{t.author_role}</p>
                      </div>
                      <Heart className="w-4 h-4 text-pink-400" />
                    </div>
                  </div>
                ))}
                </div>
              )}
            </div>
          ) : activeType === 'mentor_review' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold text-white">Real-Time Mentor Reviews</h3>
                  <p className="text-xs text-slate-400">
                    Live learner reviews synchronized with mentor cards, Mentor Dashboard, and Admin Console.
                  </p>
                </div>
                <span className="text-xs bg-emerald-500/20 text-emerald-300 font-bold px-3 py-1 rounded-full border border-emerald-500/30">
                  {mentorReviewsList.length} Reviews
                </span>
              </div>

              {fetching ? (
                <div className="p-12 text-center text-slate-400 bg-slate-900 rounded-3xl border border-slate-800 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                  <span>Loading mentor reviews...</span>
                </div>
              ) : mentorReviewsList.length === 0 ? (
                <div className="p-12 text-center text-slate-400 bg-slate-900 rounded-3xl border border-slate-800">
                  No mentor reviews submitted yet. Be the first to review a YARA mentor!
                </div>
              ) : (
                mentorReviewsList.map((rev) => (
                  <div key={rev.id} className="bg-slate-900 p-5 rounded-3xl border border-slate-800 shadow-sm space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-400 font-bold text-xs flex items-center justify-center border border-emerald-500/30">
                          {(rev.learner_name || 'L')[0]}
                        </div>
                        <div>
                          <span className="font-bold text-white text-xs block">
                            {rev.learner_name || 'Verified Learner'}{' '}
                            <span className="text-emerald-400 font-semibold">→ {rev.mentor_name || 'YARA Mentor'}</span>
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {rev.created_at ? new Date(rev.created_at).toLocaleDateString() : 'Recent'}
                            {rev.category ? ` • ${rev.category}` : ''}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center text-amber-400">
                        {Array.from({ length: Number(rev.rating) || 5 }).map((_, i) => (
                          <Star key={i} className="w-3 h-3 fill-current" />
                        ))}
                      </div>
                    </div>
                    {(rev.comment || rev.review_text) && (
                      <p className="text-slate-300 text-xs leading-relaxed font-normal bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                        {rev.comment || rev.review_text}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold text-white">Recent Platform Feedback</h3>
                  <p className="text-xs text-slate-400">
                    Community feedback synchronized directly with the Admin Console.
                  </p>
                </div>
                <span className="text-xs bg-blue-500/20 text-blue-300 font-bold px-3 py-1 rounded-full border border-blue-500/30">
                  {feedbacks.length} Entries
                </span>
              </div>

              {fetching ? (
                <div className="p-12 text-center text-slate-400 bg-slate-900 rounded-3xl border border-slate-800 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                  <span>Loading submissions...</span>
                </div>
              ) : feedbacks.length === 0 ? (
                <div className="p-12 text-center text-slate-400 bg-slate-900 rounded-3xl border border-slate-800">
                  No submissions yet. Be the first to share your thoughts!
                </div>
              ) : (
                feedbacks.map((fb) => (
                  <div key={fb.id} className="bg-slate-900 p-5 rounded-3xl border border-slate-800 shadow-sm space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-400 font-bold text-xs flex items-center justify-center border border-blue-500/30">
                          {fb.user_name?.[0] || 'U'}
                        </div>
                        <div>
                          <span className="font-bold text-white text-xs block">{fb.user_name || 'Innovator'}</span>
                          <span className="text-[10px] text-slate-400">
                            {fb.created_at ? new Date(fb.created_at).toLocaleDateString() : 'Recent'}
                            {fb.category ? ` • ${fb.category}` : ''}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center text-amber-400">
                        {Array.from({ length: Number(fb.rating) || 5 }).map((_, i) => (
                          <Star key={i} className="w-3 h-3 fill-current" />
                        ))}
                      </div>
                    </div>
                    <p className="text-slate-300 text-xs leading-relaxed font-normal bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                      {fb.message || fb.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
