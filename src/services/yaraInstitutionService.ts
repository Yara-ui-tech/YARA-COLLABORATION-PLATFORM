import { supabase } from '../lib/supabase';

export type AdmissionCategory =
  | 'student'
  | 'school'
  | 'teacher_mentor'
  | 'university'
  | 'youth_community'
  | 'international'
  | 'chapter';

export type AdmissionStatus =
  | 'submitted'
  | 'under_review'
  | 'returned_for_correction'
  | 'approved'
  | 'rejected';

export interface AdmissionApplication {
  id: string;
  reference_number: string;
  user_id?: string;
  full_name: string;
  email: string;
  phone?: string;
  category: AdmissionCategory;
  country: string;
  province?: string;
  institution_name?: string;
  chapter_preference?: string;
  motivation?: string;
  supporting_doc_url?: string;
  status: AdmissionStatus;
  reviewer_notes?: string;
  assigned_member_id?: string;
  created_at: string;
  updated_at: string;
}

export interface StudentResultRecord {
  id: string;
  user_id?: string;
  student_email: string;
  student_name: string;
  course_title: string;
  programme_level: string;
  assessment_title: string;
  assessment_type: 'quiz' | 'assignment' | 'practical' | 'project' | 'competition' | 'final';
  score: number;
  max_score: number;
  grade?: string;
  status: 'draft' | 'pending_approval' | 'published';
  is_formal_accreditation: boolean;
  reviewer_note?: string;
  published_at?: string;
  created_at: string;
}

export interface AcademicCalendarEntry {
  id: string;
  title: string;
  event_type: 'training' | 'lab' | 'assessment' | 'competition' | 'event' | 'deadline' | 'announcement';
  start_date: string;
  end_date?: string;
  timezone: string;
  location_or_link?: string;
  description?: string;
  is_published: boolean;
}

export interface AlumniProfileRecord {
  id: string;
  user_id?: string;
  full_name: string;
  email: string;
  completion_year: number;
  programme_completed: string;
  current_role_or_study?: string;
  organization?: string;
  country: string;
  willing_to_mentor: boolean;
  is_verified: boolean;
  created_at: string;
}

export interface FinancialStatementLine {
  id: string;
  date: string;
  description: string;
  reference: string;
  method: string;
  charge: number;
  payment: number;
  status: string;
}

export const ADMISSION_CATEGORY_LABELS: Record<AdmissionCategory, string> = {
  student: 'Individual Student',
  school: 'School Registration',
  teacher_mentor: 'Teacher / Mentor',
  university: 'University Student',
  youth_community: 'Youth & Community Member',
  international: 'International Member',
  chapter: 'New Chapter Registration',
};

export function generateApplicationReference(): string {
  const year = new Date().getFullYear();
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `YARA-APP-${year}-${suffix}`;
}

export async function submitAdmissionApplication(
  input: Omit<AdmissionApplication, 'id' | 'reference_number' | 'status' | 'created_at' | 'updated_at'>
): Promise<AdmissionApplication> {
  const cleanEmail = input.email.trim().toLowerCase();

  // Duplicate check for active application with same email & category
  try {
    const { data: existing } = await supabase
      .from('yara_admissions_applications')
      .select('id, reference_number, status')
      .ilike('email', cleanEmail)
      .eq('category', input.category)
      .in('status', ['submitted', 'under_review', 'approved'])
      .limit(1)
      .maybeSingle();

    if (existing) {
      throw new Error(
        `You already have an active application (${existing.reference_number}, status: ${existing.status.replace('_', ' ')}). Track it below instead of submitting a duplicate.`
      );
    }
  } catch (err: any) {
    if (err?.message?.includes('already have an active application')) throw err;
  }

  const now = new Date().toISOString();
  const record: AdmissionApplication = {
    ...input,
    id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    reference_number: generateApplicationReference(),
    email: cleanEmail,
    status: 'submitted',
    created_at: now,
    updated_at: now,
  };

  const { error } = await supabase.from('yara_admissions_applications').insert(record);
  if (error) throw new Error(error.message || 'Unable to submit application to the server.');
  return record;
}

export async function lookupAdmissionApplications(params: {
  reference?: string;
  email?: string;
  userId?: string;
}): Promise<AdmissionApplication[]> {
  try {
    if (params.reference?.trim()) {
      const { data, error } = await supabase
        .from('yara_admissions_applications')
        .select('*')
        .ilike('reference_number', params.reference.trim())
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) return data as AdmissionApplication[];
    }
    if (params.email?.trim()) {
      const { data, error } = await supabase
        .from('yara_admissions_applications')
        .select('*')
        .ilike('email', params.email.trim())
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) return data as AdmissionApplication[];
    }
    if (params.userId) {
      const { data, error } = await supabase
        .from('yara_admissions_applications')
        .select('*')
        .eq('user_id', params.userId)
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) return data as AdmissionApplication[];
    }
  } catch (err) {
    console.warn('Admission lookup error:', err);
  }
  return [];
}

export async function listStudentPublishedResults(
  userId?: string | null,
  email?: string | null
): Promise<StudentResultRecord[]> {
  if (!userId && !email) return [];
  try {
    let query = supabase
      .from('yara_student_results')
      .select('*')
      .eq('status', 'published')
      .order('created_at', { ascending: false });

    if (userId && email) {
      query = query.or(`user_id.eq.${userId},student_email.ilike.${email.trim()}`);
    } else if (userId) {
      query = query.eq('user_id', userId);
    } else if (email) {
      query = query.ilike('student_email', email.trim());
    }

    const { data, error } = await query;
    if (!error && Array.isArray(data)) return data as StudentResultRecord[];
  } catch (err) {
    console.warn('Student results fetch notice:', err);
  }
  return [];
}

export async function listAcademicCalendarEntries(): Promise<AcademicCalendarEntry[]> {
  const combined: AcademicCalendarEntry[] = [];
  try {
    const [{ data: calData }, { data: evtData }] = await Promise.all([
      supabase
        .from('yara_academic_calendar')
        .select('*')
        .eq('is_published', true)
        .order('start_date', { ascending: true }),
      supabase.from('events').select('id, title, date, location, description').order('date', { ascending: true }),
    ]);

    if (Array.isArray(calData)) {
      combined.push(...(calData as AcademicCalendarEntry[]));
    }
    if (Array.isArray(evtData)) {
      for (const e of evtData) {
        if (!e.date) continue;
        combined.push({
          id: `evt_${e.id}`,
          title: e.title,
          event_type: 'event',
          start_date: String(e.date),
          timezone: 'Africa/Harare (CAT)',
          location_or_link: e.location || undefined,
          description: e.description || undefined,
          is_published: true,
        });
      }
    }
  } catch (err) {
    console.warn('Academic calendar fetch notice:', err);
  }
  return combined.sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)));
}

export async function getStudentFinancialStatement(
  userId?: string | null,
  email?: string | null
): Promise<{ lines: FinancialStatementLine[]; totalCharges: number; totalPayments: number; balance: number }> {
  const lines: FinancialStatementLine[] = [];
  if (!userId && !email) {
    return { lines, totalCharges: 0, totalPayments: 0, balance: 0 };
  }

  try {
    if (userId) {
      const { data: finRows } = await supabase
        .from('financial_records')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (Array.isArray(finRows)) {
        for (const r of finRows) {
          const amt = Number(r.amount || 0);
          const isPaid = String(r.status || '').toLowerCase() === 'paid' || String(r.status || '').toLowerCase() === 'verified';
          lines.push({
            id: r.id,
            date: String(r.created_at || '').split('T')[0],
            description: r.description || r.type || 'YARA Fee',
            reference: r.reference || r.id,
            method: r.payment_method || 'Platform',
            charge: amt,
            payment: isPaid ? amt : 0,
            status: r.status || 'pending',
          });
        }
      }
    }

    if (email) {
      const { data: regRows } = await supabase
        .from('event_registrations')
        .select('id, event_title, registration_fee, payment_status, payment_method, payment_reference, registration_code, created_at')
        .ilike('email', email.trim())
        .order('created_at', { ascending: false });

      if (Array.isArray(regRows)) {
        for (const r of regRows) {
          const fee = Number(r.registration_fee || 0);
          if (fee <= 0) continue;
          const isVerified = String(r.payment_status || '').toLowerCase() === 'verified';
          lines.push({
            id: `reg_${r.id}`,
            date: String(r.created_at || '').split('T')[0],
            description: r.event_title || 'Event / Bootcamp Registration',
            reference: r.payment_reference || r.registration_code || r.id,
            method: r.payment_method || 'Not selected',
            charge: fee,
            payment: isVerified ? fee : 0,
            status: r.payment_status || 'pending',
          });
        }
      }
    }
  } catch (err) {
    console.warn('Financial statement fetch notice:', err);
  }

  const totalCharges = lines.reduce((sum, l) => sum + l.charge, 0);
  const totalPayments = lines.reduce((sum, l) => sum + l.payment, 0);
  return {
    lines,
    totalCharges,
    totalPayments,
    balance: Math.max(0, totalCharges - totalPayments),
  };
}

export async function listAlumniProfiles(): Promise<AlumniProfileRecord[]> {
  try {
    const { data, error } = await supabase
      .from('yara_alumni_profiles')
      .select('*')
      .order('completion_year', { ascending: false });
    if (!error && Array.isArray(data)) return data as AlumniProfileRecord[];
  } catch (err) {
    console.warn('Alumni list notice:', err);
  }
  return [];
}

export async function registerAlumniProfile(
  input: Omit<AlumniProfileRecord, 'id' | 'is_verified' | 'created_at'>
): Promise<AlumniProfileRecord> {
  const record: AlumniProfileRecord = {
    ...input,
    id: `alum_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    email: input.email.trim().toLowerCase(),
    is_verified: false,
    created_at: new Date().toISOString(),
  };
  const { error } = await supabase.from('yara_alumni_profiles').insert(record);
  if (error) throw new Error(error.message || 'Unable to register alumni profile.');
  return record;
}
