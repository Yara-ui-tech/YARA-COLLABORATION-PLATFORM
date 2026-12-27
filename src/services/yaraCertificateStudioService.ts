import { supabase } from '../lib/supabase';
import { ASSETS } from '../constants/assets';
import {
  CERTIFICATE_CATEGORIES,
  CertificateCategoryId,
  CertificateDesignDocument,
  CertificateRecordStatus,
  DesignerLayer,
  VerificationLogEntry,
  YARA_BRAND_COLORS,
  YARA_OFFICIAL_BASE_URL,
  YARA_OFFICIAL_DOMAIN,
  YaraCertificateRecord,
  YaraDesignerTemplate,
  BulkRecipientRow
} from '../types/certificateDesigner';

const CERTS_STORAGE_KEY = 'yara_studio_certificates_v1';
const TEMPLATES_STORAGE_KEY = 'yara_studio_templates_v1';
const LOGS_STORAGE_KEY = 'yara_studio_verification_logs_v1';

export function buildOfficialVerificationUrl(certificateNumber: string): string {
  return `${YARA_OFFICIAL_BASE_URL}/verify/${encodeURIComponent(certificateNumber.trim())}`;
}

export function getCategoryMeta(category: CertificateCategoryId) {
  return (
    CERTIFICATE_CATEGORIES.find(c => c.id === category) ||
    CERTIFICATE_CATEGORIES[CERTIFICATE_CATEGORIES.length - 1]
  );
}

/**
 * Creates the full 19-layer editable certificate document faithfully reproducing
 * the official YARA gold-and-navy certificate layout in A4 landscape (1122 x 793).
 */
export function createDefaultYaraDesign(options?: {
  category?: CertificateCategoryId;
  certificateTitle?: string;
  programmeSubtitle?: string;
  recipientName?: string;
  institution?: string;
  province?: string;
  achievement?: string;
  certificateNumber?: string;
  issueDate?: string;
  hideInstitution?: boolean;
}): CertificateDesignDocument {
  const category = options?.category || 'ai-for-educators';
  const meta = getCategoryMeta(category);
  const hideInstitution =
    options?.hideInstitution !== undefined
      ? options.hideInstitution
      : Boolean(meta.hideInstitutionByDefault);

  const certNum = options?.certificateNumber || `YARA-${meta.prefix}-${new Date().getFullYear()}-0001`;
  const issueDate =
    options?.issueDate ||
    new Date().toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

  const institutionText =
    options?.institution && options?.province
      ? `Representing: ${options.institution} (${options.province})`
      : options?.institution
      ? `Representing: ${options.institution}`
      : 'Representing: Chiedza Norton Primary School (Mashonaland West Province)';

  const layers: DesignerLayer[] = [
    {
      id: 'layer-watermark',
      name: 'Microtext Security Watermark',
      type: 'microtext_watermark',
      visible: true,
      locked: false,
      x: 0,
      y: 0,
      width: 1122,
      height: 793,
      opacity: 1,
      watermark: {
        primaryText: 'YARA',
        secondaryText: 'INNOVATE. EDUCATE. EMPOWER.',
        fontSize: 7.5,
        color: '#258BE8',
        opacity: 0.07,
        angle: -18,
        spacingX: 240,
        spacingY: 36,
        density: 1
      }
    },
    {
      id: 'layer-guilloche',
      name: 'Background Guilloché Texture',
      type: 'guilloche_texture',
      visible: true,
      locked: false,
      x: 0,
      y: 0,
      width: 1122,
      height: 793,
      opacity: 0.11,
      color: YARA_BRAND_COLORS.royalBlue,
      secondaryColor: YARA_BRAND_COLORS.cyanBlue
    },
    {
      id: 'layer-outer-border',
      name: 'Outer Navy & Gold Border',
      type: 'outer_border',
      visible: true,
      locked: false,
      x: 16,
      y: 16,
      width: 1090,
      height: 761,
      opacity: 1,
      borderColor: YARA_BRAND_COLORS.deepNavy,
      secondaryColor: YARA_BRAND_COLORS.metallicGold,
      borderWidth: 4
    },
    {
      id: 'layer-corner-ribbons',
      name: 'Corner Gold & Blue Ribbons',
      type: 'corner_ribbons',
      visible: true,
      locked: false,
      x: 0,
      y: 0,
      width: 1122,
      height: 793,
      opacity: 1,
      color: YARA_BRAND_COLORS.royalBlue,
      secondaryColor: YARA_BRAND_COLORS.metallicGold
    },
    {
      id: 'layer-logo',
      name: 'Organisation Logo (YARA)',
      type: 'logo',
      visible: true,
      locked: false,
      x: 118,
      y: 42,
      width: 122,
      height: 122,
      opacity: 1,
      imageUrl: ASSETS.LOGO,
      preserveAspectRatio: true,
      borderColor: YARA_BRAND_COLORS.metallicGold,
      backgroundColor: YARA_BRAND_COLORS.deepNavy
    },
    {
      id: 'layer-org-heading',
      name: 'Organisation Heading',
      type: 'text',
      bindingKey: 'organizationName',
      visible: true,
      locked: false,
      x: 265,
      y: 66,
      width: 720,
      height: 44,
      opacity: 1,
      text: 'YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)',
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      fontSize: 25,
      fontWeight: 900,
      fontStyle: 'normal',
      letterSpacing: 1.4,
      textAlign: 'center',
      color: YARA_BRAND_COLORS.deepNavy,
      textTransform: 'uppercase'
    },
    {
      id: 'layer-org-slogan',
      name: 'Organisation Slogan',
      type: 'text',
      bindingKey: 'motto',
      visible: true,
      locked: false,
      x: 310,
      y: 112,
      width: 630,
      height: 28,
      opacity: 1,
      text: 'INNOVATE  •  EDUCATE  •  EMPOWER',
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      fontSize: 14,
      fontWeight: 700,
      fontStyle: 'normal',
      letterSpacing: 4.5,
      textAlign: 'center',
      color: YARA_BRAND_COLORS.royalBlue,
      textTransform: 'uppercase'
    },
    {
      id: 'layer-cert-title',
      name: 'Certificate Title',
      type: 'text',
      bindingKey: 'certificateTitle',
      visible: true,
      locked: false,
      x: 110,
      y: category === 'ai-for-educators' ? 168 : 194,
      width: 902,
      height: category === 'ai-for-educators' ? 60 : 66,
      opacity: 1,
      text:
        options?.certificateTitle ||
        (category === 'ai-for-educators' ? 'CERTIFICATE' : 'CERTIFICATE OF COMPLETION'),
      fontFamily: "Georgia, 'Times New Roman', serif",
      fontSize: category === 'ai-for-educators' ? 54 : 52,
      fontWeight: 700,
      fontStyle: 'normal',
      letterSpacing: 3,
      textAlign: 'center',
      color: YARA_BRAND_COLORS.deepNavy,
      textTransform: 'uppercase'
    },
    ...(category === 'ai-for-educators'
      ? ([
          {
            id: 'layer-award-ribbon',
            name: 'Of Completion Ribbon',
            type: 'award_ribbon',
            bindingKey: 'awardIntro',
            visible: true,
            locked: false,
            x: 386,
            y: 234,
            width: 350,
            height: 36,
            opacity: 1,
            text: 'OF COMPLETION',
            fontFamily: "'Inter', 'Segoe UI', sans-serif",
            fontSize: 17,
            fontWeight: 800,
            letterSpacing: 3.2,
            color: YARA_BRAND_COLORS.deepNavy,
            backgroundColor: YARA_BRAND_COLORS.metallicGold,
            secondaryColor: YARA_BRAND_COLORS.lightGold
          },
          {
            id: 'layer-certify-that',
            name: 'This Is To Certify That',
            type: 'text',
            bindingKey: 'certifyThatLine',
            visible: true,
            locked: false,
            x: 260,
            y: 280,
            width: 602,
            height: 26,
            opacity: 1,
            text: 'THIS IS TO CERTIFY THAT',
            fontFamily: "'Inter', 'Segoe UI', sans-serif",
            fontSize: 15,
            fontWeight: 700,
            letterSpacing: 2.5,
            textAlign: 'center',
            color: YARA_BRAND_COLORS.deepNavy,
            textTransform: 'uppercase'
          },
          {
            id: 'layer-recipient-name',
            name: 'Recipient Name',
            type: 'text',
            bindingKey: 'recipientName',
            visible: true,
            locked: false,
            x: 151,
            y: 312,
            width: 820,
            height: 66,
            opacity: 1,
            text: options?.recipientName || 'Recipient Full Name',
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontSize: 48,
            fontWeight: 700,
            fontStyle: 'italic',
            letterSpacing: 0.4,
            textAlign: 'center',
            color: YARA_BRAND_COLORS.deepNavy,
            backgroundColor: '#EBF2FC'
          },
          {
            id: 'layer-completion-connector',
            name: 'Completion Connector',
            type: 'text',
            bindingKey: 'completionConnector',
            visible: true,
            locked: false,
            x: 260,
            y: 386,
            width: 602,
            height: 28,
            opacity: 1,
            text: 'has successfully completed the',
            fontFamily: "'Inter', 'Segoe UI', sans-serif",
            fontSize: 16,
            fontWeight: 600,
            letterSpacing: 0.2,
            textAlign: 'center',
            color: YARA_BRAND_COLORS.deepNavy
          },
          {
            id: 'layer-achievement-badge-ai',
            name: 'Programme Pill Banner',
            type: 'achievement_badge',
            bindingKey: 'achievementBadge',
            visible: true,
            locked: false,
            x: 211,
            y: 420,
            width: 620,
            height: 64,
            opacity: 1,
            text: 'AI FOR EDUCATORS\nTRAINING PROGRAMME',
            fontFamily: "'Inter', 'Segoe UI', sans-serif",
            fontSize: 22,
            fontWeight: 800,
            color: '#FFFFFF',
            backgroundColor: YARA_BRAND_COLORS.royalBlue,
            secondaryColor: YARA_BRAND_COLORS.deepNavy,
            borderColor: YARA_BRAND_COLORS.metallicGold,
            borderWidth: 2.5
          },
          {
            id: 'layer-recognition-text',
            name: 'Recognition Citation Paragraph',
            type: 'text',
            bindingKey: 'recognitionText',
            visible: true,
            locked: false,
            x: 186,
            y: 496,
            width: 670,
            height: 82,
            opacity: 1,
            text:
              'In recognition of their commitment to understanding and applying\nArtificial Intelligence in education, including AI-powered teaching tools,\nlesson planning, content development, learner engagement and the responsible\nuse of AI in educational environments.',
            fontFamily: "'Inter', 'Segoe UI', sans-serif",
            fontSize: 13.5,
            fontWeight: 600,
            lineHeight: 1.32,
            textAlign: 'center',
            color: YARA_BRAND_COLORS.deepNavy
          }
        ] as DesignerLayer[])
      : ([
          {
            id: 'layer-programme-subtitle',
            name: 'Programme Subtitle',
            type: 'text',
            bindingKey: 'programmeSubtitle',
            visible: true,
            locked: false,
            x: 140,
            y: 262,
            width: 842,
            height: 30,
            opacity: 1,
            text:
              options?.programmeSubtitle ||
              'ROBOTICS & EMBEDDED SYSTEMS ACCREDITATION',
            fontFamily: "'Inter', 'Segoe UI', sans-serif",
            fontSize: 16,
            fontWeight: 600,
            fontStyle: 'normal',
            letterSpacing: 2.4,
            textAlign: 'center',
            color: YARA_BRAND_COLORS.deepNavy,
            textTransform: 'uppercase'
          },
          {
            id: 'layer-award-ribbon',
            name: 'Award Introduction Ribbon',
            type: 'award_ribbon',
            bindingKey: 'awardIntro',
            visible: true,
            locked: false,
            x: 421,
            y: 304,
            width: 280,
            height: 36,
            opacity: 1,
            text: 'AWARDED TO',
            fontFamily: "'Inter', 'Segoe UI', sans-serif",
            fontSize: 16,
            fontWeight: 800,
            letterSpacing: 3,
            color: YARA_BRAND_COLORS.deepNavy,
            backgroundColor: YARA_BRAND_COLORS.metallicGold,
            secondaryColor: YARA_BRAND_COLORS.lightGold
          },
          {
            id: 'layer-recipient-name',
            name: 'Recipient Name',
            type: 'text',
            bindingKey: 'recipientName',
            visible: true,
            locked: false,
            x: 151,
            y: 358,
            width: 820,
            height: 70,
            opacity: 1,
            text: options?.recipientName || 'Recipient Full Name',
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontSize: 56,
            fontWeight: 700,
            fontStyle: 'italic',
            letterSpacing: 0.4,
            textAlign: 'center',
            color: YARA_BRAND_COLORS.deepNavy
          },
          {
            id: 'layer-institution',
            name: 'Institution Details',
            type: 'text',
            bindingKey: 'institutionLine',
            visible: !hideInstitution,
            locked: false,
            x: 161,
            y: 440,
            width: 720,
            height: 30,
            opacity: 1,
            text: institutionText,
            fontFamily: "'Inter', 'Segoe UI', sans-serif",
            fontSize: 17,
            fontWeight: 600,
            fontStyle: 'normal',
            letterSpacing: 0.3,
            textAlign: 'center',
            color: YARA_BRAND_COLORS.deepNavy
          },
          {
            id: 'layer-achievement-badge',
            name: 'Achievement Classification Badge',
            type: 'achievement_badge',
            bindingKey: 'achievementBadge',
            visible: true,
            locked: false,
            x: 246,
            y: 492,
            width: 580,
            height: 48,
            opacity: 1,
            text: options?.achievement || 'Distinction in Educational AI Pedagogy',
            fontFamily: "'Inter', 'Segoe UI', sans-serif",
            fontSize: 18,
            fontWeight: 700,
            color: '#FFFFFF',
            backgroundColor: YARA_BRAND_COLORS.royalBlue,
            secondaryColor: YARA_BRAND_COLORS.deepNavy,
            borderColor: YARA_BRAND_COLORS.metallicGold,
            borderWidth: 2.5
          }
        ] as DesignerLayer[])),
    {
      id: 'layer-official-seal',
      name: 'Official YARA Gold Seal',
      type: 'image',
      visible: true,
      locked: false,
      x: 904,
      y: 442,
      width: 136,
      height: 136,
      opacity: 1,
      imageUrl: ASSETS.OFFICIAL_GOLD_SEAL,
      preserveAspectRatio: true
    },
    {
      id: 'layer-signature',
      name: 'Signature Image',
      type: 'signature_image',
      visible: true,
      locked: false,
      x: 112,
      y: 575,
      width: 195,
      height: 66,
      opacity: 1,
      imageUrl: ASSETS.SIGNATURE_MANONGWA,
      preserveAspectRatio: true
    },
    {
      id: 'layer-signatory-details',
      name: 'Signatory Details',
      type: 'text',
      bindingKey: 'signatoryDetails',
      visible: true,
      locked: false,
      x: 72,
      y: 646,
      width: 276,
      height: 82,
      opacity: 1,
      text: 'Mr. S.O. Manongwa\nFounder & Lead Instructor\nYoung Africans Robotics Association (YARA)',
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      fontSize: 13.5,
      fontWeight: 700,
      lineHeight: 1.38,
      textAlign: 'center',
      color: YARA_BRAND_COLORS.deepNavy
    },
    {
      id: 'layer-credential-id',
      name: 'Credential ID Badge',
      type: 'credential_id',
      bindingKey: 'credentialId',
      visible: true,
      locked: false,
      x: 400,
      y: 604,
      width: 280,
      height: 68,
      opacity: 1,
      text: certNum,
      fontFamily: "'Inter', 'Segoe UI', monospace",
      fontSize: 16,
      fontWeight: 800,
      color: YARA_BRAND_COLORS.deepNavy,
      backgroundColor: '#FFFFFF',
      borderColor: YARA_BRAND_COLORS.metallicGold,
      borderWidth: 2
    },
    {
      id: 'layer-issue-date',
      name: category === 'ai-for-educators' ? 'Date of Completion' : 'Issue Date',
      type: 'text',
      bindingKey: 'issueDate',
      visible: true,
      locked: false,
      x: 400,
      y: category === 'ai-for-educators' ? 678 : 682,
      width: 280,
      height: category === 'ai-for-educators' ? 42 : 30,
      opacity: 1,
      text:
        category === 'ai-for-educators'
          ? `Date of Completion:\n${issueDate}`
          : `Issued: ${issueDate}`,
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      fontSize: 14,
      fontWeight: 700,
      lineHeight: 1.25,
      textAlign: 'center',
      color: YARA_BRAND_COLORS.deepNavy
    },
    {
      id: 'layer-qr-code',
      name: 'Verification QR Code',
      type: 'qr_code',
      visible: true,
      locked: false,
      x: 730,
      y: 604,
      width: 102,
      height: 102,
      opacity: 1,
      color: YARA_BRAND_COLORS.deepNavy,
      backgroundColor: '#FFFFFF',
      borderColor: YARA_BRAND_COLORS.metallicGold,
      borderWidth: 2
    },
    {
      id: 'layer-verify-instructions',
      name: 'Verification Instructions',
      type: 'verify_block',
      bindingKey: 'verifyInstructions',
      visible: true,
      locked: false,
      x: 846,
      y: 614,
      width: 196,
      height: 86,
      opacity: 1,
      verifyHeading: 'VERIFY',
      verifySubtext: 'Scan the QR Code or visit:',
      verifyUrlLabel: YARA_OFFICIAL_DOMAIN,
      color: YARA_BRAND_COLORS.deepNavy,
      backgroundColor: YARA_BRAND_COLORS.royalBlue
    }
  ];

  return {
    canvasWidth: 1122,
    canvasHeight: 793,
    backgroundColor: YARA_BRAND_COLORS.offWhite,
    layers
  };
}

/**
 * Applies recipient & credential values onto a cloned CertificateDesignDocument.
 */
export function populateDesignWithRecord(
  baseDesign: CertificateDesignDocument,
  record: {
    recipientName: string;
    institution?: string;
    province?: string;
    programme?: string;
    certificateTitle?: string;
    achievement?: string;
    certificateNumber: string;
    issueDate: string;
    hideInstitution?: boolean;
  }
): CertificateDesignDocument {
  const cloned: CertificateDesignDocument = JSON.parse(JSON.stringify(baseDesign));
  cloned.layers = cloned.layers.map(layer => {
    if (layer.bindingKey === 'recipientName') {
      return { ...layer, text: record.recipientName };
    }
    if (layer.bindingKey === 'certificateTitle' && record.certificateTitle) {
      return { ...layer, text: record.certificateTitle };
    }
    if (layer.bindingKey === 'programmeSubtitle' && record.programme) {
      return { ...layer, text: record.programme.toUpperCase() };
    }
    if (layer.bindingKey === 'achievementBadge' && record.achievement) {
      // Preserve the official AI FOR EDUCATORS / TRAINING PROGRAMME banner when using the AI Educators layout
      if (layer.id === 'layer-achievement-badge-ai') {
        return layer;
      }
      return { ...layer, text: record.achievement };
    }
    if (layer.bindingKey === 'credentialId') {
      return { ...layer, text: record.certificateNumber };
    }
    if (layer.bindingKey === 'issueDate') {
      const usesCompletionFormat = (layer.text || '').includes('Date of Completion:');
      return {
        ...layer,
        text: usesCompletionFormat
          ? `Date of Completion:\n${record.issueDate}`
          : `Issued: ${record.issueDate}`
      };
    }
    if (layer.bindingKey === 'institutionLine') {
      if (record.hideInstitution || (!record.institution && !record.province)) {
        return { ...layer, visible: false };
      }
      const line =
        record.institution && record.province
          ? `Representing: ${record.institution} (${record.province})`
          : record.institution
          ? `Representing: ${record.institution}`
          : `(${record.province})`;
      return { ...layer, text: line, visible: true };
    }
    if (layer.bindingKey === 'verifyInstructions') {
      return { ...layer, verifyUrlLabel: YARA_OFFICIAL_DOMAIN };
    }
    if (layer.type === 'logo' && layer.imageUrl?.includes('yara-circular-logo')) {
      return { ...layer, imageUrl: ASSETS.LOGO };
    }
    return layer;
  });

  if (!cloned.layers.some(l => l.id === 'layer-official-seal')) {
    cloned.layers.push({
      id: 'layer-official-seal',
      name: 'Official YARA Gold Seal',
      type: 'image',
      visible: true,
      locked: false,
      x: 904,
      y: 442,
      width: 136,
      height: 136,
      opacity: 1,
      imageUrl: ASSETS.OFFICIAL_GOLD_SEAL,
      preserveAspectRatio: true
    });
  }

  return cloned;
}

/* ============================================================================
 * LOCAL FALLBACK CACHE HELPERS
 * ============================================================================ */
function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {}
}

/* ============================================================================
 * DEFAULT REUSABLE TEMPLATES FOR YARA PROGRAMMES
 * ============================================================================ */
export function getBuiltInDesignerTemplates(): YaraDesignerTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'tpl-ai-educators',
      name: 'AI for Educators Training Programme (Official)',
      category: 'ai-for-educators',
      programme_code: 'AI-EDU',
      description: 'Official YARA AI for Educators Certificate of Completion layout matching official order.',
      is_default: true,
      created_at: now,
      updated_at: '2026-12-13T00:00:00.000Z',
      design_json: createDefaultYaraDesign({
        category: 'ai-for-educators',
        certificateTitle: 'CERTIFICATE',
        programmeSubtitle: 'AI FOR EDUCATORS TRAINING PROGRAMME',
        achievement: 'AI FOR EDUCATORS\nTRAINING PROGRAMME',
        hideInstitution: true
      })
    },
    {
      id: 'tpl-robotics-academy',
      name: 'Robotics & Embedded Systems Academy',
      category: 'robotics-embedded',
      programme_code: 'ROB',
      description: 'Hands-on robotics engineering, microcontrollers, sensors, and autonomous systems accreditation.',
      is_default: true,
      created_at: now,
      design_json: createDefaultYaraDesign({
        category: 'robotics-embedded',
        certificateTitle: 'CERTIFICATE OF COMPLETION',
        programmeSubtitle: 'ROBOTICS & EMBEDDED SYSTEMS ENGINEERING ACCREDITATION',
        achievement: 'Distinction in Applied Robotics & Automation',
        hideInstitution: false
      })
    },
    {
      id: 'tpl-coding-bootcamp',
      name: 'Coding & Software Engineering',
      category: 'coding-programming',
      programme_code: 'CODE',
      description: 'Python, C++, MicroPython, and Web Systems Development accreditation.',
      is_default: true,
      created_at: now,
      design_json: createDefaultYaraDesign({
        category: 'coding-programming',
        certificateTitle: 'CERTIFICATE OF ACHIEVEMENT',
        programmeSubtitle: 'SOFTWARE ENGINEERING & COMPUTATIONAL THINKING TRACK',
        achievement: 'Honours in Software & Embedded Programming',
        hideInstitution: false
      })
    },
    {
      id: 'tpl-competition-arena',
      name: 'YARA National Robotics Championship',
      category: 'competitions-arena',
      programme_code: 'COMP',
      description: 'Official Championship Arena participation, finalist, and winner certificates.',
      is_default: true,
      created_at: now,
      design_json: createDefaultYaraDesign({
        category: 'competitions-arena',
        certificateTitle: 'CERTIFICATE OF EXCELLENCE',
        programmeSubtitle: 'YARA NATIONAL ROBOTICS CHAMPIONSHIP & ARENA 2026',
        achievement: 'National Championship Finalist & Innovation Award',
        hideInstitution: false
      })
    },
    {
      id: 'tpl-mentorship',
      name: 'STEM Mentorship & Chapter Leadership',
      category: 'mentorship-leadership',
      programme_code: 'MENT',
      description: 'Certificate of Accreditation for YARA STEM Mentors, Judges, and Chapter Officers.',
      is_default: true,
      created_at: now,
      design_json: createDefaultYaraDesign({
        category: 'mentorship-leadership',
        certificateTitle: 'CERTIFICATE OF ACCREDITATION',
        programmeSubtitle: 'YARA STEM MENTORSHIP & REGIONAL CHAPTER LEADERSHIP',
        achievement: 'Accredited YARA Robotics Mentor & Instructor',
        hideInstitution: false
      })
    }
  ];
}

/* ============================================================================
 * UNIQUE CERTIFICATE NUMBER GENERATOR (NEVER DUPLICATES)
 * Format: YARA-[PROGRAMME]-[YEAR]-[SERIAL] e.g. YARA-AI-EDU-2026-0001
 * ============================================================================ */
export async function generateUniqueCertificateNumber(
  programmeCode = 'CERT',
  year = new Date().getFullYear(),
  existingInBatch: Set<string> = new Set()
): Promise<string> {
  const cleanCode = (programmeCode || 'CERT')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 10);
  const prefix = `YARA-${cleanCode}-${year}-`;

  const taken = new Set<string>(existingInBatch);

  // Pull existing numbers from local cache
  const localCerts = readLocal<YaraCertificateRecord[]>(CERTS_STORAGE_KEY, []);
  localCerts.forEach(c => {
    if (c.certificate_number) taken.add(c.certificate_number.toUpperCase());
  });

  // Pull existing numbers from Supabase
  try {
    const { data } = await supabase
      .from('yara_certificates')
      .select('certificate_number')
      .ilike('certificate_number', `${prefix}%`);
    if (data) {
      data.forEach((row: any) => {
        if (row.certificate_number) taken.add(String(row.certificate_number).toUpperCase());
      });
    }
  } catch {}

  // Find next sequential 4-digit serial
  let serial = 1;
  while (serial < 99999) {
    const candidate = `${prefix}${String(serial).padStart(4, '0')}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
    serial++;
  }

  // Fallback random alphanumeric if sequential exhausted
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}${rand}`;
}

/* ============================================================================
 * TEMPLATES CRUD (Supabase + Local fallback)
 * ============================================================================ */
export async function listDesignerTemplates(): Promise<YaraDesignerTemplate[]> {
  const builtIns = getBuiltInDesignerTemplates();
  const isUpgradedAiTpl = (t: YaraDesignerTemplate) =>
    t.id !== 'tpl-ai-educators' ||
    Boolean(t.design_json?.layers?.some(l => l.id === 'layer-certify-that' || l.bindingKey === 'certifyThatLine'));
  const localSaved = readLocal<YaraDesignerTemplate[]>(TEMPLATES_STORAGE_KEY, []).filter(isUpgradedAiTpl);

  try {
    const { data, error } = await supabase
      .from('certificate_templates')
      .select('*')
      .order('updated_at', { ascending: false });

    if (!error && data && data.length > 0) {
      const dbTemplates: YaraDesignerTemplate[] = data
        .map((row: any) => ({
          id: row.id,
          name: row.name,
          category: (row.category || 'general') as CertificateCategoryId,
          programme_code: row.programme_code || 'CERT',
          description: row.description || '',
          design_json: row.design_json || createDefaultYaraDesign({ category: row.category }),
          is_default: Boolean(row.is_default),
          created_at: row.created_at,
          updated_at: row.updated_at
        }))
        .filter(isUpgradedAiTpl);
      const mergedMap = new Map<string, YaraDesignerTemplate>();
      builtIns.forEach(t => mergedMap.set(t.id, t));
      localSaved.forEach(t => mergedMap.set(t.id, t));
      dbTemplates.forEach(t => mergedMap.set(t.id, t));
      return Array.from(mergedMap.values());
    }
  } catch {}

  const mergedMap = new Map<string, YaraDesignerTemplate>();
  builtIns.forEach(t => mergedMap.set(t.id, t));
  localSaved.forEach(t => mergedMap.set(t.id, t));
  return Array.from(mergedMap.values());
}

export async function saveDesignerTemplate(
  template: YaraDesignerTemplate
): Promise<YaraDesignerTemplate> {
  const updated: YaraDesignerTemplate = {
    ...template,
    updated_at: new Date().toISOString()
  };

  // Persist locally immediately
  const local = readLocal<YaraDesignerTemplate[]>(TEMPLATES_STORAGE_KEY, []);
  const nextLocal = [updated, ...local.filter(t => t.id !== updated.id)];
  writeLocal(TEMPLATES_STORAGE_KEY, nextLocal);

  // Persist to Supabase
  try {
    await supabase.from('certificate_templates').upsert(
      {
        id: updated.id,
        name: updated.name,
        category: updated.category,
        programme_code: updated.programme_code,
        description: updated.description || '',
        design_json: updated.design_json,
        is_default: Boolean(updated.is_default),
        updated_at: updated.updated_at
      },
      { onConflict: 'id' }
    );
  } catch (e) {
    console.warn('Supabase certificate_templates save fallback to local:', e);
  }

  return updated;
}

export async function deleteDesignerTemplate(id: string): Promise<void> {
  const local = readLocal<YaraDesignerTemplate[]>(TEMPLATES_STORAGE_KEY, []);
  writeLocal(
    TEMPLATES_STORAGE_KEY,
    local.filter(t => t.id !== id)
  );
  try {
    await supabase.from('certificate_templates').delete().eq('id', id);
  } catch {}
}

/**
 * Bulk template layout sync: applies a template's exact visual layout, borders,
 * fonts, colours, logo, seal, signatures, and layer positions onto every matching
 * certificate while preserving each recipient's personal dynamic details
 * (name, institution/province, serial number, verification URL, issue date).
 */
export async function syncTemplateLayoutToCertificates(
  template: YaraDesignerTemplate,
  options?: {
    scope?: 'category' | 'all';
    includeLocked?: boolean;
    updatedBy?: string;
  }
): Promise<{ updatedCount: number; skippedLockedCount: number; updatedRecords: YaraCertificateRecord[] }> {
  const scope = options?.scope || 'category';
  const includeLocked = Boolean(options?.includeLocked);
  const allRecords = await listStudioCertificates();

  let updatedCount = 0;
  let skippedLockedCount = 0;
  const updatedRecords: YaraCertificateRecord[] = [];
  const nowIso = new Date().toISOString();

  for (const record of allRecords) {
    if (scope === 'category' && record.category !== template.category) {
      continue;
    }
    if (record.is_locked && !includeLocked) {
      skippedLockedCount += 1;
      continue;
    }

    const syncedDesign = populateDesignWithRecord(template.design_json, {
      recipientName: record.recipient_name,
      institution: record.institution,
      province: record.province,
      programme: record.programme_title,
      certificateTitle: record.certificate_title,
      achievement: record.achievement_summary,
      certificateNumber: record.certificate_number,
      issueDate: record.issue_date,
      hideInstitution: record.hide_institution,
    });

    const nextRecord: YaraCertificateRecord = {
      ...record,
      design_json: syncedDesign,
      updated_at: nowIso,
      updated_by: options?.updatedBy || record.updated_by,
    };

    await saveStudioCertificate(nextRecord);
    updatedRecords.push(nextRecord);
    updatedCount += 1;
  }

  return { updatedCount, skippedLockedCount, updatedRecords };
}

/* ============================================================================
 * CERTIFICATES CRUD (Supabase + Local fallback)
 * ============================================================================ */
export async function listStudioCertificates(): Promise<YaraCertificateRecord[]> {
  const local = readLocal<YaraCertificateRecord[]>(CERTS_STORAGE_KEY, []);
  const merged = new Map<string, YaraCertificateRecord>();

  local.forEach(c => merged.set(c.certificate_number.toUpperCase(), c));

  try {
    const { data, error } = await supabase
      .from('yara_certificates')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase yara_certificates read error:', error);
    } else if (Array.isArray(data)) {
      data.forEach((row: any) => {
        const rec: YaraCertificateRecord = {
          id: row.id,
          certificate_number: row.certificate_number,
          recipient_name: row.recipient_name,
          recipient_email: row.recipient_email || undefined,
          institution: row.institution || undefined,
          province: row.province || undefined,
          programme: row.programme || 'YARA Programme',
          category: (row.category || 'general') as CertificateCategoryId,
          certificate_title: row.certificate_title || 'CERTIFICATE OF COMPLETION',
          achievement: row.achievement || 'Distinction',
          issue_date: row.issue_date,
          status: (row.status || 'valid') as CertificateRecordStatus,
          is_unlocked: row.is_unlocked !== false,
          verification_url:
            row.verification_url || buildOfficialVerificationUrl(row.certificate_number),
          template_id: row.template_id || undefined,
          design_json: row.design_json || undefined,
          created_by: row.created_by || undefined,
          created_at: row.created_at,
          updated_at: row.updated_at,
          source: 'studio'
        };
        merged.set(rec.certificate_number.toUpperCase(), rec);
      });
    }
  } catch (e) {
    console.warn('Supabase yara_certificates read fallback:', e);
  }

  return Array.from(merged.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function saveStudioCertificate(
  cert: Omit<YaraCertificateRecord, 'id' | 'created_at' | 'verification_url'> & {
    id?: string;
    created_at?: string;
  }
): Promise<YaraCertificateRecord> {
  const now = new Date().toISOString();
  const certNumber = cert.certificate_number.trim().toUpperCase();
  const record: YaraCertificateRecord = {
    ...cert,
    id: cert.id || `cert_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    certificate_number: certNumber,
    verification_url: buildOfficialVerificationUrl(certNumber),
    created_at: cert.created_at || now,
    updated_at: now,
    source: 'studio'
  };

  // Prevent duplicates when creating a new record
  const local = readLocal<YaraCertificateRecord[]>(CERTS_STORAGE_KEY, []);
  const duplicate = local.find(
    c =>
      c.certificate_number.toUpperCase() === certNumber &&
      c.id !== record.id
  );
  if (duplicate) {
    throw new Error(`Certificate number "${certNumber}" already exists. Duplicates are not allowed.`);
  }

  const nextLocal = [record, ...local.filter(c => c.id !== record.id)];
  writeLocal(CERTS_STORAGE_KEY, nextLocal);

  try {
    const { error } = await supabase.from('yara_certificates').upsert(
      {
        id: record.id,
        certificate_number: record.certificate_number,
        recipient_name: record.recipient_name,
        recipient_email: record.recipient_email || null,
        institution: record.institution || null,
        province: record.province || null,
        programme: record.programme,
        category: record.category,
        certificate_title: record.certificate_title,
        achievement: record.achievement,
        issue_date: record.issue_date,
        status: record.status,
        is_unlocked: record.is_unlocked,
        verification_url: record.verification_url,
        template_id: record.template_id || null,
        design_json: record.design_json || null,
        created_by: record.created_by || null,
        created_at: record.created_at,
        updated_at: record.updated_at
      },
      { onConflict: 'certificate_number' }
    );
    if (error) console.warn('Supabase yara_certificates upsert note:', error.message);
  } catch (e) {
    console.warn('Supabase yara_certificates save fallback:', e);
  }

  return record;
}

export async function updateStudioCertificateFlags(
  id: string,
  certificateNumber: string,
  updates: Partial<Pick<YaraCertificateRecord, 'status' | 'is_unlocked'>>
): Promise<void> {
  const now = new Date().toISOString();
  const local = readLocal<YaraCertificateRecord[]>(CERTS_STORAGE_KEY, []);
  writeLocal(
    CERTS_STORAGE_KEY,
    local.map(c =>
      c.id === id || c.certificate_number.toUpperCase() === certificateNumber.toUpperCase()
        ? { ...c, ...updates, updated_at: now }
        : c
    )
  );

  try {
    await supabase
      .from('yara_certificates')
      .update({ ...updates, updated_at: now })
      .eq('certificate_number', certificateNumber);
  } catch {}
}

export async function deleteStudioCertificate(
  id: string,
  certificateNumber: string
): Promise<void> {
  const local = readLocal<YaraCertificateRecord[]>(CERTS_STORAGE_KEY, []);
  writeLocal(
    CERTS_STORAGE_KEY,
    local.filter(
      c => c.id !== id && c.certificate_number.toUpperCase() !== certificateNumber.toUpperCase()
    )
  );
  try {
    await supabase
      .from('yara_certificates')
      .delete()
      .eq('certificate_number', certificateNumber);
  } catch {}
}

/* ============================================================================
 * VERIFICATION ENGINE & HISTORY LOGGING
 * ============================================================================ */
export async function logVerificationAttempt(
  certificateNumber: string,
  result: VerificationLogEntry['result'],
  recipientName?: string
): Promise<void> {
  const entry: VerificationLogEntry = {
    id: `vlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    certificate_number: certificateNumber.trim().toUpperCase(),
    recipient_name: recipientName,
    result,
    verified_at: new Date().toISOString(),
    user_agent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : undefined
  };

  const localLogs = readLocal<VerificationLogEntry[]>(LOGS_STORAGE_KEY, []);
  writeLocal(LOGS_STORAGE_KEY, [entry, ...localLogs].slice(0, 300));

  try {
    await supabase.from('certificate_verification_history').insert({
      certificate_number: entry.certificate_number,
      recipient_name: entry.recipient_name || null,
      result: entry.result,
      verified_at: entry.verified_at,
      user_agent: entry.user_agent || null
    });
  } catch {}
}

export async function listVerificationHistory(
  certificateNumber?: string
): Promise<VerificationLogEntry[]> {
  const localLogs = readLocal<VerificationLogEntry[]>(LOGS_STORAGE_KEY, []);
  try {
    let query = supabase
      .from('certificate_verification_history')
      .select('*')
      .order('verified_at', { ascending: false })
      .limit(200);
    if (certificateNumber) {
      query = query.ilike('certificate_number', certificateNumber.trim());
    }
    const { data, error } = await query;
    if (!error && data && data.length > 0) {
      return data as VerificationLogEntry[];
    }
  } catch {}

  if (certificateNumber) {
    const target = certificateNumber.trim().toUpperCase();
    return localLogs.filter(l => l.certificate_number.toUpperCase() === target);
  }
  return localLogs;
}

export interface RegistryVerificationResult {
  found: boolean;
  result: 'valid' | 'revoked' | 'expired' | 'locked' | 'not_found';
  certificate?: {
    certificate_number: string;
    recipient_name: string;
    programme: string;
    category: CertificateCategoryId;
    certificate_title: string;
    achievement: string;
    institution?: string;
    province?: string;
    issue_date: string;
    issuing_organisation: string;
    status: CertificateRecordStatus;
    is_unlocked: boolean;
    verification_url: string;
    design_json?: CertificateDesignDocument;
  };
}

export async function verifyCertificateInRegistry(
  rawCode: string
): Promise<RegistryVerificationResult> {
  const code = rawCode.trim();
  if (!code) return { found: false, result: 'not_found' };

  let foundRec: YaraCertificateRecord | null = null;

  // 1. Query Supabase authoritative yara_certificates table
  try {
    const { data } = await supabase
      .from('yara_certificates')
      .select(
        'certificate_number, recipient_name, institution, province, programme, category, certificate_title, achievement, issue_date, status, is_unlocked, verification_url, design_json'
      )
      .ilike('certificate_number', code)
      .maybeSingle();

    if (data) {
      foundRec = data as YaraCertificateRecord;
    }
  } catch {}

  // 2. Fallback to local studio registry
  if (!foundRec) {
    const local = readLocal<YaraCertificateRecord[]>(CERTS_STORAGE_KEY, []);
    foundRec =
      local.find(c => c.certificate_number.toUpperCase() === code.toUpperCase()) || null;
  }

  if (!foundRec) {
    return { found: false, result: 'not_found' };
  }

  let result: RegistryVerificationResult['result'] = 'valid';
  if (foundRec.status === 'revoked') {
    result = 'revoked';
  } else if (foundRec.status === 'expired') {
    result = 'expired';
  } else if (foundRec.is_unlocked === false) {
    result = 'locked';
  }

  await logVerificationAttempt(foundRec.certificate_number, result, foundRec.recipient_name);

  return {
    found: true,
    result,
    certificate: {
      certificate_number: foundRec.certificate_number,
      recipient_name: foundRec.recipient_name,
      programme: foundRec.programme,
      category: foundRec.category,
      certificate_title: foundRec.certificate_title,
      achievement: foundRec.achievement,
      institution: foundRec.institution,
      province: foundRec.province,
      issue_date: foundRec.issue_date,
      issuing_organisation: 'Young Africans Robotics Association (YARA)',
      status: foundRec.status,
      is_unlocked: foundRec.is_unlocked,
      verification_url:
        foundRec.verification_url || buildOfficialVerificationUrl(foundRec.certificate_number),
      design_json: foundRec.design_json
    }
  };
}

/* ============================================================================
 * CSV / EXCEL BULK PARSING & EXPORT HELPERS
 * ============================================================================ */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === ',' || ch === '\t') && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseBulkRecipientsCsv(csvText: string): BulkRecipientRow[] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const findIdx = (candidates: string[]) =>
    headers.findIndex(h => candidates.some(c => h.includes(c)));

  const nameIdx = findIdx(['fullname', 'name', 'recipient', 'student']);
  const instIdx = findIdx(['institution', 'school', 'organisation', 'organization', 'chapter']);
  const provIdx = findIdx(['province', 'region', 'state', 'district']);
  const progIdx = findIdx(['programme', 'program', 'course', 'track']);
  const achIdx = findIdx(['achievement', 'distinction', 'grade', 'award', 'classification']);
  const dateIdx = findIdx(['issuedate', 'date']);
  const emailIdx = findIdx(['email']);

  const defaultDate = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const rows: BulkRecipientRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const fullName = nameIdx >= 0 ? cols[nameIdx] : cols[0];
    if (!fullName) continue;
    rows.push({
      fullName,
      institution: instIdx >= 0 ? cols[instIdx] || '' : '',
      province: provIdx >= 0 ? cols[provIdx] || '' : '',
      programme: progIdx >= 0 ? cols[progIdx] || '' : '',
      achievement: achIdx >= 0 ? cols[achIdx] || '' : '',
      issueDate: dateIdx >= 0 && cols[dateIdx] ? cols[dateIdx] : defaultDate,
      email: emailIdx >= 0 ? cols[emailIdx] || '' : ''
    });
  }
  return rows;
}

export function exportCertificatesToCsv(records: YaraCertificateRecord[]): void {
  const headers = [
    'Certificate Number',
    'Recipient Name',
    'Email',
    'Category',
    'Programme',
    'Certificate Title',
    'Achievement',
    'Institution',
    'Province',
    'Issue Date',
    'Status',
    'Unlocked',
    'Verification URL'
  ];

  const escape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csvRows = [
    headers.map(escape).join(','),
    ...records.map(r =>
      [
        r.certificate_number,
        r.recipient_name,
        r.recipient_email || '',
        getCategoryMeta(r.category).label,
        r.programme,
        r.certificate_title,
        r.achievement,
        r.institution || '',
        r.province || '',
        r.issue_date,
        r.status,
        r.is_unlocked ? 'Unlocked' : 'Locked',
        r.verification_url
      ]
        .map(escape)
        .join(',')
    )
  ];

  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `YARA_Certificates_Export_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadBulkCsvSample(): void {
  const sample = [
    'Full Name,Institution,Province,Programme,Achievement,Issue Date,Email',
    'Rukarwa Kiriana,Chiedza Norton Primary School,Mashonaland West Province,AI FOR EDUCATORS MASTERCLASS & PEDAGOGY ACCREDITATION,Distinction in Educational AI Pedagogy,20 September 2026,rukarwa@example.com',
    'Tendai Moyo,Chinhoyi High School,Mashonaland West Province,ROBOTICS & EMBEDDED SYSTEMS ENGINEERING ACCREDITATION,Distinction in Applied Robotics & Automation,20 September 2026,tendai@example.com'
  ].join('\n');

  const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'YARA_Bulk_Certificates_Template.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
