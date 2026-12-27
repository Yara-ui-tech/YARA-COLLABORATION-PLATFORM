import { supabase } from '../lib/supabase';

const EVENT_REGS_KEY = 'yara_event_registrations_store';
const STUDIO_CERTS_KEY = 'yara_studio_certificates_v1';
const LMS_CERTS_KEY = 'yara_lms_certificates';

export interface LocalDeviceBackupBundle {
  exported_at: string;
  event_registrations: any[];
  studio_certificates: any[];
  lms_certificates: any[];
}

export interface SyncToCloudReport {
  registrationsSynced: number;
  studioCertsSynced: number;
  lmsCertsSynced: number;
  errors: string[];
}

function readArray(key: string): any[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getLocalDeviceCounts() {
  return {
    eventRegistrations: readArray(EVENT_REGS_KEY).length,
    studioCertificates: readArray(STUDIO_CERTS_KEY).length,
    lmsCertificates: readArray(LMS_CERTS_KEY).length,
  };
}

export function buildLocalBackupBundle(): LocalDeviceBackupBundle {
  return {
    exported_at: new Date().toISOString(),
    event_registrations: readArray(EVENT_REGS_KEY),
    studio_certificates: readArray(STUDIO_CERTS_KEY),
    lms_certificates: readArray(LMS_CERTS_KEY),
  };
}

export function downloadLocalBackupJson(): void {
  const bundle = buildLocalBackupBundle();
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `yara-certificates-backup-${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Pushes all locally cached event registrations & certificates from THIS device
 * (e.g. a phone holding unsynced records) directly into Supabase so desktop and
 * every other device immediately see them.
 */
export async function syncLocalRecordsToCloud(bundle?: LocalDeviceBackupBundle): Promise<SyncToCloudReport> {
  const data = bundle || buildLocalBackupBundle();
  const report: SyncToCloudReport = {
    registrationsSynced: 0,
    studioCertsSynced: 0,
    lmsCertsSynced: 0,
    errors: [],
  };

  // 1. Sync event_registrations (AI for Educators & all events)
  for (const reg of data.event_registrations) {
    if (!reg || !reg.id || !reg.email) continue;
    try {
      const { error } = await supabase
        .from('event_registrations')
        .upsert(
          {
            id: reg.id,
            registration_code: reg.registration_code || null,
            event_id: reg.event_id || 'ai-for-educators-2026',
            event_title: reg.event_title || 'AI for Educators – Online Bootcamp',
            user_id: reg.user_id || null,
            full_name: reg.full_name || 'Educator',
            email: String(reg.email).trim().toLowerCase(),
            phone: reg.phone || null,
            school_institution: reg.school_institution || null,
            role_title: reg.role_title || 'Educator',
            province: reg.province || reg.city_province || 'Zimbabwe',
            city_province: reg.city_province || reg.province || null,
            payment_status: reg.payment_status || 'pending',
            approval_status: reg.approval_status || 'pending',
            certificate_unlocked: Boolean(reg.certificate_unlocked),
            certificate_unlocked_at: reg.certificate_unlocked_at || null,
            certificate_unlocked_by: reg.certificate_unlocked_by || null,
            certificate_number: reg.certificate_number || null,
            certificate_grade: reg.certificate_grade || null,
            admin_notes: reg.admin_notes || null,
            updated_at: reg.updated_at || new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
      if (error) {
        report.errors.push(`Registration ${reg.email}: ${error.message}`);
      } else {
        report.registrationsSynced += 1;
      }
    } catch (err: any) {
      report.errors.push(`Registration ${reg.email}: ${err?.message || 'sync error'}`);
    }
  }

  // 2. Sync yara_certificates (Certificate Studio)
  for (const cert of data.studio_certificates) {
    if (!cert || !cert.certificate_number) continue;
    try {
      const { error } = await supabase
        .from('yara_certificates')
        .upsert(
          {
            id: cert.id || `cert_${cert.certificate_number}`,
            certificate_number: cert.certificate_number,
            recipient_name: cert.recipient_name || 'Participant',
            recipient_email: cert.recipient_email || null,
            institution: cert.institution || null,
            province: cert.province || null,
            programme: cert.programme || cert.programme_title || 'AI for Educators',
            category: cert.category || 'ai-for-educators',
            certificate_title: cert.certificate_title || 'CERTIFICATE OF COMPLETION',
            achievement: cert.achievement || cert.achievement_summary || 'Distinction',
            issue_date: cert.issue_date || new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
            status: cert.status || 'valid',
            is_unlocked: cert.is_unlocked !== false,
            verification_url:
              cert.verification_url ||
              `https://www.yaria.tech/verify/${encodeURIComponent(cert.certificate_number)}`,
            template_id: cert.template_id || null,
            design_json: cert.design_json || null,
            created_by: cert.created_by || null,
            updated_at: cert.updated_at || new Date().toISOString(),
          },
          { onConflict: 'certificate_number' }
        );
      if (error) {
        report.errors.push(`Studio cert ${cert.certificate_number}: ${error.message}`);
      } else {
        report.studioCertsSynced += 1;
      }
    } catch (err: any) {
      report.errors.push(`Studio cert ${cert.certificate_number}: ${err?.message || 'sync error'}`);
    }
  }

  // 3. Sync public.certificates (LMS & legacy AI Educator certificates)
  for (const cert of data.lms_certificates) {
    if (!cert || !cert.certificate_number) continue;
    try {
      const { error } = await supabase
        .from('certificates')
        .upsert(
          {
            id: cert.id || `lms_${cert.certificate_number}`,
            user_id: cert.user_id || null,
            certificate_number: cert.certificate_number,
            student_name: cert.student_name || 'Educator',
            course_title: cert.course_title || 'AI for Educators Bootcamp 2026',
            score: Number(cert.score) || 98,
            grade: cert.grade || 'Distinction',
            issue_date: cert.issue_date || new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
            verification_url:
              cert.verification_url ||
              `https://www.yaria.tech/verify-certificate?id=${encodeURIComponent(cert.certificate_number)}`,
            metadata: cert.metadata || {},
          },
          { onConflict: 'id' }
        );
      if (error) {
        report.errors.push(`LMS cert ${cert.certificate_number}: ${error.message}`);
      } else {
        report.lmsCertsSynced += 1;
      }
    } catch (err: any) {
      report.errors.push(`LMS cert ${cert.certificate_number}: ${err?.message || 'sync error'}`);
    }
  }

  return report;
}

export async function importBackupJsonAndMerge(file: File): Promise<SyncToCloudReport> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<LocalDeviceBackupBundle>;

  const mergeByKey = (existing: any[], incoming: any[], keyFn: (item: any) => string) => {
    const map = new Map<string, any>();
    for (const item of existing) {
      const k = keyFn(item);
      if (k) map.set(k, item);
    }
    for (const item of incoming) {
      const k = keyFn(item);
      if (k) map.set(k, item);
    }
    return Array.from(map.values());
  };

  const incomingRegs = Array.isArray(parsed.event_registrations) ? parsed.event_registrations : [];
  const incomingStudio = Array.isArray(parsed.studio_certificates) ? parsed.studio_certificates : [];
  const incomingLms = Array.isArray(parsed.lms_certificates) ? parsed.lms_certificates : [];

  localStorage.setItem(
    EVENT_REGS_KEY,
    JSON.stringify(mergeByKey(readArray(EVENT_REGS_KEY), incomingRegs, (r) => String(r?.id || '')))
  );
  localStorage.setItem(
    STUDIO_CERTS_KEY,
    JSON.stringify(
      mergeByKey(readArray(STUDIO_CERTS_KEY), incomingStudio, (c) => String(c?.certificate_number || '').toUpperCase())
    )
  );
  localStorage.setItem(
    LMS_CERTS_KEY,
    JSON.stringify(
      mergeByKey(readArray(LMS_CERTS_KEY), incomingLms, (c) => String(c?.certificate_number || '').toUpperCase())
    )
  );

  return syncLocalRecordsToCloud({
    exported_at: parsed.exported_at || new Date().toISOString(),
    event_registrations: incomingRegs,
    studio_certificates: incomingStudio,
    lms_certificates: incomingLms,
  });
}
