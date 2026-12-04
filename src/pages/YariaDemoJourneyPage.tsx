import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  DollarSign,
  ShieldCheck,
  Globe2,
  Share2,
  Calendar,
  KeyRound,
  WifiOff,
  RefreshCw,
  BarChart3,
  ExternalLink
} from 'lucide-react';
import {
  approveInclusionLedgerEntry,
  authenticateHubStudent,
  createHubLabSession,
  distributeRegionalTaskToDistrictOrHub,
  ensureSyntheticDemoSeed,
  publishRegionalTask,
  recordInclusionLedgerEntry,
  submitStudentTaskWork,
  syncPendingOfflineSubmissions
} from '../services/yariaEcosystemService';
import { cacheTasksForOfflineHub } from '../services/offlineSyncService';
import { ASSETS } from '../constants/assets';

interface StepLog {
  step: number;
  title: string;
  status: 'idle' | 'done';
  detail?: string;
}

const INITIAL_STEPS: StepLog[] = [
  { step: 1, title: 'Urban School Commercial EcoCash Sandbox Purchase ($250)', status: 'idle' },
  { step: 2, title: 'Automatic 25% Ring-Fenced Allocation ($62.50 Sandbox) to Inclusion Fund', status: 'idle' },
  { step: 3, title: 'National Admin Approves & Allocates Grant to Chiedza Rural Hub (Makonde)', status: 'idle' },
  { step: 4, title: 'Provincial Coordinator (Mashonaland West) Publishes IoT Challenge', status: 'idle' },
  { step: 5, title: 'District Coordinator (Makonde) Cascades Challenge to Chiedza Hub', status: 'idle' },
  { step: 6, title: 'School Patron Schedules Supervised Lab Session & Offline Pack Cache', status: 'idle' },
  { step: 7, title: 'Rural Student (YARIA-STU-001 / PIN 2026) Completes & Submits Task OFFLINE', status: 'idle' },
  { step: 8, title: 'Hub Reconnects -> Pending Submission Syncs to National Impact Analytics', status: 'idle' }
];

export default function YariaDemoJourneyPage() {
  const [steps, setSteps] = useState<StepLog[]>(INITIAL_STEPS);
  const [running, setRunning] = useState(false);
  const [summaryBanner, setSummaryBanner] = useState<string | null>(null);

  const markStep = (stepNumber: number, detail: string) => {
    setSteps(prev =>
      prev.map(s => (s.step === stepNumber ? { ...s, status: 'done', detail } : s))
    );
  };

  const runFullEndToEndDemo = async () => {
    setRunning(true);
    setSummaryBanner(null);
    setSteps(INITIAL_STEPS);

    try {
      const seed = await ensureSyntheticDemoSeed();
      const chiedzaHub = seed.hubs[0];
      const demoRef = `DEMO-ECO-SBX-${Date.now().toString(36).toUpperCase()}`;

      // Step 1 & 2: Urban EcoCash Sandbox Purchase + Ring-Fenced Cross-Subsidy Credit
      const creditEntry = await recordInclusionLedgerEntry({
        reference_code: demoRef,
        entry_type: 'commercial_revenue_allocation',
        direction: 'credit',
        environment: 'sandbox',
        is_simulated: true,
        amount_usd: 62.5,
        eligible_revenue_usd: 250,
        allocation_percent: 25,
        payment_provider: 'ecocash_sandbox',
        source_or_sponsor_label: 'Harare Urban STEM Academy (SYNTHETIC SANDBOX)',
        approval_status: 'approved',
        approved_by_name: 'Automated Sandbox Cross-Subsidy Engine',
        notes: 'SYNTHETIC DEMO: $250 commercial licence -> 25% ($62.50 simulated) ring-fenced for rural inclusion.'
      });
      markStep(1, `Sandbox Ref ${demoRef} verified ($250 gross commercial licence — simulated).`);
      markStep(2, `Receipt ${creditEntry.receipt_number}: +$62.50 (SANDBOX) credited to Digital Inclusion Fund.`);

      // Step 3: Admin approves & disburses allocation to Chiedza Rural Hub
      const allocEntry = await recordInclusionLedgerEntry({
        reference_code: `${demoRef}-ALLOC`,
        entry_type: 'hub_allocation',
        direction: 'debit',
        environment: 'sandbox',
        is_simulated: true,
        amount_usd: 62.5,
        payment_provider: 'inclusion_fund_disbursement',
        source_or_sponsor_label: 'YARIA Digital Inclusion Fund (SANDBOX)',
        target_hub_id: chiedzaHub.id,
        target_hub_name: chiedzaHub.school_name,
        approval_status: 'pending',
        notes: 'SYNTHETIC DEMO: Connectivity + solar lab support allocation for Chiedza Rural Hub.'
      });
      await approveInclusionLedgerEntry(allocEntry.id, 'National Admin (Demo)', 'disbursed');
      markStep(3, `Disbursed $62.50 (SANDBOX) to ${chiedzaHub.school_name} (${chiedzaHub.hub_code}).`);

      // Step 4: Provincial Coordinator publishes challenge
      const publishedTask = await publishRegionalTask({
        title: `Mashonaland West Smart Irrigation Sensor Challenge (${new Date().getFullYear()} Demo)`,
        task_type: 'learning_challenge',
        description:
          'Design a solar-powered moisture threshold script for rural community gardens. Fully runnable offline on lab PCs.',
        pathway: 'Robotics, Electronics & IoT',
        published_by_level: 'provincial',
        published_by_name: 'Mashonaland West Provincial Coordinator (Synthetic Demo)',
        target_province: 'Mashonaland West',
        target_district: 'Makonde',
        deadline: '2026-12-30',
        status: 'published',
        is_sample_data: true
      });
      markStep(4, `Published task "${publishedTask.title}" scoped to Mashonaland West.`);

      // Step 5: District Coordinator cascades to Chiedza Hub
      await distributeRegionalTaskToDistrictOrHub(publishedTask.id, 'Makonde', chiedzaHub.id);
      markStep(5, `Cascaded task to Makonde District › ${chiedzaHub.hub_code}.`);

      // Step 6: Patron schedules supervised lab session & caches offline learning pack
      const session = await createHubLabSession({
        hub_id: chiedzaHub.id,
        title: 'Supervised Friday Robotics & IoT Lab (Synthetic Demo)',
        session_date: new Date().toISOString().split('T')[0],
        start_time: '14:00',
        end_time: '16:00',
        supervised_by: chiedzaHub.patron_name,
        topic: publishedTask.title,
        attendance_count: 15,
        status: 'in_progress'
      });
      cacheTasksForOfflineHub([publishedTask]);
      markStep(6, `Scheduled "${session.title}" (15 students) and cached offline lesson pack locally.`);

      // Step 7: Rural student logs in via Student Number + PIN without smartphone/email and submits OFFLINE
      const auth = await authenticateHubStudent('YARIA-STU-001', '2026');
      if (!auth.success || !auth.student) {
        throw new Error('Synthetic student PIN login failed.');
      }
      await submitStudentTaskWork(
        {
          task_id: publishedTask.id,
          hub_id: chiedzaHub.id,
          student_number: auth.student.student_number,
          student_name: auth.student.full_name,
          project_title: 'Solar Soil Moisture Valve Controller (Offline Submission)',
          submission_text:
            'Built moisture threshold logic (<35% triggers relay pump for 2 minutes). Completed without smartphone or mobile data.',
          quiz_score: 100,
          submitted_offline: true
        },
        true
      );
      markStep(
        7,
        `${auth.student.full_name} (${auth.student.student_number}) logged in on shared PC, scored 100%, and queued submission OFFLINE.`
      );

      // Step 8: Connectivity returns -> sync pending offline submission
      const synced = await syncPendingOfflineSubmissions();
      markStep(
        8,
        `Reconnected & synchronized ${synced.syncedCount} offline submission(s) to YARIA Regional & National Analytics.`
      );

      setSummaryBanner(
        'All 8 stages of the YARIA Digital Inclusion Ecosystem completed cleanly in Synthetic Sandbox Mode! Explore each portal below to inspect the live records.'
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <div className="bg-[#04183B] text-white py-12 px-4 sm:px-6 lg:px-8 border-b border-blue-900">
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-black uppercase tracking-wider">
            <AlertTriangle className="w-3.5 h-3.5" />
            SYNTHETIC DEMONSTRATION DATA — SANDBOX MODE
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
            YARIA End-to-End Digital Inclusion Demo Journey
          </h1>
          <p className="text-blue-100 text-sm sm:text-base max-w-3xl">
            Watch the complete commercial cross-subsidy, governance cascade, and rural offline student experience execute
            live across all five YARIA portals in one click. Zero real money is charged; every record is explicitly
            marked as Sandbox / Sample data.
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={runFullEndToEndDemo}
              disabled={running}
              className="px-6 py-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-sm inline-flex items-center gap-2 transition disabled:opacity-60"
            >
              {running ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {running ? 'Executing 8-Stage Ecosystem Demo...' : 'Run Full 8-Stage Live Demo'}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 space-y-6">
        {/* Visual Story Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { img: ASSETS.YARIA_ECOSYSTEM.SOLAR_DIGITAL_HUB, label: '1. Solar Rural Lab' },
            { img: ASSETS.YARIA_ECOSYSTEM.PATRON_MENTORING, label: '2. Patron Coaching' },
            { img: ASSETS.YARIA_ECOSYSTEM.SHARED_PC_SECONDARY, label: '3. Offline Shared PCs' },
            { img: ASSETS.YARIA_ECOSYSTEM.YOUTH_ROBOTICS_TEAM, label: '4. Youth Innovators' }
          ].map(item => (
            <div key={item.label} className="relative h-28 rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-white">
              <img src={item.img} alt={item.label} className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex items-end p-2.5">
                <span className="text-[11px] font-black text-white">{item.label}</span>
              </div>
            </div>
          ))}
        </div>

        {summaryBanner && (
          <div className="bg-emerald-50 border border-emerald-300 text-emerald-950 rounded-2xl p-4 flex items-start gap-3 shadow-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-sm font-semibold">{summaryBanner}</div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
          {steps.map(item => (
            <div
              key={item.step}
              className={`p-4 rounded-xl border flex items-start gap-3.5 transition ${
                item.status === 'done'
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                  item.status === 'done'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {item.status === 'done' ? <CheckCircle2 className="w-4 h-4" /> : item.step}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-slate-900 text-sm">{item.title}</div>
                {item.detail && (
                  <div className="text-xs text-emerald-900 mt-1 font-medium">{item.detail}</div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Jump directly into any of the 5 live portals */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { to: '/inclusion-fund', title: '1. Digital Inclusion Fund', desc: 'Inspect sandbox ledger, receipts & EcoCash replay protection', icon: DollarSign },
            { to: '/regional-portal', title: '2. Regional Coordinator Portal', desc: 'Test National › Provincial › District scope boundaries', icon: Globe2 },
            { to: '/digital-hub', title: '3. School Digital Hub Portal', desc: 'Try Student PIN login (YARIA-STU-001 / 2026) & Offline Sync', icon: WifiOff },
            { to: '/organisations', title: '4. Organisation Portal', desc: 'Publish opportunities & Adopt-a-School sponsorships', icon: Share2 },
            { to: '/talent-passport', title: '5. Youth Talent Passport & CAIMEX', desc: 'Test grounded AI career guidance & skills gap analysis', icon: BarChart3 },
            { to: '/admin', title: '6. Admin Console & ID Designer', desc: 'Manage members, CR80 ID cards, certificates & approvals', icon: ShieldCheck }
          ].map(card => {
            const Icon = card.icon;
            return (
              <Link
                key={card.to}
                to={card.to}
                className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-500 p-5 shadow-sm transition group"
              >
                <div className="flex items-center justify-between">
                  <Icon className="w-5 h-5 text-indigo-600" />
                  <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-indigo-600" />
                </div>
                <div className="font-black text-slate-900 text-sm mt-3">{card.title}</div>
                <div className="text-xs text-slate-600 mt-1">{card.desc}</div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
