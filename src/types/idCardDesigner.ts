/**
 * YARA Dynamic Membership ID Card Management System
 * CR80 Standard Landscape Dimensions:
 * - Physical: 85.60 mm × 53.98 mm (ISO/IEC 7810 ID-1)
 * - 300 DPI Vector Space: 1011 × 638 px
 */

export const CR80_MM = {
  width: 85.6,
  height: 53.98,
  bleedMm: 2.0,
  safeMarginMm: 3.0
};

export const CR80_CANVAS = {
  width: 1011,
  height: 638
};

export type IdCardSide = 'front' | 'back';

export type IdCardStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'SUSPENDED';

export type IdCardLayerType =
  | 'logo'
  | 'photo'
  | 'text'
  | 'role_badge'
  | 'signature'
  | 'qr_code'
  | 'shape'
  | 'image';

export interface IdCardLayer {
  id: string;
  name: string;
  type: IdCardLayerType;
  visible: boolean;
  locked: boolean;

  // Coordinates inside CR80 1011 x 638 canvas
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  opacity: number;

  // Text & typography (supports placeholders: {{full_name}}, {{member_id}}, {{role}}, {{issue_date}}, {{expiry_date}}, {{website}}, {{email}}, {{org_name}})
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
  shapeVariant?: 'rect' | 'pill' | 'circle' | 'line';

  // Asset URL (logo, signature, custom image)
  imageUrl?: string;
  caption?: string;
}

export interface IdCardSideConfig {
  backgroundColor: string;
  primaryColor: string;     // Deep navy blue
  secondaryColor: string;   // Royal blue
  accentColor: string;      // Cyan / light blue
  borderColor: string;
  borderWidth: number;
  cornerRadius: number;
  backgroundImageUrl?: string;
  backgroundImageOpacity: number;
  showCircuitPattern: boolean;
  circuitColor: string;
  circuitOpacity: number;
  showCurvedAccents: boolean;
  layers: IdCardLayer[];
}

export interface IdCardDesignSnapshot {
  front: IdCardSideConfig;
  back: IdCardSideConfig;
  website: string;
  email: string;
  executiveDirectorSignatureUrl?: string;
  organizationName: string;
}

export interface IdCardTemplateVersion {
  version: number;
  saved_at: string;
  note?: string;
  front_design_configuration: IdCardSideConfig;
  back_design_configuration: IdCardSideConfig;
}

export interface IdCardTemplateRecord {
  id: string;
  template_name: string;
  role_key?: string | null;
  front_design_configuration: IdCardSideConfig;
  back_design_configuration: IdCardSideConfig;
  card_settings?: Record<string, any>;
  version: number;
  version_history: IdCardTemplateVersion[];
  is_default: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface IdCardRoleConfig {
  id: string;
  role_key: string;       // e.g. MEMBER, MENTOR, EXECUTIVE, TEACHER
  label: string;          // Display text on badge
  prefix: string;         // e.g. YARA-M, YARA-MT, YARA-EX, YARA-TC
  badge_bg_color: string;
  badge_text_color: string;
  sort_order: number;
  is_active: boolean;
}

export interface IdCardSystemSettings {
  defaultValidityMonths: number;   // Configurable — never hardcoded!
  organizationName: string;
  website: string;
  email: string;
  lostCardTitle: string;
  lostCardInstructions: string;
  executiveDirectorTitle: string;
  executiveDirectorSignatureUrl: string;
  logoUrl: string;
  showPhotoOnVerifyDefault: boolean;
  physicalCardFeeUsd: number;
  officeLocationNote: string;
  serialCounters: Record<string, number>; // Tracks highest issued serial per prefix so IDs are NEVER reused
}

export interface IssuedIdCardRecord {
  id: string;
  member_id: string | null;
  member_full_name: string;
  member_photo_url?: string | null;
  card_number: string;             // e.g. YARA-M00001
  membership_role: string;         // Assigned role key/label
  verification_token: string;      // Cryptographically unpredictable token
  template_id?: string | null;
  issue_date: string;              // YYYY-MM-DD
  expiry_date: string;             // YYYY-MM-DD
  card_status: IdCardStatus;
  show_photo_on_verify: boolean;
  design_snapshot: IdCardDesignSnapshot;
  reissue_count: number;
  revoked_reason?: string | null;
  issued_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface IdCardAuditLogRecord {
  id: string;
  administrator_id?: string | null;
  administrator_name: string;
  card_id?: string | null;
  member_id?: string | null;
  action: string;
  previous_values?: Record<string, any> | null;
  new_values?: Record<string, any> | null;
  created_at: string;
}

export interface IdCardRenderData {
  fullName: string;
  memberId: string;
  roleLabel: string;
  roleBadgeBg?: string;
  roleBadgeText?: string;
  photoUrl?: string | null;
  issueDate: string;
  expiryDate: string;
  verificationToken: string;
  website?: string;
  email?: string;
  organizationName?: string;
  signatureUrl?: string;
  logoUrl?: string;
}

export interface MemberIdVerificationResult {
  found: boolean;
  effectiveStatus: IdCardStatus | 'NOT_FOUND';
  card?: {
    card_number: string;
    member_full_name: string;
    membership_role: string;
    issue_date: string;
    expiry_date: string;
    card_status: IdCardStatus;
    photo_url?: string | null;
    organization_name: string;
    revoked_reason?: string | null;
  };
}
