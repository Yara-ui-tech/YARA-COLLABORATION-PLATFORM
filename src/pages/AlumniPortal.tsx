import React, { useState, useEffect } from 'react';
import { GraduationCap, CheckCircle2, Loader2, Users, HeartHandshake, MapPin } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import {
  AlumniProfileRecord,
  listAlumniProfiles,
  registerAlumniProfile,
} from '../services/yaraInstitutionService';

export default function AlumniPortal() {
  const { user, profile } = useAuth();
  const [alumni, setAlumni] = useState<AlumniProfileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [fullName, setFullName] = useState(profile?.display_name || '');
  const [email, setEmail] = useState(profile?.email || user?.email || '');
  const [completionYear, setCompletionYear] = useState(new Date().getFullYear());
  const [programmeCompleted, setProgrammeCompleted] = useState('');
  const [currentRole, setCurrentRole] = useState('');
  const [organization, setOrganization] = useState('');
  const [country, setCountry] = useState('Zimbabwe');
  const [willingToMentor, setWillingToMentor] = useState(true);

  const loadAlumni = async () => {
    setLoading(true);
    try {
      setAlumni(await listAlumniProfiles());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlumni();
  }, []);

  useEffect(() => {
    if (profile?.display_name && !fullName) setFullName(profile.display_name);
    if ((profile?.email || user?.email) && !email) setEmail(profile?.email || user?.email || '');
  }, [profile, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!user) {
      setNotice({ type: 'err', text: 'Please sign in first to register as a YARA alumnus.' });
      return;
    }
    setSubmitting(true);
    try {
      await registerAlumniProfile({
        user_id: user.id,
        full_name: fullName.trim(),
        email: email.trim(),
        completion_year: Number(completionYear),
        programme_completed: programmeCompleted.trim(),
        current_role_or_study: currentRole.trim() || undefined,
        organization: organization.trim() || undefined,
        country: country.trim() || 'Zimbabwe',
        willing_to_mentor: willingToMentor,
      });
      setNotice({ type: 'ok', text: 'Thank you for joining the YARA Alumni Network! Your profile is saved for review.' });
      setProgrammeCompleted('');
      setCurrentRole('');
      setOrganization('');
      await loadAlumni();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save alumni profile.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <div className="bg-[#06143F] text-white py-12 px-4 sm:px-6 lg:px-8 border-b border-blue-900">
        <div className="max-w-5xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-bold uppercase tracking-wider">
            <GraduationCap className="w-3.5 h-3.5" />
            YARA Alumni Network
          </div>
          <h1 className="text-3xl font-black tracking-tight">Stay Connected. Mentor the Next Generation.</h1>
          <p className="text-blue-200 text-sm max-w-2xl">
            Every student who completes a YARA programme can join the alumni network to share their journey, discover opportunities, and mentor younger innovators.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 grid grid-cols-1 lg:grid-cols-5 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 h-fit">
          <h2 className="text-sm font-black text-slate-900">Register as Alumni</h2>
          {notice && (
            <div
              className={`p-3 rounded-xl text-xs font-bold ${
                notice.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {notice.text}
            </div>
          )}
          <input
            type="text"
            required
            value={fullName}
            onChange={e => setFullName(e.target.value)}
            placeholder="Full Name"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-600"
          />
          <input
            type="email"
            required
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Email Address"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-600"
          />
          <input
            type="number"
            required
            min={2018}
            max={2035}
            value={completionYear}
            onChange={e => setCompletionYear(Number(e.target.value))}
            placeholder="Completion Year"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-600"
          />
          <input
            type="text"
            required
            value={programmeCompleted}
            onChange={e => setProgrammeCompleted(e.target.value)}
            placeholder="Programme Completed (e.g. Robotics Academy)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-600"
          />
          <input
            type="text"
            value={currentRole}
            onChange={e => setCurrentRole(e.target.value)}
            placeholder="Current Role or University Study"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-600"
          />
          <input
            type="text"
            value={organization}
            onChange={e => setOrganization(e.target.value)}
            placeholder="Organisation / University"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-600"
          />
          <input
            type="text"
            value={country}
            onChange={e => setCountry(e.target.value)}
            placeholder="Country"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-blue-600"
          />
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={willingToMentor}
              onChange={e => setWillingToMentor(e.target.checked)}
              className="rounded"
            />
            <span>Available to mentor younger YARA students</span>
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-[#073B91] hover:bg-[#06143F] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>Join Alumni Network</span>
          </button>
        </form>

        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#073B91]" />
              Alumni Directory
            </h2>
            <span className="text-xs font-bold text-slate-500">{alumni.length} listed</span>
          </div>

          {loading ? (
            <div className="py-10 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#073B91] mx-auto" />
            </div>
          ) : alumni.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
              No verified alumni profiles yet. Be the first graduate to register!
            </div>
          ) : (
            <div className="space-y-3">
              {alumni.map(a => (
                <div key={a.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-slate-900">{a.full_name}</p>
                    <p className="text-xs text-slate-600">
                      {a.programme_completed} • Class of {a.completion_year}
                    </p>
                    {(a.current_role_or_study || a.organization) && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        {a.current_role_or_study}
                        {a.organization ? ` at ${a.organization}` : ''}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-1">
                      <MapPin className="w-3 h-3" /> {a.country}
                    </p>
                  </div>
                  {a.willing_to_mentor && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center gap-1">
                      <HeartHandshake className="w-3 h-3" /> Mentor
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
