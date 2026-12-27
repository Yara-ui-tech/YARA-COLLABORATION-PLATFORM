import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  Search,
  Award,
  CheckCircle2,
  Clock,
  School,
  Mail,
  MapPin,
  RefreshCw,
  Loader2,
  Eye,
  AlertCircle,
  GraduationCap,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  AI_FOR_EDUCATORS_EVENT,
  buildEducatorCertificate,
  isAiForEducatorsEvent,
  registerForEvent,
  unlockEducatorCertificate,
  updateRegistrationStatus,
} from '../../services/eventRegistrationService';
import {
  createDefaultYaraDesign,
  generateUniqueCertificateNumber,
  saveStudioCertificate,
} from '../../services/yaraCertificateStudioService';
import { EducatorCertificateData, EventRegistration } from '../../types/eventRegistration';

interface TeacherDirectoryRow {
  id: string;
  full_name: string;
  email: string;
  phone?: string;
  school_institution?: string;
  province?: string;
  district?: string;
  created_at?: string;
  source: 'profile' | 'event_registration' | 'both';
  registration?: EventRegistration;
}

interface SignedUpTeachersDirectoryProps {
  existingRegistrations: EventRegistration[];
  adminEmail: string;
  onGrantedCertificate: (registration: EventRegistration, certData: EducatorCertificateData) => void;
  onViewCertificate: (certData: EducatorCertificateData) => void;
}

export default function SignedUpTeachersDirectory({
  existingRegistrations,
  adminEmail,
  onGrantedCertificate,
  onViewCertificate,
}: SignedUpTeachersDirectoryProps) {
  const [teachers, setTeachers] = useState<TeacherDirectoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [certFilter, setCertFilter] = useState<'all' | 'granted' | 'pending'>('all');
  const [grantingId, setGrantingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadTeachers = useCallback(async () => {
    setLoading(true);
    setNotice(null);
    try {
      const [profilesRes, regsRes, certsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, display_name, email, phone_number, school_institution, province, district, role, created_at')
          .order('created_at', { ascending: false }),
        supabase
          .from('event_registrations')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('certificates')
          .select('id, user_id, certificate_number, student_name, course_title, issue_date, metadata'),
      ]);

      const warnings: string[] = [];
      if (profilesRes.error) {
        console.warn('Error loading teacher profiles:', profilesRes.error);
        warnings.push(`Profiles query: ${profilesRes.error.message}`);
      }
      if (regsRes.error) {
        console.warn('Error loading event_registrations:', regsRes.error);
        warnings.push(`Event registrations query: ${regsRes.error.message}`);
      }

      // Merge live Supabase event registrations with any parent-passed registrations
      const allRegsMap = new Map<string, EventRegistration>();
      for (const r of existingRegistrations || []) {
        if (r?.id) allRegsMap.set(r.id, r);
      }
      for (const r of (regsRes.data || []) as EventRegistration[]) {
        if (r?.id) allRegsMap.set(r.id, r);
      }
      const allRegs = Array.from(allRegsMap.values());

      // Track certificates already issued in public.certificates table (cross-device source of truth)
      const certByUserId = new Map<string, string>();
      const certByName = new Map<string, string>();
      for (const c of certsRes.data || []) {
        const courseTitle = String(c.course_title || '').toLowerCase();
        const isAiEdu =
          courseTitle.includes('educator') ||
          courseTitle.includes('ai for') ||
          String(c.certificate_number || '').toUpperCase().includes('AI-EDU');
        if (!isAiEdu) continue;
        if (c.user_id && c.certificate_number) certByUserId.set(String(c.user_id), String(c.certificate_number));
        if (c.student_name && c.certificate_number) {
          certByName.set(String(c.student_name).trim().toLowerCase(), String(c.certificate_number));
        }
      }

      // Index ALL AI for Educators registrations using canonical alias matching (fixes missing variant IDs)
      const aiEducatorRegsByEmail = new Map<string, EventRegistration>();
      for (const reg of allRegs) {
        if (!isAiForEducatorsEvent(reg)) continue;
        const emailKey = String(reg.email || '').trim().toLowerCase();
        if (!emailKey) continue;
        const existing = aiEducatorRegsByEmail.get(emailKey);
        // Prefer the unlocked or most recently updated registration if duplicates exist
        if (
          !existing ||
          (reg.certificate_unlocked && !existing.certificate_unlocked) ||
          new Date(reg.updated_at || reg.created_at || 0).getTime() >
            new Date(existing.updated_at || existing.created_at || 0).getTime()
        ) {
          const matchedCertNum =
            reg.certificate_number ||
            (reg.user_id ? certByUserId.get(String(reg.user_id)) : undefined) ||
            certByName.get(String(reg.full_name || '').trim().toLowerCase());
          aiEducatorRegsByEmail.set(emailKey, {
            ...reg,
            certificate_unlocked: Boolean(reg.certificate_unlocked || matchedCertNum),
            certificate_number: matchedCertNum || reg.certificate_number,
          });
        }
      }

      const merged = new Map<string, TeacherDirectoryRow>();

      // 1. Every signed-up user whose role is teacher / educator / school_patron
      for (const p of profilesRes.data || []) {
        const roleStr = String(p.role || '').toLowerCase().trim();
        const isEducatorRole =
          roleStr === 'teacher' ||
          roleStr === 'educator' ||
          roleStr === 'school_patron' ||
          roleStr.includes('teacher') ||
          roleStr.includes('educator');
        const emailKey = String(p.email || '').trim().toLowerCase();
        if (!emailKey) continue;
        const existingReg = aiEducatorRegsByEmail.get(emailKey);
        if (!isEducatorRole && !existingReg) continue;

        const profileCertNum =
          existingReg?.certificate_number ||
          certByUserId.get(String(p.id)) ||
          certByName.get(String(p.display_name || '').trim().toLowerCase());

        merged.set(emailKey, {
          id: p.id,
          full_name: p.display_name || existingReg?.full_name || p.email?.split('@')[0] || 'Teacher',
          email: p.email,
          phone: p.phone_number || existingReg?.phone || undefined,
          school_institution: p.school_institution || existingReg?.school_institution || undefined,
          province: p.province || existingReg?.city_province || existingReg?.province || undefined,
          district: p.district || undefined,
          created_at: p.created_at || existingReg?.created_at,
          source: existingReg ? 'both' : 'profile',
          registration: existingReg
            ? {
                ...existingReg,
                certificate_unlocked: Boolean(existingReg.certificate_unlocked || profileCertNum),
                certificate_number: profileCertNum || existingReg.certificate_number,
              }
            : undefined,
        });
      }

      // 2. Include EVERY AI for Educators registrant even if they have no profile row or a different role
      for (const [emailKey, reg] of aiEducatorRegsByEmail.entries()) {
        if (merged.has(emailKey)) continue;
        merged.set(emailKey, {
          id: reg.id,
          full_name: reg.full_name,
          email: reg.email,
          phone: reg.phone,
          school_institution: reg.school_institution,
          province: reg.city_province || reg.province,
          created_at: reg.created_at,
          source: 'event_registration',
          registration: reg,
        });
      }

      setTeachers(
        Array.from(merged.values()).sort((a, b) =>
          String(a.full_name || '').localeCompare(String(b.full_name || ''))
        )
      );

      if (warnings.length > 0) {
        setNotice({
          type: 'error',
          text: `Some cloud data could not be loaded: ${warnings.join(' | ')}. Please verify you are signed in as an admin.`,
        });
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Unable to load teachers directory.' });
    } finally {
      setLoading(false);
    }
  }, [existingRegistrations]);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  const filteredTeachers = useMemo(() => {
    return teachers.filter((t) => {
      const hasCert = Boolean(t.registration?.certificate_unlocked);
      if (certFilter === 'granted' && !hasCert) return false;
      if (certFilter === 'pending' && hasCert) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        t.full_name.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        (t.school_institution || '').toLowerCase().includes(q) ||
        (t.province || '').toLowerCase().includes(q)
      );
    });
  }, [teachers, certFilter, searchQuery]);

  const handleGrantCertificate = async (teacher: TeacherDirectoryRow) => {
    setGrantingId(teacher.id);
    setNotice(null);
    try {
      let reg = teacher.registration;

      // 1. If the newly signed-up teacher wasn't registered in AI for Educators before, enrol them now.
      if (!reg) {
        const created = await registerForEvent({
          event_id: AI_FOR_EDUCATORS_EVENT.id,
          event_title: AI_FOR_EDUCATORS_EVENT.title,
          full_name: teacher.full_name,
          email: teacher.email,
          phone: teacher.phone || 'Not provided',
          school_institution: teacher.school_institution || 'YARA Partner School',
          role_title: 'Educator / Teacher',
          teaching_level: 'secondary',
          years_experience: 'Not specified',
          country: 'Zimbabwe',
          city_province: teacher.province || 'Zimbabwe',
          continuous_support_opt_in: false,
          admin_notes: `Retroactively granted AI for Educators certificate by ${adminEmail}`,
        });
        if (!created) throw new Error('Could not create registration record for this teacher.');
        reg = created;
      }

      // 2. Ensure registration is approved & verified
      if (reg.approval_status !== 'approved' || reg.payment_status !== 'verified') {
        const approved = await updateRegistrationStatus(reg.id, {
          approval_status: 'approved',
          payment_status: 'verified',
          admin_notes: `AI for Educators certificate granted retroactively by ${adminEmail}`,
        });
        if (approved) reg = approved;
      }

      // 3. Unlock educator certificate and generate official certificate serial number
      const unlocked = await unlockEducatorCertificate(reg.id, true, adminEmail);
      const finalReg = unlocked || {
        ...reg,
        certificate_unlocked: true,
        certificate_number: reg.certificate_number || (await generateUniqueCertificateNumber('ai-for-educators')),
      };

      const certData = buildEducatorCertificate(finalReg);

      // 4. Sync to unified YARA Certificate Studio registry so public /verify works seamlessly
      try {
        const issueDate = certData.date_of_completion || new Date().toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
        const design = createDefaultYaraDesign({
          category: 'ai-for-educators',
          recipientName: teacher.full_name,
          institution: teacher.school_institution || '',
          province: teacher.province || '',
          certificateNumber: certData.certificate_number,
          issueDate,
          hideInstitution: !teacher.school_institution,
        });
        await saveStudioCertificate({
          id: `studio-ai-edu-${finalReg.id}`,
          certificate_number: certData.certificate_number,
          category: 'ai-for-educators',
          recipient_name: teacher.full_name,
          recipient_email: teacher.email,
          institution: teacher.school_institution || '',
          province: teacher.province || '',
          programme_title: AI_FOR_EDUCATORS_EVENT.title,
          achievement_summary:
            'In recognition of their commitment to understanding and applying Artificial Intelligence in education.',
          issue_date: issueDate,
          status: 'valid',
          is_locked: false,
          verification_url: `https://www.yaria.tech/verify/${encodeURIComponent(certData.certificate_number)}`,
          design_json: design,
          hide_institution: !teacher.school_institution,
          created_by: adminEmail,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      } catch (studioErr) {
        console.warn('Certificate studio sync notice:', studioErr);
      }

      setNotice({
        type: 'success',
        text: `AI for Educators certificate (${certData.certificate_number}) granted to ${teacher.full_name}.`,
      });
      onGrantedCertificate(finalReg, certData);
      await loadTeachers();
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || `Failed to grant AI for Educators certificate to ${teacher.full_name}.`,
      });
    } finally {
      setGrantingId(null);
    }
  };

  const totalTeachers = teachers.length;
  const grantedCount = teachers.filter((t) => Boolean(t.registration?.certificate_unlocked)).length;
  const pendingCount = totalTeachers - grantedCount;

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-6 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <GraduationCap className="w-5 h-5 text-indigo-600" />
            <h3 className="text-lg font-black text-slate-900">All Signed-Up Teachers &amp; Educators</h3>
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-black border border-indigo-200">
              {totalTeachers} Total
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Every teacher account signed up on YARIA automatically appears here. Admins can retroactively grant an AI for Educators certificate to any teacher at any time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
            {grantedCount} Certified
          </span>
          <span className="px-3 py-1 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold">
            {pendingCount} Awaiting Certificate
          </span>
          <button
            type="button"
            onClick={loadTeachers}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`mx-6 mt-4 p-3 rounded-xl border text-xs font-bold flex items-center space-x-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Search & Filter */}
      <div className="p-6 pb-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by teacher name, email, school, or province..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-indigo-500 outline-none"
          />
        </div>
        <select
          value={certFilter}
          onChange={(e) => setCertFilter(e.target.value as any)}
          className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-700 outline-none"
        >
          <option value="all">All Teachers ({totalTeachers})</option>
          <option value="granted">Certificate Granted ({grantedCount})</option>
          <option value="pending">Not Granted Yet ({pendingCount})</option>
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="p-12 text-center flex flex-col items-center space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          <p className="text-xs font-bold text-slate-500">Loading all signed-up teachers...</p>
        </div>
      ) : filteredTeachers.length === 0 ? (
        <div className="p-12 text-center space-y-2">
          <Users className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No teachers found matching your filter.</p>
          <p className="text-xs text-slate-500">
            New users who sign up with the Teacher role automatically appear in this list.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200 text-[11px] font-black uppercase tracking-wider text-slate-500">
                <th className="px-6 py-3">Teacher</th>
                <th className="px-6 py-3">School / Region</th>
                <th className="px-6 py-3">Source</th>
                <th className="px-6 py-3">AI for Educators Certificate</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredTeachers.map((teacher) => {
                const isCertified = Boolean(teacher.registration?.certificate_unlocked);
                const isBusy = grantingId === teacher.id;
                return (
                  <tr key={teacher.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-slate-900">{teacher.full_name}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <Mail className="w-3 h-3" />
                        {teacher.email}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-xs font-bold text-slate-800 flex items-center gap-1">
                        <School className="w-3.5 h-3.5 text-slate-400" />
                        {teacher.school_institution || 'Not specified'}
                      </p>
                      {teacher.province && (
                        <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3" />
                          {teacher.district ? `${teacher.district}, ` : ''}
                          {teacher.province}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 capitalize">
                        {teacher.source === 'both'
                          ? 'Signed Up + Cohort'
                          : teacher.source === 'profile'
                          ? 'Signed-Up Account'
                          : 'Event Registration'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {isCertified ? (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Granted
                          </span>
                          {teacher.registration?.certificate_number && (
                            <p className="text-[10px] font-mono text-slate-500">
                              {teacher.registration.certificate_number}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          <Clock className="w-3 h-3" />
                          Not Granted
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {isCertified && teacher.registration ? (
                        <button
                          type="button"
                          onClick={() => onViewCertificate(buildEducatorCertificate(teacher.registration!))}
                          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Certificate</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleGrantCertificate(teacher)}
                          className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Award className="w-3.5 h-3.5" />
                          )}
                          <span>{isBusy ? 'Granting...' : 'Grant AI Certificate'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
