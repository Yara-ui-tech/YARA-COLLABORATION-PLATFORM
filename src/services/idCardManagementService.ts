import { supabase } from '../lib/supabase';
import { ASSETS } from '../constants/assets';
import { YARA_OFFICIAL_BASE_URL } from '../types/certificateDesigner';
import {
  IdCardAuditLogRecord,
  IdCardDesignSnapshot,
  IdCardRoleConfig,
  IdCardSideConfig,
  IdCardStatus,
  IdCardSystemSettings,
  IdCardTemplateRecord,
  IssuedIdCardRecord,
  MemberIdVerificationResult
} from '../types/idCardDesigner';

const LS_TEMPLATES = 'yara_id_card_templates_v1';
const LS_ROLES = 'yara_id_card_roles_v1';
const LS_SETTINGS = 'yara_id_card_settings_v1';
const LS_ISSUED = 'yara_issued_id_cards_v1';
const LS_AUDIT = 'yara_id_card_audit_logs_v1';

export const DEFAULT_ID_CARD_SETTINGS: IdCardSystemSettings = {
  defaultValidityMonths: 24,
  organizationName: 'Young Africans Robotics Association',
  website: 'www.yaria.tech',
  email: 'inforyara@gmail.com',
  lostCardTitle: 'IF FOUND, PLEASE RETURN THIS CARD TO:',
  lostCardInstructions:
    'Young Africans Robotics Association (YARA). Please return this card to the nearest YARA office, authorized school or university chapter, or contact us directly.',
  executiveDirectorTitle: 'EXECUTIVE DIRECTOR',
  executiveDirectorSignatureUrl: '',
  logoUrl: ASSETS.LOGO,
  showPhotoOnVerifyDefault: true,
  physicalCardFeeUsd: 5,
  officeLocationNote:
    'Visit the YARA Office (Headquarters: Chinhoyi University of Technology or nearest authorized YARA office) and pay $5 USD to collect a printed PVC physical membership ID card.',
  serialCounters: {
    'YARA-M': 0,
    'YARA-MT': 0,
    'YARA-EX': 0,
    'YARA-TC': 0
  }
};

export const DEFAULT_ID_CARD_ROLES: IdCardRoleConfig[] = [
  {
    id: 'role-member',
    role_key: 'MEMBER',
    label: 'MEMBER',
    prefix: 'YARA-M',
    badge_bg_color: '#073B91',
    badge_text_color: '#FFFFFF',
    sort_order: 1,
    is_active: true
  },
  {
    id: 'role-mentor',
    role_key: 'MENTOR',
    label: 'MENTOR',
    prefix: 'YARA-MT',
    badge_bg_color: '#0D9488',
    badge_text_color: '#FFFFFF',
    sort_order: 2,
    is_active: true
  },
  {
    id: 'role-executive',
    role_key: 'EXECUTIVE',
    label: 'EXECUTIVE',
    prefix: 'YARA-EX',
    badge_bg_color: '#B88318',
    badge_text_color: '#FFFFFF',
    sort_order: 3,
    is_active: true
  },
  {
    id: 'role-teacher',
    role_key: 'TEACHER',
    label: 'TEACHER',
    prefix: 'YARA-TC',
    badge_bg_color: '#4F46E5',
    badge_text_color: '#FFFFFF',
    sort_order: 4,
    is_active: true
  }
];

function safeReadLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteLS<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return '00000000-0000-4000-8000-' + Math.random().toString(16).slice(2, 14).padEnd(12, '0');
}

/**
 * Generates a cryptographically unpredictable URL-safe verification token.
 * Never exposes database UUIDs or personal member details.
 */
export function generateSecureVerificationToken(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `ymv_${hex}`;
}

export function buildMemberVerificationUrl(token: string, website?: string): string {
  const cleanSite = (website || '').trim();
  if (cleanSite) {
    const normalized = cleanSite.startsWith('http')
      ? cleanSite.replace(/\/+$/, '')
      : `https://${cleanSite.replace(/\/+$/, '')}`;
    return `${normalized}/verify/${encodeURIComponent(token)}`;
  }
  return `${YARA_OFFICIAL_BASE_URL}/verify/${encodeURIComponent(token)}`;
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate.includes('T') ? isoDate : `${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const d = new Date(isoDate.includes('T') ? isoDate : `${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    now.setMonth(now.getMonth() + months);
    return formatIsoDate(now);
  }
  d.setMonth(d.getMonth() + months);
  return formatIsoDate(d);
}

export function computeEffectiveCardStatus(card: Pick<IssuedIdCardRecord, 'card_status' | 'expiry_date'>): IdCardStatus {
  if (card.card_status === 'REVOKED') return 'REVOKED';
  if (card.card_status === 'SUSPENDED') return 'SUSPENDED';
  if (card.expiry_date) {
    const exp = new Date(`${card.expiry_date}T23:59:59`);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
      return 'EXPIRED';
    }
  }
  return 'ACTIVE';
}

export function mapProfileRoleToIdRole(profileRole?: string | null): string {
  const r = (profileRole || '').toLowerCase().trim();
  if (r === 'admin' || r === 'executive') return 'EXECUTIVE';
  if (r === 'mentor') return 'MENTOR';
  if (r === 'teacher' || r === 'educator') return 'TEACHER';
  return 'MEMBER';
}

/**
 * Default Official YARA Double-Sided CR80 Corporate ID Card Configuration
 * - Front: White background, navy/royal/cyan curved accents & circuit lines, logo, photo, full name, Member ID, assigned role badge, Issue Date, Valid Until (NO QR on front).
 * - Back: Deep navy background, royal/cyan accents, logo, lost card recovery, website & email, Executive Director signature area, dynamic QR code.
 */
export function createDefaultIdCardSides(settings: IdCardSystemSettings = DEFAULT_ID_CARD_SETTINGS): {
  front: IdCardSideConfig;
  back: IdCardSideConfig;
} {
  const front: IdCardSideConfig = {
    backgroundColor: '#FFFFFF',
    primaryColor: '#06143F',
    secondaryColor: '#073B91',
    accentColor: '#258BE8',
    borderColor: '#06143F',
    borderWidth: 2,
    cornerRadius: 28,
    backgroundImageUrl: '',
    backgroundImageOpacity: 0.15,
    showCircuitPattern: true,
    circuitColor: '#258BE8',
    circuitOpacity: 0.1,
    showCurvedAccents: true,
    layers: [
      {
        id: 'front-logo',
        name: 'YARA Circular Logo',
        type: 'logo',
        visible: true,
        locked: false,
        x: 34,
        y: 22,
        width: 102,
        height: 102,
        opacity: 1,
        imageUrl: settings.logoUrl || ASSETS.LOGO,
        borderColor: '#FFFFFF',
        borderWidth: 3
      },
      {
        id: 'front-org-short',
        name: 'YARA Brand Title',
        type: 'text',
        visible: true,
        locked: false,
        x: 152,
        y: 28,
        width: 480,
        height: 44,
        opacity: 1,
        text: 'YARA',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 36,
        fontWeight: 900,
        letterSpacing: 3,
        textAlign: 'left',
        color: '#FFFFFF'
      },
      {
        id: 'front-org-full',
        name: 'Organization Full Name',
        type: 'text',
        visible: true,
        locked: false,
        x: 152,
        y: 76,
        width: 560,
        height: 30,
        opacity: 0.96,
        text: '{{org_name}}',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 17,
        fontWeight: 700,
        letterSpacing: 0.6,
        textAlign: 'left',
        color: '#E0F2FE'
      },
      {
        id: 'front-heading-pill',
        name: 'MEMBER ID CARD Heading',
        type: 'text',
        visible: true,
        locked: false,
        x: 716,
        y: 44,
        width: 260,
        height: 44,
        opacity: 1,
        text: 'MEMBER ID CARD',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 18,
        fontWeight: 900,
        letterSpacing: 2.2,
        textAlign: 'center',
        color: '#06143F',
        backgroundColor: '#E0F2FE',
        borderColor: '#258BE8',
        borderWidth: 2,
        borderRadius: 22,
        textTransform: 'uppercase'
      },
      {
        id: 'front-member-photo',
        name: 'Member Photograph',
        type: 'photo',
        visible: true,
        locked: false,
        x: 48,
        y: 176,
        width: 236,
        height: 314,
        opacity: 1,
        borderColor: '#073B91',
        borderWidth: 5,
        borderRadius: 18,
        backgroundColor: '#EFF6FF'
      },
      {
        id: 'front-role-badge',
        name: 'Membership Role Badge',
        type: 'role_badge',
        visible: true,
        locked: false,
        x: 48,
        y: 506,
        width: 236,
        height: 46,
        opacity: 1,
        text: '{{role}}',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 18,
        fontWeight: 900,
        letterSpacing: 2.5,
        textAlign: 'center',
        color: '#FFFFFF',
        backgroundColor: '#073B91',
        borderColor: '#258BE8',
        borderWidth: 2,
        borderRadius: 23,
        textTransform: 'uppercase'
      },
      {
        id: 'front-name-label',
        name: 'Full Name Label',
        type: 'text',
        visible: true,
        locked: false,
        x: 326,
        y: 182,
        width: 300,
        height: 22,
        opacity: 1,
        text: 'FULL NAME',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 13,
        fontWeight: 800,
        letterSpacing: 2.2,
        textAlign: 'left',
        color: '#64748B',
        textTransform: 'uppercase'
      },
      {
        id: 'front-full-name',
        name: 'Member Full Name',
        type: 'text',
        visible: true,
        locked: false,
        x: 326,
        y: 208,
        width: 640,
        height: 58,
        opacity: 1,
        text: '{{full_name}}',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 38,
        fontWeight: 900,
        letterSpacing: 0.3,
        textAlign: 'left',
        color: '#06143F'
      },
      {
        id: 'front-divider',
        name: 'Accent Divider Line',
        type: 'shape',
        visible: true,
        locked: false,
        x: 326,
        y: 276,
        width: 630,
        height: 4,
        opacity: 0.85,
        shapeVariant: 'line',
        backgroundColor: '#258BE8',
        borderRadius: 2
      },
      {
        id: 'front-id-label',
        name: 'Member ID Label',
        type: 'text',
        visible: true,
        locked: false,
        x: 326,
        y: 300,
        width: 300,
        height: 22,
        opacity: 1,
        text: 'MEMBER ID',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 13,
        fontWeight: 800,
        letterSpacing: 2.2,
        textAlign: 'left',
        color: '#64748B',
        textTransform: 'uppercase'
      },
      {
        id: 'front-member-id',
        name: 'Unique Member ID',
        type: 'text',
        visible: true,
        locked: false,
        x: 326,
        y: 328,
        width: 340,
        height: 48,
        opacity: 1,
        text: '{{member_id}}',
        fontFamily: "Consolas, 'Courier New', monospace",
        fontSize: 28,
        fontWeight: 900,
        letterSpacing: 1.8,
        textAlign: 'center',
        color: '#FFFFFF',
        backgroundColor: '#06143F',
        borderColor: '#258BE8',
        borderWidth: 2,
        borderRadius: 12
      },
      {
        id: 'front-issue-label',
        name: 'Date of Issue Label',
        type: 'text',
        visible: true,
        locked: false,
        x: 326,
        y: 416,
        width: 260,
        height: 22,
        opacity: 1,
        text: 'DATE OF ISSUE',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 13,
        fontWeight: 800,
        letterSpacing: 2,
        textAlign: 'left',
        color: '#64748B',
        textTransform: 'uppercase'
      },
      {
        id: 'front-issue-value',
        name: 'Issue Date Value',
        type: 'text',
        visible: true,
        locked: false,
        x: 326,
        y: 444,
        width: 260,
        height: 36,
        opacity: 1,
        text: '{{issue_date}}',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 23,
        fontWeight: 800,
        textAlign: 'left',
        color: '#06143F'
      },
      {
        id: 'front-expiry-label',
        name: 'Valid Until Label',
        type: 'text',
        visible: true,
        locked: false,
        x: 632,
        y: 416,
        width: 280,
        height: 22,
        opacity: 1,
        text: 'VALID UNTIL',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 13,
        fontWeight: 800,
        letterSpacing: 2,
        textAlign: 'left',
        color: '#64748B',
        textTransform: 'uppercase'
      },
      {
        id: 'front-expiry-value',
        name: 'Expiry Date Value',
        type: 'text',
        visible: true,
        locked: false,
        x: 632,
        y: 444,
        width: 280,
        height: 36,
        opacity: 1,
        text: '{{expiry_date}}',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 23,
        fontWeight: 900,
        textAlign: 'left',
        color: '#073B91'
      },
      {
        id: 'front-footer-slogan',
        name: 'Corporate Motto Footer',
        type: 'text',
        visible: true,
        locked: false,
        x: 326,
        y: 522,
        width: 630,
        height: 28,
        opacity: 0.9,
        text: 'INNOVATE  •  EDUCATE  •  EMPOWER',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 14,
        fontWeight: 800,
        letterSpacing: 4.5,
        textAlign: 'left',
        color: '#073B91',
        textTransform: 'uppercase'
      }
    ]
  };

  const back: IdCardSideConfig = {
    backgroundColor: '#06143F',
    primaryColor: '#06143F',
    secondaryColor: '#073B91',
    accentColor: '#258BE8',
    borderColor: '#258BE8',
    borderWidth: 2,
    cornerRadius: 28,
    backgroundImageUrl: '',
    backgroundImageOpacity: 0.14,
    showCircuitPattern: true,
    circuitColor: '#258BE8',
    circuitOpacity: 0.14,
    showCurvedAccents: true,
    layers: [
      {
        id: 'back-logo',
        name: 'YARA Circular Logo (Back)',
        type: 'logo',
        visible: true,
        locked: false,
        x: 44,
        y: 34,
        width: 84,
        height: 84,
        opacity: 1,
        imageUrl: settings.logoUrl || ASSETS.LOGO,
        borderColor: '#258BE8',
        borderWidth: 2.5
      },
      {
        id: 'back-org-name',
        name: 'Organization Name (Back)',
        type: 'text',
        visible: true,
        locked: false,
        x: 146,
        y: 44,
        width: 600,
        height: 36,
        opacity: 1,
        text: '{{org_name}}',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 22,
        fontWeight: 900,
        letterSpacing: 0.8,
        textAlign: 'left',
        color: '#FFFFFF'
      },
      {
        id: 'back-org-tagline',
        name: 'Tagline (Back)',
        type: 'text',
        visible: true,
        locked: false,
        x: 146,
        y: 82,
        width: 520,
        height: 24,
        opacity: 0.9,
        text: 'INNOVATE  •  EDUCATE  •  EMPOWER',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 12.5,
        fontWeight: 700,
        letterSpacing: 3.6,
        textAlign: 'left',
        color: '#7DD3FC',
        textTransform: 'uppercase'
      },
      {
        id: 'back-divider',
        name: 'Header Divider (Back)',
        type: 'shape',
        visible: true,
        locked: false,
        x: 44,
        y: 136,
        width: 922,
        height: 3,
        opacity: 0.55,
        shapeVariant: 'line',
        backgroundColor: '#258BE8',
        borderRadius: 2
      },
      {
        id: 'back-lost-title',
        name: 'Lost Card Heading',
        type: 'text',
        visible: true,
        locked: false,
        x: 46,
        y: 162,
        width: 590,
        height: 26,
        opacity: 1,
        text: settings.lostCardTitle || 'IF FOUND, PLEASE RETURN THIS CARD TO:',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 14.5,
        fontWeight: 900,
        letterSpacing: 1.6,
        textAlign: 'left',
        color: '#7DD3FC',
        textTransform: 'uppercase'
      },
      {
        id: 'back-lost-body',
        name: 'Lost Card Instructions',
        type: 'text',
        visible: true,
        locked: false,
        x: 46,
        y: 194,
        width: 590,
        height: 92,
        opacity: 0.95,
        text:
          settings.lostCardInstructions ||
          'Young Africans Robotics Association (YARA). Please return this card to the nearest YARA office, authorized institution, or contact us below.',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 15.5,
        fontWeight: 500,
        lineHeight: 1.45,
        textAlign: 'left',
        color: '#E2E8F0'
      },
      {
        id: 'back-website',
        name: 'Website Contact',
        type: 'text',
        visible: true,
        locked: false,
        x: 46,
        y: 304,
        width: 560,
        height: 30,
        opacity: 1,
        text: 'Website: {{website}}',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 17,
        fontWeight: 800,
        textAlign: 'left',
        color: '#FFFFFF'
      },
      {
        id: 'back-email',
        name: 'Email Contact',
        type: 'text',
        visible: true,
        locked: false,
        x: 46,
        y: 338,
        width: 560,
        height: 30,
        opacity: 1,
        text: 'Email: {{email}}',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 17,
        fontWeight: 700,
        textAlign: 'left',
        color: '#BAE6FD'
      },
      {
        id: 'back-signature-label',
        name: 'Signature Label',
        type: 'text',
        visible: true,
        locked: false,
        x: 46,
        y: 414,
        width: 140,
        height: 24,
        opacity: 0.85,
        text: 'Signature:',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 14,
        fontWeight: 700,
        textAlign: 'left',
        color: '#93C5FD'
      },
      {
        id: 'back-signature',
        name: 'Executive Director Signature',
        type: 'signature',
        visible: true,
        locked: false,
        x: 46,
        y: 438,
        width: 310,
        height: 112,
        opacity: 1,
        imageUrl: settings.executiveDirectorSignatureUrl || '',
        caption: settings.executiveDirectorTitle || 'EXECUTIVE DIRECTOR',
        color: '#FFFFFF',
        borderColor: '#38BDF8'
      },
      {
        id: 'back-qr-code',
        name: 'Member Verification QR Code',
        type: 'qr_code',
        visible: true,
        locked: false,
        x: 696,
        y: 184,
        width: 262,
        height: 262,
        opacity: 1,
        backgroundColor: '#FFFFFF',
        borderColor: '#258BE8',
        borderWidth: 4,
        borderRadius: 18
      },
      {
        id: 'back-qr-caption',
        name: 'QR Verification Caption',
        type: 'text',
        visible: true,
        locked: false,
        x: 680,
        y: 460,
        width: 294,
        height: 48,
        opacity: 0.95,
        text: 'SCAN TO VERIFY MEMBERSHIP\n{{website}}',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 13.5,
        fontWeight: 800,
        letterSpacing: 1.5,
        lineHeight: 1.4,
        textAlign: 'center',
        color: '#7DD3FC'
      },
      {
        id: 'back-footer-note',
        name: 'Card Property Footer',
        type: 'text',
        visible: true,
        locked: false,
        x: 46,
        y: 582,
        width: 920,
        height: 26,
        opacity: 0.78,
        text: 'This card remains the official property of the Young Africans Robotics Association (YARA).',
        fontFamily: "'Inter', Arial, sans-serif",
        fontSize: 12.5,
        fontWeight: 600,
        textAlign: 'left',
        color: '#CBD5E1'
      }
    ]
  };

  return { front, back };
}

// ============================================================================
// 1. SYSTEM SETTINGS (CONFIGURABLE VALIDITY, BRANDING, NON-REUSABLE COUNTERS)
// ============================================================================

export async function getIdCardSettings(): Promise<IdCardSystemSettings> {
  const local = safeReadLS<IdCardSystemSettings>(LS_SETTINGS, DEFAULT_ID_CARD_SETTINGS);
  try {
    const { data, error } = await supabase
      .from('id_card_settings')
      .select('value')
      .eq('key', 'global')
      .maybeSingle();
    if (!error && data?.value) {
      const merged: IdCardSystemSettings = {
        ...DEFAULT_ID_CARD_SETTINGS,
        ...(data.value as Partial<IdCardSystemSettings>),
        serialCounters: {
          ...DEFAULT_ID_CARD_SETTINGS.serialCounters,
          ...((data.value as any)?.serialCounters || {})
        }
      };
      safeWriteLS(LS_SETTINGS, merged);
      return merged;
    }
  } catch {}
  return { ...DEFAULT_ID_CARD_SETTINGS, ...local };
}

export async function saveIdCardSettings(
  settings: IdCardSystemSettings,
  admin?: { id?: string; name?: string }
): Promise<IdCardSystemSettings> {
  const previous = await getIdCardSettings();
  safeWriteLS(LS_SETTINGS, settings);
  try {
    await supabase.from('id_card_settings').upsert({
      key: 'global',
      value: settings,
      updated_by: admin?.id || null,
      updated_at: new Date().toISOString()
    });
  } catch (err) {
    console.warn('id_card_settings DB save notice:', err);
  }

  await logIdCardAudit({
    administrator_id: admin?.id || null,
    administrator_name: admin?.name || 'YARA Administrator',
    action: 'UPDATE_SYSTEM_SETTINGS',
    previous_values: {
      defaultValidityMonths: previous.defaultValidityMonths,
      website: previous.website,
      email: previous.email
    },
    new_values: {
      defaultValidityMonths: settings.defaultValidityMonths,
      website: settings.website,
      email: settings.email
    }
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('yara_id_card_updated'));
  }
  return settings;
}

// ============================================================================
// 2. CONFIGURABLE MEMBERSHIP ROLES
// ============================================================================

export async function getIdCardRoles(): Promise<IdCardRoleConfig[]> {
  const local = safeReadLS<IdCardRoleConfig[]>(LS_ROLES, DEFAULT_ID_CARD_ROLES);
  try {
    const { data, error } = await supabase
      .from('id_card_roles')
      .select('*')
      .order('sort_order', { ascending: true });
    if (!error && data && data.length > 0) {
      safeWriteLS(LS_ROLES, data);
      return data as IdCardRoleConfig[];
    }
  } catch {}
  return local.length > 0 ? local : DEFAULT_ID_CARD_ROLES;
}

export async function saveIdCardRoles(
  roles: IdCardRoleConfig[],
  admin?: { id?: string; name?: string }
): Promise<IdCardRoleConfig[]> {
  const ordered = roles.map((r, idx) => ({
    ...r,
    role_key: r.role_key.trim().toUpperCase().replace(/\s+/g, '_'),
    label: r.label.trim().toUpperCase(),
    prefix: r.prefix.trim().toUpperCase(),
    sort_order: idx + 1
  }));
  safeWriteLS(LS_ROLES, ordered);

  try {
    for (const r of ordered) {
      await supabase.from('id_card_roles').upsert(
        {
          role_key: r.role_key,
          label: r.label,
          prefix: r.prefix,
          badge_bg_color: r.badge_bg_color,
          badge_text_color: r.badge_text_color,
          sort_order: r.sort_order,
          is_active: r.is_active,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'role_key' }
      );
    }
  } catch (err) {
    console.warn('id_card_roles DB upsert notice:', err);
  }

  await logIdCardAudit({
    administrator_id: admin?.id || null,
    administrator_name: admin?.name || 'YARA Administrator',
    action: 'UPDATE_MEMBERSHIP_ROLES',
    new_values: { roles: ordered.map(r => ({ key: r.role_key, label: r.label, prefix: r.prefix, active: r.is_active })) }
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('yara_id_card_updated'));
  }
  return ordered;
}

// ============================================================================
// 3. ID CARD TEMPLATES & VERSION HISTORY
// ============================================================================

export async function listIdCardTemplates(): Promise<IdCardTemplateRecord[]> {
  const settings = await getIdCardSettings();
  let dbTemplates: IdCardTemplateRecord[] = [];
  try {
    const { data, error } = await supabase
      .from('id_card_templates')
      .select('*')
      .order('is_default', { ascending: false })
      .order('updated_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      dbTemplates = data as IdCardTemplateRecord[];
    }
  } catch {}

  const localTemplates = safeReadLS<IdCardTemplateRecord[]>(LS_TEMPLATES, []);
  const dbIds = new Set(dbTemplates.map(t => t.id));
  const merged = [...dbTemplates, ...localTemplates.filter(lt => !dbIds.has(lt.id))];

  if (merged.length === 0) {
    const sides = createDefaultIdCardSides(settings);
    const now = new Date().toISOString();
    const defaultTpl: IdCardTemplateRecord = {
      id: newUuid(),
      template_name: 'Official YARA Corporate CR80 Card',
      role_key: null,
      front_design_configuration: sides.front,
      back_design_configuration: sides.back,
      card_settings: {
        website: settings.website,
        email: settings.email,
        organizationName: settings.organizationName
      },
      version: 1,
      version_history: [
        {
          version: 1,
          saved_at: now,
          note: 'Initial official YARA corporate template',
          front_design_configuration: sides.front,
          back_design_configuration: sides.back
        }
      ],
      is_default: true,
      created_at: now,
      updated_at: now
    };
    safeWriteLS(LS_TEMPLATES, [defaultTpl]);
    try {
      await supabase.from('id_card_templates').insert(defaultTpl);
    } catch {}
    return [defaultTpl];
  }

  safeWriteLS(LS_TEMPLATES, merged);
  return merged;
}

export async function saveIdCardTemplate(
  template: Partial<IdCardTemplateRecord> & {
    template_name: string;
    front_design_configuration: IdCardSideConfig;
    back_design_configuration: IdCardSideConfig;
  },
  admin?: { id?: string; name?: string },
  versionNote?: string
): Promise<IdCardTemplateRecord> {
  const existingList = await listIdCardTemplates();
  const existing = template.id ? existingList.find(t => t.id === template.id) : undefined;
  const now = new Date().toISOString();
  const nextVersion = existing ? (existing.version || 1) + 1 : 1;

  const history = [
    ...(existing?.version_history || []),
    {
      version: nextVersion,
      saved_at: now,
      note: versionNote || (existing ? `Updated v${nextVersion}` : 'Created template'),
      front_design_configuration: JSON.parse(JSON.stringify(template.front_design_configuration)),
      back_design_configuration: JSON.parse(JSON.stringify(template.back_design_configuration))
    }
  ].slice(-12);

  const record: IdCardTemplateRecord = {
    id: existing?.id || template.id || newUuid(),
    template_name: template.template_name.trim() || 'YARA Membership ID Template',
    role_key: template.role_key || null,
    front_design_configuration: template.front_design_configuration,
    back_design_configuration: template.back_design_configuration,
    card_settings: template.card_settings || existing?.card_settings || {},
    version: nextVersion,
    version_history: history,
    is_default: template.is_default ?? existing?.is_default ?? false,
    created_by: existing?.created_by || admin?.id || null,
    created_at: existing?.created_at || now,
    updated_at: now
  };

  let nextList = existingList.map(t => (t.id === record.id ? record : t));
  if (!existing) nextList = [record, ...nextList];
  if (record.is_default) {
    nextList = nextList.map(t => ({ ...t, is_default: t.id === record.id }));
  }

  safeWriteLS(LS_TEMPLATES, nextList);

  try {
    if (record.is_default) {
      await supabase.from('id_card_templates').update({ is_default: false }).neq('id', record.id);
    }
    await supabase.from('id_card_templates').upsert(record);
  } catch (err) {
    console.warn('id_card_templates DB upsert notice:', err);
  }

  await logIdCardAudit({
    administrator_id: admin?.id || null,
    administrator_name: admin?.name || 'YARA Administrator',
    action: existing ? 'UPDATE_TEMPLATE' : 'CREATE_TEMPLATE',
    previous_values: existing ? { template_name: existing.template_name, version: existing.version } : null,
    new_values: { template_name: record.template_name, version: record.version, is_default: record.is_default }
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('yara_id_card_updated'));
  }
  return record;
}

export async function duplicateIdCardTemplate(
  sourceId: string,
  newName: string,
  admin?: { id?: string; name?: string }
): Promise<IdCardTemplateRecord> {
  const list = await listIdCardTemplates();
  const src = list.find(t => t.id === sourceId);
  if (!src) throw new Error('Source template not found.');
  return saveIdCardTemplate(
    {
      template_name: newName.trim() || `${src.template_name} (Copy)`,
      role_key: src.role_key,
      front_design_configuration: JSON.parse(JSON.stringify(src.front_design_configuration)),
      back_design_configuration: JSON.parse(JSON.stringify(src.back_design_configuration)),
      card_settings: JSON.parse(JSON.stringify(src.card_settings || {})),
      is_default: false
    },
    admin,
    `Duplicated from ${src.template_name}`
  );
}

export async function setDefaultIdCardTemplate(
  templateId: string,
  admin?: { id?: string; name?: string }
): Promise<void> {
  const list = await listIdCardTemplates();
  const updated = list.map(t => ({ ...t, is_default: t.id === templateId }));
  safeWriteLS(LS_TEMPLATES, updated);
  try {
    await supabase.from('id_card_templates').update({ is_default: false }).neq('id', templateId);
    await supabase.from('id_card_templates').update({ is_default: true, updated_at: new Date().toISOString() }).eq('id', templateId);
  } catch {}
  const target = list.find(t => t.id === templateId);
  await logIdCardAudit({
    administrator_id: admin?.id || null,
    administrator_name: admin?.name || 'YARA Administrator',
    action: 'SET_DEFAULT_TEMPLATE',
    new_values: { template_id: templateId, template_name: target?.template_name }
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('yara_id_card_updated'));
  }
}

export async function deleteIdCardTemplate(
  templateId: string,
  admin?: { id?: string; name?: string }
): Promise<void> {
  const list = await listIdCardTemplates();
  if (list.length <= 1) throw new Error('At least one ID card template must remain.');
  const target = list.find(t => t.id === templateId);
  const remaining = list.filter(t => t.id !== templateId);
  if (target?.is_default && remaining.length > 0) {
    remaining[0].is_default = true;
  }
  safeWriteLS(LS_TEMPLATES, remaining);
  try {
    await supabase.from('id_card_templates').delete().eq('id', templateId);
    if (target?.is_default && remaining[0]) {
      await supabase.from('id_card_templates').update({ is_default: true }).eq('id', remaining[0].id);
    }
  } catch {}
  await logIdCardAudit({
    administrator_id: admin?.id || null,
    administrator_name: admin?.name || 'YARA Administrator',
    action: 'DELETE_TEMPLATE',
    previous_values: { template_id: templateId, template_name: target?.template_name }
  });
}

// ============================================================================
// 4. UNIQUE NON-REUSABLE MEMBER ID GENERATOR (YARA-M00001, YARA-MT00001, ...)
// ============================================================================

export async function generateNextMemberCardNumber(roleKey: string): Promise<string> {
  const [roles, settings, issuedCards] = await Promise.all([
    getIdCardRoles(),
    getIdCardSettings(),
    listIssuedIdCards()
  ]);

  const matchedRole =
    roles.find(r => r.role_key.toUpperCase() === roleKey.toUpperCase() || r.label.toUpperCase() === roleKey.toUpperCase()) ||
    roles[0] ||
    DEFAULT_ID_CARD_ROLES[0];

  const prefix = matchedRole.prefix || 'YARA-M';
  let maxSerial = Number(settings.serialCounters?.[prefix] || 0);

  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escapedPrefix}(\\d+)$`, 'i');

  issuedCards.forEach(c => {
    const m = (c.card_number || '').match(pattern);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!Number.isNaN(n) && n > maxSerial) maxSerial = n;
    }
  });

  try {
    const { data: profs } = await supabase.from('profiles').select('member_id');
    (profs || []).forEach((p: any) => {
      const m = String(p?.member_id || '').match(pattern);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!Number.isNaN(n) && n > maxSerial) maxSerial = n;
      }
    });
  } catch {}

  const nextSerial = maxSerial + 1;
  const nextSettings: IdCardSystemSettings = {
    ...settings,
    serialCounters: {
      ...(settings.serialCounters || {}),
      [prefix]: nextSerial
    }
  };
  safeWriteLS(LS_SETTINGS, nextSettings);
  try {
    await supabase.from('id_card_settings').upsert({
      key: 'global',
      value: nextSettings,
      updated_at: new Date().toISOString()
    });
  } catch {}

  return `${prefix}${String(nextSerial).padStart(5, '0')}`;
}

// ============================================================================
// 5. ISSUED ID CARDS (ISSUE, RENEW, REISSUE, REVOKE, SUSPEND, BULK)
// ============================================================================

export async function listIssuedIdCards(): Promise<IssuedIdCardRecord[]> {
  let dbCards: IssuedIdCardRecord[] = [];
  try {
    const { data, error } = await supabase
      .from('issued_id_cards')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      dbCards = data as IssuedIdCardRecord[];
    }
  } catch {}

  const localCards = safeReadLS<IssuedIdCardRecord[]>(LS_ISSUED, []);
  const dbIds = new Set(dbCards.map(c => c.id));
  const merged = [...dbCards, ...localCards.filter(lc => !dbIds.has(lc.id))].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  safeWriteLS(LS_ISSUED, merged);
  return merged;
}

export async function getMemberActiveIdCard(memberId: string): Promise<IssuedIdCardRecord | null> {
  const all = await listIssuedIdCards();
  const forMember = all.filter(c => c.member_id === memberId);
  if (forMember.length === 0) return null;
  return (
    forMember.find(c => computeEffectiveCardStatus(c) === 'ACTIVE') ||
    forMember[0]
  );
}

export interface IssueIdCardInput {
  memberId: string | null;
  memberFullName: string;
  memberPhotoUrl?: string | null;
  existingCardNumber?: string | null;
  membershipRole: string;
  templateId?: string | null;
  issueDate?: string;
  expiryDate?: string;
  showPhotoOnVerify?: boolean;
  admin?: { id?: string; name?: string };
}

export async function issueIdCardForMember(input: IssueIdCardInput): Promise<IssuedIdCardRecord> {
  const [settings, templates, roles] = await Promise.all([
    getIdCardSettings(),
    listIdCardTemplates(),
    getIdCardRoles()
  ]);

  const roleCfg =
    roles.find(r => r.role_key.toUpperCase() === input.membershipRole.toUpperCase() || r.label.toUpperCase() === input.membershipRole.toUpperCase()) ||
    roles[0] ||
    DEFAULT_ID_CARD_ROLES[0];

  // Pick explicit template, or role-specific template, or default template
  const template =
    (input.templateId ? templates.find(t => t.id === input.templateId) : undefined) ||
    templates.find(t => t.role_key && t.role_key.toUpperCase() === roleCfg.role_key.toUpperCase()) ||
    templates.find(t => t.is_default) ||
    templates[0];

  const todayIso = input.issueDate || formatIsoDate(new Date());
  const expiryIso = input.expiryDate || addMonthsToIsoDate(todayIso, settings.defaultValidityMonths || 24);
  const cardNumber =
    input.existingCardNumber && input.existingCardNumber.trim()
      ? input.existingCardNumber.trim()
      : await generateNextMemberCardNumber(roleCfg.role_key);

  const verificationToken = generateSecureVerificationToken();
  const now = new Date().toISOString();

  // Immutable design snapshot captured at issuance time!
  const snapshot: IdCardDesignSnapshot = {
    front: JSON.parse(JSON.stringify(template.front_design_configuration)),
    back: JSON.parse(JSON.stringify(template.back_design_configuration)),
    website: settings.website,
    email: settings.email,
    executiveDirectorSignatureUrl: settings.executiveDirectorSignatureUrl,
    organizationName: settings.organizationName
  };

  // Ensure front role badge reflects the assigned role's configured colors
  snapshot.front.layers = snapshot.front.layers.map(layer =>
    layer.type === 'role_badge'
      ? {
          ...layer,
          backgroundColor: roleCfg.badge_bg_color || layer.backgroundColor,
          color: roleCfg.badge_text_color || layer.color
        }
      : layer
  );

  const record: IssuedIdCardRecord = {
    id: newUuid(),
    member_id: input.memberId,
    member_full_name: input.memberFullName.trim(),
    member_photo_url: input.memberPhotoUrl || null,
    card_number: cardNumber,
    membership_role: roleCfg.label,
    verification_token: verificationToken,
    template_id: template.id,
    issue_date: todayIso,
    expiry_date: expiryIso,
    card_status: 'ACTIVE',
    show_photo_on_verify: input.showPhotoOnVerify ?? settings.showPhotoOnVerifyDefault ?? true,
    design_snapshot: snapshot,
    reissue_count: 0,
    revoked_reason: null,
    issued_by: input.admin?.id || null,
    created_at: now,
    updated_at: now
  };

  // Save to Supabase + localStorage
  const current = await listIssuedIdCards();
  const nextList = [record, ...current];
  safeWriteLS(LS_ISSUED, nextList);

  try {
    const { error } = await supabase.from('issued_id_cards').insert(record);
    if (error) console.warn('issued_id_cards DB insert notice:', error.message);
  } catch {}

  // Sync member_id back to profiles table if member_id was newly generated
  if (input.memberId) {
    try {
      await supabase
        .from('profiles')
        .update({
          member_id: cardNumber,
          updated_at: now
        })
        .eq('id', input.memberId);
    } catch {}
  }

  await logIdCardAudit({
    administrator_id: input.admin?.id || null,
    administrator_name: input.admin?.name || 'YARA Administrator',
    card_id: record.id,
    member_id: input.memberId,
    action: 'ISSUE_ID_CARD',
    new_values: {
      card_number: record.card_number,
      member_full_name: record.member_full_name,
      membership_role: record.membership_role,
      issue_date: record.issue_date,
      expiry_date: record.expiry_date
    }
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('yara_id_card_updated'));
  }
  return record;
}

export async function renewIssuedIdCard(
  cardId: string,
  newExpiryDate: string,
  admin?: { id?: string; name?: string }
): Promise<IssuedIdCardRecord> {
  const list = await listIssuedIdCards();
  const existing = list.find(c => c.id === cardId);
  if (!existing) throw new Error('Issued ID card not found.');

  const now = new Date().toISOString();
  const updated: IssuedIdCardRecord = {
    ...existing,
    expiry_date: newExpiryDate,
    card_status: 'ACTIVE',
    revoked_reason: null,
    updated_at: now
  };

  safeWriteLS(
    LS_ISSUED,
    list.map(c => (c.id === cardId ? updated : c))
  );

  try {
    await supabase
      .from('issued_id_cards')
      .update({
        expiry_date: newExpiryDate,
        card_status: 'ACTIVE',
        revoked_reason: null,
        updated_at: now
      })
      .eq('id', cardId);
  } catch {}

  await logIdCardAudit({
    administrator_id: admin?.id || null,
    administrator_name: admin?.name || 'YARA Administrator',
    card_id: cardId,
    member_id: existing.member_id,
    action: 'RENEW_ID_CARD',
    previous_values: { expiry_date: existing.expiry_date, card_status: existing.card_status },
    new_values: { expiry_date: newExpiryDate, card_status: 'ACTIVE' }
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('yara_id_card_updated'));
  }
  return updated;
}

export async function reissueIssuedIdCard(
  cardId: string,
  overrides: {
    memberFullName?: string;
    memberPhotoUrl?: string | null;
    membershipRole?: string;
    templateId?: string | null;
    issueDate?: string;
    expiryDate?: string;
    showPhotoOnVerify?: boolean;
  },
  admin?: { id?: string; name?: string }
): Promise<IssuedIdCardRecord> {
  const [list, settings, templates, roles] = await Promise.all([
    listIssuedIdCards(),
    getIdCardSettings(),
    listIdCardTemplates(),
    getIdCardRoles()
  ]);

  const existing = list.find(c => c.id === cardId);
  if (!existing) throw new Error('Card not found.');

  const roleLabel = overrides.membershipRole || existing.membership_role;
  const roleCfg =
    roles.find(r => r.role_key.toUpperCase() === roleLabel.toUpperCase() || r.label.toUpperCase() === roleLabel.toUpperCase()) ||
    roles[0] ||
    DEFAULT_ID_CARD_ROLES[0];

  const template =
    (overrides.templateId ? templates.find(t => t.id === overrides.templateId) : undefined) ||
    templates.find(t => t.is_default) ||
    templates[0];

  const snapshot: IdCardDesignSnapshot = {
    front: JSON.parse(JSON.stringify(template.front_design_configuration)),
    back: JSON.parse(JSON.stringify(template.back_design_configuration)),
    website: settings.website,
    email: settings.email,
    executiveDirectorSignatureUrl: settings.executiveDirectorSignatureUrl,
    organizationName: settings.organizationName
  };

  snapshot.front.layers = snapshot.front.layers.map(layer =>
    layer.type === 'role_badge'
      ? {
          ...layer,
          backgroundColor: roleCfg.badge_bg_color || layer.backgroundColor,
          color: roleCfg.badge_text_color || layer.color
        }
      : layer
  );

  const now = new Date().toISOString();
  const newToken = generateSecureVerificationToken();
  const newIssueDate = overrides.issueDate || formatIsoDate(new Date());
  const newExpiryDate = overrides.expiryDate || addMonthsToIsoDate(newIssueDate, settings.defaultValidityMonths || 24);

  const updated: IssuedIdCardRecord = {
    ...existing,
    member_full_name: overrides.memberFullName?.trim() || existing.member_full_name,
    member_photo_url: overrides.memberPhotoUrl !== undefined ? overrides.memberPhotoUrl : existing.member_photo_url,
    membership_role: roleCfg.label,
    verification_token: newToken,
    template_id: template.id,
    issue_date: newIssueDate,
    expiry_date: newExpiryDate,
    card_status: 'ACTIVE',
    show_photo_on_verify: overrides.showPhotoOnVerify ?? existing.show_photo_on_verify,
    design_snapshot: snapshot,
    reissue_count: (existing.reissue_count || 0) + 1,
    revoked_reason: null,
    updated_at: now
  };

  safeWriteLS(
    LS_ISSUED,
    list.map(c => (c.id === cardId ? updated : c))
  );

  try {
    await supabase
      .from('issued_id_cards')
      .update({
        member_full_name: updated.member_full_name,
        member_photo_url: updated.member_photo_url,
        membership_role: updated.membership_role,
        verification_token: updated.verification_token,
        template_id: updated.template_id,
        issue_date: updated.issue_date,
        expiry_date: updated.expiry_date,
        card_status: 'ACTIVE',
        show_photo_on_verify: updated.show_photo_on_verify,
        design_snapshot: updated.design_snapshot,
        reissue_count: updated.reissue_count,
        revoked_reason: null,
        updated_at: now
      })
      .eq('id', cardId);
  } catch {}

  await logIdCardAudit({
    administrator_id: admin?.id || null,
    administrator_name: admin?.name || 'YARA Administrator',
    card_id: cardId,
    member_id: existing.member_id,
    action: 'REISSUE_ID_CARD',
    previous_values: {
      membership_role: existing.membership_role,
      expiry_date: existing.expiry_date,
      reissue_count: existing.reissue_count
    },
    new_values: {
      membership_role: updated.membership_role,
      expiry_date: updated.expiry_date,
      reissue_count: updated.reissue_count,
      token_rotated: true
    }
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('yara_id_card_updated'));
  }
  return updated;
}

export async function updateIssuedIdCardStatus(
  cardId: string,
  newStatus: IdCardStatus,
  reason?: string,
  admin?: { id?: string; name?: string }
): Promise<IssuedIdCardRecord> {
  const list = await listIssuedIdCards();
  const existing = list.find(c => c.id === cardId);
  if (!existing) throw new Error('Card not found.');

  const now = new Date().toISOString();
  const updated: IssuedIdCardRecord = {
    ...existing,
    card_status: newStatus,
    revoked_reason: newStatus === 'REVOKED' || newStatus === 'SUSPENDED' ? reason || `Marked ${newStatus} by administrator` : null,
    updated_at: now
  };

  safeWriteLS(
    LS_ISSUED,
    list.map(c => (c.id === cardId ? updated : c))
  );

  try {
    await supabase
      .from('issued_id_cards')
      .update({
        card_status: newStatus,
        revoked_reason: updated.revoked_reason,
        updated_at: now
      })
      .eq('id', cardId);
  } catch {}

  await logIdCardAudit({
    administrator_id: admin?.id || null,
    administrator_name: admin?.name || 'YARA Administrator',
    card_id: cardId,
    member_id: existing.member_id,
    action: newStatus === 'REVOKED' ? 'REVOKE_ID_CARD' : newStatus === 'SUSPENDED' ? 'SUSPEND_ID_CARD' : 'ACTIVATE_ID_CARD',
    previous_values: { card_status: existing.card_status },
    new_values: { card_status: newStatus, reason: updated.revoked_reason }
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('yara_id_card_updated'));
  }
  return updated;
}

// ============================================================================
// 6. PUBLIC MEMBER ID VERIFICATION (PRIVACY-PRESERVING)
// ============================================================================

export async function verifyMemberIdToken(tokenOrNumber: string): Promise<MemberIdVerificationResult> {
  const query = tokenOrNumber.trim();
  if (!query) return { found: false, effectiveStatus: 'NOT_FOUND' };

  let matched: IssuedIdCardRecord | null = null;

  try {
    // 1. Primary lookup by secure unpredictable verification token
    const { data: byToken } = await supabase
      .from('issued_id_cards')
      .select('card_number, member_full_name, member_photo_url, membership_role, issue_date, expiry_date, card_status, show_photo_on_verify, design_snapshot, revoked_reason')
      .eq('verification_token', query)
      .maybeSingle();

    if (byToken && (byToken as any).card_number) {
      matched = byToken as any;
    } else {
      // 2. Secondary lookup by public card number (e.g. YARA-M00001)
      const { data: byNum } = await supabase
        .from('issued_id_cards')
        .select('card_number, member_full_name, member_photo_url, membership_role, issue_date, expiry_date, card_status, show_photo_on_verify, design_snapshot, revoked_reason')
        .ilike('card_number', query)
        .maybeSingle();
      if (byNum && (byNum as any).card_number) matched = byNum as any;
    }
  } catch {}

  // Local cache fallback if verifying offline / before SQL migration is run
  if (!matched) {
    const localCards = safeReadLS<IssuedIdCardRecord[]>(LS_ISSUED, []);
    matched =
      localCards.find(
        c =>
          c.verification_token === query ||
          c.card_number.toLowerCase() === query.toLowerCase()
      ) || null;
  }

  if (!matched) {
    return { found: false, effectiveStatus: 'NOT_FOUND' };
  }

  const effectiveStatus = computeEffectiveCardStatus(matched);
  return {
    found: true,
    effectiveStatus,
    card: {
      card_number: matched.card_number,
      member_full_name: matched.member_full_name,
      membership_role: matched.membership_role,
      issue_date: matched.issue_date,
      expiry_date: matched.expiry_date,
      card_status: effectiveStatus,
      photo_url: matched.show_photo_on_verify ? matched.member_photo_url : null,
      organization_name: matched.design_snapshot?.organizationName || 'Young Africans Robotics Association (YARA)',
      revoked_reason: effectiveStatus === 'REVOKED' || effectiveStatus === 'SUSPENDED' ? matched.revoked_reason : null
    }
  };
}

// ============================================================================
// 7. ASSET UPLOAD HELPER (VALIDATED FILE UPLOADS FOR LOGOS, SIGNATURES, PHOTOS)
// ============================================================================

export async function uploadIdCardAsset(
  file: File,
  folder: 'logos' | 'signatures' | 'backgrounds' | 'photos'
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files (PNG, JPG, WebP, SVG) are permitted.');
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('Image file must be under 4MB.');
  }

  // Convert to data URL fallback immediately so preview/persistence always succeeds
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read uploaded file.'));
    reader.readAsDataURL(file);
  });

  try {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
    const filePath = `id-cards/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from('avatars').upload(filePath, file, {
      upsert: true,
      cacheControl: '3600'
    });
    if (!error) {
      const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
      if (data?.publicUrl) return data.publicUrl;
    }
  } catch {}

  return dataUrl;
}

// ============================================================================
// 8. AUDIT LOGGING
// ============================================================================

export async function logIdCardAudit(entry: {
  administrator_id?: string | null;
  administrator_name: string;
  card_id?: string | null;
  member_id?: string | null;
  action: string;
  previous_values?: Record<string, any> | null;
  new_values?: Record<string, any> | null;
}): Promise<void> {
  const record: IdCardAuditLogRecord = {
    id: newUuid(),
    administrator_id: entry.administrator_id || null,
    administrator_name: entry.administrator_name || 'Administrator',
    card_id: entry.card_id || null,
    member_id: entry.member_id || null,
    action: entry.action,
    previous_values: entry.previous_values || null,
    new_values: entry.new_values || null,
    created_at: new Date().toISOString()
  };

  const existing = safeReadLS<IdCardAuditLogRecord[]>(LS_AUDIT, []);
  safeWriteLS(LS_AUDIT, [record, ...existing].slice(0, 200));

  try {
    await supabase.from('id_card_audit_logs').insert(record);
  } catch {}
}

export async function getIdCardAuditLogs(): Promise<IdCardAuditLogRecord[]> {
  let dbLogs: IdCardAuditLogRecord[] = [];
  try {
    const { data, error } = await supabase
      .from('id_card_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(150);
    if (!error && data) {
      dbLogs = data as IdCardAuditLogRecord[];
    }
  } catch {}

  const localLogs = safeReadLS<IdCardAuditLogRecord[]>(LS_AUDIT, []);
  const dbIds = new Set(dbLogs.map(l => l.id));
  return [...dbLogs, ...localLogs.filter(ll => !dbIds.has(ll.id))].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}
