export type RegionalScopeLevel = 'national' | 'provincial' | 'district' | 'school_patron';

export interface SchoolDigitalHub {
  id: string;
  hub_code: string;
  school_name: string;
  province: string;
  district: string;
  ward?: string;
  patron_name: string;
  patron_contact?: string;
  computer_tier: 10 | 15 | 20;
  computers_deployed: number;
  has_router: boolean;
  has_power_backup: boolean;
  has_local_cache_server: boolean;
  connectivity_status: 'online' | 'intermittent' | 'offline';
  is_underserved: boolean;
  adopted_by_sponsor?: string | null;
  is_sample_data?: boolean;
  created_at: string;
}

export interface HubDeviceAsset {
  id: string;
  hub_id: string;
  asset_tag: string;
  device_type: 'desktop' | 'laptop' | 'router' | 'solar_inverter' | 'local_server' | 'robotics_kit';
  model_name: string;
  status: 'operational' | 'maintenance' | 'faulty' | 'retired';
  last_maintenance_at?: string;
  maintenance_notes?: string;
}

export interface HubStudentEnrolment {
  id: string;
  hub_id: string;
  student_number: string;
  full_name: string;
  grade_or_form: string;
  gender: 'girl' | 'boy' | 'unspecified';
  pin_hash: string;
  qr_access_token: string;
  parent_consent_approved: boolean;
  is_sponsored_free: boolean;
  is_active: boolean;
  last_login_at?: string;
  created_at: string;
}

export interface HubLabSession {
  id: string;
  hub_id: string;
  title: string;
  session_date: string;
  start_time: string;
  end_time: string;
  supervised_by: string;
  topic: string;
  attendance_count: number;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
}

export interface RegionalTaskItem {
  id: string;
  title: string;
  task_type: 'task' | 'learning_challenge' | 'competition' | 'announcement';
  description: string;
  pathway: string;
  published_by_level: RegionalScopeLevel;
  published_by_name: string;
  target_province?: string;
  target_district?: string;
  target_hub_id?: string;
  deadline?: string;
  status: 'draft' | 'published' | 'distributed' | 'closed';
  is_sample_data?: boolean;
  created_at: string;
}

export interface RegionalTaskSubmission {
  id: string;
  task_id: string;
  hub_id?: string;
  student_number: string;
  student_name: string;
  project_title?: string;
  submission_text: string;
  quiz_score?: number;
  submitted_offline: boolean;
  synced: boolean;
  synced_at?: string;
  patron_feedback?: string;
  grade_status: 'submitted' | 'reviewed' | 'approved';
  created_at: string;
}

export interface InclusionLedgerEntry {
  id: string;
  reference_code: string;
  entry_type:
    | 'commercial_revenue_allocation'
    | 'corporate_sponsorship'
    | 'adopt_a_school'
    | 'hub_allocation'
    | 'equipment_purchase'
    | 'connectivity_grant'
    | 'patron_training';
  direction: 'credit' | 'debit';
  environment: 'sandbox' | 'production';
  is_simulated: boolean;
  amount_usd: number;
  eligible_revenue_usd?: number;
  allocation_percent?: number;
  payment_provider: string;
  source_or_sponsor_label: string;
  target_hub_id?: string | null;
  target_hub_name?: string | null;
  approval_status: 'pending' | 'approved' | 'disbursed' | 'rejected';
  approved_by_name?: string | null;
  receipt_number?: string;
  notes?: string;
  created_at: string;
}

export interface OrganisationRecord {
  id: string;
  name: string;
  org_type: 'school' | 'university' | 'ngo' | 'employer' | 'sponsor';
  province: string;
  website?: string;
  contact_email?: string;
  verified: boolean;
  adopted_hub_id?: string | null;
  is_sample_data?: boolean;
  created_at: string;
}

export interface YouthOpportunityRecord {
  id: string;
  organisation_id?: string;
  organisation_name: string;
  title: string;
  opportunity_type: 'internship' | 'scholarship' | 'apprenticeship' | 'hackathon' | 'grant' | 'job' | 'volunteer';
  required_skills: string[];
  province: string;
  deadline?: string;
  description: string;
  apply_url?: string;
  is_active: boolean;
  is_sample_data?: boolean;
  created_at: string;
}

export interface CaimexRequestPayload {
  feature: 'career_guidance' | 'skills_gap' | 'opportunity_match' | 'digital_tutor' | 'assignment_help' | 'cv_builder';
  prompt: string;
  skills: string[];
  interests?: string[];
  province?: string;
  educationLevel?: string;
  groundedCourses: Array<{ id: string; title: string; category?: string }>;
  groundedOpportunities: Array<{ id: string; title: string; organisation: string; type: string; skills: string[]; province: string }>;
}

export interface CaimexResponsePayload {
  reply: string;
  recommendedCourseIds: string[];
  recommendedOpportunityIds: string[];
  mode: 'caimex_live' | 'grounded_local_fallback';
  requiresPartnerCredentials: boolean;
  disclaimer?: string;
  latencyMs: number;
}
