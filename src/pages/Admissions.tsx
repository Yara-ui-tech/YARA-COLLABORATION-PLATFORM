import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Loader2,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import {
  ADMISSION_CATEGORY_LABELS,
  AdmissionApplication,
  AdmissionCategory,
  lookupAdmissionApplications,
  submitAdmissionApplication,
} from '../services/yaraInstitutionService';

const STATUS_BADGES: Record<string, { label: string; className: string }> = {
  submitted: { label: 'Submitted', className: 'bg-blue-100 text-blue-800' },
  under_review: { label: 'Under Review', className: 'bg-amber-100 text-amber-800' },
  returned_for_correction: { label: 'Needs Correction', className: 'bg-orange-100 text-orange-800' },
  approved: { label: 'Approved', className: 'bg-emerald-100 text-emerald-800' },
  rejected: { label: 'Declined', className: 'bg-red-100 text-red-800' },
};

export default function Admissions() {
  const { user, profile } = useAuth();
  const [activeTab, setActiveTab] = useState<'apply' | 'track'>('apply');

  // Application form state
  const [fullName, setFullName] = useState(profile?.display_name || '');
  const [email, setEmail] = useState(profile?.email || user?.email || '');
  const [phone, setPhone] = useState(profile?.phone_number || '');
  const [category, setCategory] = useState<AdmissionCategory>('student');
  const [country, setCountry] = useState('Zimbabwe');
  const [province, setProvince] = useState(profile?.province || '');
  const [institutionName, setInstitutionName] = useState(profile?.school_institution || '');
  const [chapterPreference, setChapterPreference] = useState('');
  const [motivation, setMotivation] = useState('');
  const [supportingDocUrl, setSupportingDocUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedApp, setSubmittedApp] = useState<AdmissionApplication | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Tracker state
  const [lookupInput, setLookupInput] = useState('');
  const [trackingResults, setTrackingResults] = useState<AdmissionApplication[]>([]);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (profile?.display_name && !fullName) setFullName(profile.display_name);
    if ((profile?.email || user?.email) && !email) setEmail(profile?.email || user?.email || '');
    if (profile?.province && !province) setProvince(profile.province);
    if (profile?.school_institution && !institutionName) setInstitutionName(profile.school_institution);
  }, [profile, user]);

  useEffect(() => {
    if (activeTab === 'track' && (user?.id || profile?.email) && !hasSearched) {
      setTrackingLoading(true);
      lookupAdmissionApplications({ userId: user?.id, email: profile?.email || user?.email || '' })
        .then(res => setTrackingResults(res))
        .finally(() => {
          setTrackingLoading(false);
          setHasSearched(true);
        });
    }
  }, [activeTab, user?.id, profile?.email, user?.email, hasSearched]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmittedApp(null);

    if (!fullName.trim() || !email.trim()) {
      setErrorMsg('Please enter your full name and email address.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitAdmissionApplication({
        user_id: user?.id,
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        category,
        country: country.trim() || 'Zimbabwe',
        province: province.trim() || undefined,
        institution_name: institutionName.trim() || undefined,
        chapter_preference: chapterPreference.trim() || undefined,
        motivation: motivation.trim() || undefined,
        supporting_doc_url: supportingDocUrl.trim() || undefined,
      });
      setSubmittedApp(created);
      setMotivation('');
      setSupportingDocUrl('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupInput.trim()) return;
    setTrackingLoading(true);
    setHasSearched(true);
    try {
      const query = lookupInput.trim();
      const results = query.includes('@')
        ? await lookupAdmissionApplications({ email: query })
        : await lookupAdmissionApplications({ reference: query });
      setTrackingResults(results);
    } finally {
      setTrackingLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Institutional Header */}
      <div className="bg-[#06143F] text-white py-12 px-4 sm:px-6 lg:px-8 border-b border-blue-900">
        <div className="max-w-5xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-bold uppercase tracking-wider">
            <GraduationCap className="w-3.5 h-3.5" />
            YARA Admissions &amp; Membership
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
            Apply to Join YARA
          </h1>
          <p className="text-blue-200 text-sm sm:text-base max-w-2xl">
            YARA – Empowering Africa Through Robotics, STEM and Innovation. Submit your application in a few simple steps and receive your unique reference number.
          </p>

          <div className="flex flex-wrap gap-2 pt-3">
            <button
              type="button"
              onClick={() => setActiveTab('apply')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === 'apply'
                  ? 'bg-white text-[#06143F] shadow'
                  : 'bg-white/10 text-blue-100 hover:bg-white/20'
              }`}
            >
              New Application
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('track')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === 'track'
                  ? 'bg-white text-[#06143F] shadow'
                  : 'bg-white/10 text-blue-100 hover:bg-white/20'
              }`}
            >
              Track My Application
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        {activeTab === 'apply' ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
            {submittedApp && (
              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex items-center gap-2 text-emerald-900 font-black text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  Application Submitted Successfully
                </div>
                <p className="text-xs text-emerald-800">
                  Your reference number is{' '}
                  <strong className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-300">
                    {submittedApp.reference_number}
                  </strong>
                  . Keep it safe to track your approval and receive your YARA Membership ID card.
                </p>
              </div>
            )}

            {errorMsg && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name / School Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Application Category *</label>
                  <select
                    value={category}
                    onChange={e => setCategory(e.target.value as AdmissionCategory)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800 focus:bg-white focus:border-blue-600 outline-none"
                  >
                    {Object.entries(ADMISSION_CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone / WhatsApp (Optional)</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="+263..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Country</label>
                  <input
                    type="text"
                    value={country}
                    onChange={e => setCountry(e.target.value)}
                    placeholder="Zimbabwe"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Province / Region</label>
                  <input
                    type="text"
                    value={province}
                    onChange={e => setProvince(e.target.value)}
                    placeholder="e.g. Harare, Bulawayo, Midlands..."
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">School / University / Organisation</label>
                  <input
                    type="text"
                    value={institutionName}
                    onChange={e => setInstitutionName(e.target.value)}
                    placeholder="Institution name"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Preferred Chapter (Optional)</label>
                  <input
                    type="text"
                    value={chapterPreference}
                    onChange={e => setChapterPreference(e.target.value)}
                    placeholder="Select or enter chapter name"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Supporting Document Link (Optional)</label>
                <input
                  type="url"
                  value={supportingDocUrl}
                  onChange={e => setSupportingDocUrl(e.target.value)}
                  placeholder="https://... (school letter, student ID, or portfolio link)"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Why do you want to join YARA? (Optional)</label>
                <textarea
                  rows={3}
                  value={motivation}
                  onChange={e => setMotivation(e.target.value)}
                  placeholder="Share your interest in robotics, coding, AI, or community impact..."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-blue-600 outline-none resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <span className="text-xs text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Duplicate applications for the same category are automatically blocked.
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-3 rounded-xl bg-[#073B91] hover:bg-[#06143F] text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                  <span>{submitting ? 'Submitting...' : 'Submit Application'}</span>
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
            <form onSubmit={handleTrackSearch} className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={e => setLookupInput(e.target.value)}
                  placeholder="Enter Application Reference (YARA-APP-...) or Email"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <button
                type="submit"
                disabled={trackingLoading}
                className="px-5 py-2.5 rounded-xl bg-[#073B91] hover:bg-[#06143F] text-white text-sm font-bold cursor-pointer"
              >
                {trackingLoading ? 'Checking...' : 'Check Status'}
              </button>
            </form>

            {trackingLoading ? (
              <div className="py-10 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
              </div>
            ) : trackingResults.length === 0 ? (
              <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 rounded-2xl bg-slate-50">
                <Clock className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700">No applications found yet.</p>
                <p className="text-xs text-slate-500">
                  Submit a new application or enter your reference number (e.g. YARA-APP-2026-XXXXX).
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {trackingResults.map(app => {
                  const badge = STATUS_BADGES[app.status] || { label: app.status, className: 'bg-slate-100 text-slate-700' };
                  return (
                    <div key={app.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-black text-blue-800">{app.reference_number}</span>
                          <h3 className="text-sm font-black text-slate-900">{app.full_name}</h3>
                          <p className="text-xs text-slate-500">
                            {ADMISSION_CATEGORY_LABELS[app.category] || app.category} • {app.country}
                            {app.province ? `, ${app.province}` : ''}
                          </p>
                        </div>
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${badge.className}`}>
                          {badge.label}
                        </span>
                      </div>
                      {app.reviewer_notes && (
                        <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-xl p-3">
                          <strong>Reviewer Note:</strong> {app.reviewer_notes}
                        </p>
                      )}
                      {app.assigned_member_id && (
                        <p className="text-xs text-emerald-800 font-bold">
                          Assigned YARA Member ID: <span className="font-mono">{app.assigned_member_id}</span>
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <Link
                to="/portal"
                className="text-xs font-bold text-[#073B91] hover:underline inline-flex items-center gap-1"
              >
                <span>Open Student Self-Service Portal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
