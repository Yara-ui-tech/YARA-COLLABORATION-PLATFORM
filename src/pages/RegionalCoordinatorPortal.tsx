import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Globe2,
  MapPin,
  ShieldCheck,
  Send,
  Share2,
  Users,
  Monitor,
  CheckCircle2,
  AlertTriangle,
  Wifi,
  WifiOff,
  Award,
  Layers,
  Clock,
  ArrowRight
} from 'lucide-react';
import {
  HubStudentEnrolment,
  RegionalScopeLevel,
  RegionalTaskItem,
  RegionalTaskSubmission,
  SchoolDigitalHub
} from '../types/yariaEcosystem';
import {
  canCoordinatorManageTarget,
  distributeRegionalTaskToDistrictOrHub,
  listHubStudents,
  listRegionalTasks,
  listSchoolDigitalHubs,
  listTaskSubmissions,
  publishRegionalTask
} from '../services/yariaEcosystemService';
import { useAuth } from '../components/AuthContext';
import { ASSETS } from '../constants/assets';
import RegionalMembersAndEventsPanel from '../components/regional/RegionalMembersAndEventsPanel';

const ZIMBABWE_PROVINCES = [
  'Mashonaland West',
  'Matabeleland North',
  'Harare',
  'Bulawayo',
  'Manicaland',
  'Mashonaland Central',
  'Mashonaland East',
  'Masvingo',
  'Matabeleland South',
  'Midlands'
];

const ACADEMY_PATHWAYS = [
  'Digital Literacy & Essential Computer Skills',
  'Coding & Web Development',
  'Robotics, Electronics & IoT',
  'Artificial Intelligence & Data Literacy',
  'Graphic Design & Creative Media',
  'Entrepreneurship & Digital Careers'
];

export default function RegionalCoordinatorPortal() {
  const { user, profile } = useAuth();
  const normalizedRole = String(profile?.role || user?.user_metadata?.role || '').toLowerCase().trim();
  const isMasterAdmin =
    normalizedRole === 'admin' ||
    user?.email === 'manongwasimbarashe394@gmail.com' ||
    user?.email === 'goyaracorp@gmail.com';

  const [selectedProvinceFilter, setSelectedProvinceFilter] = useState<string>('All');
  const [hubs, setHubs] = useState<SchoolDigitalHub[]>([]);
  const [students, setStudents] = useState<HubStudentEnrolment[]>([]);
  const [tasks, setTasks] = useState<RegionalTaskItem[]>([]);
  const [submissions, setSubmissions] = useState<RegionalTaskSubmission[]>([]);

  // Publish Task Form
  const [title, setTitle] = useState('');
  const [taskType, setTaskType] = useState<RegionalTaskItem['task_type']>('learning_challenge');
  const [pathway, setPathway] = useState(ACADEMY_PATHWAYS[2]);
  const [targetProvince, setTargetProvince] = useState(profile?.province || 'Harare');
  const [targetDistrict, setTargetDistrict] = useState(profile?.district || '');
  const [targetHubId, setTargetHubId] = useState('');
  const [deadline, setDeadline] = useState('');
  const [description, setDescription] = useState('');
  const [statusNotice, setStatusNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const actor = useMemo(() => {
    if (isMasterAdmin) {
      return {
        label:
          selectedProvinceFilter === 'All'
            ? 'Master Admin — National Scope (All Zimbabwe)'
            : `Master Admin — Filtered to ${selectedProvinceFilter}`,
        level: 'national' as RegionalScopeLevel,
        province: selectedProvinceFilter === 'All' ? undefined : selectedProvinceFilter
      };
    }
    if (normalizedRole === 'district_coordinator') {
      return {
        label: `District Coordinator — ${profile?.district || 'Assigned District'} (${profile?.province || 'Province'})`,
        level: 'district' as RegionalScopeLevel,
        province: profile?.province || undefined,
        district: profile?.district || undefined
      };
    }
    if (normalizedRole === 'school_patron') {
      return {
        label: `School Patron — ${profile?.school_institution || 'Assigned Hub'}`,
        level: 'school_patron' as RegionalScopeLevel,
        province: profile?.province || undefined,
        district: profile?.district || undefined
      };
    }
    return {
      label: `Regional Coordinator — ${profile?.province || 'Assigned Province'}`,
      level: 'provincial' as RegionalScopeLevel,
      province: profile?.province || undefined
    };
  }, [isMasterAdmin, normalizedRole, profile?.province, profile?.district, profile?.school_institution, selectedProvinceFilter]);

  const loadData = useCallback(async () => {
    const [hubList, studentList, taskList, subList] = await Promise.all([
      listSchoolDigitalHubs(),
      listHubStudents(),
      listRegionalTasks(),
      listTaskSubmissions()
    ]);
    setHubs(hubList);
    setStudents(studentList);
    setTasks(taskList);
    setSubmissions(subList);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Hubs visible within the active actor's geographic boundary
  const scopedHubs = useMemo(
    () =>
      hubs.filter(h => {
        if (isMasterAdmin && selectedProvinceFilter !== 'All' && h.province !== selectedProvinceFilter) {
          return false;
        }
        return canCoordinatorManageTarget(actor, {
          province: h.province,
          district: h.district,
          hubId: h.id
        });
      }),
    [hubs, actor, isMasterAdmin, selectedProvinceFilter]
  );

  const scopedHubIds = useMemo(() => new Set(scopedHubs.map(h => h.id)), [scopedHubs]);

  const scopedStudents = useMemo(
    () => students.filter(s => scopedHubIds.has(s.hub_id)),
    [students, scopedHubIds]
  );

  const scopedSubmissions = useMemo(
    () => submissions.filter(s => !s.hub_id || scopedHubIds.has(s.hub_id)),
    [submissions, scopedHubIds]
  );

  const totalComputers = scopedHubs.reduce((sum, h) => sum + (h.computers_deployed || 0), 0);
  const activeStudentsCount = scopedStudents.filter(s => Boolean(s.last_login_at)).length;
  const girlsCount = scopedStudents.filter(s => s.gender === 'girl').length;

  const handlePublishTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);

    if (!title.trim() || !description.trim()) {
      setStatusNotice({ type: 'err', text: 'Please enter a title and clear instructions for learners.' });
      return;
    }

    // Strict Geographic Permission Boundary Check
    const allowed = canCoordinatorManageTarget(actor, {
      province: targetProvince,
      district: targetDistrict || undefined,
      hubId: targetHubId || undefined
    });

    if (!allowed) {
      setStatusNotice({
        type: 'err',
        text: `Permission Denied: ${actor.label} cannot publish outside its assigned geographic scope (${actor.province || 'National'}${actor.district ? ` / ${actor.district}` : ''}).`
      });
      return;
    }

    await publishRegionalTask({
      title: title.trim(),
      task_type: taskType,
      description: description.trim(),
      pathway,
      published_by_level: actor.level,
      published_by_name: profile?.display_name ? `${profile.display_name} (${actor.label})` : actor.label,
      target_province: targetProvince,
      target_district: targetDistrict || undefined,
      target_hub_id: targetHubId || undefined,
      deadline: deadline || undefined,
      status: targetHubId ? 'distributed' : 'published',
      is_sample_data: false
    });

    setTitle('');
    setDescription('');
    setStatusNotice({
      type: 'ok',
      text: `Published "${title.trim()}" to ${targetProvince}${targetDistrict ? ` › ${targetDistrict}` : ''}. Rural school hubs can cache it for offline learning.`
    });
    await loadData();
  };

  const handleDistributeToMakonde = async (task: RegionalTaskItem, hub: SchoolDigitalHub) => {
    setStatusNotice(null);
    const allowed = canCoordinatorManageTarget(actor, {
      province: hub.province,
      district: hub.district,
      hubId: hub.id
    });
    if (!allowed) {
      setStatusNotice({
        type: 'err',
        text: `Scope Violation: ${actor.label} is not authorized to distribute tasks to ${hub.school_name} (${hub.province} / ${hub.district}).`
      });
      return;
    }
    await distributeRegionalTaskToDistrictOrHub(task.id, hub.district, hub.id);
    setStatusNotice({
      type: 'ok',
      text: `Distributed "${task.title}" directly to ${hub.school_name} (${hub.hub_code}) for supervised lab sessions.`
    });
    await loadData();
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Header */}
      <div className="bg-[#04183B] text-white py-12 px-4 sm:px-6 lg:px-8 border-b border-blue-900">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/30 text-cyan-200 text-xs font-bold uppercase tracking-wider">
              <Globe2 className="w-3.5 h-3.5" />
              National › Provincial › District › School Patron Hierarchy
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
              YARIA Regional Coordination Portal
            </h1>
            <p className="text-blue-200 text-sm sm:text-base">
              Delegated multi-tier governance across Zimbabwe's provinces, districts, and school digital hubs. Publish
              tasks, competitions, and learning challenges with strict geographic scope enforcement.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/digital-hub"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-bold border border-white/15 transition"
            >
              <Monitor className="w-4 h-4" />
              School Digital Hubs
            </Link>
            <Link
              to="/inclusion-fund"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-black transition"
            >
              Inclusion Fund Impact
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 space-y-8">
        {/* Role Scope & Province Filter Bar */}
        <div className="bg-white rounded-2xl shadow-md border border-slate-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Governance Scope</div>
              <div className="text-sm font-black text-slate-900">{actor.label}</div>
              <p className="text-xs text-slate-500">
                Geographic permissions are enforced automatically based on your verified role and assigned province/district.
              </p>
            </div>
          </div>
          {isMasterAdmin && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-600">Province Filter:</label>
              <select
                value={selectedProvinceFilter}
                onChange={e => {
                  const val = e.target.value;
                  setSelectedProvinceFilter(val);
                  if (val !== 'All') setTargetProvince(val);
                }}
                className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-slate-50 text-slate-800"
              >
                <option value="All">All Provinces (National)</option>
                {ZIMBABWE_PROVINCES.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Multi-tier Live Analytics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
              <span>Hubs in Scope</span>
              <MapPin className="w-4 h-4 text-blue-600" />
            </div>
            <div className="mt-2 text-3xl font-black text-slate-900">{scopedHubs.length}</div>
            <div className="mt-1 text-xs text-slate-600">
              Registered school digital hubs
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
              <span>Computers Deployed</span>
              <Monitor className="w-4 h-4 text-cyan-600" />
            </div>
            <div className="mt-2 text-3xl font-black text-slate-900">{totalComputers}</div>
            <div className="mt-1 text-xs text-slate-600">Shared lab workstations (10 / 15 / 20 tiers)</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
              <span>Enrolled / Active Youth</span>
              <Users className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="mt-2 text-3xl font-black text-slate-900">
              {scopedStudents.length}{' '}
              <span className="text-base font-bold text-emerald-600">({activeStudentsCount} active)</span>
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Girls representation: {scopedStudents.length ? Math.round((girlsCount / scopedStudents.length) * 100) : 0}%
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase">
              <span>Tasks & Submissions</span>
              <Award className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-2 text-3xl font-black text-slate-900">
              {tasks.length} <span className="text-base font-bold text-indigo-600">/ {scopedSubmissions.length}</span>
            </div>
            <div className="mt-1 text-xs text-slate-600">
              {scopedSubmissions.filter(s => s.submitted_offline).length} submitted offline & synced
            </div>
          </div>
        </div>

        {statusNotice && (
          <div
            className={`rounded-2xl p-4 border flex items-start gap-3 text-sm font-medium ${
              statusNotice.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {statusNotice.type === 'ok' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            )}
            <span>{statusNotice.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Publish Task / Challenge Form */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Send className="w-5 h-5 text-indigo-600" />
              <h2 className="text-lg font-black text-slate-900">Publish Regional Task or Challenge</h2>
            </div>
            <form onSubmit={handlePublishTask} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="e.g., Mashonaland West Solar Agri-Tech Challenge"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Type</label>
                  <select
                    value={taskType}
                    onChange={e => setTaskType(e.target.value as RegionalTaskItem['task_type'])}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="learning_challenge">Learning Challenge</option>
                    <option value="task">Weekly Lab Task</option>
                    <option value="competition">Regional Competition</option>
                    <option value="announcement">Announcement</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Deadline</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={e => setDeadline(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Academy Pathway</label>
                <select
                  value={pathway}
                  onChange={e => setPathway(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {ACADEMY_PATHWAYS.map(p => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Target Province</label>
                  <select
                    value={targetProvince}
                    onChange={e => setTargetProvince(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {ZIMBABWE_PROVINCES.map(p => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Target District (Optional)</label>
                  <input
                    type="text"
                    value={targetDistrict}
                    onChange={e => setTargetDistrict(e.target.value)}
                    placeholder="e.g., Makonde"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Target Specific Hub (Optional)</label>
                <select
                  value={targetHubId}
                  onChange={e => setTargetHubId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="">All hubs in province / district</option>
                  {hubs.map(h => (
                    <option key={h.id} value={h.id}>
                      {h.school_name} ({h.province} · {h.district})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Instructions (Offline-Friendly)</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Describe what learners should design, code, or submit in their school lab..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#04183B] hover:bg-blue-900 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
              >
                <Send className="w-4 h-4" />
                Publish Within Scope
              </button>
            </form>
          </div>

          {/* Active Tasks + Cascade Distribution + Hubs Status */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Layers className="w-5 h-5 text-blue-600" />
                  <h2 className="text-lg font-black text-slate-900">Regional Tasks & Cascade Distribution</h2>
                </div>
                <span className="text-xs font-bold text-slate-500">{tasks.length} total</span>
              </div>
              <div className="space-y-3">
                {tasks.map(task => (
                  <div
                    key={task.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[11px] font-bold uppercase">
                          {task.task_type.replace('_', ' ')}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 text-[11px] font-bold">
                          {task.published_by_level}
                        </span>
                        {task.is_sample_data && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold">
                            SAMPLE DATA
                          </span>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          task.status === 'distributed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {task.status.toUpperCase()}
                      </span>
                    </div>
                    <h3 className="font-bold text-slate-900 text-sm">{task.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{task.description}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {task.target_province || 'National'}
                        {task.target_district ? ` › ${task.target_district}` : ''}
                      </span>
                      {task.deadline && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          Due {task.deadline}
                        </span>
                      )}
                    </div>
                    {scopedHubs.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                        {scopedHubs.map(h => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => handleDistributeToMakonde(task, h)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-indigo-500 text-xs font-bold text-slate-700 hover:text-indigo-700 transition"
                          >
                            <Share2 className="w-3 h-3" />
                            Distribute to {h.hub_code}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Hubs Connectivity & Readiness Table */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
              <h2 className="text-lg font-black text-slate-900">School Digital Hubs in Your Scope</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative rounded-xl overflow-hidden h-36 border border-slate-200">
                  <img
                    src={ASSETS.YARIA_ECOSYSTEM.FULL_SCHOOL_LAB}
                    alt="Full rural school computer lab"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex items-end p-3">
                    <span className="text-xs font-bold text-white">District School Labs (10–20 Workstations)</span>
                  </div>
                </div>
                <div className="relative rounded-xl overflow-hidden h-36 border border-slate-200">
                  <img
                    src={ASSETS.YARIA_ECOSYSTEM.PATRON_MENTORING}
                    alt="School patron guiding student at desktop workstation"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex items-end p-3">
                    <span className="text-xs font-bold text-white">Patron-Supervised Weekly Sessions</span>
                  </div>
                </div>
              </div>
              <div className="space-y-3">
                {scopedHubs.map(hub => (
                  <div
                    key={hub.id}
                    className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-slate-900 text-sm">{hub.school_name}</span>
                        <span className="text-[11px] font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                          {hub.hub_code}
                        </span>
                        {hub.is_sample_data && (
                          <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                            SAMPLE
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {hub.province} › {hub.district} · {hub.computers_deployed} PCs ({hub.computer_tier}-PC tier) · Patron:{' '}
                        {hub.patron_name}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                          hub.connectivity_status === 'online'
                            ? 'bg-emerald-100 text-emerald-800'
                            : hub.connectivity_status === 'intermittent'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {hub.connectivity_status === 'offline' ? (
                          <WifiOff className="w-3.5 h-3.5" />
                        ) : (
                          <Wifi className="w-3.5 h-3.5" />
                        )}
                        {hub.connectivity_status}
                      </span>
                    </div>
                  </div>
                ))}
                {scopedHubs.length === 0 && (
                  <p className="text-sm text-slate-500">No digital hubs registered in this scope yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>

        <RegionalMembersAndEventsPanel
          actor={{
            ...actor,
            name: profile?.display_name || user?.email || actor.label,
            email: profile?.email || user?.email || '',
            school: profile?.school_institution || undefined,
          }}
          provinces={ZIMBABWE_PROVINCES}
          defaultProvince={profile?.province || 'Harare'}
          defaultDistrict={profile?.district || ''}
        />
      </div>
    </div>
  );
}
