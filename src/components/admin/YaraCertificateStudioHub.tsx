import React, { useState, useEffect } from 'react';
import {
  Award,
  Plus,
  Search,
  Lock,
  Unlock,
  Edit3,
  Copy,
  Trash2,
  Ban,
  CheckCircle2,
  Download,
  Upload,
  FileSpreadsheet,
  History,
  LayoutTemplate,
  Sparkles,
  RefreshCw,
  FolderArchive,
  ShieldAlert,
  Loader2,
  ExternalLink,
  X
} from 'lucide-react';
import {
  BulkRecipientRow,
  CERTIFICATE_CATEGORIES,
  CertificateCategoryId,
  VerificationLogEntry,
  YaraCertificateRecord,
  YaraDesignerTemplate
} from '../../types/certificateDesigner';
import {
  buildOfficialVerificationUrl,
  createDefaultYaraDesign,
  deleteDesignerTemplate,
  deleteStudioCertificate,
  downloadBulkCsvSample,
  exportCertificatesToCsv,
  generateUniqueCertificateNumber,
  getCategoryMeta,
  listDesignerTemplates,
  listStudioCertificates,
  listVerificationHistory,
  parseBulkRecipientsCsv,
  populateDesignWithRecord,
  saveStudioCertificate,
  syncTemplateLayoutToCertificates,
  updateStudioCertificateFlags
} from '../../services/yaraCertificateStudioService';
import {
  getAllEventRegistrations,
  unlockEducatorCertificate,
  updateRegistrationStatus
} from '../../services/eventRegistrationService';
import { getAllUnifiedCertificates } from '../../services/greatLearningCertService';
import { supabase } from '../../lib/supabase';
import { YaraCertificateDesigner } from '../certificates/YaraCertificateDesigner';
import { renderDesignDocumentToPdfBytes } from '../certificates/YaraVectorCertificateRenderer';
import { createZipBlob } from '../../utils/zipBuilder';
import { useAuth } from '../AuthContext';
import {
  downloadLocalBackupJson,
  importBackupJsonAndMerge,
  syncLocalRecordsToCloud
} from '../../utils/certificateDeviceSync';

type StudioSubTab = 'registry' | 'designer' | 'templates' | 'bulk' | 'history';

export default function YaraCertificateStudioHub() {
  const { user, profile } = useAuth();
  const adminEmail = user?.email || profile?.email || 'admin@yaria.tech';

  const [subTab, setSubTab] = useState<StudioSubTab>('registry');
  const [certificates, setCertificates] = useState<YaraCertificateRecord[]>([]);
  const [templates, setTemplates] = useState<YaraDesignerTemplate[]>([]);
  const [logs, setLogs] = useState<VerificationLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Designer active context
  const [editingRecord, setEditingRecord] = useState<YaraCertificateRecord | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<YaraDesignerTemplate | null>(null);

  // Registry Filters
  const [activeCategory, setActiveCategory] = useState<CertificateCategoryId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterProgramme, setFilterProgramme] = useState('');
  const [filterInstitution, setFilterInstitution] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'valid' | 'revoked' | 'expired'>('all');
  const [filterLock, setFilterLock] = useState<'all' | 'unlocked' | 'locked'>('all');

  // Bulk Generation State
  const [bulkCategory, setBulkCategory] = useState<CertificateCategoryId>('ai-for-educators');
  const [bulkTemplateId, setBulkTemplateId] = useState<string>('tpl-ai-educators');
  const [bulkHideInstitution, setBulkHideInstitution] = useState<boolean>(true);
  const [bulkRows, setBulkRows] = useState<BulkRecipientRow[]>([]);
  const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number; status: string } | null>(null);

  // Single Certificate Verification History Modal
  const [inspectCertNumber, setInspectCertNumber] = useState<string | null>(null);
  const [inspectLogs, setInspectLogs] = useState<VerificationLogEntry[]>([]);

  const [notice, setNotice] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [syncingTemplateId, setSyncingTemplateId] = useState<string | null>(null);
  const [syncingCloud, setSyncingCloud] = useState(false);

  const handleSyncThisDeviceToCloud = async () => {
    setSyncingCloud(true);
    try {
      const report = await syncLocalRecordsToCloud();
      const summary = `Synced to Supabase: ${report.registrationsSynced} registration(s), ${report.studioCertsSynced} studio cert(s), ${report.lmsCertsSynced} LMS cert(s).`;
      if (report.errors.length > 0) {
        alert(`${summary}\n\nSome items could not sync:\n${report.errors.slice(0, 6).join('\n')}`);
      } else {
        showNotice(summary);
      }
      await loadAll();
    } catch (err: any) {
      alert(err?.message || 'Unable to sync local records to cloud.');
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleImportBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSyncingCloud(true);
    try {
      const report = await importBackupJsonAndMerge(file);
      const summary = `Imported & synced: ${report.registrationsSynced} registration(s), ${report.studioCertsSynced} studio cert(s), ${report.lmsCertsSynced} LMS cert(s).`;
      if (report.errors.length > 0) {
        alert(`${summary}\n\nSome items could not sync to cloud:\n${report.errors.slice(0, 6).join('\n')}`);
      } else {
        showNotice(summary);
      }
      await loadAll();
    } catch (err: any) {
      alert(err?.message || 'Invalid backup JSON file.');
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleBulkSyncTemplate = async (
    tpl: YaraDesignerTemplate,
    scope: 'category' | 'all'
  ) => {
    const scopeLabel =
      scope === 'all'
        ? 'ALL certificates across every category'
        : `all "${getCategoryMeta(tpl.category).label}" certificates`;
    const confirmed = window.confirm(
      `Apply the layout of "${tpl.name}" to ${scopeLabel}?\n\nEach recipient's name, school/province, serial number, QR code, and issue date will be preserved. Locked certificates are skipped unless unlocked.`
    );
    if (!confirmed) return;

    setSyncingTemplateId(tpl.id);
    try {
      const result = await syncTemplateLayoutToCertificates(tpl, {
        scope,
        includeLocked: false,
        updatedBy: adminEmail,
      });
      const updatedMap = new Map(result.updatedRecords.map(r => [r.id, r]));
      setCertificates(prev => prev.map(c => updatedMap.get(c.id) || c));
      setNotice(
        `Bulk layout sync complete: ${result.updatedCount} certificate(s) updated to match "${tpl.name}"` +
          (result.skippedLockedCount > 0 ? ` (${result.skippedLockedCount} locked skipped).` : '.')
      );
    } catch (err: any) {
      setNotice(err?.message || 'Bulk template sync failed.');
    } finally {
      setSyncingTemplateId(null);
    }
  };

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const inferCategory = (text: string, fallback: CertificateCategoryId = 'general'): CertificateCategoryId => {
    const t = (text || '').toLowerCase();
    if (t.includes('educator') || t.includes('pedagogy') || t.includes('bootcamp') || t.includes('ai-edu') || t.includes('ai_edu') || t.includes('rag')) {
      return 'ai-for-educators';
    }
    if (t.includes('robot') || t.includes('embedded') || t.includes('hardware')) return 'robotics-embedded';
    if (t.includes('code') || t.includes('coding') || t.includes('program') || t.includes('python') || t.includes('software')) return 'coding-programming';
    if (t.includes('comp') || t.includes('arena') || t.includes('championship')) return 'competitions-arena';
    if (t.includes('capstone') || t.includes('project')) return 'capstone-projects';
    if (t.includes('kid')) return 'yara-kids';
    if (t.includes('mentor') || t.includes('leader')) return 'mentorship-leadership';
    return fallback;
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [studioCerts, tplList, histLogs, eventRegs, accreditedRes, legacyCertsRes] = await Promise.all([
        listStudioCertificates(),
        listDesignerTemplates(),
        listVerificationHistory(),
        getAllEventRegistrations().catch(() => []),
        supabase.from('yara_accredited_certificates').select('*').order('created_at', { ascending: false }).then(r => r.data || []).catch(() => []),
        supabase.from('certificates').select('*').order('created_at', { ascending: false }).then(r => r.data || []).catch(() => [])
      ]);

      const mergedByNum = new Map<string, YaraCertificateRecord>();
      studioCerts.forEach(c => mergedByNum.set(c.certificate_number.toUpperCase(), c));

      // 1. Merge Event Registrations (AI for Educators Bootcamp & all bootcamps)
      (eventRegs || []).forEach(reg => {
        const code = (reg.registration_code || reg.id).toUpperCase();
        const certNum = reg.certificate_number || `YARA-AI-EDU-2026-${code.replace('YARA-AI-', '')}`;
        if (mergedByNum.has(certNum.toUpperCase())) return;
        const title = reg.certificate_title || reg.event_title || 'AI for Educators Masterclass & Pedagogy Accreditation';
        const cat = inferCategory(`${reg.event_id || ''} ${title}`, 'ai-for-educators');
        mergedByNum.set(certNum.toUpperCase(), {
          id: `reg_${reg.id}`,
          raw_id: reg.id,
          source: 'event_registration',
          certificate_number: certNum,
          recipient_name: reg.full_name,
          recipient_email: reg.email,
          institution: reg.school_institution || undefined,
          province: reg.province || undefined,
          programme: title,
          category: cat,
          certificate_title: 'CERTIFICATE OF COMPLETION',
          achievement: reg.certificate_grade || 'Distinction in Educational AI Pedagogy',
          issue_date:
            (reg as any).issue_date ||
            (reg.certificate_unlocked_at
              ? new Date(reg.certificate_unlocked_at).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric'
                })
              : '20 September 2026'),
          status: 'valid',
          is_unlocked: Boolean(reg.certificate_unlocked && reg.approval_status === 'approved'),
          verification_url: buildOfficialVerificationUrl(certNum),
          created_at: reg.created_at || new Date().toISOString()
        });
      });

      // 2. Merge Supabase yara_accredited_certificates (AI for Educators, RAG, Robotics, Coding)
      (accreditedRes as any[]).forEach(ac => {
        const certNum = String(ac.certificate_number || '').trim();
        if (!certNum || mergedByNum.has(certNum.toUpperCase())) return;
        const cat = inferCategory(
          `${ac.certificate_type || ''} ${ac.course_category || ''} ${ac.course_title || ''} ${certNum}`,
          'ai-for-educators'
        );
        mergedByNum.set(certNum.toUpperCase(), {
          id: `acc_${ac.id || certNum}`,
          raw_id: ac.id,
          source: 'lms',
          certificate_number: certNum,
          recipient_name: ac.student_name || 'YARA Graduate',
          recipient_email: ac.user_email || undefined,
          programme: ac.course_title || 'AI for Educators Masterclass',
          category: cat,
          certificate_title: 'CERTIFICATE OF COMPLETION',
          achievement: ac.grade || 'Distinction with Honors',
          issue_date: ac.issue_date || '20 September 2026',
          status: 'valid',
          is_unlocked: true,
          verification_url: buildOfficialVerificationUrl(certNum),
          created_at: ac.created_at || new Date().toISOString()
        });
      });

      // 3. Merge Supabase public.certificates (legacy & issued certificates)
      (legacyCertsRes as any[]).forEach(lc => {
        const certNum = String(lc.certificate_number || '').trim();
        if (!certNum || mergedByNum.has(certNum.toUpperCase())) return;
        const cat = inferCategory(`${lc.course_title || ''} ${certNum}`, 'general');
        mergedByNum.set(certNum.toUpperCase(), {
          id: `leg_${lc.id || certNum}`,
          raw_id: lc.id,
          source: 'lms',
          certificate_number: certNum,
          recipient_name: lc.student_name || lc.recipient_name || 'YARA Graduate',
          recipient_email: lc.user_email || undefined,
          programme: lc.course_title || 'YARA Accreditation Programme',
          category: cat,
          certificate_title: 'CERTIFICATE OF COMPLETION',
          achievement: lc.grade || 'Distinction',
          issue_date: lc.issue_date || (lc.issued_at ? new Date(lc.issued_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '20 September 2026'),
          status: lc.is_valid === false ? 'revoked' : 'valid',
          is_unlocked: true,
          verification_url: buildOfficialVerificationUrl(certNum),
          created_at: lc.created_at || new Date().toISOString()
        });
      });

      // 4. Merge persisted local unified certificates
      try {
        getAllUnifiedCertificates().forEach(u => {
          const certNum = (u.certificateNumber || '').trim();
          if (!certNum || mergedByNum.has(certNum.toUpperCase())) return;
          const cat = inferCategory(`${u.certificateType || ''} ${u.courseCategory || ''} ${u.courseTitle || ''} ${certNum}`, 'robotics-embedded');
          mergedByNum.set(certNum.toUpperCase(), {
            id: `uni_${u.id || certNum}`,
            source: 'lms',
            certificate_number: certNum,
            recipient_name: u.studentName,
            recipient_email: u.userEmail,
            programme: u.courseTitle,
            category: cat,
            certificate_title: 'CERTIFICATE OF COMPLETION',
            achievement: u.grade || 'Distinction',
            issue_date: u.issueDate || '20 September 2026',
            status: 'valid',
            is_unlocked: true,
            verification_url: buildOfficialVerificationUrl(certNum),
            created_at: new Date().toISOString()
          });
        });
      } catch {}

      const allCombined = Array.from(mergedByNum.values()).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      setCertificates(allCombined);
      setTemplates(tplList);
      setLogs(histLogs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Category counts for labeled category tabs
  const categoryCounts = certificates.reduce<Record<string, number>>((acc, c) => {
    acc[c.category] = (acc[c.category] || 0) + 1;
    return acc;
  }, {});

  const filteredCerts = certificates.filter(c => {
    if (activeCategory !== 'all' && c.category !== activeCategory) return false;
    if (filterStatus !== 'all' && c.status !== filterStatus) return false;
    if (filterLock === 'unlocked' && !c.is_unlocked) return false;
    if (filterLock === 'locked' && c.is_unlocked) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      if (
        !c.recipient_name.toLowerCase().includes(q) &&
        !c.certificate_number.toLowerCase().includes(q) &&
        !(c.recipient_email || '').toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    if (filterProgramme.trim() && !c.programme.toLowerCase().includes(filterProgramme.toLowerCase())) {
      return false;
    }
    if (
      filterInstitution.trim() &&
      !(c.institution || '').toLowerCase().includes(filterInstitution.toLowerCase())
    ) {
      return false;
    }
    if (filterDate.trim() && !c.issue_date.toLowerCase().includes(filterDate.toLowerCase())) {
      return false;
    }
    return true;
  });

  const handleToggleUnlock = async (cert: YaraCertificateRecord) => {
    const nextUnlocked = !cert.is_unlocked;
    if (cert.source === 'event_registration' && cert.raw_id) {
      await unlockEducatorCertificate(
        cert.raw_id,
        nextUnlocked,
        adminEmail,
        cert.achievement || 'Distinction in Educational AI Pedagogy'
      );
      if (nextUnlocked) {
        await updateRegistrationStatus(cert.raw_id, 'verified', 'approved', adminEmail).catch(() => {});
      }
    } else {
      await updateStudioCertificateFlags(cert.id, cert.certificate_number, {
        is_unlocked: nextUnlocked
      });
    }
    setCertificates(prev =>
      prev.map(c => (c.id === cert.id ? { ...c, is_unlocked: nextUnlocked } : c))
    );
    showNotice(
      `${cert.certificate_number} ${nextUnlocked ? 'unlocked for recipient & verification' : 'locked'}.`
    );
  };

  const handleBatchUnlockVisible = async () => {
    const lockedVisible = filteredCerts.filter(c => !c.is_unlocked);
    if (lockedVisible.length === 0) {
      showNotice('All visible certificates in this category are already unlocked.');
      return;
    }
    if (!window.confirm(`Unlock all ${lockedVisible.length} locked certificates in this view?`)) {
      return;
    }
    for (const cert of lockedVisible) {
      if (cert.source === 'event_registration' && cert.raw_id) {
        await unlockEducatorCertificate(
          cert.raw_id,
          true,
          adminEmail,
          cert.achievement || 'Distinction in Educational AI Pedagogy'
        );
        await updateRegistrationStatus(cert.raw_id, 'verified', 'approved', adminEmail).catch(() => {});
      } else {
        await updateStudioCertificateFlags(cert.id, cert.certificate_number, {
          is_unlocked: true
        });
      }
    }
    setCertificates(prev =>
      prev.map(c =>
        lockedVisible.some(lv => lv.id === c.id) ? { ...c, is_unlocked: true } : c
      )
    );
    showNotice(`Unlocked ${lockedVisible.length} certificates!`);
  };

  const handleToggleRevoke = async (cert: YaraCertificateRecord) => {
    const nextStatus = cert.status === 'revoked' ? 'valid' : 'revoked';
    if (
      nextStatus === 'revoked' &&
      !window.confirm(`Revoke certificate ${cert.certificate_number}? Public verification will display a revocation warning.`)
    ) {
      return;
    }
    await updateStudioCertificateFlags(cert.id, cert.certificate_number, {
      status: nextStatus
    });
    setCertificates(prev =>
      prev.map(c => (c.id === cert.id ? { ...c, status: nextStatus } : c))
    );
    showNotice(`Certificate ${cert.certificate_number} marked as ${nextStatus.toUpperCase()}.`);
  };

  const handleDuplicate = async (cert: YaraCertificateRecord) => {
    const meta = getCategoryMeta(cert.category);
    const nextNum = await generateUniqueCertificateNumber(meta.prefix);
    const baseDesign =
      cert.design_json ||
      createDefaultYaraDesign({
        category: cert.category,
        certificateTitle: cert.certificate_title,
        programmeSubtitle: cert.programme,
        recipientName: `${cert.recipient_name} (Copy)`,
        institution: cert.institution,
        province: cert.province,
        achievement: cert.achievement,
        certificateNumber: nextNum,
        issueDate: cert.issue_date
      });
    const duplicatedDesign = populateDesignWithRecord(baseDesign, {
      recipientName: `${cert.recipient_name} (Copy)`,
      institution: cert.institution,
      province: cert.province,
      programme: cert.programme,
      certificateTitle: cert.certificate_title,
      achievement: cert.achievement,
      certificateNumber: nextNum,
      issueDate: cert.issue_date,
      hideInstitution: cert.category === 'ai-for-educators' && !cert.institution
    });

    const created = await saveStudioCertificate({
      certificate_number: nextNum,
      recipient_name: `${cert.recipient_name} (Copy)`,
      recipient_email: cert.recipient_email,
      institution: cert.institution,
      province: cert.province,
      programme: cert.programme,
      category: cert.category,
      certificate_title: cert.certificate_title,
      achievement: cert.achievement,
      issue_date: cert.issue_date,
      status: 'valid',
      is_unlocked: cert.is_unlocked,
      design_json: duplicatedDesign,
      created_by: adminEmail
    });
    setCertificates(prev => [created, ...prev]);
    showNotice(`Duplicated as ${created.certificate_number}.`);
  };

  const handleDelete = async (cert: YaraCertificateRecord) => {
    if (!window.confirm(`Delete certificate ${cert.certificate_number} for ${cert.recipient_name}?`)) {
      return;
    }
    await deleteStudioCertificate(cert.id, cert.certificate_number);
    setCertificates(prev => prev.filter(c => c.id !== cert.id));
    showNotice(`Deleted ${cert.certificate_number}.`);
  };

  const handleDownloadPdfForRecord = async (cert: YaraCertificateRecord) => {
    setDownloadingId(cert.id);
    try {
      const doc =
        cert.design_json ||
        createDefaultYaraDesign({
          category: cert.category,
          certificateTitle: cert.certificate_title,
          programmeSubtitle: cert.programme,
          recipientName: cert.recipient_name,
          institution: cert.institution,
          province: cert.province,
          achievement: cert.achievement,
          certificateNumber: cert.certificate_number,
          issueDate: cert.issue_date,
          hideInstitution: cert.category === 'ai-for-educators' && !cert.institution
        });
      const bytes = await renderDesignDocumentToPdfBytes(doc, cert.certificate_number);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${cert.certificate_number}_${cert.recipient_name.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleInspectHistory = async (certNum: string) => {
    setInspectCertNumber(certNum);
    const certLogs = await listVerificationHistory(certNum);
    setInspectLogs(certLogs);
  };

  /* ================= BULK CSV UPLOAD & ZIP GENERATION ================= */
  const handleBulkFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const text = String(ev.target?.result || '');
      const parsed = parseBulkRecipientsCsv(text);
      setBulkRows(parsed);
      showNotice(`Loaded ${parsed.length} recipient records from ${file.name}.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleGenerateBulkZip = async () => {
    if (bulkRows.length === 0) return;
    const chosenTpl =
      templates.find(t => t.id === bulkTemplateId) || templates[0];
    const baseDesign =
      chosenTpl?.design_json || createDefaultYaraDesign({ category: bulkCategory });
    const meta = getCategoryMeta(bulkCategory);

    const usedInBatch = new Set<string>();
    const zipEntries: Array<{ filename: string; data: Uint8Array }> = [];
    const createdRecords: YaraCertificateRecord[] = [];

    setBulkProgress({ current: 0, total: bulkRows.length, status: 'Starting bulk generation...' });

    try {
      for (let i = 0; i < bulkRows.length; i++) {
        const row = bulkRows[i];
        setBulkProgress({
          current: i + 1,
          total: bulkRows.length,
          status: `Generating ${i + 1}/${bulkRows.length}: ${row.fullName}`
        });

        const certNum = await generateUniqueCertificateNumber(
          chosenTpl?.programme_code || meta.prefix,
          new Date().getFullYear(),
          usedInBatch
        );
        usedInBatch.add(certNum.toUpperCase());

        const populatedDesign = populateDesignWithRecord(baseDesign, {
          recipientName: row.fullName,
          institution: bulkHideInstitution ? '' : row.institution,
          province: bulkHideInstitution ? '' : row.province,
          programme: row.programme || undefined,
          achievement: row.achievement || undefined,
          certificateNumber: certNum,
          issueDate: row.issueDate,
          hideInstitution: bulkHideInstitution
        });

        const saved = await saveStudioCertificate({
          certificate_number: certNum,
          recipient_name: row.fullName,
          recipient_email: row.email,
          institution: bulkHideInstitution ? undefined : row.institution || undefined,
          province: bulkHideInstitution ? undefined : row.province || undefined,
          programme:
            row.programme ||
            populatedDesign.layers.find(l => l.bindingKey === 'programmeSubtitle')?.text ||
            meta.label,
          category: bulkCategory,
          certificate_title:
            populatedDesign.layers.find(l => l.bindingKey === 'certificateTitle')?.text ||
            'CERTIFICATE OF COMPLETION',
          achievement:
            row.achievement ||
            populatedDesign.layers.find(l => l.bindingKey === 'achievementBadge')?.text ||
            'Distinction',
          issue_date: row.issueDate,
          status: 'valid',
          is_unlocked: true,
          template_id: chosenTpl?.id,
          design_json: populatedDesign,
          created_by: adminEmail
        });
        createdRecords.push(saved);

        const pdfBytes = await renderDesignDocumentToPdfBytes(populatedDesign, certNum);
        const safeName = row.fullName.replace(/[^a-zA-Z0-9]/g, '_');
        zipEntries.push({
          filename: `${certNum}_${safeName}.pdf`,
          data: pdfBytes
        });
      }

      setBulkProgress({
        current: bulkRows.length,
        total: bulkRows.length,
        status: 'Packaging ZIP archive...'
      });

      const zipBlob = createZipBlob(zipEntries);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `YARA_Certificates_${meta.prefix}_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setCertificates(prev => [...createdRecords, ...prev]);
      showNotice(`Generated ${createdRecords.length} certificates, saved to database, and downloaded ZIP!`);
    } catch (err: any) {
      alert(err?.message || 'Bulk generation encountered an error.');
    } finally {
      setBulkProgress(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Studio Banner & Primary Navigation */}
      <div className="bg-gradient-to-r from-[#06143F] via-[#073B91] to-[#06143F] text-white rounded-3xl p-5 sm:p-6 shadow-xl border border-blue-900/60 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F5D77B] to-[#D9A52B] text-[#06143F] flex items-center justify-center shadow-lg shrink-0">
              <Award className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black tracking-tight">
                  YARA Professional Certificate Designer &amp; Unlock Studio
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-400/20 text-amber-300 border border-amber-400/40">
                  www.yaria.tech
                </span>
              </div>
              <p className="text-xs text-blue-200 mt-0.5">
                Design editable vector certificates, manage &amp; unlock credentials by category, generate bulk ZIP PDFs, and audit QR verifications.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncingCloud}
              onClick={handleSyncThisDeviceToCloud}
              className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Upload all certificates and teacher registrations stored on this device to Supabase so desktop & phone match"
            >
              {syncingCloud ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Sync Device → Cloud</span>
            </button>
            <button
              type="button"
              onClick={downloadLocalBackupJson}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              title="Download a JSON backup of certificates & registrations from this device"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Backup</span>
            </button>
            <label
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              title="Import a JSON backup exported from another device (e.g. phone → desktop) and sync to Supabase"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Backup</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleImportBackupFile}
                className="hidden"
                disabled={syncingCloud}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setEditingRecord(null);
                setEditingTemplate(null);
                setSubTab('designer');
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] hover:brightness-105 text-[#06143F] font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Certificate</span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-white/15">
          {[
            { id: 'registry', label: `All Certificates & Unlock (${certificates.length})`, icon: Unlock },
            { id: 'designer', label: 'Visual Certificate Designer', icon: Sparkles },
            { id: 'templates', label: `Templates (${templates.length})`, icon: LayoutTemplate },
            { id: 'bulk', label: 'Bulk Generator (CSV → ZIP)', icon: FolderArchive },
            { id: 'history', label: `Verification Logs (${logs.length})`, icon: History }
          ].map(tab => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as StudioSubTab)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-white text-[#06143F] shadow-md'
                    : 'bg-white/10 text-blue-100 hover:bg-white/20'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 print:hidden">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* ====================================================================
          TAB 1: ALL CERTIFICATES & CATEGORIZED UNLOCK MANAGER
         ==================================================================== */}
      {subTab === 'registry' && (
        <div className="space-y-4">
          {/* Labeled Category Filter Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Certificate Categories (Select to View &amp; Unlock)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleBatchUnlockVisible}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock All in View</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportCertificatesToCsv(filteredCerts)}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={loadAll}
                  className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                  title="Refresh registry"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  activeCategory === 'all'
                    ? 'bg-[#06143F] text-white border-[#06143F]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                All Categories ({certificates.length})
              </button>
              {CERTIFICATE_CATEGORIES.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                    activeCategory === cat.id
                      ? 'bg-[#073B91] text-white border-[#073B91] shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      activeCategory === cat.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {categoryCounts[cat.id] || 0}
                  </span>
                </button>
              ))}
            </div>

            {/* Search & Multi-Facet Filter Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 pt-2 border-t border-slate-100 text-xs">
              <div className="relative lg:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search recipient name or cert #..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none"
                />
              </div>
              <input
                type="text"
                value={filterProgramme}
                onChange={e => setFilterProgramme(e.target.value)}
                placeholder="Filter programme..."
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none"
              />
              <input
                type="text"
                value={filterInstitution}
                onChange={e => setFilterInstitution(e.target.value)}
                placeholder="Filter institution..."
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none"
              />
              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
              >
                <option value="all">All Statuses</option>
                <option value="valid">Valid</option>
                <option value="revoked">Revoked</option>
                <option value="expired">Expired</option>
              </select>
              <select
                value={filterLock}
                onChange={e => setFilterLock(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
              >
                <option value="all">All Lock States</option>
                <option value="unlocked">Unlocked</option>
                <option value="locked">Locked (Pending)</option>
              </select>
            </div>
          </div>

          {/* Certificates Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                <span>Loading certificate registry...</span>
              </div>
            ) : filteredCerts.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <Award className="w-10 h-10 text-slate-300 mx-auto" />
                <div className="text-sm font-bold text-slate-700">No certificates match this filter</div>
                <p className="text-xs text-slate-500">
                  Create a new certificate in the Visual Designer or upload a CSV in Bulk Generator.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Credential ID &amp; Category</th>
                      <th className="py-3 px-4">Recipient</th>
                      <th className="py-3 px-4">Programme &amp; Achievement</th>
                      <th className="py-3 px-4">Issued</th>
                      <th className="py-3 px-4">Status / Unlock</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCerts.map(cert => {
                      const catMeta = getCategoryMeta(cert.category);
                      return (
                        <tr key={cert.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4">
                            <div className="font-mono font-black text-[#06143F]">
                              {cert.certificate_number}
                            </div>
                            <span
                              className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${catMeta.color}`}
                            >
                              {catMeta.label}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{cert.recipient_name}</div>
                            {cert.recipient_email && (
                              <div className="text-[11px] text-slate-500">{cert.recipient_email}</div>
                            )}
                            {cert.institution && cert.category !== 'ai-for-educators' && (
                              <div className="text-[10px] text-slate-500">{cert.institution}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="font-semibold text-slate-800 truncate">{cert.programme}</div>
                            <div className="text-[11px] text-blue-700 truncate">{cert.achievement}</div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-medium">
                            {cert.issue_date}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-col gap-1.5 items-start">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                  cert.status === 'valid'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : cert.status === 'revoked'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {cert.status}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleToggleUnlock(cert)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer border transition ${
                                  cert.is_unlocked
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                    : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                                }`}
                              >
                                {cert.is_unlocked ? (
                                  <>
                                    <Unlock className="w-3 h-3" /> Unlocked
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3 h-3" /> Locked — Click to Unlock
                                  </>
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRecord(cert);
                                  setEditingTemplate(null);
                                  setSubTab('designer');
                                }}
                                className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                                title="Edit Visually in Designer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadPdfForRecord(cert)}
                                disabled={downloadingId === cert.id}
                                className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 cursor-pointer"
                                title="Download 300 DPI PDF"
                              >
                                {downloadingId === cert.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicate(cert)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                title="Duplicate Certificate"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleInspectHistory(cert.certificate_number)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                title="Verification History"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleRevoke(cert)}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  cert.status === 'revoked'
                                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    : 'bg-orange-50 text-orange-700 hover:bg-orange-100'
                                }`}
                                title={cert.status === 'revoked' ? 'Reinstate Certificate' : 'Revoke Certificate'}
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(cert)}
                                className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                                title="Delete Certificate"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: FULL VISUAL CERTIFICATE DESIGNER
         ==================================================================== */}
      {subTab === 'designer' && (
        <YaraCertificateDesigner
          initialRecord={editingRecord}
          initialTemplate={editingTemplate}
          adminEmail={adminEmail}
          onSavedRecord={saved => {
            setCertificates(prev => [saved, ...prev.filter(c => c.id !== saved.id)]);
            setEditingRecord(saved);
          }}
          onSavedTemplate={savedTpl => {
            setTemplates(prev => [savedTpl, ...prev.filter(t => t.id !== savedTpl.id)]);
          }}
        />
      )}

      {/* ====================================================================
          TAB 3: REUSABLE PROGRAMME TEMPLATES LIBRARY
         ==================================================================== */}
      {subTab === 'templates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map(tpl => {
            const catMeta = getCategoryMeta(tpl.category);
            return (
              <div
                key={tpl.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${catMeta.color}`}>
                      {catMeta.label}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-slate-400">
                      YARA-{tpl.programme_code}-YYYY-XXXX
                    </span>
                  </div>
                  <h3 className="font-black text-slate-900 text-sm">{tpl.name}</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">{tpl.description}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRecord(null);
                        setEditingTemplate(tpl);
                        setSubTab('designer');
                      }}
                      className="flex-1 py-2 px-3 rounded-xl bg-[#06143F] hover:bg-[#073B91] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Open in Designer</span>
                    </button>
                    {!tpl.is_default && (
                      <button
                        type="button"
                      onClick={async () => {
                        if (!window.confirm(`Delete template "${tpl.name}"?`)) return;
                        await deleteDesignerTemplate(tpl.id);
                        setTemplates(prev => prev.filter(t => t.id !== tpl.id));
                      }}
                      className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  </div>
                  <button
                    type="button"
                    disabled={syncingTemplateId === tpl.id}
                    onClick={() => handleBulkSyncTemplate(tpl, 'category')}
                    className="w-full py-2 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {syncingTemplateId === tpl.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Sync Layout to {catMeta.label} Certs</span>
                  </button>
                  <button
                    type="button"
                    disabled={syncingTemplateId === tpl.id}
                    onClick={() => handleBulkSyncTemplate(tpl, 'all')}
                    className="w-full py-1.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <LayoutTemplate className="w-3 h-3" />
                    <span>Apply Layout to ALL Certificates</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ====================================================================
          TAB 4: BULK CERTIFICATE GENERATOR (CSV → INDIVIDUAL PDFs IN ZIP)
         ==================================================================== */}
      {subTab === 'bulk' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900">
                Bulk Certificate Generator (CSV / Excel Export → ZIP of PDFs)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload recipient rows with columns: <strong>Full Name, Institution, Province, Programme, Achievement, Issue Date</strong>. Every recipient receives a unique serial number, live <code>www.yaria.tech/verify</code> QR code, database entry, and individual PDF inside one ZIP file.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadBulkCsvSample}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download CSV Template</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Certificate Category</label>
              <select
                value={bulkCategory}
                onChange={e => {
                  const cat = e.target.value as CertificateCategoryId;
                  setBulkCategory(cat);
                  setBulkHideInstitution(Boolean(getCategoryMeta(cat).hideInstitutionByDefault));
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 font-bold"
              >
                {CERTIFICATE_CATEGORIES.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Design Template</label>
              <select
                value={bulkTemplateId}
                onChange={e => setBulkTemplateId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 font-bold"
              >
                {templates.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 font-bold w-full cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkHideInstitution}
                  onChange={e => setBulkHideInstitution(e.target.checked)}
                />
                <span>Hide School / Institution Line (AI for Educators default)</span>
              </label>
            </div>
          </div>

          <label className="block border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-8 text-center cursor-pointer transition bg-slate-50/70">
            <input type="file" accept=".csv,.txt,.tsv" className="hidden" onChange={handleBulkFileChange} />
            <Upload className="w-8 h-8 text-blue-600 mx-auto mb-2" />
            <div className="text-sm font-bold text-slate-800">Click to Upload CSV / Excel-Exported CSV File</div>
            <div className="text-xs text-slate-500 mt-1">
              Supports UTF-8 CSV or Tab-Separated values exported directly from Excel or Google Sheets.
            </div>
          </label>

          {bulkProgress && (
            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-blue-900">
                <span className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {bulkProgress.status}
                </span>
                <span>
                  {bulkProgress.current} / {bulkProgress.total}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-blue-200 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all"
                  style={{ width: `${Math.round((bulkProgress.current / Math.max(1, bulkProgress.total)) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {bulkRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-800">
                  Preview ({bulkRows.length} Recipients Ready)
                </span>
                <button
                  type="button"
                  onClick={handleGenerateBulkZip}
                  disabled={bulkProgress !== null}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-xs font-black flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
                >
                  <FolderArchive className="w-4 h-4" />
                  <span>Generate All {bulkRows.length} Certificates &amp; Download ZIP</span>
                </button>
              </div>

              <div className="max-h-64 overflow-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                    <tr>
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">Full Name</th>
                      <th className="py-2 px-3">Institution</th>
                      <th className="py-2 px-3">Programme</th>
                      <th className="py-2 px-3">Achievement</th>
                      <th className="py-2 px-3">Issue Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bulkRows.map((r, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 text-slate-400 font-mono">{i + 1}</td>
                        <td className="py-2 px-3 font-bold text-slate-900">{r.fullName}</td>
                        <td className="py-2 px-3 text-slate-600">
                          {bulkHideInstitution ? <span className="italic text-slate-400">Hidden</span> : `${r.institution} ${r.province ? `(${r.province})` : ''}`}
                        </td>
                        <td className="py-2 px-3 text-slate-700">{r.programme || 'Template default'}</td>
                        <td className="py-2 px-3 text-blue-700">{r.achievement || 'Template default'}</td>
                        <td className="py-2 px-3 text-slate-600">{r.issueDate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 5: VERIFICATION AUDIT HISTORY
         ==================================================================== */}
      {subTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-slate-900">QR &amp; Credential Verification Audit Logs</h3>
              <p className="text-xs text-slate-500">
                Every public verification scan on www.yaria.tech/verify is recorded here.
              </p>
            </div>
            <button
              type="button"
              onClick={loadAll}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
          {logs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No verification scans recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-4">Certificate Number</th>
                    <th className="py-2.5 px-4">Recipient</th>
                    <th className="py-2.5 px-4">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map(log => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                        {new Date(log.verified_at).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-900">
                        {log.certificate_number}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{log.recipient_name || '—'}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            log.result === 'valid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : log.result === 'revoked'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {log.result}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Single Certificate Verification History Modal */}
      {inspectCertNumber && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black">Verification History</h4>
                <p className="text-xs font-mono text-amber-300">{inspectCertNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectCertNumber(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 max-h-80 overflow-y-auto space-y-2 text-xs">
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between">
                <span className="font-mono text-[11px] text-blue-900 truncate">
                  {buildOfficialVerificationUrl(inspectCertNumber)}
                </span>
                <a
                  href={`/verify/${encodeURIComponent(inspectCertNumber)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 font-bold flex items-center gap-1 shrink-0 ml-2"
                >
                  Open <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              {inspectLogs.length === 0 ? (
                <div className="py-6 text-center text-slate-500 flex flex-col items-center gap-1">
                  <ShieldAlert className="w-5 h-5 text-slate-400" />
                  <span>No verification checks recorded for this certificate yet.</span>
                </div>
              ) : (
                inspectLogs.map(l => (
                  <div
                    key={l.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                  >
                    <span className="text-slate-600">{new Date(l.verified_at).toLocaleString()}</span>
                    <span className="font-black uppercase text-[10px] px-2 py-0.5 rounded-full bg-slate-200">
                      {l.result}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
