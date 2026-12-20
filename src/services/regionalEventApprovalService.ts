import { supabase } from '../lib/supabase';
import { RegionalScopeLevel } from '../types/yariaEcosystem';
import { saveEventItem } from '../constants/eventsData';

export type EventApprovalStage =
  | 'pending_provincial_approval'
  | 'pending_national_approval'
  | 'approved'
  | 'rejected';

export interface CoordinatorScopeActor {
  level: RegionalScopeLevel | 'chapter' | 'member';
  province?: string;
  district?: string;
  school?: string;
  label?: string;
  email?: string;
  name?: string;
}

export interface ScopedMemberProfile {
  id: string;
  display_name?: string;
  email?: string;
  phone_number?: string;
  role?: string;
  province?: string;
  district?: string;
  school_institution?: string;
  chapter_name?: string;
  created_at?: string;
}

export interface RegionalEventProposal {
  id: string;
  title: string;
  description: string;
  event_date: string;
  location: string;
  category: string;
  province: string;
  district?: string;
  chapter_id?: string;
  chapter_name?: string;
  expected_attendance: number;
  submitted_by_name: string;
  submitted_by_email: string;
  submitted_by_level: RegionalScopeLevel | 'chapter' | 'member';
  approval_status: EventApprovalStage;
  approved_by_name?: string;
  approved_by_email?: string;
  approved_by_level?: RegionalScopeLevel;
  approval_notes?: string;
  approved_at?: string;
  published_event_id?: string;
  created_at: string;
  updated_at: string;
}

export interface EventAuditEntry {
  id: string;
  event_id: string;
  event_title: string;
  event_date: string;
  chapter_id?: string;
  chapter_name?: string;
  province: string;
  district?: string;
  category: string;
  approval_status: EventApprovalStage;
  approved_by_name?: string;
  attendance_count: number;
  successes_summary: string;
  challenges_summary: string;
  logged_by_name: string;
  logged_at: string;
}

const PROPOSALS_KEY = 'yara_regional_event_proposals_v1';
const AUDIT_LOG_KEY = 'yara_event_audit_entries_v1';

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {}
}

function norm(value?: string | null): string {
  return String(value || '').trim().toLowerCase();
}

/**
 * Strictly restricts visible members to the coordinator's geographic scope.
 * Provincial coordinators NEVER see national members outside their province.
 * District coordinators NEVER see members outside their district.
 */
export function filterMembersForCoordinatorScope(
  members: ScopedMemberProfile[],
  actor: CoordinatorScopeActor
): ScopedMemberProfile[] {
  if (actor.level === 'national') {
    if (actor.province) {
      const targetProv = norm(actor.province);
      return members.filter((m) => norm(m.province) === targetProv);
    }
    return members;
  }

  if (actor.level === 'provincial') {
    const targetProv = norm(actor.province);
    if (!targetProv) return [];
    return members.filter((m) => norm(m.province) === targetProv);
  }

  if (actor.level === 'district') {
    const targetProv = norm(actor.province);
    const targetDist = norm(actor.district);
    if (!targetProv || !targetDist) return [];
    return members.filter(
      (m) => norm(m.province) === targetProv && norm(m.district) === targetDist
    );
  }

  if (actor.level === 'school_patron') {
    const targetSchool = norm(actor.school);
    if (!targetSchool) return [];
    return members.filter((m) => norm(m.school_institution) === targetSchool);
  }

  return [];
}

/**
 * Hierarchical Event Approval Routing:
 * - District coordinators / chapters / members -> must be approved by Provincial Leaders first
 * - Provincial leaders -> must be approved by National Leaders first
 * - National leaders -> approved immediately
 */
export function determineInitialEventApprovalStatus(
  submitterLevel: CoordinatorScopeActor['level']
): EventApprovalStage {
  if (submitterLevel === 'national') return 'approved';
  if (submitterLevel === 'provincial') return 'pending_national_approval';
  return 'pending_provincial_approval';
}

export function canActorApproveEventProposal(
  actor: CoordinatorScopeActor,
  proposal: Pick<RegionalEventProposal, 'approval_status' | 'province' | 'district'>
): boolean {
  if (proposal.approval_status === 'approved' || proposal.approval_status === 'rejected') {
    return false;
  }

  // National admins can approve both provincial-level requests and escalated district requests
  if (actor.level === 'national') {
    return true;
  }

  // Provincial coordinators can ONLY approve district/chapter requests in their own province
  if (
    actor.level === 'provincial' &&
    proposal.approval_status === 'pending_provincial_approval' &&
    norm(actor.province) !== '' &&
    norm(actor.province) === norm(proposal.province)
  ) {
    return true;
  }

  return false;
}

export function getApprovalStageLabel(status: EventApprovalStage): string {
  switch (status) {
    case 'pending_provincial_approval':
      return 'Awaiting Provincial Approval';
    case 'pending_national_approval':
      return 'Awaiting National Approval';
    case 'approved':
      return 'Approved & Audited';
    case 'rejected':
      return 'Declined';
    default:
      return status;
  }
}

export async function listRegionalEventProposals(): Promise<RegionalEventProposal[]> {
  const local = readLocal<RegionalEventProposal[]>(PROPOSALS_KEY, []);
  try {
    const { data, error } = await supabase
      .from('regional_event_proposals')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      const merged = new Map<string, RegionalEventProposal>();
      for (const item of local) merged.set(item.id, item);
      for (const item of data as RegionalEventProposal[]) merged.set(item.id, item);
      return Array.from(merged.values()).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }
  } catch {}
  return local;
}

export async function submitRegionalEventProposal(
  input: Omit<
    RegionalEventProposal,
    'id' | 'approval_status' | 'created_at' | 'updated_at'
  >
): Promise<RegionalEventProposal> {
  const now = new Date().toISOString();
  const initialStatus = determineInitialEventApprovalStatus(input.submitted_by_level);
  const proposal: RegionalEventProposal = {
    ...input,
    id: `evt-prop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    approval_status: initialStatus,
    approved_by_name: initialStatus === 'approved' ? input.submitted_by_name : undefined,
    approved_by_email: initialStatus === 'approved' ? input.submitted_by_email : undefined,
    approved_by_level: initialStatus === 'approved' ? 'national' : undefined,
    approved_at: initialStatus === 'approved' ? now : undefined,
    created_at: now,
    updated_at: now,
  };

  const local = readLocal<RegionalEventProposal[]>(PROPOSALS_KEY, []);
  writeLocal(PROPOSALS_KEY, [proposal, ...local]);

  try {
    await supabase.from('regional_event_proposals').upsert(proposal, { onConflict: 'id' });
  } catch {}

  if (initialStatus === 'approved') {
    await publishApprovedProposalToEventsAndAudit(proposal, {
      name: input.submitted_by_name,
      level: 'national',
    });
  }

  return proposal;
}

export async function reviewRegionalEventProposal(
  proposalId: string,
  decision: 'approve' | 'reject',
  actor: CoordinatorScopeActor,
  notes?: string
): Promise<RegionalEventProposal> {
  const list = await listRegionalEventProposals();
  const existing = list.find((p) => p.id === proposalId);
  if (!existing) {
    throw new Error('Event proposal not found.');
  }

  if (!canActorApproveEventProposal(actor, existing)) {
    throw new Error(
      'Permission denied: You are not authorized to approve this event proposal for its region or hierarchy level.'
    );
  }

  const now = new Date().toISOString();
  const nextStatus: EventApprovalStage = decision === 'approve' ? 'approved' : 'rejected';
  const updated: RegionalEventProposal = {
    ...existing,
    approval_status: nextStatus,
    approved_by_name: actor.name || actor.label || 'Authorized Leader',
    approved_by_email: actor.email,
    approved_by_level:
      actor.level === 'national' || actor.level === 'provincial' ? actor.level : undefined,
    approval_notes: notes?.trim() || undefined,
    approved_at: now,
    updated_at: now,
  };

  const local = readLocal<RegionalEventProposal[]>(PROPOSALS_KEY, []);
  writeLocal(
    PROPOSALS_KEY,
    [updated, ...local.filter((p) => p.id !== updated.id)]
  );

  try {
    await supabase.from('regional_event_proposals').upsert(updated, { onConflict: 'id' });
  } catch {}

  if (nextStatus === 'approved') {
    await publishApprovedProposalToEventsAndAudit(updated, {
      name: updated.approved_by_name || 'Authorized Leader',
      level: updated.approved_by_level || 'provincial',
    });
  }

  return updated;
}

async function publishApprovedProposalToEventsAndAudit(
  proposal: RegionalEventProposal,
  approver: { name: string; level: string }
): Promise<void> {
  // 1. Publish to main Events feed
  try {
    await saveEventItem({
      id: proposal.id,
      title: proposal.title,
      description: `${proposal.description}\n\n[Region: ${proposal.province}${proposal.district ? ` / ${proposal.district}` : ''} • Approved by ${approver.name}]`,
      date: proposal.event_date,
      location: `${proposal.location} (${proposal.province})`,
      image_url: '/images/yaria-rural-hub-1.jpg',
      registration_link: '/events',
      is_upcoming: true,
      category: proposal.category || 'Regional Event',
      created_at: proposal.created_at,
    });
  } catch {}

  // 2. Automatically create an audit entry for Weekly / Monthly / Annual reporting
  await logEventAuditEntry({
    event_id: proposal.id,
    event_title: proposal.title,
    event_date: proposal.event_date,
    chapter_id: proposal.chapter_id,
    chapter_name: proposal.chapter_name,
    province: proposal.province,
    district: proposal.district,
    category: proposal.category,
    approval_status: 'approved',
    approved_by_name: approver.name,
    attendance_count: proposal.expected_attendance || 0,
    successes_summary: 'Event approved through YARIA regional hierarchy and scheduled for transparent tracking.',
    challenges_summary: 'Pending post-event secretary review.',
    logged_by_name: approver.name,
  });
}

export async function listEventAuditEntries(filter?: {
  province?: string;
  chapterId?: string;
  year?: number;
}): Promise<EventAuditEntry[]> {
  let entries = readLocal<EventAuditEntry[]>(AUDIT_LOG_KEY, []);
  try {
    const { data, error } = await supabase
      .from('event_audit_logs')
      .select('*')
      .order('event_date', { ascending: false });
    if (!error && Array.isArray(data)) {
      const merged = new Map<string, EventAuditEntry>();
      for (const e of entries) merged.set(e.id, e);
      for (const e of data as EventAuditEntry[]) merged.set(e.id, e);
      entries = Array.from(merged.values());
    }
  } catch {}

  return entries
    .filter((e) => {
      if (filter?.province && norm(e.province) !== norm(filter.province)) return false;
      if (filter?.chapterId && e.chapter_id !== filter.chapterId) return false;
      if (filter?.year && !String(e.event_date || '').startsWith(String(filter.year))) return false;
      return true;
    })
    .sort((a, b) => String(b.event_date).localeCompare(String(a.event_date)));
}

export async function logEventAuditEntry(
  input: Omit<EventAuditEntry, 'id' | 'logged_at'>
): Promise<EventAuditEntry> {
  const entry: EventAuditEntry = {
    ...input,
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    logged_at: new Date().toISOString(),
  };

  const existing = readLocal<EventAuditEntry[]>(AUDIT_LOG_KEY, []);
  writeLocal(AUDIT_LOG_KEY, [entry, ...existing]);

  try {
    await supabase.from('event_audit_logs').upsert(entry, { onConflict: 'id' });
  } catch {}

  return entry;
}
