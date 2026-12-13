export type CertificateCategoryId =
  | 'ai-for-educators'
  | 'robotics-embedded'
  | 'coding-programming'
  | 'competitions-arena'
  | 'capstone-projects'
  | 'yara-kids'
  | 'mentorship-leadership'
  | 'general';

export interface CertificateCategoryMeta {
  id: CertificateCategoryId;
  label: string;
  prefix: string;
  color: string;
  hideInstitutionByDefault?: boolean;
}

export const CERTIFICATE_CATEGORIES: CertificateCategoryMeta[] = [
  {
    id: 'ai-for-educators',
    label: 'AI for Educators',
    prefix: 'AI-EDU',
    color: 'bg-blue-100 text-blue-800 border-blue-200',
    hideInstitutionByDefault: true
  },
  {
    id: 'robotics-embedded',
    label: 'Robotics & Embedded Systems',
    prefix: 'ROB',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-200'
  },
  {
    id: 'coding-programming',
    label: 'Coding & Programming',
    prefix: 'CODE',
    color: 'bg-indigo-100 text-indigo-800 border-indigo-200'
  },
  {
    id: 'competitions-arena',
    label: 'Competitions & Arena',
    prefix: 'COMP',
    color: 'bg-amber-100 text-amber-800 border-amber-200'
  },
  {
    id: 'capstone-projects',
    label: 'Capstone & Projects',
    prefix: 'CAP',
    color: 'bg-purple-100 text-purple-800 border-purple-200'
  },
  {
    id: 'yara-kids',
    label: 'YARA Kids STEM',
    prefix: 'KIDS',
    color: 'bg-pink-100 text-pink-800 border-pink-200'
  },
  {
    id: 'mentorship-leadership',
    label: 'Mentorship & Leadership',
    prefix: 'MENT',
    color: 'bg-cyan-100 text-cyan-800 border-cyan-200'
  },
  {
    id: 'general',
    label: 'General Accreditation',
    prefix: 'CERT',
    color: 'bg-slate-100 text-slate-800 border-slate-200'
  }
];

export const CERTIFICATE_TITLE_PRESETS = [
  'CERTIFICATE OF COMPLETION',
  'CERTIFICATE OF ACHIEVEMENT',
  'CERTIFICATE OF PARTICIPATION',
  'CERTIFICATE OF EXCELLENCE',
  'CERTIFICATE OF ACCREDITATION'
];

export const YARA_BRAND_COLORS = {
  deepNavy: '#06143F',
  royalBlue: '#073B91',
  cyanBlue: '#258BE8',
  metallicGold: '#D9A52B',
  lightGold: '#F5D77B',
  offWhite: '#FCFCFD'
};

export const YARA_OFFICIAL_DOMAIN = 'www.yaria.tech';
export const YARA_OFFICIAL_BASE_URL = 'https://www.yaria.tech';

export type DesignerElementType =
  | 'outer_border'
  | 'corner_ribbons'
  | 'guilloche_texture'
  | 'microtext_watermark'
  | 'logo'
  | 'text'
  | 'award_ribbon'
  | 'achievement_badge'
  | 'signature_image'
  | 'credential_id'
  | 'qr_code'
  | 'verify_block'
  | 'image'
  | 'shape';

export type ShapeVariant = 'rect' | 'pill' | 'circle' | 'line';

export interface WatermarkSettings {
  primaryText: string;
  secondaryText: string;
  fontSize: number;
  color: string;
  opacity: number; // 0.01 - 0.25
  angle: number; // -45 to 45
  spacingX: number; // horizontal tile width
  spacingY: number; // vertical tile height
  density: number; // 1 = standard, 2 = dense
}

export interface DesignerLayer {
  id: string;
  name: string;
  type: DesignerElementType;
  visible: boolean;
  locked: boolean;
  groupId?: string;

  // Position & dimensions on A4 Landscape coordinate space (1122 x 793)
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  opacity: number;

  // Text & typography
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number | string;
  fontStyle?: 'normal' | 'italic';
  letterSpacing?: number;
  textAlign?: 'left' | 'center' | 'right';
  color?: string;
  lineHeight?: number;
  textTransform?: 'none' | 'uppercase';

  // Surface, borders & shapes
  backgroundColor?: string;
  secondaryColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  shapeVariant?: ShapeVariant;

  // Image assets (logo, signature, uploaded images)
  imageUrl?: string;
  preserveAspectRatio?: boolean;

  // Special semantic bindings for template autofill / bulk generation
  bindingKey?:
    | 'organizationName'
    | 'motto'
    | 'certificateTitle'
    | 'programmeSubtitle'
    | 'awardIntro'
    | 'certifyThatLine'
    | 'recipientName'
    | 'completionConnector'
    | 'institutionLine'
    | 'achievementBadge'
    | 'recognitionText'
    | 'signatoryDetails'
    | 'credentialId'
    | 'issueDate'
    | 'verifyInstructions';

  // Watermark specific config
  watermark?: WatermarkSettings;

  // Verify block specific strings
  verifyHeading?: string;
  verifySubtext?: string;
  verifyUrlLabel?: string;
}

export interface CertificateDesignDocument {
  canvasWidth: number; // 1122
  canvasHeight: number; // 793
  backgroundColor: string; // #FCFCFD
  layers: DesignerLayer[];
}

export type CertificateRecordStatus = 'valid' | 'revoked' | 'expired';

export interface YaraCertificateRecord {
  id: string;
  certificate_number: string;
  recipient_name: string;
  recipient_email?: string;
  institution?: string;
  province?: string;
  programme: string;
  category: CertificateCategoryId;
  certificate_title: string;
  achievement: string;
  issue_date: string;
  status: CertificateRecordStatus;
  is_unlocked: boolean;
  verification_url: string;
  template_id?: string;
  design_json?: CertificateDesignDocument;
  created_by?: string;
  created_at: string;
  updated_at?: string;
  source?: 'studio' | 'event_registration' | 'lms';
  raw_id?: string;
}

export interface YaraDesignerTemplate {
  id: string;
  name: string;
  category: CertificateCategoryId;
  programme_code: string;
  description?: string;
  design_json: CertificateDesignDocument;
  is_default?: boolean;
  created_at: string;
  updated_at?: string;
}

export interface VerificationLogEntry {
  id: string;
  certificate_number: string;
  recipient_name?: string;
  result: 'valid' | 'revoked' | 'expired' | 'locked' | 'not_found';
  verified_at: string;
  user_agent?: string;
}

export interface BulkRecipientRow {
  fullName: string;
  institution: string;
  province: string;
  programme: string;
  achievement: string;
  issueDate: string;
  email?: string;
}
