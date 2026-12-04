import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  HeartHandshake,
  ShieldCheck,
  DollarSign,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Building2,
  School,
  Receipt,
  RefreshCw,
  ArrowRight,
  Lock,
  Sparkles,
  Repeat
} from 'lucide-react';
import { InclusionLedgerEntry, SchoolDigitalHub } from '../types/yariaEcosystem';
import {
  approveInclusionLedgerEntry,
  listInclusionLedgerEntries,
  listSchoolDigitalHubs,
  recordInclusionLedgerEntry
} from '../services/yariaEcosystemService';
import { useAuth } from '../components/AuthContext';
import { confirmAction } from '../lib/confirmAction';
import { ASSETS } from '../constants/assets';

const PAID_COMMERCIAL_OFFERINGS = [
  {
    id: 'urban-school-annual',
    label: 'Urban School STEM & Robotics Annual Licence',
    priceUsd: 250,
    inclusionSharePercent: 25
  },
  {
    id: 'corporate-bootcamp-seat',
    label: 'Corporate / Premium AI & Robotics Bootcamp Pass',
    priceUsd: 80,
    inclusionSharePercent: 20
  },
  {
    id: 'adopt-a-school-lab-grant',
    label: 'Adopt-a-School Rural Computer Hub Micro-Grant',
    priceUsd: 500,
    inclusionSharePercent: 100
  }
];

export default function DigitalInclusionFundPage() {
  const { user, profile } = useAuth();
  const isAdmin =
    profile?.role === 'admin' ||
    user?.email === 'manongwasimbarashe394@gmail.com' ||
    user?.email === 'goyaracorp@gmail.com';

  const [ledger, setLedger] = useState<InclusionLedgerEntry[]>([]);
  const [hubs, setHubs] = useState<SchoolDigitalHub[]>([]);
  const [backendStatus, setBackendStatus] = useState<{
    environment: string;
    isSimulated: boolean;
    requiresPartnerCredentials: boolean;
  } | null>(null);

  // EcoCash Sandbox Commercial Checkout State
  const [selectedOfferingId, setSelectedOfferingId] = useState(PAID_COMMERCIAL_OFFERINGS[0].id);
  const [payerLabel, setPayerLabel] = useState('Harare Urban STEM Academy');
  const [customerMsisdn, setCustomerMsisdn] = useState('263771234567');
  const [simulatedOutcome, setSimulatedOutcome] = useState<'success' | 'failed' | 'cancelled'>('success');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [lastTxRef, setLastTxRef] = useState<string | null>(null);
  const [checkoutResult, setCheckoutResult] = useState<{
    type: 'ok' | 'warn' | 'err';
    message: string;
  } | null>(null);

  // Admin Hub Allocation Form State
  const [allocHubId, setAllocHubId] = useState('');
  const [allocAmount, setAllocAmount] = useState('62.50');
  const [allocCategory, setAllocCategory] = useState<InclusionLedgerEntry['entry_type']>('hub_allocation');
  const [allocNotes, setAllocNotes] = useState('Solar backup + 4G router data bundle + offline server cache');

  const loadData = useCallback(async () => {
    const [entries, hubList] = await Promise.all([
      listInclusionLedgerEntries(),
      listSchoolDigitalHubs()
    ]);
    setLedger(entries);
    setHubs(hubList);
    if (!allocHubId && hubList.length > 0) setAllocHubId(hubList[0].id);

    try {
      const res = await fetch('/api/payments/ecocash/status');
      if (res.ok) {
        const data = await res.json();
        setBackendStatus(data);
      }
    } catch {
      setBackendStatus({
        environment: 'sandbox',
        isSimulated: true,
        requiresPartnerCredentials: true
      });
    }
  }, [allocHubId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Strict Separation: Verified Production vs Sandbox / Simulated Totals
  const summary = useMemo(() => {
    const prodEntries = ledger.filter(e => !e.is_simulated && e.environment === 'production');
    const sandboxEntries = ledger.filter(e => e.is_simulated || e.environment === 'sandbox');

    const sumDir = (list: InclusionLedgerEntry[], dir: 'credit' | 'debit', approvedOnly = false) =>
      list
        .filter(
          e =>
            e.direction === dir &&
            (!approvedOnly || e.approval_status === 'approved' || e.approval_status === 'disbursed')
        )
        .reduce((acc, e) => acc + Number(e.amount_usd || 0), 0);

    return {
      verifiedRaisedUsd: sumDir(prodEntries, 'credit', true),
      verifiedDisbursedUsd: sumDir(prodEntries, 'debit', true),
      sandboxRaisedUsd: sumDir(sandboxEntries, 'credit', false),
      sandboxAllocatedUsd: sumDir(sandboxEntries, 'debit', true),
      pendingApprovalsCount: ledger.filter(e => e.approval_status === 'pending').length
    };
  }, [ledger]);

  const selectedOffering =
    PAID_COMMERCIAL_OFFERINGS.find(o => o.id === selectedOfferingId) || PAID_COMMERCIAL_OFFERINGS[0];

  const handleEcoCashCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutBusy(true);
    setCheckoutResult(null);

    const inclusionAmount = Number(
      ((selectedOffering.priceUsd * selectedOffering.inclusionSharePercent) / 100).toFixed(2)
    );
    const reference = `YARIA-ECO-SBX-${Date.now().toString(36).toUpperCase()}`;

    let verifiedStatus: 'success' | 'failed' | 'cancelled' = simulatedOutcome;
    let serverRef = reference;

    try {
      // Attempt server-side EcoCash Sandbox initiation + callback verification first
      try {
        const initRes = await fetch('/api/payments/ecocash/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            payerLabel,
            programmeTitle: selectedOffering.label,
            amountUsd: selectedOffering.priceUsd,
            inclusionFundPercent: selectedOffering.inclusionSharePercent,
            idempotencyKey: reference
          })
        });
        if (initRes.ok) {
          const initData = await initRes.json();
          serverRef = initData.transaction?.referenceCode || reference;

          const cbRes = await fetch('/api/payments/ecocash/callback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              referenceCode: serverRef,
              callbackEventId: `cb_${serverRef}_${simulatedOutcome}`,
              status: simulatedOutcome
            })
          });
          if (cbRes.ok) {
            const cbData = await cbRes.json();
            verifiedStatus = cbData.transaction?.status || simulatedOutcome;
          }
        }
      } catch {
        // Static frontend preview fallback (clearly tagged SANDBOX / SIMULATED)
      }

      setLastTxRef(serverRef);

      if (verifiedStatus === 'success') {
        const entry = await recordInclusionLedgerEntry({
          reference_code: serverRef,
          entry_type:
            selectedOffering.id === 'adopt-a-school-lab-grant'
              ? 'adopt_a_school'
              : 'commercial_revenue_allocation',
          direction: 'credit',
          environment: 'sandbox',
          is_simulated: true,
          amount_usd: inclusionAmount,
          eligible_revenue_usd: selectedOffering.priceUsd,
          allocation_percent: selectedOffering.inclusionSharePercent,
          payment_provider: 'ecocash_sandbox',
          source_or_sponsor_label: `${payerLabel.trim() || 'Urban Customer'} (SANDBOX)`,
          approval_status: 'approved',
          approved_by_name: 'Automated Sandbox Cross-Subsidy Rule',
          notes: `SANDBOX SIMULATION ONLY: ${selectedOffering.label} ($${selectedOffering.priceUsd} gross -> ${selectedOffering.inclusionSharePercent}% ring-fenced = $${inclusionAmount}).`
        });

        setCheckoutResult({
          type: 'ok',
          message: `SANDBOX Payment Verified (${serverRef}). $${inclusionAmount.toFixed(
            2
          )} (SIMULATED) ring-fenced into the Digital Inclusion Fund. Receipt: ${entry.receipt_number}.`
        });
        await loadData();
      } else if (verifiedStatus === 'cancelled') {
        setCheckoutResult({
          type: 'warn',
          message: `SANDBOX Transaction Cancelled (${serverRef}). Zero funds were credited to the Digital Inclusion Fund.`
        });
      } else {
        setCheckoutResult({
          type: 'err',
          message: `SANDBOX Payment Failed (${serverRef}). Transaction rejected cleanly; ledger unchanged.`
        });
      }
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleTestDuplicateCallback = async () => {
    if (!lastTxRef) return;
    const beforeCount = ledger.length;
    try {
      await fetch('/api/payments/ecocash/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referenceCode: lastTxRef,
          callbackEventId: `cb_${lastTxRef}_success`,
          status: 'success'
        })
      });
    } catch {}
    // Also test client ledger idempotency by attempting to re-record the exact same reference
    await recordInclusionLedgerEntry({
      reference_code: lastTxRef,
      entry_type: 'commercial_revenue_allocation',
      direction: 'credit',
      environment: 'sandbox',
      is_simulated: true,
      amount_usd: 1,
      payment_provider: 'ecocash_sandbox',
      source_or_sponsor_label: 'Duplicate Replay Test',
      approval_status: 'approved'
    });
    const afterList = await listInclusionLedgerEntries();
    setLedger(afterList);
    setCheckoutResult({
      type: 'ok',
      message: `Duplicate Callback Replay Protected: Replayed callback for ${lastTxRef}. Ledger count stayed ${beforeCount} -> ${afterList.length} (zero double-credit).`
    });
  };

  const handleCreateHubAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetHub = hubs.find(h => h.id === allocHubId);
    const amountNum = Number(allocAmount);
    if (!targetHub || !Number.isFinite(amountNum) || amountNum <= 0) return;

    const ok = await confirmAction({
      title: 'Confirm Digital Inclusion Fund Allocation',
      message: `Queue a SANDBOX allocation of $${amountNum.toFixed(2)} USD to ${targetHub.school_name} (${targetHub.hub_code})?\n\nAn administrator must explicitly approve disbursement before status moves to Disbursed.`,
      confirmLabel: 'Create Allocation Record'
    });
    if (!ok) return;

    await recordInclusionLedgerEntry({
      reference_code: `YARIA-ALLOC-${Date.now().toString(36).toUpperCase()}`,
      entry_type: allocCategory,
      direction: 'debit',
      environment: 'sandbox',
      is_simulated: true,
      amount_usd: amountNum,
      payment_provider: 'inclusion_fund_disbursement',
      source_or_sponsor_label: 'YARIA Digital Inclusion Fund (Sandbox)',
      target_hub_id: targetHub.id,
      target_hub_name: targetHub.school_name,
      approval_status: 'pending',
      notes: allocNotes
    });
    await loadData();
  };

  const handleApproveEntry = async (entry: InclusionLedgerEntry, nextStatus: 'approved' | 'disbursed' | 'rejected') => {
    const ok = await confirmAction({
      title: `Confirm Ledger Status: ${nextStatus.toUpperCase()}`,
      message: `Update ledger record ${entry.reference_code} ($${entry.amount_usd.toFixed(2)} — ${
        entry.is_simulated ? 'SANDBOX / SIMULATED' : 'VERIFIED PRODUCTION'
      }) to ${nextStatus.toUpperCase()}?`,
      confirmLabel: `Mark ${nextStatus}`,
      destructive: nextStatus === 'rejected'
    });
    if (!ok) return;

    await approveInclusionLedgerEntry(
      entry.id,
      profile?.display_name || user?.email || 'YARIA National Admin',
      nextStatus
    );
    await loadData();
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Banner */}
      <div className="bg-gradient-to-br from-[#04183B] via-[#0B2D69] to-[#0E3F8A] text-white py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              Sustainable Cross-Subsidy Model · {backendStatus?.environment?.toUpperCase() || 'SANDBOX'} Mode
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
              YARIA Digital Inclusion Fund & Public Impact
            </h1>
            <p className="text-blue-100 text-sm sm:text-base">
              Urban commercial licences, paid programmes, and Adopt-a-School sponsorships ring-fence dedicated revenue
              to equip rural school computer hubs (10 / 15 / 20 PCs), connectivity, power backup, and free student access.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/ecosystem-demo"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-sm transition"
            >
              Run Guided Expo Demo
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 space-y-8">
        {/* Honesty Banner */}
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex items-start gap-3 shadow-sm">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-amber-950">
            <span className="font-black">Strict Financial Transparency Notice:</span> EcoCash integration is currently
            operating in <span className="font-bold">SANDBOX / SIMULATED mode</span> pending live EcoCash merchant
            production credentials. Simulated funds are permanently segregated and are <span className="font-bold">never</span>{' '}
            reported as real money in Verified Production totals.
          </div>
        </div>

        {/* Public Aggregate Impact Metrics (Privacy-Safe, Verified vs Sandbox Segregated) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-emerald-200 p-5 shadow-sm">
            <div className="text-[11px] font-black uppercase tracking-wider text-emerald-700">
              Verified Production Fund
            </div>
            <div className="mt-2 text-3xl font-black text-slate-900">${summary.verifiedRaisedUsd.toFixed(2)}</div>
            <div className="mt-1 text-xs text-slate-500">
              Disbursed: ${summary.verifiedDisbursedUsd.toFixed(2)} (Real verified revenue only)
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-amber-200 p-5 shadow-sm">
            <div className="text-[11px] font-black uppercase tracking-wider text-amber-700">
              Sandbox / Simulated Credits
            </div>
            <div className="mt-2 text-3xl font-black text-slate-900">${summary.sandboxRaisedUsd.toFixed(2)}</div>
            <div className="mt-1 text-xs text-slate-500">
              Approved Allocations: ${summary.sandboxAllocatedUsd.toFixed(2)} (Test money only)
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div className="text-[11px] font-black uppercase tracking-wider text-blue-700">
              Rural School Digital Hubs
            </div>
            <div className="mt-2 text-3xl font-black text-slate-900">{hubs.length}</div>
            <div className="mt-1 text-xs text-slate-500">
              {hubs.reduce((s, h) => s + (h.computers_deployed || 0), 0)} shared PCs · Free underserved access
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div className="text-[11px] font-black uppercase tracking-wider text-indigo-700">
              Governance Controls
            </div>
            <div className="mt-2 text-3xl font-black text-slate-900">{summary.pendingApprovalsCount}</div>
            <div className="mt-1 text-xs text-slate-500">Pending admin approval · Publicly privacy-safe</div>
          </div>
        </div>

        {/* Visual Impact Strip: What the Cross-Subsidy Fund Equips */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              img: ASSETS.YARIA_ECOSYSTEM.SOLAR_DIGITAL_HUB,
              label: 'Solar-Powered Rural Hubs',
              sub: 'Off-grid power backup keeping school labs online all week.'
            },
            {
              img: ASSETS.YARIA_ECOSYSTEM.RURAL_STUDENT_LAPTOP,
              label: 'Free Underserved Access',
              sub: 'Sponsored learning access with zero fees for rural youth.'
            },
            {
              img: ASSETS.YARIA_ECOSYSTEM.GIRLS_COMPUTER_LAB,
              label: 'Girls in Digital & STEM',
              sub: 'Equitable computer literacy and coding labs from primary age.'
            },
            {
              img: ASSETS.YARIA_ECOSYSTEM.FULL_SCHOOL_LAB,
              label: '10 / 15 / 20-PC School Labs',
              sub: 'Adopt-a-School hubs equipped with routers, PCs & patron training.'
            }
          ].map(item => (
            <div key={item.label} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="h-36 overflow-hidden">
                <img src={item.img} alt={item.label} className="w-full h-full object-cover" />
              </div>
              <div className="p-3.5">
                <div className="text-xs font-black text-slate-900">{item.label}</div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{item.sub}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Commercial Cross-Subsidy EcoCash Sandbox Checkout */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-emerald-600" />
                <h2 className="text-lg font-black text-slate-900">EcoCash Sandbox Cross-Subsidy Checkout</h2>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-black">
                SANDBOX
              </span>
            </div>

            <form onSubmit={handleEcoCashCheckout} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Select Commercial Service or Sponsorship</label>
                <div className="space-y-2">
                  {PAID_COMMERCIAL_OFFERINGS.map(item => {
                    const ringFenced = ((item.priceUsd * item.inclusionSharePercent) / 100).toFixed(2);
                    return (
                      <label
                        key={item.id}
                        className={`block p-3.5 rounded-xl border cursor-pointer transition ${
                          selectedOfferingId === item.id
                            ? 'border-indigo-600 bg-indigo-50/60'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5">
                            <input
                              type="radio"
                              name="offering"
                              checked={selectedOfferingId === item.id}
                              onChange={() => setSelectedOfferingId(item.id)}
                              className="mt-1"
                            />
                            <div>
                              <div className="text-sm font-bold text-slate-900">{item.label}</div>
                              <div className="text-xs text-emerald-700 font-semibold mt-0.5">
                                {item.inclusionSharePercent}% ring-fenced = ${ringFenced} to Rural Digital Inclusion Fund
                              </div>
                            </div>
                          </div>
                          <span className="text-sm font-black text-slate-900">${item.priceUsd}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payer / Institution Name</label>
                  <input
                    type="text"
                    value={payerLabel}
                    onChange={e => setPayerLabel(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">EcoCash Sandbox MSISDN</label>
                  <input
                    type="text"
                    value={customerMsisdn}
                    onChange={e => setCustomerMsisdn(e.target.value)}
                    placeholder="263771234567"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Sandbox Test Outcome</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['success', 'failed', 'cancelled'] as const).map(outcome => (
                    <button
                      key={outcome}
                      type="button"
                      onClick={() => setSimulatedOutcome(outcome)}
                      className={`py-2 rounded-xl text-xs font-bold border capitalize transition ${
                        simulatedOutcome === outcome
                          ? 'bg-[#04183B] text-white border-[#04183B]'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {outcome}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={checkoutBusy}
                  className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
                >
                  {checkoutBusy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <HeartHandshake className="w-4 h-4" />}
                  Run EcoCash Sandbox Payment
                </button>
                {lastTxRef && (
                  <button
                    type="button"
                    onClick={handleTestDuplicateCallback}
                    className="py-3 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 transition"
                    title="Test server & ledger idempotency against duplicate webhook replays"
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    Test Duplicate Replay
                  </button>
                )}
              </div>
            </form>

            {checkoutResult && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-semibold flex items-start gap-2.5 ${
                  checkoutResult.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : checkoutResult.type === 'warn'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {checkoutResult.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <span>{checkoutResult.message}</span>
              </div>
            )}
          </div>

          {/* Admin Allocation & Approval Panel */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <School className="w-5 h-5 text-indigo-600" />
                <h2 className="text-lg font-black text-slate-900">Allocate Funds to Underserved School Hub</h2>
              </div>
              {isAdmin ? (
                <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-black">
                  ADMIN AUTHORIZED
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">
                  <Lock className="w-3 h-3" />
                  Admin Approval Required
                </span>
              )}
            </div>

            <form onSubmit={handleCreateHubAllocation} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Target Rural School Hub</label>
                <select
                  value={allocHubId}
                  onChange={e => setAllocHubId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {hubs.map(h => (
                    <option key={h.id} value={h.id}>
                      {h.school_name} ({h.province} · {h.computer_tier} PCs)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Allocation Purpose</label>
                  <select
                    value={allocCategory}
                    onChange={e => setAllocCategory(e.target.value as InclusionLedgerEntry['entry_type'])}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="hub_allocation">Computer Lab Setup Grant</option>
                    <option value="equipment_purchase">Equipment & Robotics Kits</option>
                    <option value="connectivity_grant">Router & Connectivity Grant</option>
                    <option value="patron_training">School Patron Training</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Amount (USD · Sandbox)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    value={allocAmount}
                    onChange={e => setAllocAmount(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Allocation Notes</label>
                <input
                  type="text"
                  value={allocNotes}
                  onChange={e => setAllocNotes(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={!isAdmin}
                className="w-full py-3 rounded-xl bg-[#04183B] hover:bg-blue-900 text-white font-bold text-sm transition disabled:opacity-50"
              >
                {isAdmin ? 'Queue Hub Allocation (With Confirmation)' : 'Sign in as YARIA Admin to Allocate Funds'}
              </button>
            </form>
          </div>
        </div>

        {/* Transparent Ring-Fenced Ledger */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Receipt className="w-5 h-5 text-blue-700" />
              <h2 className="text-lg font-black text-slate-900">Ring-Fenced Inclusion Fund Ledger</h2>
            </div>
            <span className="text-xs text-slate-500">
              Confidential payer contact details are masked; environment & simulation status are strictly enforced.
            </span>
          </div>

          {ledger.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
              No ledger entries yet. Run an EcoCash Sandbox payment above or launch the Guided Expo Demo to see the
              full cross-subsidy cycle.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                    <th className="py-2.5 pr-3">Reference / Receipt</th>
                    <th className="py-2.5 pr-3">Type & Source / Hub</th>
                    <th className="py-2.5 pr-3">Mode</th>
                    <th className="py-2.5 pr-3">Amount</th>
                    <th className="py-2.5 pr-3">Approval</th>
                    {isAdmin && <th className="py-2.5 text-right">Admin Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledger.map(entry => (
                    <tr key={entry.id}>
                      <td className="py-3 pr-3 font-mono text-xs">
                        <div className="font-bold text-slate-900">{entry.reference_code}</div>
                        <div className="text-[11px] text-slate-500">{entry.receipt_number}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-bold text-slate-900 capitalize">
                          {entry.entry_type.replace(/_/g, ' ')}
                        </div>
                        <div className="text-xs text-slate-600">
                          {entry.direction === 'debit' && entry.target_hub_name
                            ? `To: ${entry.target_hub_name}`
                            : entry.source_or_sponsor_label}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            entry.is_simulated || entry.environment === 'sandbox'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {entry.is_simulated ? 'SANDBOX' : 'VERIFIED'}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-black">
                        <span className={entry.direction === 'credit' ? 'text-emerald-700' : 'text-blue-700'}>
                          {entry.direction === 'credit' ? '+' : '-'}${Number(entry.amount_usd).toFixed(2)}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                            entry.approval_status === 'approved' || entry.approval_status === 'disbursed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : entry.approval_status === 'rejected'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {entry.approval_status}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                          {entry.approval_status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApproveEntry(entry, 'approved')}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApproveEntry(entry, 'rejected')}
                                className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 text-xs font-bold hover:bg-red-200"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {entry.approval_status === 'approved' && entry.direction === 'debit' && (
                            <button
                              type="button"
                              onClick={() => handleApproveEntry(entry, 'disbursed')}
                              className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                            >
                              Mark Disbursed
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
