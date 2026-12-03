import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  CreditCard,
  Palette,
  Settings,
  History,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Users,
  Eye,
  Download,
  Printer,
  RotateCw,
  Ban,
  Plus,
  ArrowUp,
  ArrowDown,
  Save,
  Upload,
  ShieldCheck,
  X,
  ExternalLink,
  Copy,
  Check,
  Loader2,
  Layers
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../AuthContext';
import {
  IdCardAuditLogRecord,
  IdCardRenderData,
  IdCardRoleConfig,
  IdCardStatus,
  IdCardSystemSettings,
  IdCardTemplateRecord,
  IssuedIdCardRecord
} from '../../types/idCardDesigner';
import {
  addMonthsToIsoDate,
  buildMemberVerificationUrl,
  computeEffectiveCardStatus,
  formatDisplayDate,
  formatIsoDate,
  getIdCardAuditLogs,
  getIdCardRoles,
  getIdCardSettings,
  issueIdCardForMember,
  listIdCardTemplates,
  listIssuedIdCards,
  mapProfileRoleToIdRole,
  reissueIssuedIdCard,
  renewIssuedIdCard,
  saveIdCardRoles,
  saveIdCardSettings,
  updateIssuedIdCardStatus,
  uploadIdCardAsset
} from '../../services/idCardManagementService';
import {
  YaraIdCardRenderer,
  exportBulkIdCardsDoubleSidedPdf,
  exportIdCardDoubleSidedPdf,
  exportIdCardPng,
  printIdCardDoubleSided
} from '../membership/YaraIdCardRenderer';
import { YaraIdCardDesigner } from './YaraIdCardDesigner';

interface RegisteredMember {
  id: string;
  display_name: string;
  email: string;
  member_id?: string | null;
  role?: string | null;
  avatar_url?: string | null;
  created_at?: string;
}

export default function IdCardManagementAdminTab() {
  const { user, profile } = useAuth();
  const adminInfo = {
    id: user?.id || profile?.id,
    name: profile?.display_name || user?.email || 'YARA Administrator'
  };

  const [subTab, setSubTab] = useState<'dashboard' | 'designer' | 'roles_settings' | 'audit'>('dashboard');
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<RegisteredMember[]>([]);
  const [issuedCards, setIssuedCards] = useState<IssuedIdCardRecord[]>([]);
  const [templates, setTemplates] = useState<IdCardTemplateRecord[]>([]);
  const [roles, setRoles] = useState<IdCardRoleConfig[]>([]);
  const [settings, setSettings] = useState<IdCardSystemSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<IdCardAuditLogRecord[]>([]);

  // Filters & Selection
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [issueDateFilter, setIssueDateFilter] = useState('');
  const [expiryDateFilter, setExpiryDateFilter] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [memberRoleDrafts, setMemberRoleDrafts] = useState<Record<string, string>>({});

  // Modals
  const [viewingCard, setViewingCard] = useState<IssuedIdCardRecord | null>(null);
  const [issuingMember, setIssuingMember] = useState<RegisteredMember | null>(null);
  const [issueForm, setIssueForm] = useState({
    fullName: '',
    membershipRole: 'MEMBER',
    templateId: '',
    issueDate: formatIsoDate(new Date()),
    expiryDate: addMonthsToIsoDate(formatIsoDate(new Date()), 24),
    showPhotoOnVerify: true,
    photoUrl: ''
  });
  const [renewTargetCard, setRenewTargetCard] = useState<IssuedIdCardRecord | null>(null);
  const [renewExpiryDate, setRenewExpiryDate] = useState('');
  const [reissueTargetCard, setReissueTargetCard] = useState<IssuedIdCardRecord | null>(null);
  const [reissueRole, setReissueRole] = useState('MEMBER');
  const [reissueTemplateId, setReissueTemplateId] = useState('');

  // Bulk PDF export offscreen render state
  const [bulkRenderCards, setBulkRenderCards] = useState<IssuedIdCardRecord[]>([]);
  const bulkFrontRefs = useRef<Record<string, SVGSVGElement | null>>({});
  const bulkBackRefs = useRef<Record<string, SVGSVGElement | null>>({});
  const [processingBulk, setProcessingBulk] = useState(false);

  const viewFrontRef = useRef<SVGSVGElement | null>(null);
  const viewBackRef = useRef<SVGSVGElement | null>(null);
  const issuePhotoRef = useRef<HTMLInputElement | null>(null);
  const settingsSigRef = useRef<HTMLInputElement | null>(null);
  const settingsLogoRef = useRef<HTMLInputElement | null>(null);

  const [newRoleLabel, setNewRoleLabel] = useState('');
  const [newRolePrefix, setNewRolePrefix] = useState('YARA-');
  const [newRoleColor, setNewRoleColor] = useState('#0284C7');
  const [copiedToken, setCopiedToken] = useState(false);
  const [includeBleed, setIncludeBleed] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setFeedbackBanner({ type, text });
    setTimeout(() => setFeedbackBanner(null), 4500);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [profRes, cardsList, tplList, rolesList, cfg, logs] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, display_name, email, member_id, role, avatar_url, created_at')
          .order('created_at', { ascending: false }),
        listIssuedIdCards(),
        listIdCardTemplates(),
        getIdCardRoles(),
        getIdCardSettings(),
        getIdCardAuditLogs()
      ]);

      setMembers((profRes.data || []) as RegisteredMember[]);
      setIssuedCards(cardsList);
      setTemplates(tplList);
      setRoles(rolesList);
      setSettings(cfg);
      setAuditLogs(logs);
    } catch (err) {
      console.error('Error loading ID card management module:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Build unified Member + Latest Issued Card rows (no duplicate member records!)
  const memberRows = members.map(m => {
    const memberCards = issuedCards.filter(c => c.member_id === m.id);
    const latestCard =
      memberCards.find(c => computeEffectiveCardStatus(c) === 'ACTIVE') || memberCards[0] || null;
    const assignedRole =
      memberRoleDrafts[m.id] || latestCard?.membership_role || mapProfileRoleToIdRole(m.role);
    const effectiveStatus: IdCardStatus | 'AWAITING_ISSUANCE' = latestCard
      ? computeEffectiveCardStatus(latestCard)
      : 'AWAITING_ISSUANCE';

    let expiringSoon = false;
    if (latestCard && effectiveStatus === 'ACTIVE' && latestCard.expiry_date) {
      const daysLeft =
        (new Date(`${latestCard.expiry_date}T23:59:59`).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      expiringSoon = daysLeft >= 0 && daysLeft <= 30;
    }

    return {
      member: m,
      card: latestCard,
      assignedRole,
      effectiveStatus,
      expiringSoon
    };
  });

  // KPI metrics
  const totalMembers = memberRows.length;
  const activeCardsCount = memberRows.filter(r => r.effectiveStatus === 'ACTIVE').length;
  const expiredCardsCount = memberRows.filter(r => r.effectiveStatus === 'EXPIRED').length;
  const expiringSoonCount = memberRows.filter(r => r.expiringSoon).length;
  const revokedCardsCount = memberRows.filter(
    r => r.effectiveStatus === 'REVOKED' || r.effectiveStatus === 'SUSPENDED'
  ).length;
  const awaitingCount = memberRows.filter(r => r.effectiveStatus === 'AWAITING_ISSUANCE').length;

  // Apply Search & Filters
  const filteredRows = memberRows.filter(row => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const nameHit = (row.member.display_name || '').toLowerCase().includes(q);
      const emailHit = (row.member.email || '').toLowerCase().includes(q);
      const idHit =
        (row.card?.card_number || row.member.member_id || '').toLowerCase().includes(q);
      if (!nameHit && !emailHit && !idHit) return false;
    }
    if (roleFilter !== 'ALL' && row.assignedRole.toUpperCase() !== roleFilter.toUpperCase()) {
      return false;
    }
    if (statusFilter === 'EXPIRING_SOON') {
      if (!row.expiringSoon) return false;
    } else if (statusFilter !== 'ALL' && row.effectiveStatus !== statusFilter) {
      return false;
    }
    if (issueDateFilter && row.card?.issue_date && row.card.issue_date < issueDateFilter) {
      return false;
    }
    if (expiryDateFilter && row.card?.expiry_date && row.card.expiry_date > expiryDateFilter) {
      return false;
    }
    return true;
  });

  const openIssueModal = (member: RegisteredMember, assignedRole: string) => {
    const today = formatIsoDate(new Date());
    const validity = settings?.defaultValidityMonths || 24;
    const defaultTpl = templates.find(t => t.is_default) || templates[0];
    setIssuingMember(member);
    setIssueForm({
      fullName: member.display_name || member.email.split('@')[0],
      membershipRole: assignedRole || 'MEMBER',
      templateId: defaultTpl?.id || '',
      issueDate: today,
      expiryDate: addMonthsToIsoDate(today, validity),
      showPhotoOnVerify: settings?.showPhotoOnVerifyDefault ?? true,
      photoUrl: member.avatar_url || ''
    });
  };

  const handleConfirmIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issuingMember) return;
    setBusyAction(true);
    try {
      const issued = await issueIdCardForMember({
        memberId: issuingMember.id,
        memberFullName: issueForm.fullName,
        memberPhotoUrl: issueForm.photoUrl || issuingMember.avatar_url || null,
        existingCardNumber: issuingMember.member_id || null,
        membershipRole: issueForm.membershipRole,
        templateId: issueForm.templateId || null,
        issueDate: issueForm.issueDate,
        expiryDate: issueForm.expiryDate,
        showPhotoOnVerify: issueForm.showPhotoOnVerify,
        admin: adminInfo
      });

      if (issueForm.photoUrl && issueForm.photoUrl !== issuingMember.avatar_url) {
        await supabase
          .from('profiles')
          .update({ avatar_url: issueForm.photoUrl })
          .eq('id', issuingMember.id);
      }

      setIssuingMember(null);
      await loadAll();
      setViewingCard(issued);
      notify('success', `Issued official ID card ${issued.card_number} for ${issued.member_full_name}.`);
    } catch (err: any) {
      notify('error', err?.message || 'Failed to issue ID card.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleBulkIssueSelected = async () => {
    if (selectedMemberIds.length === 0) return;
    setProcessingBulk(true);
    try {
      const targets = memberRows.filter(
        r => selectedMemberIds.includes(r.member.id) && r.effectiveStatus === 'AWAITING_ISSUANCE'
      );
      if (targets.length === 0) {
        notify('error', 'All selected members already have issued cards.');
        return;
      }
      for (const t of targets) {
        await issueIdCardForMember({
          memberId: t.member.id,
          memberFullName: t.member.display_name || t.member.email.split('@')[0],
          memberPhotoUrl: t.member.avatar_url || null,
          existingCardNumber: t.member.member_id || null,
          membershipRole: t.assignedRole,
          admin: adminInfo
        });
      }
      await loadAll();
      setSelectedMemberIds([]);
      notify('success', `Successfully generated ${targets.length} official YARA Member ID cards.`);
    } catch (err: any) {
      notify('error', err?.message || 'Bulk issuance failed.');
    } finally {
      setProcessingBulk(false);
    }
  };

  const handleBulkDownloadPdf = async () => {
    const selectedCards = memberRows
      .filter(r => selectedMemberIds.includes(r.member.id) && r.card)
      .map(r => r.card!) as IssuedIdCardRecord[];

    if (selectedCards.length === 0) {
      notify('error', 'Select one or more members with issued cards to export a bulk print-ready PDF.');
      return;
    }

    setProcessingBulk(true);
    bulkFrontRefs.current = {};
    bulkBackRefs.current = {};
    setBulkRenderCards(selectedCards);

    // Allow React + QR codes to paint offscreen SVGs cleanly before capturing
    setTimeout(async () => {
      try {
        const pairs = selectedCards
          .map(card => ({
            frontSvg: bulkFrontRefs.current[card.id],
            backSvg: bulkBackRefs.current[card.id],
            frontBg: card.design_snapshot?.front?.backgroundColor || '#FFFFFF',
            backBg: card.design_snapshot?.back?.backgroundColor || '#06143F'
          }))
          .filter(p => p.frontSvg && p.backSvg) as Array<{
          frontSvg: SVGSVGElement;
          backSvg: SVGSVGElement;
          frontBg?: string;
          backBg?: string;
        }>;

        await exportBulkIdCardsDoubleSidedPdf(
          pairs,
          `YARA_Bulk_ID_Cards_${selectedCards.length}_CR80.pdf`,
          includeBleed
        );
        notify('success', `Exported 300-DPI CR80 double-sided PDF with ${pairs.length} member cards.`);
      } catch (err: any) {
        notify('error', err?.message || 'Bulk PDF export failed.');
      } finally {
        setBulkRenderCards([]);
        setProcessingBulk(false);
      }
    }, 900);
  };

  const handleConfirmRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewTargetCard || !renewExpiryDate) return;
    setBusyAction(true);
    try {
      await renewIssuedIdCard(renewTargetCard.id, renewExpiryDate, adminInfo);
      setRenewTargetCard(null);
      await loadAll();
      notify('success', `Renewed card ${renewTargetCard.card_number} through ${formatDisplayDate(renewExpiryDate)}.`);
    } catch (err: any) {
      notify('error', err?.message || 'Renewal failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmReissue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reissueTargetCard) return;
    setBusyAction(true);
    try {
      const m = members.find(x => x.id === reissueTargetCard.member_id);
      const updated = await reissueIssuedIdCard(
        reissueTargetCard.id,
        {
          memberFullName: m?.display_name || reissueTargetCard.member_full_name,
          memberPhotoUrl: m?.avatar_url || reissueTargetCard.member_photo_url,
          membershipRole: reissueRole,
          templateId: reissueTemplateId || null
        },
        adminInfo
      );
      setReissueTargetCard(null);
      await loadAll();
      setViewingCard(updated);
      notify('success', `Reissued card ${updated.card_number} with latest design snapshot and fresh verification QR token.`);
    } catch (err: any) {
      notify('error', err?.message || 'Reissue failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleChangeCardStatus = async (card: IssuedIdCardRecord, status: IdCardStatus) => {
    const reason =
      status === 'REVOKED' || status === 'SUSPENDED'
        ? window.prompt(`Enter reason for marking ${card.card_number} as ${status}:`, `${status} by administrator`)
        : undefined;
    if ((status === 'REVOKED' || status === 'SUSPENDED') && reason === null) return;

    setBusyAction(true);
    try {
      await updateIssuedIdCardStatus(card.id, status, reason || undefined, adminInfo);
      await loadAll();
      notify('success', `Card ${card.card_number} status updated to ${status}.`);
    } catch (err: any) {
      notify('error', err?.message || 'Status update failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const buildRenderDataForCard = (card: IssuedIdCardRecord): IdCardRenderData => {
    const roleObj = roles.find(
      r =>
        r.label.toUpperCase() === card.membership_role.toUpperCase() ||
        r.role_key.toUpperCase() === card.membership_role.toUpperCase()
    );
    return {
      fullName: card.member_full_name,
      memberId: card.card_number,
      roleLabel: card.membership_role,
      roleBadgeBg: roleObj?.badge_bg_color,
      roleBadgeText: roleObj?.badge_text_color,
      photoUrl: card.member_photo_url,
      issueDate: card.issue_date,
      expiryDate: card.expiry_date,
      verificationToken: card.verification_token,
      website: card.design_snapshot?.website || settings?.website || 'www.yaria.tech',
      email: card.design_snapshot?.email || settings?.email || 'inforyara@gmail.com',
      organizationName: card.design_snapshot?.organizationName || settings?.organizationName,
      signatureUrl: card.design_snapshot?.executiveDirectorSignatureUrl || settings?.executiveDirectorSignatureUrl,
      logoUrl: settings?.logoUrl
    };
  };

  const handleAddRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleLabel.trim()) return;
    const roleKey = newRoleLabel.trim().toUpperCase().replace(/\s+/g, '_');
    if (roles.some(r => r.role_key === roleKey)) {
      notify('error', 'That role already exists.');
      return;
    }
    const next: IdCardRoleConfig[] = [
      ...roles,
      {
        id: `role-${Date.now()}`,
        role_key: roleKey,
        label: newRoleLabel.trim().toUpperCase(),
        prefix: newRolePrefix.trim().toUpperCase() || 'YARA-M',
        badge_bg_color: newRoleColor,
        badge_text_color: '#FFFFFF',
        sort_order: roles.length + 1,
        is_active: true
      }
    ];
    const saved = await saveIdCardRoles(next, adminInfo);
    setRoles(saved);
    setNewRoleLabel('');
    setNewRolePrefix('YARA-');
    notify('success', `Added role "${roleKey}".`);
  };

  const handleSaveGlobalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setBusyAction(true);
    try {
      await saveIdCardSettings(settings, adminInfo);
      await loadAll();
      notify('success', 'Global ID card settings, validity period, and corporate defaults saved.');
    } catch (err: any) {
      notify('error', err?.message || 'Could not save settings.');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* HEADER BANNER */}
      <div className="bg-gradient-to-r from-[#06143F] via-[#073B91] to-[#040B24] rounded-3xl p-6 sm:p-8 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-xl">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-400/20 border border-cyan-400/40 text-cyan-200 text-[11px] font-black uppercase tracking-wider">
            <CreditCard className="w-3.5 h-3.5" />
            <span>Membership Management • CR80 PVC ID Card Suite</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
            Dynamic Membership ID Card Designer &amp; Management
          </h2>
          <p className="text-xs sm:text-sm text-blue-100/90 max-w-2xl leading-relaxed">
            Design double-sided CR80 (85.60 × 53.98 mm) corporate ID cards visually, manage roles &amp; validity rules, issue single or bulk cards with secure back-side verification QR codes, and export 300-DPI print-ready PDFs.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAll}
          className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-2 border border-white/15 cursor-pointer shrink-0 self-start lg:self-center"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync Registry</span>
        </button>
      </div>

      {feedbackBanner && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2 border ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedbackBanner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{feedbackBanner.text}</span>
        </div>
      )}

      {/* SUB-NAVIGATION TABS */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'dashboard', label: `Dashboard & Issued Cards (${issuedCards.length})`, icon: CreditCard },
          { id: 'designer', label: 'ID Card Designer (Front & Back)', icon: Palette },
          { id: 'roles_settings', label: 'Roles, Validity & Branding Settings', icon: Settings },
          { id: 'audit', label: `Audit Logs (${auditLogs.length})`, icon: History }
        ].map(t => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition cursor-pointer ${
                active
                  ? 'bg-[#06143F] text-white shadow-md'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-16 text-center text-slate-400 flex flex-col items-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
          <span className="text-xs font-bold">Loading YARA Membership ID Card Registry...</span>
        </div>
      ) : subTab === 'dashboard' ? (
        <div className="space-y-6">
          {/* KPI SUMMARY CARDS */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Registered Members', value: totalMembers, color: 'text-slate-900', bg: 'bg-white border-slate-200' },
              { label: 'Active Cards', value: activeCardsCount, color: 'text-emerald-700', bg: 'bg-emerald-50/60 border-emerald-200' },
              { label: 'Expiring Soon (≤30d)', value: expiringSoonCount, color: 'text-amber-700', bg: 'bg-amber-50/70 border-amber-200' },
              { label: 'Expired Cards', value: expiredCardsCount, color: 'text-orange-700', bg: 'bg-orange-50/70 border-orange-200' },
              { label: 'Revoked / Suspended', value: revokedCardsCount, color: 'text-red-700', bg: 'bg-red-50/70 border-red-200' },
              { label: 'Awaiting Issuance', value: awaitingCount, color: 'text-indigo-700', bg: 'bg-indigo-50/70 border-indigo-200' }
            ].map(kpi => (
              <div key={kpi.label} className={`p-4 rounded-2xl border ${kpi.bg} shadow-2xs`}>
                <p className={`text-2xl font-black ${kpi.color}`}>{kpi.value}</p>
                <p className="text-[11px] font-bold text-slate-500 mt-0.5">{kpi.label}</p>
              </div>
            ))}
          </div>

          {/* SEARCH, FILTERS & BULK ACTIONS */}
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5 text-xs">
              <div className="relative md:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search member name, email, or Member ID (e.g. YARA-M00001)..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-200 font-medium outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={roleFilter}
                onChange={e => setRoleFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-700"
              >
                <option value="ALL">All Roles</option>
                {roles.map(r => (
                  <option key={r.role_key} value={r.label}>
                    {r.label}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-700"
              >
                <option value="ALL">All Statuses</option>
                <option value="AWAITING_ISSUANCE">Awaiting Issuance</option>
                <option value="ACTIVE">Active</option>
                <option value="EXPIRING_SOON">Expiring Soon</option>
                <option value="EXPIRED">Expired</option>
                <option value="REVOKED">Revoked</option>
                <option value="SUSPENDED">Suspended</option>
              </select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={issueDateFilter}
                  onChange={e => setIssueDateFilter(e.target.value)}
                  className="w-1/2 px-2 py-2 rounded-xl bg-white border border-slate-200 text-[11px]"
                  title="Issued on or after"
                />
                <input
                  type="date"
                  value={expiryDateFilter}
                  onChange={e => setExpiryDateFilter(e.target.value)}
                  className="w-1/2 px-2 py-2 rounded-xl bg-white border border-slate-200 text-[11px]"
                  title="Expiring on or before"
                />
              </div>
            </div>

            {/* Bulk Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-bold text-slate-600">
                  {selectedMemberIds.length} selected of {filteredRows.length} members
                </span>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeBleed}
                    onChange={e => setIncludeBleed(e.target.checked)}
                    className="accent-indigo-600"
                  />
                  <span>Include 2mm Print Bleed &amp; Crop Marks</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleBulkIssueSelected}
                  disabled={selectedMemberIds.length === 0 || processingBulk}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{processingBulk ? 'Processing...' : 'Bulk Generate Cards'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleBulkDownloadPdf}
                  disabled={selectedMemberIds.length === 0 || processingBulk}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Bulk Double-Sided CR80 PDF</span>
                </button>
              </div>
            </div>
          </div>

          {/* MEMBERS & ISSUED ID CARDS TABLE */}
          <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="p-3.5 w-10">
                      <input
                        type="checkbox"
                        checked={
                          filteredRows.length > 0 &&
                          filteredRows.every(r => selectedMemberIds.includes(r.member.id))
                        }
                        onChange={e => {
                          if (e.target.checked) {
                            setSelectedMemberIds(filteredRows.map(r => r.member.id));
                          } else {
                            setSelectedMemberIds([]);
                          }
                        }}
                        className="accent-indigo-600"
                      />
                    </th>
                    <th className="p-3.5">Member</th>
                    <th className="p-3.5">Member ID</th>
                    <th className="p-3.5">Assigned Role</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Issued / Valid Until</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-12 text-center text-slate-400">
                        No members match your current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map(({ member, card, assignedRole, effectiveStatus, expiringSoon }) => (
                      <tr key={member.id} className="hover:bg-slate-50/70 transition">
                        <td className="p-3.5">
                          <input
                            type="checkbox"
                            checked={selectedMemberIds.includes(member.id)}
                            onChange={e => {
                              setSelectedMemberIds(prev =>
                                e.target.checked
                                  ? [...prev, member.id]
                                  : prev.filter(id => id !== member.id)
                              );
                            }}
                            className="accent-indigo-600"
                          />
                        </td>
                        <td className="p-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 overflow-hidden shrink-0 flex items-center justify-center font-black text-indigo-700">
                              {member.avatar_url && !member.avatar_url.includes('placeholder') ? (
                                <img src={member.avatar_url} alt="" className="w-full h-full object-cover" />
                              ) : (
                                (member.display_name || member.email || 'M')[0].toUpperCase()
                              )}
                            </div>
                            <div>
                              <p className="font-bold text-slate-900">{member.display_name || 'Unnamed Member'}</p>
                              <p className="text-[11px] text-slate-400">{member.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-3.5 font-mono font-bold text-indigo-700">
                          {card?.card_number || member.member_id || (
                            <span className="text-slate-400 font-sans italic text-[11px]">Auto on issue</span>
                          )}
                        </td>
                        <td className="p-3.5">
                          <select
                            value={assignedRole}
                            onChange={e =>
                              setMemberRoleDrafts(prev => ({ ...prev, [member.id]: e.target.value }))
                            }
                            className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-black text-[11px] text-slate-800"
                          >
                            {roles
                              .filter(r => r.is_active)
                              .map(r => (
                                <option key={r.role_key} value={r.label}>
                                  {r.label}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                              effectiveStatus === 'ACTIVE'
                                ? expiringSoon
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                                : effectiveStatus === 'EXPIRED'
                                ? 'bg-orange-100 text-orange-800'
                                : effectiveStatus === 'REVOKED'
                                ? 'bg-red-100 text-red-800'
                                : effectiveStatus === 'SUSPENDED'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {effectiveStatus === 'AWAITING_ISSUANCE'
                              ? 'Awaiting Card'
                              : expiringSoon
                              ? 'Expiring Soon'
                              : effectiveStatus}
                          </span>
                        </td>
                        <td className="p-3.5 text-[11px] text-slate-600">
                          {card ? (
                            <div>
                              <p>Issued: <strong>{formatDisplayDate(card.issue_date)}</strong></p>
                              <p>Valid Until: <strong className="text-indigo-700">{formatDisplayDate(card.expiry_date)}</strong></p>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="p-3.5 text-right whitespace-nowrap space-x-1">
                          {!card ? (
                            <button
                              type="button"
                              onClick={() => openIssueModal(member, assignedRole)}
                              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                            >
                              Issue ID Card
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setViewingCard(card)}
                                className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold cursor-pointer"
                                title="View Front & Back, Download PDF, Print"
                              >
                                <Eye className="w-3.5 h-3.5 inline mr-1" />
                                View / PDF
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRenewTargetCard(card);
                                  setRenewExpiryDate(
                                    addMonthsToIsoDate(
                                      formatIsoDate(new Date()),
                                      settings?.defaultValidityMonths || 24
                                    )
                                  );
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold cursor-pointer"
                                title="Renew Membership"
                              >
                                Renew
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReissueTargetCard(card);
                                  setReissueRole(assignedRole);
                                  setReissueTemplateId(templates.find(t => t.is_default)?.id || templates[0]?.id || '');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold cursor-pointer"
                                title="Reissue lost/damaged card with latest template & fresh QR token"
                              >
                                <RotateCw className="w-3.5 h-3.5 inline mr-1" />
                                Reissue
                              </button>
                              {effectiveStatus !== 'REVOKED' ? (
                                <button
                                  type="button"
                                  onClick={() => handleChangeCardStatus(card, 'REVOKED')}
                                  className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold cursor-pointer"
                                  title="Revoke card & invalidate verification token"
                                >
                                  Revoke
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleChangeCardStatus(card, 'ACTIVE')}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                                >
                                  Reactivate
                                </button>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : subTab === 'designer' && settings ? (
        <YaraIdCardDesigner
          templates={templates}
          roles={roles}
          settings={settings}
          sampleMembers={members.map(m => ({
            id: m.id,
            fullName: m.display_name || m.email.split('@')[0],
            memberId: m.member_id || 'YARA-M00001',
            photoUrl: m.avatar_url,
            roleLabel: mapProfileRoleToIdRole(m.role)
          }))}
          admin={adminInfo}
          onTemplatesChanged={loadAll}
        />
      ) : subTab === 'roles_settings' && settings ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: CONFIGURABLE MEMBERSHIP ROLES */}
          <div className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 space-y-5 shadow-xs">
            <div>
              <h3 className="text-lg font-black text-slate-900">Configurable Membership Roles</h3>
              <p className="text-xs text-slate-500">
                Add, rename, reorder, change ID prefixes &amp; badge colors, or deactivate roles. Each issued card shows only the member&apos;s assigned role.
              </p>
            </div>

            <div className="space-y-2.5">
              {roles.map((r, idx) => (
                <div
                  key={r.role_key}
                  className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                    r.is_active ? 'bg-slate-50 border-slate-200' : 'bg-slate-100/60 border-slate-200 opacity-60'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="color"
                      value={r.badge_bg_color}
                      onChange={e =>
                        setRoles(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, badge_bg_color: e.target.value } : item))
                        )
                      }
                      className="w-7 h-7 rounded cursor-pointer border border-slate-300"
                    />
                    <input
                      type="text"
                      value={r.label}
                      onChange={e =>
                        setRoles(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 font-black uppercase w-32"
                    />
                    <input
                      type="text"
                      value={r.prefix}
                      onChange={e =>
                        setRoles(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, prefix: e.target.value } : item))
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 font-mono font-bold w-24"
                      title="Member ID prefix (e.g. YARA-M)"
                    />
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const copy = [...roles];
                        [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                        setRoles(copy);
                      }}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === roles.length - 1}
                      onClick={() => {
                        const copy = [...roles];
                        [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                        setRoles(copy);
                      }}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRoles(prev =>
                          prev.map((item, i) => (i === idx ? { ...item, is_active: !item.is_active } : item))
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                        r.is_active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {r.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={async () => {
                const saved = await saveIdCardRoles(roles, adminInfo);
                setRoles(saved);
                notify('success', 'Membership roles configuration saved.');
              }}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Role Changes</span>
            </button>

            {/* Add New Role Form */}
            <form onSubmit={handleAddRole} className="pt-4 border-t border-slate-100 space-y-2.5 text-xs">
              <p className="font-black text-slate-700 uppercase text-[11px]">Add New Custom Role</p>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={newRoleLabel}
                  onChange={e => setNewRoleLabel(e.target.value)}
                  placeholder="e.g. AMBASSADOR"
                  className="px-3 py-2 rounded-xl border border-slate-200 font-bold uppercase"
                />
                <input
                  type="text"
                  required
                  value={newRolePrefix}
                  onChange={e => setNewRolePrefix(e.target.value)}
                  placeholder="Prefix e.g. YARA-A"
                  className="px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold uppercase"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={newRoleColor}
                    onChange={e => setNewRoleColor(e.target.value)}
                    className="w-9 h-9 rounded cursor-pointer border border-slate-300"
                  />
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* RIGHT: VALIDITY PERIOD, CONTACT INFO, SIGNATURE & PRIVACY SETTINGS */}
          <form
            onSubmit={handleSaveGlobalSettings}
            className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xs text-xs"
          >
            <div>
              <h3 className="text-lg font-black text-slate-900">Global Validity, Branding &amp; Security Settings</h3>
              <p className="text-xs text-slate-500">
                Configure default membership duration (never hardcoded), contact details, Executive Director signature, and verification privacy.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">Default Validity Period (Months) *</span>
                <input
                  type="number"
                  min="1"
                  max="120"
                  required
                  value={settings.defaultValidityMonths}
                  onChange={e =>
                    setSettings({ ...settings, defaultValidityMonths: Math.max(1, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold"
                />
              </label>

              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">Physical PVC Card Fee (USD)</span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={settings.physicalCardFeeUsd}
                  onChange={e => setSettings({ ...settings, physicalCardFeeUsd: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-bold"
                />
              </label>

              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">Official Website (Back of Card)</span>
                <input
                  type="text"
                  value={settings.website}
                  onChange={e => setSettings({ ...settings, website: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </label>

              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">Official Email (Back of Card)</span>
                <input
                  type="email"
                  value={settings.email}
                  onChange={e => setSettings({ ...settings, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </label>
            </div>

            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">Organization Display Name</span>
              <input
                type="text"
                value={settings.organizationName}
                onChange={e => setSettings({ ...settings, organizationName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
              />
            </label>

            <label className="block">
              <span className="font-bold text-slate-700 block mb-1">Lost-Card Recovery Instructions</span>
              <textarea
                rows={2}
                value={settings.lostCardInstructions}
                onChange={e => setSettings({ ...settings, lostCardInstructions: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <input
                  ref={settingsLogoRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async e => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const url = await uploadIdCardAsset(f, 'logos');
                    setSettings(prev => (prev ? { ...prev, logoUrl: url } : prev));
                  }}
                />
                <button
                  type="button"
                  onClick={() => settingsLogoRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Default YARA Logo</span>
                </button>
              </div>
              <div>
                <input
                  ref={settingsSigRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async e => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const url = await uploadIdCardAsset(f, 'signatures');
                    setSettings(prev => (prev ? { ...prev, executiveDirectorSignatureUrl: url } : prev));
                  }}
                />
                <button
                  type="button"
                  onClick={() => settingsSigRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Executive Director Signature</span>
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.showPhotoOnVerifyDefault}
                onChange={e => setSettings({ ...settings, showPhotoOnVerifyDefault: e.target.checked })}
                className="accent-indigo-600"
              />
              <span className="font-semibold text-slate-700">
                Display member photograph on public QR verification page by default (privacy control)
              </span>
            </label>

            <button
              type="submit"
              disabled={busyAction}
              className="w-full py-3 rounded-xl bg-[#06143F] hover:bg-[#073B91] text-white font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{busyAction ? 'Saving...' : 'Save Global Settings'}</span>
            </button>
          </form>
        </div>
      ) : (
        /* AUDIT LOGS TABLE */
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-black text-slate-900 text-sm">ID Card Governance &amp; Audit Trail</h3>
              <p className="text-xs text-slate-500">
                Complete record of template updates, card issuance, renewals, reissuance, and revocations.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="p-3.5">Date &amp; Time</th>
                  <th className="p-3.5">Administrator</th>
                  <th className="p-3.5">Action</th>
                  <th className="p-3.5">Previous Values</th>
                  <th className="p-3.5">Updated Values</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-10 text-center text-slate-400">
                      No audit events logged yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map(log => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="p-3.5 text-slate-500 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="p-3.5 font-bold text-slate-900">{log.administrator_name}</td>
                      <td className="p-3.5">
                        <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-black text-[10px]">
                          {log.action}
                        </span>
                      </td>
                      <td className="p-3.5 font-mono text-[10px] text-slate-500 max-w-xs break-all">
                        {log.previous_values ? JSON.stringify(log.previous_values) : '—'}
                      </td>
                      <td className="p-3.5 font-mono text-[10px] text-slate-700 max-w-xs break-all">
                        {log.new_values ? JSON.stringify(log.new_values) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= MODAL 1: ISSUE INDIVIDUAL ID CARD ================= */}
      {issuingMember && (
        <div className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Issue Membership ID Card</h3>
                <p className="text-xs text-slate-500">{issuingMember.email}</p>
              </div>
              <button type="button" onClick={() => setIssuingMember(null)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleConfirmIssue} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Full Name on Card *</label>
                <input
                  type="text"
                  required
                  value={issueForm.fullName}
                  onChange={e => setIssueForm({ ...issueForm, fullName: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Assigned Role *</label>
                  <select
                    value={issueForm.membershipRole}
                    onChange={e => setIssueForm({ ...issueForm, membershipRole: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 font-bold"
                  >
                    {roles.filter(r => r.is_active).map(r => (
                      <option key={r.role_key} value={r.label}>
                        {r.label} ({r.prefix}...)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Card Template</label>
                  <select
                    value={issueForm.templateId}
                    onChange={e => setIssueForm({ ...issueForm, templateId: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 font-bold"
                  >
                    {templates.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.template_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Date of Issue *</label>
                  <input
                    type="date"
                    required
                    value={issueForm.issueDate}
                    onChange={e => setIssueForm({ ...issueForm, issueDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Valid Until (Expiry) *</label>
                  <input
                    type="date"
                    required
                    value={issueForm.expiryDate}
                    onChange={e => setIssueForm({ ...issueForm, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-12 rounded-lg bg-slate-200 overflow-hidden shrink-0">
                    {issueForm.photoUrl && <img src={issueForm.photoUrl} alt="" className="w-full h-full object-cover" />}
                  </div>
                  <span className="font-bold text-slate-700">Member Passport Photo</span>
                </div>
                <input
                  ref={issuePhotoRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async e => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const url = await uploadIdCardAsset(f, 'photos');
                    setIssueForm(prev => ({ ...prev, photoUrl: url }));
                  }}
                />
                <button
                  type="button"
                  onClick={() => issuePhotoRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 font-bold cursor-pointer"
                >
                  Upload Photo
                </button>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={issueForm.showPhotoOnVerify}
                  onChange={e => setIssueForm({ ...issueForm, showPhotoOnVerify: e.target.checked })}
                  className="accent-indigo-600"
                />
                <span className="font-semibold text-slate-700">Show member photo on public QR verification page</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIssuingMember(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black cursor-pointer"
                >
                  {busyAction ? 'Issuing...' : 'Generate & Issue Card'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 2: VIEW DOUBLE-SIDED ISSUED CARD + EXPORT / PRINT ================= */}
      {viewingCard && (
        <div className="fixed inset-0 z-[200] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-6 shadow-2xl space-y-5 my-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  {viewingCard.member_full_name} — <span className="font-mono text-indigo-600">{viewingCard.card_number}</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Role: <strong>{viewingCard.membership_role}</strong> • Status:{' '}
                  <strong>{computeEffectiveCardStatus(viewingCard)}</strong> • Valid Until:{' '}
                  <strong>{formatDisplayDate(viewingCard.expiry_date)}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setViewingCard(null)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">FRONT (CR80 — 85.60 × 53.98 mm)</p>
                <div className="shadow-xl rounded-2xl overflow-hidden border border-slate-200">
                  <YaraIdCardRenderer
                    side="front"
                    config={viewingCard.design_snapshot.front}
                    data={buildRenderDataForCard(viewingCard)}
                    svgRef={viewFrontRef}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">BACK (Dynamic QR + Director Signature)</p>
                <div className="shadow-xl rounded-2xl overflow-hidden border border-slate-200">
                  <YaraIdCardRenderer
                    side="back"
                    config={viewingCard.design_snapshot.back}
                    data={buildRenderDataForCard(viewingCard)}
                    svgRef={viewBackRef}
                  />
                </div>
              </div>
            </div>

            {/* Verification URL Copy Strip */}
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="truncate font-mono text-[11px] text-slate-700">
                <ShieldCheck className="w-4 h-4 inline text-emerald-600 mr-1.5" />
                {buildMemberVerificationUrl(viewingCard.verification_token, viewingCard.design_snapshot.website)}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      buildMemberVerificationUrl(viewingCard.verification_token, viewingCard.design_snapshot.website)
                    );
                    setCopiedToken(true);
                    setTimeout(() => setCopiedToken(false), 2000);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                >
                  {copiedToken ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedToken ? 'Copied' : 'Copy Verify Link'}</span>
                </button>
                <a
                  href={`/verify/${encodeURIComponent(viewingCard.verification_token)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-bold flex items-center gap-1"
                >
                  <span>Open Verify Page</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Print & Export Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
              <label className="flex items-center gap-1.5 font-semibold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeBleed}
                  onChange={e => setIncludeBleed(e.target.checked)}
                  className="accent-indigo-600"
                />
                <span>Include 2mm PVC Bleed &amp; Crop Marks</span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    viewFrontRef.current &&
                    exportIdCardPng(
                      viewFrontRef.current,
                      `${viewingCard.card_number}_FRONT.png`,
                      viewingCard.design_snapshot.front.backgroundColor
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                >
                  PNG Front
                </button>
                <button
                  type="button"
                  onClick={() =>
                    viewBackRef.current &&
                    exportIdCardPng(
                      viewBackRef.current,
                      `${viewingCard.card_number}_BACK.png`,
                      viewingCard.design_snapshot.back.backgroundColor
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer"
                >
                  PNG Back
                </button>
                <button
                  type="button"
                  onClick={() =>
                    viewFrontRef.current &&
                    viewBackRef.current &&
                    exportIdCardDoubleSidedPdf(
                      viewFrontRef.current,
                      viewBackRef.current,
                      `YARA_ID_${viewingCard.card_number}_CR80.pdf`,
                      {
                        includeBleed,
                        frontBg: viewingCard.design_snapshot.front.backgroundColor,
                        backBg: viewingCard.design_snapshot.back.backgroundColor
                      }
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download 300-DPI Double-Sided PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    viewFrontRef.current &&
                    viewBackRef.current &&
                    printIdCardDoubleSided(viewFrontRef.current, viewBackRef.current, viewingCard.card_number)
                  }
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL 3: RENEW MEMBERSHIP ================= */}
      {renewTargetCard && (
        <div className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleConfirmRenew} className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="text-lg font-black text-slate-900">Renew Membership Card</h3>
            <p className="text-slate-500">
              Extending validity for <strong>{renewTargetCard.member_full_name}</strong> ({renewTargetCard.card_number}).
            </p>
            <div>
              <label className="font-bold text-slate-700 block mb-1">New Expiry / Valid Until Date *</label>
              <input
                type="date"
                required
                value={renewExpiryDate}
                onChange={e => setRenewExpiryDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 font-mono font-bold"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRenewTargetCard(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busyAction} className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-black cursor-pointer">
                Confirm Renewal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL 4: REISSUE DAMAGED / LOST CARD ================= */}
      {reissueTargetCard && (
        <div className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleConfirmReissue} className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="text-lg font-black text-slate-900">Reissue Membership ID Card</h3>
            <p className="text-slate-500">
              Reissuing <strong>{reissueTargetCard.card_number}</strong> refreshes the design snapshot with the selected template, updates member details, and rotates the QR verification token so lost cards cannot be verified.
            </p>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Membership Role</label>
              <select
                value={reissueRole}
                onChange={e => setReissueRole(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
              >
                {roles.filter(r => r.is_active).map(r => (
                  <option key={r.role_key} value={r.label}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Template to Apply</label>
              <select
                value={reissueTemplateId}
                onChange={e => setReissueTemplateId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
              >
                {templates.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.template_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReissueTargetCard(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busyAction} className="px-5 py-2 rounded-xl bg-amber-600 text-white font-black cursor-pointer">
                Confirm Reissue
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OFFSCREEN BULK CR80 RENDERING STAGE */}
      {bulkRenderCards.length > 0 && (
        <div className="fixed -left-[9999px] top-0 pointer-events-none opacity-0" aria-hidden="true">
          {bulkRenderCards.map(card => {
            const renderData = buildRenderDataForCard(card);
            return (
              <div key={card.id} className="w-[1011px]">
                <YaraIdCardRenderer
                  side="front"
                  config={card.design_snapshot.front}
                  data={renderData}
                  svgRef={{
                    get current() {
                      return bulkFrontRefs.current[card.id] || null;
                    },
                    set current(el) {
                      bulkFrontRefs.current[card.id] = el;
                    }
                  }}
                />
                <YaraIdCardRenderer
                  side="back"
                  config={card.design_snapshot.back}
                  data={renderData}
                  svgRef={{
                    get current() {
                      return bulkBackRefs.current[card.id] || null;
                    },
                    set current(el) {
                      bulkBackRefs.current[card.id] = el;
                    }
                  }}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
