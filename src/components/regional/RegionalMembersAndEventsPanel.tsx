import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  CalendarPlus,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  MapPin,
  FileCheck2,
  AlertTriangle,
  Loader2,
  Search,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  CoordinatorScopeActor,
  EventAuditEntry,
  RegionalEventProposal,
  ScopedMemberProfile,
  canActorApproveEventProposal,
  filterMembersForCoordinatorScope,
  getApprovalStageLabel,
  listEventAuditEntries,
  listRegionalEventProposals,
  reviewRegionalEventProposal,
  submitRegionalEventProposal,
} from '../../services/regionalEventApprovalService';

interface Props {
  actor: CoordinatorScopeActor;
  provinces: string[];
  defaultProvince: string;
  defaultDistrict?: string;
}

export default function RegionalMembersAndEventsPanel({
  actor,
  provinces,
  defaultProvince,
  defaultDistrict,
}: Props) {
  const [members, setMembers] = useState<ScopedMemberProfile[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [proposals, setProposals] = useState<RegionalEventProposal[]>([]);
  const [auditEntries, setAuditEntries] = useState<EventAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Plan Regional Event Form
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [eventCategory, setEventCategory] = useState('Robotics Workshop');
  const [eventProvince, setEventProvince] = useState(actor.province || defaultProvince || provinces[0]);
  const [eventDistrict, setEventDistrict] = useState(actor.district || defaultDistrict || '');
  const [expectedAttendance, setExpectedAttendance] = useState(40);
  const [eventDescription, setEventDescription] = useState('');

  useEffect(() => {
    if (actor.province) setEventProvince(actor.province);
    if (actor.district) setEventDistrict(actor.district);
  }, [actor.province, actor.district]);

  const loadRegionalData = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: profileRows }, proposalList, auditList] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, display_name, email, phone_number, role, province, district, school_institution, chapter_name, created_at')
          .order('created_at', { ascending: false }),
        listRegionalEventProposals(),
        listEventAuditEntries(
          actor.level !== 'national' && actor.province ? { province: actor.province } : undefined
        ),
      ]);

      setMembers(
        filterMembersForCoordinatorScope((profileRows || []) as ScopedMemberProfile[], actor)
      );
      setProposals(proposalList);
      setAuditEntries(auditList);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load regional member and event data.' });
    } finally {
      setLoading(false);
    }
  }, [actor]);

  useEffect(() => {
    loadRegionalData();
  }, [loadRegionalData]);

  const filteredMembers = useMemo(() => {
    if (!memberSearch.trim()) return members;
    const q = memberSearch.toLowerCase();
    return members.filter(
      (m) =>
        (m.display_name || '').toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q) ||
        (m.district || '').toLowerCase().includes(q) ||
        (m.school_institution || '').toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  const visibleProposals = useMemo(() => {
    if (actor.level === 'national') return proposals;
    if (!actor.province) return [];
    const targetProv = actor.province.toLowerCase();
    return proposals.filter((p) => {
      if (p.province.toLowerCase() !== targetProv) return false;
      if (actor.level === 'district' && actor.district) {
        return (p.district || '').toLowerCase() === actor.district.toLowerCase();
      }
      return true;
    });
  }, [proposals, actor]);

  const handlePlanEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!eventTitle.trim() || !eventDate || !eventLocation.trim()) {
      setNotice({ type: 'err', text: 'Please fill in the event title, date, and venue.' });
      return;
    }

    const effectiveProvince = actor.level !== 'national' && actor.province ? actor.province : eventProvince;
    const effectiveDistrict = actor.level === 'district' && actor.district ? actor.district : eventDistrict;

    setSubmitting(true);
    try {
      const created = await submitRegionalEventProposal({
        title: eventTitle.trim(),
        description: eventDescription.trim(),
        event_date: eventDate,
        location: eventLocation.trim(),
        category: eventCategory,
        province: effectiveProvince,
        district: effectiveDistrict || undefined,
        expected_attendance: Number(expectedAttendance) || 0,
        submitted_by_name: actor.name || actor.label || 'Coordinator',
        submitted_by_email: actor.email || '',
        submitted_by_level: actor.level,
      });

      setEventTitle('');
      setEventDate('');
      setEventLocation('');
      setEventDescription('');
      setNotice({
        type: 'ok',
        text:
          created.approval_status === 'approved'
            ? `Event "${created.title}" approved, published to Events, and added to the Event Audit Log.`
            : `Event "${created.title}" submitted for ${getApprovalStageLabel(created.approval_status)}.`,
      });
      await loadRegionalData();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to submit event plan.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewProposal = async (proposal: RegionalEventProposal, decision: 'approve' | 'reject') => {
    setNotice(null);
    try {
      const updated = await reviewRegionalEventProposal(
        proposal.id,
        decision,
        actor,
        decision === 'approve'
          ? `Approved by ${actor.label || actor.level}`
          : `Declined by ${actor.label || actor.level}`
      );
      setNotice({
        type: 'ok',
        text:
          decision === 'approve'
            ? `"${updated.title}" approved, published, and logged for Weekly/Monthly/Annual reports.`
            : `"${updated.title}" has been declined.`,
      });
      await loadRegionalData();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to process approval decision.' });
    }
  };

  return (
    <div className="space-y-8 mt-8">
      {notice && (
        <div
          className={`p-4 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* 1. Scoped Regional Members Directory */}
      <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" />
              <h2 className="text-lg font-black text-slate-900">
                Regional Members ({actor.level === 'national' ? actor.province || 'National' : actor.district || actor.province || 'Assigned Scope'})
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-black border border-indigo-200">
                {members.length} Member{members.length === 1 ? '' : 's'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Strict geographic access: coordinators only view members registered within their assigned region.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Filter regional members..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-600 mx-auto" />
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 font-medium">
            No registered members found within your assigned region yet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-2.5">Member</th>
                  <th className="px-6 py-2.5">Role</th>
                  <th className="px-6 py-2.5">Province / District</th>
                  <th className="px-6 py-2.5">School / Chapter</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredMembers.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3">
                      <p className="font-bold text-slate-900">{m.display_name || 'Member'}</p>
                      <p className="text-[11px] text-slate-500">{m.email}</p>
                    </td>
                    <td className="px-6 py-3 capitalize font-semibold text-slate-700">{m.role || 'member'}</td>
                    <td className="px-6 py-3 text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {m.province || '—'}
                        {m.district ? ` / ${m.district}` : ''}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-slate-600">
                      {m.chapter_name || m.school_institution || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 2. Plan Regional Event & Hierarchical Approval Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handlePlanEvent} className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <CalendarPlus className="w-5 h-5 text-blue-600" />
              Plan Regional Event
            </h2>
            <p className="text-xs text-slate-500">
              {actor.level === 'district'
                ? 'District events are routed to your Provincial Leaders for approval before publishing.'
                : actor.level === 'provincial'
                ? 'Provincial events are routed to National Leaders for approval before publishing.'
                : 'National Admin events are approved immediately and added to the Event Audit Log.'}
            </p>
          </div>

          <input
            type="text"
            required
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            placeholder="Event Title (e.g., Mashonaland West Youth Robotics Meetup)"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium outline-none focus:border-blue-500"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium outline-none focus:border-blue-500"
            />
            <select
              value={eventCategory}
              onChange={(e) => setEventCategory(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 outline-none"
            >
              <option>Robotics Workshop</option>
              <option>AI &amp; Coding Bootcamp</option>
              <option>District Competition</option>
              <option>Community Outreach</option>
              <option>Regional Expo</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={actor.level !== 'national' && actor.province ? actor.province : eventProvince}
              disabled={actor.level !== 'national' && Boolean(actor.province)}
              onChange={(e) => setEventProvince(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 outline-none disabled:opacity-70"
            >
              {provinces.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={actor.level === 'district' && actor.district ? actor.district : eventDistrict}
              disabled={actor.level === 'district' && Boolean(actor.district)}
              onChange={(e) => setEventDistrict(e.target.value)}
              placeholder="District (optional for provincial)"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium outline-none disabled:opacity-70"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
              placeholder="Venue / School Host"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium outline-none focus:border-blue-500"
            />
            <input
              type="number"
              min="1"
              value={expectedAttendance}
              onChange={(e) => setExpectedAttendance(Number(e.target.value))}
              placeholder="Expected Attendance"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium outline-none focus:border-blue-500"
            />
          </div>

          <textarea
            rows={3}
            value={eventDescription}
            onChange={(e) => setEventDescription(e.target.value)}
            placeholder="Event objectives, target schools, and expected outcomes..."
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium outline-none focus:border-blue-500 resize-none"
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarPlus className="w-4 h-4" />}
            <span>{submitting ? 'Submitting...' : 'Submit Regional Event Plan'}</span>
          </button>
        </form>

        {/* Hierarchical Approval Queue */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-emerald-600" />
              Regional Event Approvals
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
              {visibleProposals.length} Proposal{visibleProposals.length === 1 ? '' : 's'}
            </span>
          </div>

          {visibleProposals.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
              No event proposals in your region yet.
            </div>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {visibleProposals.map((p) => {
                const canApprove = canActorApproveEventProposal(actor, p);
                return (
                  <div key={p.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-black text-slate-900">{p.title}</p>
                        <p className="text-[11px] text-slate-600">
                          {p.event_date} • {p.location} • {p.province}
                          {p.district ? ` / ${p.district}` : ''}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${
                          p.approval_status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.approval_status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {getApprovalStageLabel(p.approval_status)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Submitted by <strong>{p.submitted_by_name}</strong> ({p.submitted_by_level})
                    </p>
                    {canApprove && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleReviewProposal(p, 'approve')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve &amp; Audit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewProposal(p, 'reject')}
                          className="px-3 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-red-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Decline
                        </button>
                      </div>
                    )}
                    {!canApprove && p.approval_status.startsWith('pending_') && (
                      <p className="text-[11px] text-amber-700 font-semibold flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {p.approval_status === 'pending_provincial_approval'
                          ? 'Waiting for Provincial Coordinator approval.'
                          : 'Waiting for National Admin approval.'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {auditEntries.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Audited Events Feed ({auditEntries.length})
              </p>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {auditEntries.slice(0, 6).map((a) => (
                  <div key={a.id} className="text-[11px] flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-slate-100">
                    <span className="font-bold text-slate-800 truncate">{a.event_title}</span>
                    <span className="text-slate-500 shrink-0 ml-2">{a.event_date}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
