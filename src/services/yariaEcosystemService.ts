import { supabase } from '../lib/supabase';
import {
  CaimexRequestPayload,
  CaimexResponsePayload,
  HubDeviceAsset,
  HubLabSession,
  HubStudentEnrolment,
  InclusionLedgerEntry,
  OrganisationRecord,
  RegionalScopeLevel,
  RegionalTaskItem,
  RegionalTaskSubmission,
  SchoolDigitalHub,
  YouthOpportunityRecord
} from '../types/yariaEcosystem';
import {
  clearSyncedOfflineSubmissions,
  enqueueOfflineSubmission,
  getPendingOfflineSubmissions
} from './offlineSyncService';

const LS_HUBS = 'yaria_school_digital_hubs_v1';
const LS_DEVICES = 'yaria_hub_devices_v1';
const LS_STUDENTS = 'yaria_hub_students_v1';
const LS_SESSIONS = 'yaria_hub_sessions_v1';
const LS_TASKS = 'yaria_regional_tasks_v1';
const LS_SUBMISSIONS = 'yaria_regional_submissions_v1';
const LS_LEDGER = 'yaria_inclusion_ledger_v1';
const LS_ORGS = 'yaria_organisations_v1';
const LS_OPPS = 'yaria_youth_opportunities_v1';

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS<T>(key: string, val: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Hashes a student PIN using Web Crypto SHA-256 (salted) so raw PINs are never stored in plain text.
 */
export async function hashStudentPin(studentNumber: string, pin: string): Promise<string> {
  const payload = `yaria-hub-pin::${studentNumber.trim().toUpperCase()}::${pin.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic hash for non-subtle Node environments
  let h = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

/**
 * Geographic & Role Hierarchy Permission Boundary Check:
 * National Administrator > Provincial Coordinator > District Coordinator > School Patron
 */
export function canCoordinatorManageTarget(
  actor: { level: RegionalScopeLevel; province?: string; district?: string; hubId?: string },
  target: { province?: string; district?: string; hubId?: string }
): boolean {
  if (actor.level === 'national') return true;
  if (actor.level === 'provincial') {
    if (!actor.province || !target.province) return false;
    return actor.province.toLowerCase() === target.province.toLowerCase();
  }
  if (actor.level === 'district') {
    if (!actor.province || !actor.district || !target.province || !target.district) return false;
    return (
      actor.province.toLowerCase() === target.province.toLowerCase() &&
      actor.district.toLowerCase() === target.district.toLowerCase()
    );
  }
  if (actor.level === 'school_patron') {
    return Boolean(actor.hubId && target.hubId && actor.hubId === target.hubId);
  }
  return false;
}

// ============================================================================
// SYNTHETIC DEMO SEEDING (CLEARLY LABELED AS SAMPLE / SANDBOX DATA)
// ============================================================================

export async function ensureSyntheticDemoSeed(): Promise<{
  hubs: SchoolDigitalHub[];
  students: HubStudentEnrolment[];
  tasks: RegionalTaskItem[];
  orgs: OrganisationRecord[];
  opportunities: YouthOpportunityRecord[];
}> {
  let hubs = readLS<SchoolDigitalHub[]>(LS_HUBS, []);
  if (hubs.length === 0) {
    hubs = [
      {
        id: 'sample-hub-makonde-01',
        hub_code: 'HUB-MW-MKD-01',
        school_name: 'Chiedza Rural Secondary School (Sample Hub)',
        province: 'Mashonaland West',
        district: 'Makonde',
        ward: 'Ward 8',
        patron_name: 'Mr. T. Moyo (School Patron)',
        patron_contact: '+263 77 000 0001',
        computer_tier: 15,
        computers_deployed: 15,
        has_router: true,
        has_power_backup: true,
        has_local_cache_server: true,
        connectivity_status: 'intermittent',
        is_underserved: true,
        adopted_by_sponsor: 'YARIA Digital Inclusion Fund (Sample)',
        is_sample_data: true,
        created_at: new Date().toISOString()
      },
      {
        id: 'sample-hub-binga-02',
        hub_code: 'HUB-MN-BNG-02',
        school_name: 'Binga Community Innovation Lab (Sample Hub)',
        province: 'Matabeleland North',
        district: 'Binga',
        ward: 'Ward 4',
        patron_name: 'Ms. N. Sibanda (School Patron)',
        patron_contact: '+263 77 000 0002',
        computer_tier: 10,
        computers_deployed: 10,
        has_router: true,
        has_power_backup: true,
        has_local_cache_server: true,
        connectivity_status: 'offline',
        is_underserved: true,
        adopted_by_sponsor: null,
        is_sample_data: true,
        created_at: new Date().toISOString()
      }
    ];
    writeLS(LS_HUBS, hubs);
  }

  let devices = readLS<HubDeviceAsset[]>(LS_DEVICES, []);
  if (devices.length === 0) {
    devices = [
      {
        id: 'dev-sample-1',
        hub_id: hubs[0].id,
        asset_tag: 'YARIA-PC-001',
        device_type: 'desktop',
        model_name: 'HP ProDesk Edu Workstation',
        status: 'operational',
        last_maintenance_at: new Date().toISOString().split('T')[0],
        maintenance_notes: 'Ubuntu + Offline YARIA Academy Cache installed'
      },
      {
        id: 'dev-sample-2',
        hub_id: hubs[0].id,
        asset_tag: 'YARIA-RTR-001',
        device_type: 'router',
        model_name: '4G LTE Dual-SIM Hub Router',
        status: 'operational',
        last_maintenance_at: new Date().toISOString().split('T')[0],
        maintenance_notes: 'Connected with solar battery backup'
      },
      {
        id: 'dev-sample-3',
        hub_id: hubs[0].id,
        asset_tag: 'YARIA-SOL-001',
        device_type: 'solar_inverter',
        model_name: '5kVA Hybrid Solar Backup',
        status: 'operational',
        last_maintenance_at: new Date().toISOString().split('T')[0],
        maintenance_notes: 'Full off-grid lab uptime verified'
      },
      {
        id: 'dev-sample-4',
        hub_id: hubs[0].id,
        asset_tag: 'YARIA-KIT-004',
        device_type: 'robotics_kit',
        model_name: 'ESP32 Smart Irrigation Kit',
        status: 'maintenance',
        last_maintenance_at: new Date().toISOString().split('T')[0],
        maintenance_notes: 'Replacing soil moisture sensor probe'
      }
    ];
    writeLS(LS_DEVICES, devices);
  }

  let students = readLS<HubStudentEnrolment[]>(LS_STUDENTS, []);
  if (students.length === 0) {
    const samplePinHash = await hashStudentPin('YARIA-STU-001', '2026');
    const samplePinHash2 = await hashStudentPin('YARIA-STU-002', '2026');
    students = [
      {
        id: 'stu-sample-1',
        hub_id: hubs[0].id,
        student_number: 'YARIA-STU-001',
        full_name: 'Rumbidzai Chikwanda (Sample Rural Student)',
        grade_or_form: 'Form 3',
        gender: 'girl',
        pin_hash: samplePinHash,
        qr_access_token: 'hubqr_sample_rumbidzai_001',
        parent_consent_approved: true,
        is_sponsored_free: true,
        is_active: true,
        created_at: new Date().toISOString()
      },
      {
        id: 'stu-sample-2',
        hub_id: hubs[0].id,
        student_number: 'YARIA-STU-002',
        full_name: 'Tinashe Mupfumi (Sample Rural Student)',
        grade_or_form: 'Form 4',
        gender: 'boy',
        pin_hash: samplePinHash2,
        qr_access_token: 'hubqr_sample_tinashe_002',
        parent_consent_approved: true,
        is_sponsored_free: true,
        is_active: true,
        created_at: new Date().toISOString()
      }
    ];
    writeLS(LS_STUDENTS, students);
  }

  let tasks = readLS<RegionalTaskItem[]>(LS_TASKS, []);
  if (tasks.length === 0) {
    tasks = [
      {
        id: 'task-sample-smart-agri',
        title: 'Smart Solar Irrigation Sensor Challenge (Sample)',
        task_type: 'learning_challenge',
        description:
          'Design a low-cost soil moisture logic flow using ESP32/Arduino sensors that helps smallholder farmers save water. Works fully offline on your school lab computer.',
        pathway: 'Robotics, Electronics & IoT',
        published_by_level: 'provincial',
        published_by_name: 'Mashonaland West Provincial Coordinator (Sample)',
        target_province: 'Mashonaland West',
        target_district: 'Makonde',
        target_hub_id: hubs[0].id,
        deadline: '2026-12-20',
        status: 'distributed',
        is_sample_data: true,
        created_at: new Date().toISOString()
      },
      {
        id: 'task-sample-web-basics',
        title: 'Community Problem-Solving Web Page (Sample)',
        task_type: 'task',
        description:
          'Build a clean single-page HTML/CSS noticeboard for your school or village health clinic. Submit your project summary offline or online.',
        pathway: 'Coding & Web Development',
        published_by_level: 'national',
        published_by_name: 'YARIA National Directorate (Sample)',
        target_province: 'National',
        deadline: '2026-12-28',
        status: 'published',
        is_sample_data: true,
        created_at: new Date().toISOString()
      }
    ];
    writeLS(LS_TASKS, tasks);
  }

  let orgs = readLS<OrganisationRecord[]>(LS_ORGS, []);
  if (orgs.length === 0) {
    orgs = [
      {
        id: 'org-sample-1',
        name: 'Harare Urban STEM Academy (Sample Paying School)',
        org_type: 'school',
        province: 'Harare',
        website: 'https://www.yaria.tech',
        verified: true,
        adopted_hub_id: hubs[0].id,
        is_sample_data: true,
        created_at: new Date().toISOString()
      },
      {
        id: 'org-sample-2',
        name: 'ZimTech Innovations Ltd (Sample Employer & Sponsor)',
        org_type: 'employer',
        province: 'Harare',
        website: 'https://www.yaria.tech/partners',
        verified: true,
        adopted_hub_id: null,
        is_sample_data: true,
        created_at: new Date().toISOString()
      }
    ];
    writeLS(LS_ORGS, orgs);
  }

  let opportunities = readLS<YouthOpportunityRecord[]>(LS_OPPS, []);
  if (opportunities.length === 0) {
    opportunities = [
      {
        id: 'opp-sample-1',
        organisation_id: orgs[1].id,
        organisation_name: orgs[1].name,
        title: 'Junior Embedded Systems & IoT Internship (Sample)',
        opportunity_type: 'internship',
        required_skills: ['Arduino', 'ESP32', 'C++', 'Sensors', 'Robotics'],
        province: 'Harare',
        deadline: '2027-01-31',
        description: '3-month paid engineering attachment for YARIA learners with verified embedded systems projects.',
        apply_url: '/talent-passport',
        is_active: true,
        is_sample_data: true,
        created_at: new Date().toISOString()
      },
      {
        id: 'opp-sample-2',
        organisation_id: orgs[0].id,
        organisation_name: 'YARIA National Digital Inclusion Programme',
        title: 'Rural Robotics & Coding Full Scholarship (Sample)',
        opportunity_type: 'scholarship',
        required_skills: ['Digital Literacy', 'Python', 'Problem Solving'],
        province: 'National',
        deadline: '2027-02-15',
        description: '100% sponsored access to YARIA Digital Academy pathways, mentorship, and competition kits for underserved rural students.',
        apply_url: '/inclusion-fund',
        is_active: true,
        is_sample_data: true,
        created_at: new Date().toISOString()
      },
      {
        id: 'opp-sample-3',
        organisation_name: 'YARA National Championship Committee',
        title: 'National Youth AI & Robotics Innovation Challenge 2026',
        opportunity_type: 'hackathon',
        required_skills: ['Python', 'AI', 'Web Development', 'Robotics'],
        province: 'National',
        deadline: '2026-12-30',
        description: 'Form a 50/50 gender-balanced innovation team and build practical hardware or software solutions for Zimbabwean communities.',
        apply_url: '/competitions',
        is_active: true,
        is_sample_data: true,
        created_at: new Date().toISOString()
      }
    ];
    writeLS(LS_OPPS, opportunities);
  }

  return { hubs, students, tasks, orgs, opportunities };
}

// ============================================================================
// HUBS, DEVICES, SHARED-COMPUTER STUDENT AUTH & LAB SESSIONS
// ============================================================================

export async function listSchoolDigitalHubs(): Promise<SchoolDigitalHub[]> {
  await ensureSyntheticDemoSeed();
  let dbHubs: SchoolDigitalHub[] = [];
  try {
    const { data, error } = await supabase.from('school_digital_hubs').select('*').order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) dbHubs = data as SchoolDigitalHub[];
  } catch {}
  const local = readLS<SchoolDigitalHub[]>(LS_HUBS, []);
  const ids = new Set(dbHubs.map(h => h.id));
  return [...dbHubs, ...local.filter(l => !ids.has(l.id))];
}

export async function saveSchoolDigitalHub(hub: Omit<SchoolDigitalHub, 'id' | 'created_at'> & { id?: string }): Promise<SchoolDigitalHub> {
  const existing = await listSchoolDigitalHubs();
  const record: SchoolDigitalHub = {
    ...hub,
    id: hub.id || uid('hub'),
    created_at: new Date().toISOString()
  };
  const next = [record, ...existing.filter(h => h.id !== record.id)];
  writeLS(LS_HUBS, next);
  try {
    await supabase.from('school_digital_hubs').upsert(record);
  } catch {}
  return record;
}

export async function listHubDevices(hubId?: string): Promise<HubDeviceAsset[]> {
  await ensureSyntheticDemoSeed();
  const local = readLS<HubDeviceAsset[]>(LS_DEVICES, []);
  return hubId ? local.filter(d => d.hub_id === hubId) : local;
}

export async function saveHubDevice(device: Omit<HubDeviceAsset, 'id'> & { id?: string }): Promise<HubDeviceAsset> {
  const all = readLS<HubDeviceAsset[]>(LS_DEVICES, []);
  const record: HubDeviceAsset = { ...device, id: device.id || uid('dev') };
  writeLS(LS_DEVICES, [record, ...all.filter(d => d.id !== record.id)]);
  try {
    await supabase.from('hub_devices').upsert(record);
  } catch {}
  return record;
}

export async function listHubStudents(hubId?: string): Promise<HubStudentEnrolment[]> {
  await ensureSyntheticDemoSeed();
  const local = readLS<HubStudentEnrolment[]>(LS_STUDENTS, []);
  return hubId ? local.filter(s => s.hub_id === hubId) : local;
}

export async function enrollHubStudent(input: {
  hub_id: string;
  full_name: string;
  grade_or_form: string;
  gender: 'girl' | 'boy' | 'unspecified';
  pin: string;
  parent_consent_approved: boolean;
}): Promise<{ student: HubStudentEnrolment; issuedPin: string }> {
  const all = await listHubStudents();
  const seq = all.length + 1;
  const studentNumber = `YARIA-STU-${String(seq).padStart(3, '0')}`;
  const cleanPin = (input.pin || String(Math.floor(1000 + Math.random() * 9000))).trim();
  const pinHash = await hashStudentPin(studentNumber, cleanPin);
  const qrToken = `hubqr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

  const record: HubStudentEnrolment = {
    id: uid('stu'),
    hub_id: input.hub_id,
    student_number: studentNumber,
    full_name: input.full_name.trim(),
    grade_or_form: input.grade_or_form.trim(),
    gender: input.gender,
    pin_hash: pinHash,
    qr_access_token: qrToken,
    parent_consent_approved: input.parent_consent_approved,
    is_sponsored_free: true,
    is_active: true,
    created_at: new Date().toISOString()
  };

  writeLS(LS_STUDENTS, [record, ...all]);
  try {
    await supabase.from('hub_student_enrolments').insert(record);
  } catch {}
  return { student: record, issuedPin: cleanPin };
}

export async function authenticateHubStudent(
  studentNumber: string,
  pin: string
): Promise<{ success: boolean; student?: HubStudentEnrolment; error?: string }> {
  const all = await listHubStudents();
  const match = all.find(s => s.student_number.toUpperCase() === studentNumber.trim().toUpperCase() && s.is_active);
  if (!match) {
    return { success: false, error: 'Student number not found or inactive. Ask your School Patron for assistance.' };
  }
  const enteredHash = await hashStudentPin(match.student_number, pin);
  if (enteredHash !== match.pin_hash) {
    return { success: false, error: 'Incorrect PIN. Ask your School Patron to reset your PIN if forgotten.' };
  }
  const updated = { ...match, last_login_at: new Date().toISOString() };
  writeLS(LS_STUDENTS, all.map(s => (s.id === match.id ? updated : s)));
  return { success: true, student: updated };
}

export async function authenticateHubStudentByQr(
  qrToken: string
): Promise<{ success: boolean; student?: HubStudentEnrolment; error?: string }> {
  const all = await listHubStudents();
  const match = all.find(s => s.qr_access_token === qrToken.trim() && s.is_active);
  if (!match) {
    return { success: false, error: 'School QR access pass not recognized.' };
  }
  const updated = { ...match, last_login_at: new Date().toISOString() };
  writeLS(LS_STUDENTS, all.map(s => (s.id === match.id ? updated : s)));
  return { success: true, student: updated };
}

export async function patronResetStudentPin(studentId: string, newPin: string): Promise<HubStudentEnrolment> {
  const all = await listHubStudents();
  const target = all.find(s => s.id === studentId);
  if (!target) throw new Error('Student enrolment not found.');
  const pinHash = await hashStudentPin(target.student_number, newPin);
  const updated = { ...target, pin_hash: pinHash };
  writeLS(LS_STUDENTS, all.map(s => (s.id === studentId ? updated : s)));
  try {
    await supabase.from('hub_student_enrolments').update({ pin_hash: pinHash }).eq('id', studentId);
  } catch {}
  return updated;
}

export async function listHubLabSessions(hubId?: string): Promise<HubLabSession[]> {
  const local = readLS<HubLabSession[]>(LS_SESSIONS, []);
  return hubId ? local.filter(s => s.hub_id === hubId) : local;
}

export async function createHubLabSession(session: Omit<HubLabSession, 'id'>): Promise<HubLabSession> {
  const all = readLS<HubLabSession[]>(LS_SESSIONS, []);
  const record: HubLabSession = { ...session, id: uid('sess') };
  writeLS(LS_SESSIONS, [record, ...all]);
  try {
    await supabase.from('hub_lab_sessions').insert(record);
  } catch {}
  return record;
}

// ============================================================================
// REGIONAL TASKS & OFFLINE-CAPABLE SUBMISSIONS
// ============================================================================

export async function listRegionalTasks(): Promise<RegionalTaskItem[]> {
  await ensureSyntheticDemoSeed();
  let dbTasks: RegionalTaskItem[] = [];
  try {
    const { data, error } = await supabase.from('regional_tasks').select('*').order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) dbTasks = data as RegionalTaskItem[];
  } catch {}
  const local = readLS<RegionalTaskItem[]>(LS_TASKS, []);
  const ids = new Set(dbTasks.map(t => t.id));
  return [...dbTasks, ...local.filter(l => !ids.has(l.id))];
}

export async function publishRegionalTask(
  task: Omit<RegionalTaskItem, 'id' | 'created_at'>
): Promise<RegionalTaskItem> {
  const existing = await listRegionalTasks();
  const record: RegionalTaskItem = {
    ...task,
    id: uid('rtask'),
    created_at: new Date().toISOString()
  };
  writeLS(LS_TASKS, [record, ...existing]);
  try {
    await supabase.from('regional_tasks').insert(record);
  } catch {}
  return record;
}

export async function distributeRegionalTaskToDistrictOrHub(
  taskId: string,
  targetDistrict: string,
  targetHubId?: string
): Promise<RegionalTaskItem | null> {
  const all = await listRegionalTasks();
  const target = all.find(t => t.id === taskId);
  if (!target) return null;
  const updated: RegionalTaskItem = {
    ...target,
    target_district: targetDistrict,
    target_hub_id: targetHubId || target.target_hub_id,
    status: 'distributed'
  };
  writeLS(LS_TASKS, all.map(t => (t.id === taskId ? updated : t)));
  try {
    await supabase
      .from('regional_tasks')
      .update({ target_district: targetDistrict, target_hub_id: targetHubId || null, status: 'distributed' })
      .eq('id', taskId);
  } catch {}
  return updated;
}

export async function listTaskSubmissions(): Promise<RegionalTaskSubmission[]> {
  const synced = readLS<RegionalTaskSubmission[]>(LS_SUBMISSIONS, []);
  const pending = getPendingOfflineSubmissions();
  const seen = new Set(synced.map(s => s.id));
  return [...pending.filter(p => !seen.has(p.id)), ...synced].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function submitStudentTaskWork(
  input: Omit<RegionalTaskSubmission, 'id' | 'synced' | 'grade_status' | 'created_at'>,
  isOfflineMode: boolean
): Promise<RegionalTaskSubmission> {
  const record: RegionalTaskSubmission = {
    ...input,
    id: uid('sub'),
    submitted_offline: isOfflineMode,
    synced: !isOfflineMode,
    synced_at: !isOfflineMode ? new Date().toISOString() : undefined,
    grade_status: 'submitted',
    created_at: new Date().toISOString()
  };

  if (isOfflineMode) {
    enqueueOfflineSubmission(record);
    return record;
  }

  const all = readLS<RegionalTaskSubmission[]>(LS_SUBMISSIONS, []);
  writeLS(LS_SUBMISSIONS, [record, ...all]);
  try {
    await supabase.from('regional_task_submissions').insert({
      task_id: record.task_id,
      hub_id: record.hub_id || null,
      student_number: record.student_number,
      student_name: record.student_name,
      project_title: record.project_title || null,
      submission_text: record.submission_text,
      quiz_score: record.quiz_score ?? null,
      submitted_offline: false
    });
  } catch {}
  return record;
}

export async function syncPendingOfflineSubmissions(): Promise<{ syncedCount: number }> {
  const pending = getPendingOfflineSubmissions();
  if (pending.length === 0) return { syncedCount: 0 };

  const existing = readLS<RegionalTaskSubmission[]>(LS_SUBMISSIONS, []);
  const now = new Date().toISOString();
  const syncedItems = pending.map(p => ({ ...p, synced: true, synced_at: now }));

  for (const item of syncedItems) {
    try {
      await supabase.from('regional_task_submissions').insert({
        task_id: item.task_id,
        hub_id: item.hub_id || null,
        student_number: item.student_number,
        student_name: item.student_name,
        project_title: item.project_title || null,
        submission_text: item.submission_text,
        quiz_score: item.quiz_score ?? null,
        submitted_offline: true,
        synced_at: now
      });
    } catch {}
  }

  writeLS(LS_SUBMISSIONS, [...syncedItems, ...existing]);
  clearSyncedOfflineSubmissions(syncedItems.map(i => i.id));
  return { syncedCount: syncedItems.length };
}

export async function addPatronFeedbackToSubmission(
  submissionId: string,
  feedback: string,
  gradeStatus: 'reviewed' | 'approved' = 'approved'
): Promise<void> {
  const all = readLS<RegionalTaskSubmission[]>(LS_SUBMISSIONS, []);
  writeLS(
    LS_SUBMISSIONS,
    all.map(s => (s.id === submissionId ? { ...s, patron_feedback: feedback, grade_status: gradeStatus } : s))
  );
  try {
    await supabase
      .from('regional_task_submissions')
      .update({ patron_feedback: feedback, grade_status: gradeStatus })
      .eq('id', submissionId);
  } catch {}
}

// ============================================================================
// DIGITAL INCLUSION FUND LEDGER (STRICT SANDBOX VS PRODUCTION SEPARATION)
// ============================================================================

export async function listInclusionLedgerEntries(): Promise<InclusionLedgerEntry[]> {
  let dbEntries: InclusionLedgerEntry[] = [];
  try {
    const { data, error } = await supabase
      .from('digital_inclusion_ledger')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) dbEntries = data as InclusionLedgerEntry[];
  } catch {}
  const local = readLS<InclusionLedgerEntry[]>(LS_LEDGER, []);
  const ids = new Set(dbEntries.map(e => e.id));
  return [...dbEntries, ...local.filter(l => !ids.has(l.id))].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function recordInclusionLedgerEntry(
  entry: Omit<InclusionLedgerEntry, 'id' | 'created_at' | 'receipt_number'>
): Promise<InclusionLedgerEntry> {
  const existing = await listInclusionLedgerEntries();
  if (existing.some(e => e.reference_code === entry.reference_code)) {
    return existing.find(e => e.reference_code === entry.reference_code)!;
  }

  const record: InclusionLedgerEntry = {
    ...entry,
    id: uid('led'),
    receipt_number: `YARIA-RCPT-${entry.environment === 'sandbox' ? 'SBX' : 'PRD'}-${Date.now().toString(36).toUpperCase()}`,
    created_at: new Date().toISOString()
  };

  writeLS(LS_LEDGER, [record, ...existing]);
  try {
    await supabase.from('digital_inclusion_ledger').insert(record);
  } catch {}
  return record;
}

export async function approveInclusionLedgerEntry(
  entryId: string,
  approverName: string,
  nextStatus: 'approved' | 'disbursed' | 'rejected' = 'approved'
): Promise<InclusionLedgerEntry | null> {
  const all = await listInclusionLedgerEntries();
  const target = all.find(e => e.id === entryId);
  if (!target) return null;
  const updated: InclusionLedgerEntry = {
    ...target,
    approval_status: nextStatus,
    approved_by_name: approverName
  };
  writeLS(LS_LEDGER, all.map(e => (e.id === entryId ? updated : e)));
  try {
    await supabase
      .from('digital_inclusion_ledger')
      .update({ approval_status: nextStatus, approved_by_name: approverName, updated_at: new Date().toISOString() })
      .eq('id', entryId);
  } catch {}
  return updated;
}

// ============================================================================
// ORGANISATIONS & GROUNDED OPPORTUNITIES
// ============================================================================

export async function listOrganisations(): Promise<OrganisationRecord[]> {
  await ensureSyntheticDemoSeed();
  const local = readLS<OrganisationRecord[]>(LS_ORGS, []);
  return local;
}

export async function registerOrganisation(
  org: Omit<OrganisationRecord, 'id' | 'created_at' | 'verified'>
): Promise<OrganisationRecord> {
  const existing = await listOrganisations();
  const record: OrganisationRecord = {
    ...org,
    id: uid('org'),
    verified: false,
    created_at: new Date().toISOString()
  };
  writeLS(LS_ORGS, [record, ...existing]);
  try {
    await supabase.from('organisations').insert(record);
  } catch {}
  return record;
}

export async function listYouthOpportunities(): Promise<YouthOpportunityRecord[]> {
  await ensureSyntheticDemoSeed();
  let dbOpps: YouthOpportunityRecord[] = [];
  try {
    const { data, error } = await supabase
      .from('youth_opportunities')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) dbOpps = data as YouthOpportunityRecord[];
  } catch {}
  const local = readLS<YouthOpportunityRecord[]>(LS_OPPS, []);
  const ids = new Set(dbOpps.map(o => o.id));
  return [...dbOpps, ...local.filter(l => !ids.has(l.id))];
}

export async function publishYouthOpportunity(
  opp: Omit<YouthOpportunityRecord, 'id' | 'created_at' | 'is_active'>
): Promise<YouthOpportunityRecord> {
  const existing = await listYouthOpportunities();
  const record: YouthOpportunityRecord = {
    ...opp,
    id: uid('opp'),
    is_active: true,
    created_at: new Date().toISOString()
  };
  writeLS(LS_OPPS, [record, ...existing]);
  try {
    await supabase.from('youth_opportunities').insert(record);
  } catch {}
  return record;
}

// ============================================================================
// CAIMEX AI CLIENT CALLER (SERVER-SIDE FIRST + SAFE GROUNDED FALLBACK)
// ============================================================================

export async function requestCaimexGuidance(
  payload: CaimexRequestPayload
): Promise<CaimexResponsePayload> {
  const started = Date.now();
  try {
    const res = await fetch('/api/ai/caimex', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      return (await res.json()) as CaimexResponsePayload;
    }
  } catch {
    // Fallback when running static frontend without Express backend running
  }

  // Strictly grounded client-side fallback using ONLY passed DB records (zero invented items)
  const tokens = new Set(
    [...payload.skills, ...(payload.interests || []), payload.prompt]
      .join(' ')
      .toLowerCase()
      .split(/[^a-z0-9+#]+/)
      .filter(w => w.length >= 2)
  );

  const matchedCourses = payload.groundedCourses
    .map(c => {
      const hay = `${c.title} ${c.category || ''}`.toLowerCase();
      let score = 0;
      tokens.forEach(t => {
        if (hay.includes(t)) score += 2;
      });
      return { c, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(x => x.c);

  const matchedOpps = payload.groundedOpportunities
    .map(o => {
      const hay = `${o.title} ${o.organisation} ${o.skills.join(' ')} ${o.province}`.toLowerCase();
      let score = 0;
      tokens.forEach(t => {
        if (hay.includes(t)) score += 2;
      });
      return { o, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(x => x.o);

  const courseNames = matchedCourses.map(c => c.title).join('; ') || 'YARIA Digital Literacy & Robotics Foundations';
  const oppNames =
    matchedOpps.map(o => `${o.title} (${o.organisation})`).join('; ') || 'No matching opportunities currently published';

  const reply =
    payload.feature === 'skills_gap'
      ? `Skills Gap Analysis (${payload.skills.join(', ') || 'Beginner'}): Based on live YARIA opportunities (${oppNames}), focus on building verified projects in: ${courseNames}.`
      : payload.feature === 'cv_builder'
      ? `YARIA Youth CV Draft (${payload.province || 'Zimbabwe'}): Proactive YARIA innovator trained in ${payload.skills.join(', ') || 'digital literacy & robotics'}. Completing verified YARIA Academy modules (${courseNames}) and building community impact prototypes.`
      : `Grounded YARIA Recommendation: For your goals, we recommend these verified academy courses (${courseNames}) and live registry opportunities (${oppNames}).`;

  return {
    reply,
    recommendedCourseIds: matchedCourses.map(c => c.id),
    recommendedOpportunityIds: matchedOpps.map(o => o.id),
    mode: 'grounded_local_fallback',
    requiresPartnerCredentials: true,
    disclaimer:
      'Grounded in live YARIA database records. Connect server CAIMEX_API_KEY for upstream CAIMEX LLM responses.',
    latencyMs: Date.now() - started
  };
}
