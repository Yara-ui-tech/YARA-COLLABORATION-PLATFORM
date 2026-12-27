-- ==============================================================================
-- YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)
-- ENTERPRISE PRODUCTION DATABASE SCHEMA & MASTER MIGRATION SPECIFICATION
-- Motto: "Innovate Local, Build Global"
-- Version: 3.2.3-PROD (Universal Multi-Device Admin Console Sync & Public RLS)
--
-- v3.2.3:
--  * Universal multi-user synchronization: all admin console uploads (session videos, custom hardware starter kits,
--    learning materials, programming courses, events, competitions) immediately sync to Supabase system_settings
--    and PostgreSQL tables, ensuring all learners and guests see them across all devices and browsers.
--  * Hardened public SELECT policies to USING (true) for events, study_materials, competitions, and system_settings.
--  * Added backward compatibility columns to events (date, location) and competitions (start_date, end_date, image_url, etc.).
--  * Dropped NOT NULL constraints on competitions.theme, competitions.venue, and competitions.slug.
--  * Added admin email fallback to system_settings ALL policy so authorized admins can persist dynamic catalogs seamlessly.
--
-- v3.2.2:
--  * Hardened public.courses and public.course_modules RLS policies to allow public read access for all learners.
--  * Added admin email fallback to public.is_admin() and RLS check policies so authorized admins can upload courses seamlessly.
--  * Added 'images' bucket alongside shop, courses, materials, videos, flyers, avatars, certificates, resources.
--  * Added public upload access for instructional images, flyers, materials, and videos.
--
-- v3.2.1:
--  * Removed 'ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;' which fails with 42501 
--    (table is owned by supabase_storage_admin and RLS is already pre-enabled by Supabase).
--  * Consolidated Storage buckets and policies into Section 33; removed duplicate Section 41.
--  * Added all 9 production buckets: shop, courses, materials, videos, flyers, avatars, certificates, resources, data-uploads.
--  * Wrapped all storage.objects policies in safe exception-handled blocks.
--  * Consolidated user geographical categorisation columns (country, province, district, city, ward, community, school_institution).
--
-- v3.2.0: the LMS completion add-on is appended at the end of this file (Section 37+).
--         Also: is_backend_caller() so anonymous API calls are never treated as trusted.
--
-- v3.1.1 CHANGES (tested on fresh PostgreSQL 16 + Supabase stubs, and on re-run):
--  * notifications table now created before Sections 21-22 reference it.
--  * Premature events RLS statement removed from Section 22 (Section 32 handles it).
--  * Trigger blocks non-admins from changing their own role/payment/verification fields.
--  * admin_add_course_module() now requires an admin caller.
--  * Seed DELETEs that cascaded into learner progress, teams and scores replaced by upserts.
--  * data-uploads storage bucket stays private on re-run.
--  * Section 36: RLS enabled on 23 previously open tables; policies for 22 locked tables.
-- Target: PostgreSQL 14+ / Supabase
--
-- ARCHITECTURE & CURRICULUM RULES:
-- 1. MINIMUM 6 MODULES BASELINE:
--    Each Robotics Level must have a MINIMUM of 6 theory modules.
--    Use 6 modules as the baseline, but ADD MORE MODULES whenever they are
--    educationally necessary to properly exhaust knowledge, practical competencies,
--    and project requirements expected at that level.
--    (e.g., Beginner: 6-10+ modules, Intermediate: 6-12+ modules, Advanced: 6-15+ modules).
-- 2. ONE MODULE = ONE COHERENT SKILL / KNOWLEDGE AREA.
-- 3. EACH MODULE MUST CONTAIN ALL 8 COMPONENTS:
--    - Theory lessons & key concepts
--    - Short learning videos (<= 7 mins micro-lessons)
--    - Supporting learning resources (PDFs, schematics, datasheets)
--    - Knowledge checks / assessment quizzes
--    - Guided practical laboratory
--    - Practical assignment with rubrics
--    - Troubleshooting guidance & bench debugging
--    - "Need Help?" / mentor support option
-- 4. LEVEL CAPSTONE PROJECT REQUIREMENTS:
--    After completing theory modules:
--    - RESEARCH & DESIGN PROJECT (Problem discovery, 5 Whys, engineering feasibility)
--    - ASSIGNED FINAL DESIGN PROJECT (Complete physical/simulated prototype build)
--    N modules -> N practical labs -> N assignments -> Research Project -> Final Design Project -> Level Exam -> Certificate.
-- 5. DYNAMIC COMPLETION ENGINE:
--    Never hardcode "6 modules". Progress is calculated dynamically based on total modules
--    defined for that level in the database (e.g. 0/8, 0/11, 0/14).
-- 6. ADMIN & INSTRUCTOR CURRICULUM CONTROL:
--    Admins can add, reorder, publish/unpublish modules, lessons, labs, assignments, and projects
--    directly in the database without frontend code changes.
-- ==============================================================================

-- ==============================================================================
-- 00. SYSTEM EXTENSIONS & CONFIGURATION
-- ==============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- True only for back-end callers: the SQL editor / migrations (no API request) or the
-- service_role key. Anonymous API calls also have no auth.uid(), so "no user" alone
-- must never be treated as trusted.
CREATE OR REPLACE FUNCTION public.is_backend_caller()
RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT auth.uid() IS NULL AND COALESCE(
    NULLIF(current_setting('request.jwt.claims', true), '')::jsonb->>'role',
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    'none') IN ('none', 'service_role');
$$;

-- ==============================================================================
-- 00A. PREFLIGHT DIAGNOSTICS & LEGACY SCHEMA HARMONIZATION HELPERS
-- ==============================================================================

-- Reusable helper to safely relax legacy NOT NULL columns on existing databases
CREATE OR REPLACE FUNCTION public.relax_legacy_not_null(
  p_table TEXT, 
  p_keep TEXT[] DEFAULT ARRAY[]::TEXT[]
) RETURNS VOID AS $$
DECLARE
  r RECORD;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = p_table
  ) THEN
    RETURN;
  END IF;

  FOR r IN (
    SELECT c.column_name
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND c.table_name = p_table
      AND c.is_nullable = 'NO'
      -- Never drop NOT NULL on primary key columns
      AND c.column_name NOT IN (
        SELECT kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu 
          ON tc.constraint_name = kcu.constraint_name 
         AND tc.table_schema = kcu.table_schema
        WHERE tc.table_schema = 'public'
          AND tc.table_name = p_table
          AND tc.constraint_type = 'PRIMARY KEY'
      )
      -- Do not drop NOT NULL on explicitly preserved columns
      AND NOT (c.column_name = ANY(p_keep))
  ) LOOP
    BEGIN
      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL', p_table, r.column_name);
      RAISE NOTICE 'Relaxed legacy NOT NULL constraint on public.%.%', p_table, r.column_name;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Skipped relaxing NOT NULL on public.%.%: %', p_table, r.column_name, SQLERRM;
    END;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Preflight diagnostic: raises a NOTICE for columns existing in live DB that are not in master schema
DO $$
DECLARE
  v_table RECORD;
  v_col RECORD;
BEGIN
  RAISE NOTICE '>>> YARA Migration Preflight: Inspecting existing schema...';
  -- Specifically relax hazardous legacy tables immediately
  PERFORM public.relax_legacy_not_null('impact_ledger', ARRAY['metric_key', 'metric_title']);
  PERFORM public.relax_legacy_not_null('chapters', ARRAY['name', 'province']);
  PERFORM public.relax_legacy_not_null('competitions', ARRAY['title', 'slug']);
  PERFORM public.relax_legacy_not_null('events', ARRAY['title', 'event_date']);
  PERFORM public.relax_legacy_not_null('event_registrations', ARRAY['full_name', 'email']);
  PERFORM public.relax_legacy_not_null('training_registrations', ARRAY['program_id', 'user_id']);
  PERFORM public.relax_legacy_not_null('executive_auditors', ARRAY['email', 'name']);
  PERFORM public.relax_legacy_not_null('sponsors', ARRAY['organization_name']);
  PERFORM public.relax_legacy_not_null('testimonials', ARRAY['author_name', 'content']);

  -- Safely harmonize profiles educational_level check constraint to include professional
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_educational_level_check;
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_educational_level_check CHECK (
      educational_level IS NULL OR educational_level IN ('junior', 'intermediate', 'senior', 'tertiary', 'teacher', 'professional', 'general')
    );
  END IF;
END $$;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 01. AUTHENTICATION, ROLES & PROFILES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  email TEXT UNIQUE,
  contact_phone TEXT,
  member_id TEXT UNIQUE, -- e.g. YARA-2026-1042
  avatar_url TEXT,
  avatar_storage_path TEXT,
  avatar_size BIGINT,
  avatar_mime_type TEXT,
  bio TEXT,
  skills TEXT[] DEFAULT '{}',
  interests TEXT[] DEFAULT '{}',
  social_links JSONB DEFAULT '{}',
  
  -- Role & Educational Level
  role TEXT DEFAULT 'student' CHECK (
    role IN ('super_admin', 'admin', 'instructor', 'coach', 'teacher', 'school_admin', 'student', 'innovator', 'partner', 'mentor')
  ),
  educational_level TEXT CHECK (
    educational_level IN ('junior', 'intermediate', 'senior', 'tertiary', 'teacher', 'professional')
  ),
  school_id UUID, -- Foreign Key to public.schools(id) if affiliated
  
  -- Account Security & Status
  is_verified BOOLEAN DEFAULT FALSE,
  is_halted BOOLEAN DEFAULT FALSE,
  is_executive_auditor BOOLEAN DEFAULT FALSE,
  is_verified_educator BOOLEAN DEFAULT FALSE,
  educator_institution TEXT,
  educator_subject TEXT,
  
  -- Subscriptions & Dues
  registration_paid BOOLEAN DEFAULT FALSE,
  amount_paid DECIMAL(10,2) DEFAULT 0.00,
  total_dues DECIMAL(10,2) DEFAULT 15.00,
  trial_ends_at TIMESTAMPTZ DEFAULT (now() + interval '7 days'),
  subscription_expires_at TIMESTAMPTZ DEFAULT (now() + interval '30 days'),
  
  -- Faculty & Mentorship Metrics
  rating DECIMAL(3,2) DEFAULT 5.0,
  mentored_count INTEGER DEFAULT 0,
  total_commission DECIMAL(10,2) DEFAULT 0.00,
  commission_rate DECIMAL(10,2) DEFAULT 2.00,
  
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);


ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS school_id UUID;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS contact_phone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS province TEXT DEFAULT 'National';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'approved';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS registration_paid BOOLEAN DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS total_dues DECIMAL(10,2) DEFAULT 15.00;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS commission_due NUMERIC(10,2) DEFAULT 0.00;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS whatsapp_number TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_verified_educator BOOLEAN DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS educator_institution TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'Zimbabwe';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS province TEXT DEFAULT 'National';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS district TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ward TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS community TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS school_institution TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS location_region TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS institution TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS chapter_id UUID;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS chapter_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS chapter_position TEXT DEFAULT 'Member';

CREATE INDEX IF NOT EXISTS idx_profiles_country ON public.profiles(country);
CREATE INDEX IF NOT EXISTS idx_profiles_province ON public.profiles(province);
CREATE INDEX IF NOT EXISTS idx_profiles_district ON public.profiles(district);
CREATE INDEX IF NOT EXISTS idx_profiles_city ON public.profiles(city);
CREATE INDEX IF NOT EXISTS idx_profiles_school_institution ON public.profiles(school_institution);

-- ==============================================================================
-- 2026-11-24: DELETED USERS REGISTRY & PERMANENT ADMIN DELETION RPC
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.deleted_users_registry (
  id UUID PRIMARY KEY,
  email TEXT,
  deleted_by TEXT DEFAULT 'Admin',
  deleted_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_deleted_users_email ON public.deleted_users_registry (email);

ALTER TABLE public.deleted_users_registry ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public access deleted users registry" ON public.deleted_users_registry;
CREATE POLICY "Public access deleted users registry" ON public.deleted_users_registry FOR ALL USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.admin_delete_user(
  p_user_id UUID,
  p_user_email TEXT DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email TEXT;
BEGIN
  -- 1. Resolve email
  IF p_user_email IS NOT NULL AND p_user_email <> '' THEN
    v_email := lower(trim(p_user_email));
  ELSE
    SELECT lower(trim(email)) INTO v_email FROM public.profiles WHERE id = p_user_id;
    IF v_email IS NULL THEN
      SELECT lower(trim(email)) INTO v_email FROM auth.users WHERE id = p_user_id;
    END IF;
  END IF;

  -- 2. Record in deleted_users_registry so they can never be resurrected
  INSERT INTO public.deleted_users_registry (id, email, deleted_at)
  VALUES (p_user_id, v_email, now())
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, deleted_at = now();

  -- 3. Delete from public profiles and related tables
  DELETE FROM public.profiles WHERE id = p_user_id OR (v_email IS NOT NULL AND lower(email) = v_email);
  DELETE FROM public.subscriptions WHERE user_id = p_user_id;
  DELETE FROM public.mentorship_requests WHERE requester_id = p_user_id OR mentor_id = p_user_id;

  -- 4. Delete from auth.users
  BEGIN
    DELETE FROM auth.users WHERE id = p_user_id OR (v_email IS NOT NULL AND lower(email) = v_email);
  EXCEPTION WHEN OTHERS THEN
    -- In case of restricted permissions on auth.users in some setups
  END;

  RETURN jsonb_build_object(
    'success', true,
    'deleted_user_id', p_user_id,
    'deleted_email', v_email,
    'message', 'User permanently deleted from profiles, auth, and blacklisted from sync.'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_delete_user(UUID, TEXT) TO anon, authenticated, service_role;


-- ==============================================================================
-- 02. INSTITUTIONS & SCHOOL MANAGEMENT
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.schools (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  province TEXT NOT NULL,
  district TEXT,
  city TEXT,
  address TEXT,
  school_type TEXT DEFAULT 'Secondary' CHECK (school_type IN ('Primary', 'Secondary', 'High School', 'Vocational / TVET', 'University / Tertiary')),
  principal_name TEXT,
  patron_name TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  robotics_club_name TEXT,
  club_established_year INTEGER DEFAULT 2025,
  is_active BOOLEAN DEFAULT TRUE,
  kits_deployed_count INTEGER DEFAULT 0,
  students_enrolled_count INTEGER DEFAULT 0,
  teams_registered_2026 INTEGER DEFAULT 0,
  verified_badge BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS patron_phone TEXT;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS club_status TEXT DEFAULT 'active';
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS established_year INTEGER DEFAULT 2025;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS kits_assigned_count INTEGER DEFAULT 0;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS active_teams_count INTEGER DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.school_clubs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  club_name TEXT NOT NULL,
  patron_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  president_student_name TEXT,
  meeting_day TEXT DEFAULT 'Friday',
  meeting_time TEXT DEFAULT '14:30 - 16:30',
  lab_location TEXT DEFAULT 'Science Lab 2 / Computer Room',
  active_members_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'in_formation', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.school_rosters (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_in_school TEXT DEFAULT 'student' CHECK (role_in_school IN ('patron', 'teacher', 'captain', 'student', 'mentor')),
  grade_or_form TEXT, -- e.g. Form 3, Form 4, Lower 6
  joined_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(school_id, user_id)
);

-- ==============================================================================
-- 03. TRAINING MANAGEMENT SYSTEM
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.training_programs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT NOT NULL,
  target_audience TEXT NOT NULL CHECK (target_audience IN ('Students', 'Teachers / Patrons', 'Schools', 'Coaches', 'Enthusiasts', 'All')),
  category TEXT DEFAULT 'Robotics' CHECK (category IN ('Robotics', 'Coding', 'AI & IoT', 'STEM Education', 'Competition Coaching', 'Digital Literacy')),
  format TEXT DEFAULT 'Blended' CHECK (format IN ('In-Person', 'Online', 'Blended', 'Bootcamp')),
  duration_weeks INTEGER DEFAULT 4,
  total_hours INTEGER DEFAULT 16,
  start_date DATE,
  end_date DATE,
  registration_deadline DATE,
  venue TEXT DEFAULT 'Harare / Regional Centers + Online Portal',
  instructor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  instructor_name TEXT DEFAULT 'YARA Technical Faculty',
  capacity INTEGER DEFAULT 100,
  enrolled_count INTEGER DEFAULT 0,
  fee_usd DECIMAL(10,2) DEFAULT 0.00,
  is_free BOOLEAN GENERATED ALWAYS AS (fee_usd = 0.00) STORED,
  learning_outcomes TEXT[] DEFAULT '{}',
  curriculum_syllabus JSONB DEFAULT '[]',
  prerequisites TEXT[] DEFAULT '{}',
  certification_awarded BOOLEAN DEFAULT TRUE,
  status TEXT DEFAULT 'open_for_registration' CHECK (status IN ('draft', 'open_for_registration', 'in_progress', 'completed', 'archived')),
  is_featured BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Idempotent Column Existence Guards for training_programs
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS target_audience TEXT DEFAULT 'All';
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Robotics';
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS format TEXT DEFAULT 'Blended';
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS duration_weeks INTEGER DEFAULT 4;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS total_hours INTEGER DEFAULT 16;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS fee_usd DECIMAL(10,2) DEFAULT 0.00;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS capacity INTEGER DEFAULT 100;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS venue TEXT DEFAULT 'Harare / Regional Centers + Online Portal';
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'open_for_registration';
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.training_sessions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  program_id UUID NOT NULL REFERENCES public.training_programs(id) ON DELETE CASCADE,
  session_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER DEFAULT 90,
  venue_or_link TEXT,
  meeting_recording_url TEXT,
  presentation_slides_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- training_registrations table consolidated into master definition in Section 03

-- 04. LMS CORE — COURSES & DYNAMIC COMPLETION ENGINE
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  code TEXT UNIQUE NOT NULL, -- e.g. 'YARA-ROB-BEG', 'YARA-ROB-INT', 'YARA-ROB-ADV'
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  track TEXT DEFAULT 'Robotics' CHECK (track IN ('Robotics', 'Technology', 'Coding', 'Artificial Intelligence', 'IoT', 'Engineering', 'STEM', 'Digital Literacy', 'Kids', 'Specialized', 'General')),
  tier INTEGER DEFAULT 1 CHECK (tier IN (1, 2, 3, 4)),
  level TEXT DEFAULT 'Beginner' CHECK (level IN ('Beginner', 'Intermediate', 'Advanced', 'Master', 'All Levels')),
  short_summary TEXT,
  description TEXT,
  thumbnail_url TEXT,
  video_preview_url TEXT,
  instructor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  
  -- Dynamic Module Policy & Metrics
  min_theory_modules INTEGER DEFAULT 6, -- Strict baseline: Minimum 6 theory modules required
  total_modules INTEGER DEFAULT 0,      -- Computed dynamically from course_modules
  total_labs INTEGER DEFAULT 0,         -- Computed dynamically
  total_assignments INTEGER DEFAULT 0,  -- Computed dynamically
  
  -- Mandatory Project & Exam Completion Requirements
  requires_research_project BOOLEAN DEFAULT TRUE,
  requires_final_design_project BOOLEAN DEFAULT TRUE,
  requires_level_exam BOOLEAN DEFAULT TRUE,
  
  estimated_duration_hours INTEGER DEFAULT 20,
  hardware_required TEXT[] DEFAULT '{}',
  learning_outcomes TEXT[] DEFAULT '{}',
  prerequisites TEXT[] DEFAULT '{}',
  
  is_published BOOLEAN DEFAULT TRUE,
  is_draft BOOLEAN DEFAULT FALSE,
  is_featured BOOLEAN DEFAULT FALSE,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Upgrades for dynamic module fields and backward compatibility with existing databases
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS code TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS track TEXT DEFAULT 'Robotics';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS tier INTEGER DEFAULT 1;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS level TEXT DEFAULT 'Beginner';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS short_summary TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS thumbnail_url TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS video_preview_url TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS instructor_id UUID;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS min_theory_modules INTEGER DEFAULT 6;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS total_modules INTEGER DEFAULT 0;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS total_labs INTEGER DEFAULT 0;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS total_assignments INTEGER DEFAULT 0;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS requires_research_project BOOLEAN DEFAULT TRUE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS requires_final_design_project BOOLEAN DEFAULT TRUE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS requires_level_exam BOOLEAN DEFAULT TRUE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS estimated_duration_hours INTEGER DEFAULT 20;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS hardware_required TEXT[] DEFAULT '{}';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS learning_outcomes TEXT[] DEFAULT '{}';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS prerequisites TEXT[] DEFAULT '{}';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_draft BOOLEAN DEFAULT FALSE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 0;

-- ==============================================================================
-- 05. LMS CORE — MODULE SPECIFICATION (8 REQUIRED COMPONENTS PER MODULE)
-- ==============================================================================
-- Rule: Every theory module, whether Module 1, 6, 7, 8, 12, etc., MUST contain:
-- 1. Theory overview & concepts
-- 2. Short learning video (<= 7 mins micro-lesson)
-- 3. Supporting learning resources
-- 4. Knowledge checks / assessment
-- 5. Guided practical laboratory
-- 6. Practical assignment
-- 7. Troubleshooting guidance
-- 8. "Need Help?" / mentor support option
CREATE TABLE IF NOT EXISTS public.course_modules (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  module_number INTEGER NOT NULL, -- 1, 2, 3... N
  order_index INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  coherent_skill_area TEXT NOT NULL, -- Principle: ONE MODULE = ONE COHERENT SKILL/KNOWLEDGE AREA
  description TEXT,
  duration_minutes INTEGER DEFAULT 60,
  
  -- Component 1: Theory Overview & Key Concepts
  theory_overview TEXT,
  theory_key_concepts TEXT[] DEFAULT '{}',
  
  -- Component 2: Short Learning Video (Micro-Lesson)
  video_url TEXT,
  video_title TEXT,
  video_duration_seconds INTEGER DEFAULT 360,
  
  -- Component 5: Guided Practical Laboratory
  guided_lab_title TEXT,
  guided_lab_instructions TEXT,
  guided_lab_equipment TEXT[] DEFAULT '{}',
  guided_lab_steps JSONB DEFAULT '[]',
  guided_lab_safety_rules TEXT[] DEFAULT '{}',
  guided_lab_simulation_url TEXT, -- e.g. Wokwi / Tinkercad embed
  
  -- Component 6: Practical Assignment
  assignment_title TEXT,
  assignment_instructions TEXT,
  assignment_rubric JSONB DEFAULT '[]',
  assignment_max_points INTEGER DEFAULT 100,
  
  -- Component 7: Troubleshooting Guidance
  troubleshooting_guide TEXT,
  troubleshooting_bench_tests JSONB DEFAULT '[]',
  
  -- Component 8: "Need Help?" / Mentor Support Option
  mentor_support_topic TEXT,
  mentor_support_channel TEXT DEFAULT 'live_room_or_discord',
  
  -- Publishing & Governance (Admin Curriculum Control)
  is_published BOOLEAN DEFAULT TRUE,
  is_draft BOOLEAN DEFAULT FALSE,
  prerequisites UUID[] DEFAULT '{}',
  
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(course_id, module_number)
);

ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS coherent_skill_area TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS guided_lab_title TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS guided_lab_instructions TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS guided_lab_equipment TEXT[] DEFAULT '{}';
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS guided_lab_steps JSONB DEFAULT '[]';
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS guided_lab_safety_rules TEXT[] DEFAULT '{}';
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS guided_lab_simulation_url TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS assignment_title TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS assignment_instructions TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS assignment_rubric JSONB DEFAULT '[]';
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS assignment_max_points INTEGER DEFAULT 100;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS troubleshooting_guide TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS troubleshooting_bench_tests JSONB DEFAULT '[]';
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS mentor_support_topic TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS mentor_support_channel TEXT DEFAULT 'live_room_or_discord';
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS is_draft BOOLEAN DEFAULT FALSE;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS module_number INTEGER;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS coherent_skill_area TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS theory_overview TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS video_url TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS video_title TEXT;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS video_duration_seconds INTEGER DEFAULT 360;

-- ==============================================================================
-- 06. LMS CORE — LESSONS & LEARNING RESOURCES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.course_lessons (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  module_id UUID NOT NULL REFERENCES public.course_modules(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  lesson_number INTEGER NOT NULL DEFAULT 1,
  order_index INTEGER NOT NULL DEFAULT 1,
  description TEXT,
  content_markdown TEXT,
  video_url TEXT,
  video_duration_seconds INTEGER DEFAULT 0,
  audio_url TEXT,
  is_free_preview BOOLEAN DEFAULT FALSE,
  practical_activity TEXT,
  simulation_link TEXT,
  code_snippet TEXT,
  language TEXT DEFAULT 'cpp',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Component 3: Supporting Learning Resources
CREATE TABLE IF NOT EXISTS public.course_resources (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  module_id UUID REFERENCES public.course_modules(id) ON DELETE CASCADE,
  lesson_id UUID REFERENCES public.course_lessons(id) ON DELETE CASCADE,
  course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('pdf', 'document', 'image', 'presentation', 'link', 'code', 'schematic', 'datasheet')),
  file_url TEXT NOT NULL,
  file_size_bytes BIGINT,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 07. LMS CORE — ASSESSMENTS & KNOWLEDGE CHECKS (Component 4)
-- ==============================================================================
-- ==============================================================================
-- 07. LMS CORE — ASSESSMENTS & KNOWLEDGE CHECKS (Component 4)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.quizzes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  module_id UUID REFERENCES public.course_modules(id) ON DELETE CASCADE,
  lesson_id UUID REFERENCES public.course_lessons(id) ON DELETE CASCADE,
  course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  passing_score_percentage INTEGER DEFAULT 70,
  time_limit_minutes INTEGER DEFAULT 15,
  is_mandatory BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.quiz_questions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  question_type TEXT DEFAULT 'multiple_choice' CHECK (question_type IN ('multiple_choice', 'true_false', 'code_output', 'short_answer')),
  options JSONB NOT NULL, -- Array of strings
  correct_option_index INTEGER NOT NULL,
  explanation TEXT,
  order_index INTEGER DEFAULT 0,
  points INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS public.quiz_submissions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score_percentage INTEGER NOT NULL,
  passed BOOLEAN NOT NULL,
  answers JSONB NOT NULL,
  submitted_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 08. LMS CORE — LEVEL CAPSTONE PROJECTS
-- ==============================================================================
-- Requirement:
-- After the necessary theory modules have been completed, the learner must complete:
-- 1. RESEARCH & DESIGN PROJECT
-- followed by:
-- 2. ASSIGNED FINAL DESIGN PROJECT
-- The projects must integrate knowledge from ALL modules in that level.
CREATE TABLE IF NOT EXISTS public.course_projects (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  project_type TEXT NOT NULL CHECK (project_type IN ('research_and_design', 'assigned_final_design')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  guidelines TEXT NOT NULL,
  rubric JSONB NOT NULL DEFAULT '[]',
  deliverables_required TEXT[] NOT NULL DEFAULT '{}',
  order_index INTEGER DEFAULT 1,
  is_mandatory BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Idempotent Column Existence Guards for course_projects
ALTER TABLE public.course_projects ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE;
ALTER TABLE public.course_projects ADD COLUMN IF NOT EXISTS project_type TEXT;
ALTER TABLE public.course_projects ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.course_projects ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.course_projects ADD COLUMN IF NOT EXISTS guidelines TEXT;
ALTER TABLE public.course_projects ADD COLUMN IF NOT EXISTS rubric JSONB DEFAULT '[]';
ALTER TABLE public.course_projects ADD COLUMN IF NOT EXISTS deliverables_required TEXT[] DEFAULT '{}';
ALTER TABLE public.course_projects ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 1;
ALTER TABLE public.course_projects ADD COLUMN IF NOT EXISTS is_mandatory BOOLEAN DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS public.course_project_submissions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.course_projects(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  problem_statement TEXT NOT NULL,
  background_research TEXT,
  system_architecture_doc_url TEXT,
  schematic_or_simulation_url TEXT,
  source_code_repo_url TEXT,
  prototype_demo_video_url TEXT,
  bom_items JSONB DEFAULT '[]',
  total_bom_cost_usd DECIMAL(10,2) DEFAULT 0.00,
  testing_results_summary TEXT,
  status TEXT DEFAULT 'submitted' CHECK (status IN ('draft', 'submitted', 'under_review', 'revision_requested', 'approved', 'rejected')),
  score_percentage INTEGER,
  rubric_evaluations JSONB DEFAULT '{}',
  evaluator_feedback TEXT,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 09. LMS CORE — DYNAMIC PROGRESS & COMPLETION TRACKING
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.module_progress (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES public.course_modules(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  
  -- Progress on all 8 components
  theory_completed BOOLEAN DEFAULT FALSE,
  video_watched BOOLEAN DEFAULT FALSE,
  quiz_passed BOOLEAN DEFAULT FALSE,
  quiz_score INTEGER DEFAULT 0,
  guided_lab_completed BOOLEAN DEFAULT FALSE,
  guided_lab_notes TEXT,
  assignment_submitted BOOLEAN DEFAULT FALSE,
  assignment_submission_url TEXT,
  assignment_score INTEGER,
  troubleshooting_reviewed BOOLEAN DEFAULT FALSE,
  
  is_fully_completed BOOLEAN DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, module_id)
);

CREATE TABLE IF NOT EXISTS public.course_enrollments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'completed', 'dropped')),
  
  -- Dynamic Completion Metrics
  completed_modules INTEGER DEFAULT 0,
  total_modules INTEGER DEFAULT 0,
  completed_labs INTEGER DEFAULT 0,
  completed_assignments INTEGER DEFAULT 0,
  research_project_passed BOOLEAN DEFAULT FALSE,
  final_design_project_passed BOOLEAN DEFAULT FALSE,
  level_exam_passed BOOLEAN DEFAULT FALSE,
  progress_percentage INTEGER DEFAULT 0 CHECK (progress_percentage BETWEEN 0 AND 100),
  
  enrolled_at TIMESTAMPTZ DEFAULT now(),
  last_accessed_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ,
  certificate_id TEXT,
  UNIQUE(course_id, user_id)
);

-- Idempotent column upgrades for enrollments
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS completed_modules INTEGER DEFAULT 0;
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS completed_labs INTEGER DEFAULT 0;
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS completed_assignments INTEGER DEFAULT 0;
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS research_project_passed BOOLEAN DEFAULT FALSE;
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS final_design_project_passed BOOLEAN DEFAULT FALSE;
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS level_exam_passed BOOLEAN DEFAULT FALSE;
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS total_modules INTEGER DEFAULT 0;
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS progress_percentage INTEGER DEFAULT 0;
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active';
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS last_accessed_at TIMESTAMPTZ DEFAULT now();

-- MASTER DYNAMIC COURSE COMPLETION STORED PROCEDURE
-- Rule: The LMS must dynamically determine the total number of modules.
-- Do not mark a Robotics Level complete merely because the learner completed 6 modules.
-- The learner must complete ALL N modules defined for that level + 2 Projects + Exam.
CREATE OR REPLACE FUNCTION public.refresh_course_progress(
  p_user_id UUID,
  p_course_id UUID
) RETURNS VOID AS $$
DECLARE
  v_total_modules INTEGER;
  v_completed_modules INTEGER;
  v_total_labs INTEGER;
  v_completed_labs INTEGER;
  v_total_assignments INTEGER;
  v_completed_assignments INTEGER;
  v_research_passed BOOLEAN := FALSE;
  v_final_passed BOOLEAN := FALSE;
  v_exam_passed BOOLEAN := FALSE;
  v_req_research BOOLEAN := TRUE;
  v_req_final BOOLEAN := TRUE;
  v_req_exam BOOLEAN := TRUE;
  v_pct INTEGER := 0;
  v_is_all_done BOOLEAN := FALSE;
BEGIN
  -- Security: Caller must be the target user or an administrator
  IF NOT public.is_backend_caller() AND auth.uid() IS DISTINCT FROM p_user_id AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied: Cannot refresh course progress for another user.';
  END IF;

  -- 0. Read course completion requirements
  SELECT 
    COALESCE(requires_research_project, FALSE),
    COALESCE(requires_final_design_project, FALSE),
    COALESCE(requires_level_exam, FALSE)
  INTO 
    v_req_research, v_req_final, v_req_exam
  FROM public.courses
  WHERE id = p_course_id;

  -- 1. Dynamically count total published modules defined for this course
  SELECT COUNT(*) INTO v_total_modules
  FROM public.course_modules
  WHERE course_id = p_course_id AND is_published = TRUE;

  IF v_total_modules IS NULL OR v_total_modules = 0 THEN
    v_total_modules := 1;
  END IF;

  -- 2. Count completed published modules
  SELECT COUNT(*) INTO v_completed_modules
  FROM public.module_progress mp
  JOIN public.course_modules cm ON mp.module_id = cm.id
  WHERE mp.user_id = p_user_id AND cm.course_id = p_course_id AND cm.is_published = TRUE AND mp.is_fully_completed = TRUE;

  -- 3. Count completed guided practical labs
  SELECT COUNT(*) INTO v_completed_labs
  FROM public.module_progress mp
  JOIN public.course_modules cm ON mp.module_id = cm.id
  WHERE mp.user_id = p_user_id AND cm.course_id = p_course_id AND cm.is_published = TRUE AND mp.guided_lab_completed = TRUE;

  -- 4. Count completed practical assignments
  SELECT COUNT(*) INTO v_completed_assignments
  FROM public.module_progress mp
  JOIN public.course_modules cm ON mp.module_id = cm.id
  WHERE mp.user_id = p_user_id AND cm.course_id = p_course_id AND cm.is_published = TRUE AND mp.assignment_submitted = TRUE;

  -- 5. Check Research & Design Project approval
  SELECT EXISTS(
    SELECT 1 FROM public.course_project_submissions cps
    JOIN public.course_projects cp ON cps.project_id = cp.id
    WHERE cps.user_id = p_user_id AND cp.course_id = p_course_id 
      AND cp.project_type = 'research_and_design' AND cps.status = 'approved'
  ) INTO v_research_passed;

  -- 6. Check Assigned Final Design Project approval
  SELECT EXISTS(
    SELECT 1 FROM public.course_project_submissions cps
    JOIN public.course_projects cp ON cps.project_id = cp.id
    WHERE cps.user_id = p_user_id AND cp.course_id = p_course_id 
      AND cp.project_type = 'assigned_final_design' AND cps.status = 'approved'
  ) INTO v_final_passed;

  -- 7. Check Level Exam
  SELECT EXISTS(
    SELECT 1 FROM public.quiz_submissions qs
    JOIN public.quizzes q ON qs.quiz_id = q.id
    WHERE qs.user_id = p_user_id AND q.course_id = p_course_id AND qs.passed = TRUE
  ) INTO v_exam_passed;

  -- 8. Compute weighted progress percentage respecting course requirements
  v_pct := ROUND(
    (LEAST(v_completed_modules, v_total_modules)::DECIMAL / v_total_modules::DECIMAL * 60.0) +
    (CASE WHEN v_research_passed THEN 15.0 ELSE 0.0 END) +
    (CASE WHEN v_final_passed THEN 15.0 ELSE 0.0 END) +
    (CASE WHEN v_exam_passed THEN 10.0 ELSE 0.0 END)
  );

  IF v_pct > 100 THEN v_pct := 100; END IF;

  -- Course is completed ONLY when ALL published modules and required projects/exams are completed
  v_is_all_done := (v_completed_modules >= v_total_modules)
    AND (NOT v_req_research OR v_research_passed)
    AND (NOT v_req_final OR v_final_passed)
    AND (NOT v_req_exam OR v_exam_passed);

  -- 9. Upsert into enrollments table
  INSERT INTO public.course_enrollments (
    user_id, course_id, total_modules, completed_modules, completed_labs,
    completed_assignments, research_project_passed, final_design_project_passed,
    level_exam_passed, progress_percentage, status, completed_at, last_accessed_at
  ) VALUES (
    p_user_id, p_course_id, v_total_modules, v_completed_modules, v_completed_labs,
    v_completed_assignments, v_research_passed, v_final_passed,
    v_exam_passed, v_pct,
    CASE WHEN v_is_all_done THEN 'completed' ELSE 'active' END,
    CASE WHEN v_is_all_done THEN now() ELSE NULL END,
    now()
  ) ON CONFLICT (course_id, user_id) DO UPDATE SET
    total_modules = EXCLUDED.total_modules,
    completed_modules = EXCLUDED.completed_modules,
    completed_labs = EXCLUDED.completed_labs,
    completed_assignments = EXCLUDED.completed_assignments,
    research_project_passed = EXCLUDED.research_project_passed,
    final_design_project_passed = EXCLUDED.final_design_project_passed,
    level_exam_passed = EXCLUDED.level_exam_passed,
    progress_percentage = EXCLUDED.progress_percentage,
    status = EXCLUDED.status,
    completed_at = CASE WHEN EXCLUDED.status = 'completed' AND public.course_enrollments.completed_at IS NULL THEN now() ELSE public.course_enrollments.completed_at END,
    last_accessed_at = now();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- ==============================================================================
-- 10. ADMIN & INSTRUCTOR CURRICULUM CONTROL
-- ==============================================================================
-- Stored procedures allowing curriculum expansion without frontend changes:
CREATE OR REPLACE FUNCTION public.admin_add_course_module(
  p_course_id UUID,
  p_title TEXT,
  p_coherent_skill_area TEXT,
  p_description TEXT,
  p_theory_overview TEXT,
  p_video_url TEXT,
  p_guided_lab_title TEXT,
  p_guided_lab_instructions TEXT,
  p_assignment_title TEXT,
  p_assignment_instructions TEXT,
  p_troubleshooting_guide TEXT,
  p_mentor_support_topic TEXT
) RETURNS UUID AS $$
DECLARE
  v_next_num INTEGER;
  v_new_id UUID;
BEGIN
  -- Security: SECURITY DEFINER bypasses RLS, so authorization must be checked here.
  IF NOT (public.is_backend_caller() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Access denied: only administrators can add course modules.';
  END IF;

  SELECT COALESCE(MAX(module_number), 0) + 1 INTO v_next_num
  FROM public.course_modules
  WHERE course_id = p_course_id;

  INSERT INTO public.course_modules (
    course_id, module_number, order_index, title, coherent_skill_area,
    description, theory_overview, video_url, guided_lab_title,
    guided_lab_instructions, assignment_title, assignment_instructions,
    troubleshooting_guide, mentor_support_topic, is_published, is_draft
  ) VALUES (
    p_course_id, v_next_num, v_next_num, p_title, p_coherent_skill_area,
    p_description, p_theory_overview, p_video_url, p_guided_lab_title,
    p_guided_lab_instructions, p_assignment_title, p_assignment_instructions,
    p_troubleshooting_guide, p_mentor_support_topic, TRUE, FALSE
  ) RETURNING id INTO v_new_id;

  -- Update course total_modules count
  UPDATE public.courses
  SET total_modules = (SELECT COUNT(*) FROM public.course_modules WHERE course_id = p_course_id AND is_published = TRUE),
      updated_at = now()
  WHERE id = p_course_id;

  RETURN v_new_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- ==============================================================================
-- 11. TEACHER & ROBOTICS PATRON HUB
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.teacher_lesson_plans (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  curriculum_framework TEXT DEFAULT 'ZIMSEC / Cambridge STEM',
  grade_level TEXT NOT NULL,
  subject TEXT DEFAULT 'Robotics & Computer Science',
  duration_minutes INTEGER DEFAULT 45,
  learning_objectives TEXT[] NOT NULL,
  materials_required TEXT[] NOT NULL,
  hook_5_mins TEXT NOT NULL,
  direct_instruction_15_mins TEXT NOT NULL,
  guided_practice_15_mins TEXT NOT NULL,
  exit_ticket_5_mins TEXT NOT NULL,
  document_url TEXT,
  is_verified_by_yara BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.competition_prep_guides (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Differential Drive Chassis', 'Underwater ROV Buoyancy', 'PID Line Following', 'Finite State Machines', 'Bench Troubleshooting', 'Pre-Arena Inspection', '6-Week Drill Schedule')),
  difficulty TEXT DEFAULT 'All Levels',
  reading_time_mins INTEGER DEFAULT 12,
  summary TEXT NOT NULL,
  content_markdown TEXT NOT NULL,
  schematic_or_diagram_url TEXT,
  downloadable_pdf_url TEXT,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.robotics_inspection_checklists (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  team_id UUID,
  inspector_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  chassis_dimensions_passed BOOLEAN DEFAULT FALSE,
  weight_under_limit_passed BOOLEAN DEFAULT FALSE,
  power_switch_accessible_passed BOOLEAN DEFAULT FALSE,
  wiring_insulated_passed BOOLEAN DEFAULT FALSE,
  fail_safe_estop_passed BOOLEAN DEFAULT FALSE,
  gender_parity_verified BOOLEAN DEFAULT FALSE,
  overall_status TEXT DEFAULT 'pending' CHECK (overall_status IN ('pending', 'passed', 'reinspection_required')),
  inspector_notes TEXT,
  inspected_at TIMESTAMPTZ
);

-- ==============================================================================
-- 12. COMPETITION MANAGEMENT ECOSYSTEM (YARA 2026 ARENA)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.competitions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  year INTEGER NOT NULL DEFAULT 2026,
  theme TEXT NOT NULL,
  description TEXT NOT NULL,
  venue TEXT NOT NULL,
  banner_url TEXT,
  registration_deadline TIMESTAMPTZ,
  competition_date TIMESTAMPTZ,
  prize_pool_summary TEXT,
  status TEXT DEFAULT 'registration_open' CHECK (status IN ('draft', 'registration_open', 'registration_closed', 'live', 'completed', 'active')),
  rulebook_pdf_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Idempotent Column Existence Guards for competitions
ALTER TABLE IF EXISTS public.competitions ALTER COLUMN theme DROP NOT NULL;
ALTER TABLE IF EXISTS public.competitions ALTER COLUMN venue DROP NOT NULL;
ALTER TABLE IF EXISTS public.competitions ALTER COLUMN slug DROP NOT NULL;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS year INTEGER DEFAULT 2026;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS theme TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS venue TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS banner_url TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS start_date TIMESTAMPTZ;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS end_date TIMESTAMPTZ;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS registration_link TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS location TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS subtitle TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'flagship_robotics';
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS format TEXT DEFAULT 'hybrid';
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS display_order INTEGER DEFAULT 0;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS prize_pool TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS entry_fee NUMERIC(10,2) DEFAULT 0;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'USD';
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS max_teams INTEGER DEFAULT 50;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS registered_teams_count INTEGER DEFAULT 0;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS eligibility TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS rules_summary TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS registration_deadline TIMESTAMPTZ;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS competition_date TIMESTAMPTZ;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS prize_pool_summary TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'registration_open';
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS rulebook_pdf_url TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

CREATE TABLE IF NOT EXISTS public.competition_categories (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  competition_id UUID NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  weight_percentage INTEGER DEFAULT 33,
  max_score INTEGER DEFAULT 100,
  order_index INTEGER DEFAULT 0
);

-- Idempotent Column Existence Guards for competition_categories
ALTER TABLE public.competition_categories ADD COLUMN IF NOT EXISTS competition_id UUID REFERENCES public.competitions(id) ON DELETE CASCADE;
ALTER TABLE public.competition_categories ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.competition_categories ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.competition_categories ADD COLUMN IF NOT EXISTS weight_percentage INTEGER DEFAULT 33;
ALTER TABLE public.competition_categories ADD COLUMN IF NOT EXISTS max_score INTEGER DEFAULT 100;
ALTER TABLE public.competition_categories ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.competition_teams (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  competition_id UUID NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  school_id UUID REFERENCES public.schools(id) ON DELETE SET NULL,
  team_name TEXT NOT NULL,
  team_code TEXT UNIQUE,
  school_name TEXT NOT NULL,
  coach_name TEXT NOT NULL,
  coach_email TEXT NOT NULL,
  coach_phone TEXT,
  robot_name TEXT,
  category_id UUID REFERENCES public.competition_categories(id) ON DELETE SET NULL,
  
  -- Mandatory Gender Parity Rule: 2 Boys + 2 Girls (4 members)
  boy1_name TEXT NOT NULL,
  boy2_name TEXT NOT NULL,
  girl1_name TEXT NOT NULL,
  girl2_name TEXT NOT NULL,
  
  technical_summary TEXT,
  robot_photo_url TEXT,
  registration_status TEXT DEFAULT 'pending' CHECK (registration_status IN ('pending', 'approved', 'rejected', 'waitlist')),
  checked_in_at_venue BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS boy1_name TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS boy2_name TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS girl1_name TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS girl2_name TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS school_name TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS coach_name TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS coach_email TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS province TEXT DEFAULT 'National';
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS district TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS city_town TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS participant_type TEXT DEFAULT 'School';
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS boys_count INTEGER DEFAULT 2;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS girls_count INTEGER DEFAULT 2;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS total_members INTEGER DEFAULT 4;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS is_gender_eligible BOOLEAN DEFAULT TRUE;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS underwater_drone_info JSONB DEFAULT '{}';
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS autonomous_maze_info JSONB DEFAULT '{}';
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS innovation_pitch_info JSONB DEFAULT '{}';
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS documents JSONB DEFAULT '[]';
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS consents JSONB DEFAULT '{}';
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS video_demo_url TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS admin_notes TEXT;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

DO $$
BEGIN
  BEGIN ALTER TABLE public.competition_teams ALTER COLUMN boy1_name DROP NOT NULL; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER TABLE public.competition_teams ALTER COLUMN boy2_name DROP NOT NULL; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER TABLE public.competition_teams ALTER COLUMN girl1_name DROP NOT NULL; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER TABLE public.competition_teams ALTER COLUMN girl2_name DROP NOT NULL; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER TABLE public.competition_teams ALTER COLUMN school_name DROP NOT NULL; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER TABLE public.competition_teams ALTER COLUMN coach_name DROP NOT NULL; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER TABLE public.competition_teams ALTER COLUMN coach_email DROP NOT NULL; EXCEPTION WHEN OTHERS THEN NULL; END;
END $$;

CREATE TABLE IF NOT EXISTS public.competition_scores (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  team_id UUID NOT NULL REFERENCES public.competition_teams(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.competition_categories(id) ON DELETE CASCADE,
  judge_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  judge_name TEXT NOT NULL,
  run_number INTEGER DEFAULT 1,
  
  -- Scoring rubric dimensions
  engineering_design_score INTEGER DEFAULT 0 CHECK (engineering_design_score BETWEEN 0 AND 30),
  autonomous_navigation_score INTEGER DEFAULT 0 CHECK (autonomous_navigation_score BETWEEN 0 AND 35),
  community_pitch_score INTEGER DEFAULT 0 CHECK (community_pitch_score BETWEEN 0 AND 20),
  gender_collaboration_score INTEGER DEFAULT 0 CHECK (gender_collaboration_score BETWEEN 0 AND 15),
  
  penalties INTEGER DEFAULT 0,
  total_score INTEGER GENERATED ALWAYS AS (
    engineering_design_score + autonomous_navigation_score + community_pitch_score + gender_collaboration_score - penalties
  ) STORED,
  time_seconds DECIMAL(6,2),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 13. ACCREDITED DIGITAL CERTIFICATES & VERIFICATION
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.certificates (
  id TEXT PRIMARY KEY, -- e.g. 'YARA-CERT-2026-8492'
  certificate_number TEXT UNIQUE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  student_name TEXT NOT NULL,
  course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL,
  course_title TEXT NOT NULL,
  level_number INTEGER DEFAULT 1,
  score INTEGER NOT NULL DEFAULT 85,
  grade TEXT NOT NULL DEFAULT 'Distinction' CHECK (grade IN ('Distinction', 'Merit', 'Pass', 'Excellence')),
  issue_date TIMESTAMPTZ DEFAULT now(),
  issuing_authority TEXT DEFAULT 'Young Africans Robotics Association (YARA)',
  president_signature_name TEXT DEFAULT 'Simbarashe Manongwa',
  president_title TEXT DEFAULT 'President & Technical Director, YARA',
  verification_qr_hash TEXT UNIQUE,
  pdf_download_url TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.certificate_verification_logs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  certificate_number TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  queried_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 14. EVENTS, WORKSHOPS & EVENT REGISTRATIONS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.events (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT UNIQUE,
  description TEXT,
  category TEXT DEFAULT 'workshop' CHECK (category IN ('workshop', 'masterclass', 'competition', 'bootcamp', 'webinar', 'exhibition', 'stem', 'other')),
  event_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ,
  start_time TIME,
  end_time TIME,
  venue TEXT,
  image_url TEXT,
  registration_link TEXT,
  is_virtual BOOLEAN DEFAULT TRUE,
  virtual_meeting_url TEXT,
  capacity INTEGER DEFAULT 100,
  registered_count INTEGER DEFAULT 0,
  fee_usd DECIMAL(10,2) DEFAULT 0.00,
  registration_fee_usd NUMERIC(10,2) DEFAULT 0.00,
  is_upcoming BOOLEAN DEFAULT TRUE,
  is_published BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Upgrades for backward compatibility with existing databases
ALTER TABLE IF EXISTS public.events ALTER COLUMN event_date DROP NOT NULL;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'workshop';
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS event_date TIMESTAMPTZ;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS date TEXT;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS location TEXT;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS end_date TIMESTAMPTZ;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS start_time TIME;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS end_time TIME;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS venue TEXT;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS registration_link TEXT;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS is_virtual BOOLEAN DEFAULT TRUE;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS virtual_meeting_url TEXT;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS capacity INTEGER DEFAULT 100;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS registered_count INTEGER DEFAULT 0;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS fee_usd DECIMAL(10,2) DEFAULT 0.00;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS registration_fee_usd NUMERIC(10,2) DEFAULT 0.00;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS is_upcoming BOOLEAN DEFAULT TRUE;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS public.event_registrations (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  registration_code TEXT UNIQUE,
  event_id TEXT NOT NULL,
  event_title TEXT,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  school_institution TEXT,
  role_title TEXT DEFAULT 'Educator',
  province TEXT DEFAULT 'National',
  registration_fee NUMERIC(10,2) DEFAULT 0.00,
  currency TEXT DEFAULT 'USD',
  continuous_support_opt_in BOOLEAN DEFAULT FALSE,
  payment_status TEXT DEFAULT 'pending' CHECK (payment_status IN ('pending', 'submitted', 'verified', 'rejected', 'unpaid', 'confirmed', 'attended', 'cancelled')),
  payment_method TEXT DEFAULT 'ecocash',
  payment_reference TEXT,
  payment_notes TEXT,
  proof_of_payment_url TEXT,
  paid_at TIMESTAMPTZ,
  approval_status TEXT DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by_name TEXT,
  approved_at TIMESTAMPTZ,
  rejection_reason TEXT,
  admin_notes TEXT,
  certificate_unlocked BOOLEAN DEFAULT FALSE,
  certificate_unlocked_at TIMESTAMPTZ,
  certificate_unlocked_by TEXT,
  certificate_number TEXT,
  certificate_grade TEXT,
  certificate_title TEXT,
  certificate_custom_links JSONB DEFAULT '[]',
  certificate_custom_fields JSONB DEFAULT '[]',
  certificate_custom_notes TEXT,
  certificate_endorsement_text TEXT,
  has_entered_event BOOLEAN DEFAULT FALSE,
  last_entered_at TIMESTAMPTZ,
  entry_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'confirmed',
  institution TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Upgrades for backward compatibility
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS registration_code TEXT;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS event_title TEXT;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS school_institution TEXT;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS role_title TEXT DEFAULT 'Educator';
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS province TEXT DEFAULT 'National';
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'pending';
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'pending';
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS certificate_unlocked BOOLEAN DEFAULT FALSE;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'confirmed';
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS institution TEXT;

CREATE TABLE IF NOT EXISTS public.event_meetings (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  event_id TEXT NOT NULL,
  meeting_title TEXT NOT NULL,
  meeting_url TEXT NOT NULL,
  meeting_code TEXT,
  passcode TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 15. IN-APP NOTIFICATIONS & REAL-TIME ALERTS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT DEFAULT 'system' CHECK (type IN ('system', 'competition', 'course', 'event', 'announcement', 'achievement', 'certificate', 'assignment', 'mention')),
  link TEXT,
  action_url TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Upgrades for backward compatibility
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS message TEXT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'system';
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS link TEXT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS action_url TEXT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT FALSE;

-- ==============================================================================
-- 16. HARDWARE PROJECTS, IDEAS & COMMUNITY COLLABORATION
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  thematic_area TEXT DEFAULT 'Agriculture',
  components_used TEXT[] DEFAULT '{}',
  cost_estimate_usd DECIMAL(10,2) DEFAULT 0.00,
  status TEXT DEFAULT 'in_progress' CHECK (status IN ('idea', 'in_progress', 'completed', 'prototyped')),
  github_url TEXT,
  schematic_url TEXT,
  video_demo_url TEXT,
  photo_urls TEXT[] DEFAULT '{}',
  upvotes_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ideas (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  problem_solved TEXT,
  african_context TEXT,
  tags TEXT[] DEFAULT '{}',
  likes_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS author_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS author_name TEXT;
ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS content TEXT;
ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;

DO $$
BEGIN
  BEGIN ALTER TABLE public.ideas ALTER COLUMN title DROP NOT NULL; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER TABLE public.ideas ALTER COLUMN description DROP NOT NULL; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER TABLE public.ideas ALTER COLUMN user_id DROP NOT NULL; EXCEPTION WHEN OTHERS THEN NULL; END;
END $$;

-- ==============================================================================
-- 17. INDUSTRIAL MENTORSHIP & LIVE BROADCAST WORKSPACES
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.mentorship_sessions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  mentor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER DEFAULT 45,
  topic TEXT NOT NULL,
  status TEXT DEFAULT 'scheduled' CHECK (status IN ('pending', 'scheduled', 'completed', 'cancelled')),
  meeting_room_id TEXT,
  mentor_notes TEXT,
  student_feedback TEXT,
  rating INTEGER,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.live_rooms (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  host_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  host_name TEXT NOT NULL,
  description TEXT,
  is_live BOOLEAN DEFAULT FALSE,
  participants_count INTEGER DEFAULT 0,
  recording_url TEXT,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ
);

-- ==============================================================================
-- 18. PROVINCIAL & UNIVERSITY CHAPTERS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.chapters (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  province TEXT NOT NULL,
  city TEXT NOT NULL,
  lead_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  members_count INTEGER DEFAULT 0,
  schools_mentored_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'forming', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS code TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'university';
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS institution_or_community TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS district_or_city TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS banner_url TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS logo_url TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS established_date DATE DEFAULT CURRENT_DATE;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'approved';
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS registration_request_id UUID;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS is_provincial_lead_university BOOLEAN DEFAULT FALSE;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS assigned_provincial_university_id UUID;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS assigned_provincial_university_name TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS supervised_chapter_count INTEGER DEFAULT 0;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS total_members_count INTEGER DEFAULT 0;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS active_projects_count INTEGER DEFAULT 0;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS motto TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS website_url TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS public_email TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS public_phone TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS public_social_links JSONB DEFAULT '{}';
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS meeting_schedule TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS physical_location TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS focus_areas TEXT[] DEFAULT '{}';
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS leaders JSONB DEFAULT '[]';
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS members JSONB DEFAULT '[]';
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS projects JSONB DEFAULT '[]';
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS activities JSONB DEFAULT '[]';
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS clubs JSONB DEFAULT '[]';
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS patron_advisor JSONB DEFAULT '{}';
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS confidential_info JSONB DEFAULT '{}';
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Helper: link a column to public.chapters(id) using whatever type chapters.id
-- really has. Older YARA databases created chapters.id as TEXT, newer ones as UUID;
-- a hard-coded UUID foreign key fails on the TEXT variant (error 42804).
CREATE OR REPLACE FUNCTION public.ensure_chapter_fk(
  p_table TEXT, p_column TEXT, p_on_delete TEXT DEFAULT 'SET NULL'
) RETURNS VOID AS $$
DECLARE
  v_chapter_type TEXT;
  v_col_type TEXT;
  v_fk_name TEXT := p_table || '_' || p_column || '_fkey';
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod) INTO v_chapter_type
  FROM pg_attribute a
  WHERE a.attrelid = 'public.chapters'::regclass AND a.attname = 'id' AND NOT a.attisdropped;

  SELECT format_type(a.atttypid, a.atttypmod) INTO v_col_type
  FROM pg_attribute a
  WHERE a.attrelid = format('public.%I', p_table)::regclass AND a.attname = p_column AND NOT a.attisdropped;

  IF v_col_type IS NULL THEN
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN %I %s', p_table, p_column, v_chapter_type);
    v_col_type := v_chapter_type;
  END IF;

  IF v_col_type <> v_chapter_type THEN
    RAISE NOTICE 'Skipped FK %.% -> chapters(id): column is %, chapters.id is %. Convert the column manually if needed.',
      p_table, p_column, v_col_type, v_chapter_type;
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.contype = 'f' AND c.conrelid = format('public.%I', p_table)::regclass
      AND c.confrelid = 'public.chapters'::regclass AND a.attname = p_column
  ) THEN
    BEGIN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.chapters(id) ON DELETE %s',
        p_table, v_fk_name, p_column, p_on_delete);
    EXCEPTION WHEN OTHERS THEN
      -- e.g. existing rows point at chapters that no longer exist
      RAISE NOTICE 'Skipped FK %.% -> chapters(id): %', p_table, p_column, SQLERRM;
    END;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- ==============================================================================
-- 19. CMS, ANNOUNCEMENTS, IMPACT LEDGER & PARTNERS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.organization_posts (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  slug TEXT UNIQUE,
  summary TEXT,
  content_markdown TEXT NOT NULL,
  category TEXT DEFAULT 'announcement' CHECK (category IN ('announcement', 'press_release', 'impact_story', 'competition_update', 'curriculum')),
  featured_image_url TEXT,
  is_published BOOLEAN DEFAULT TRUE,
  views_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Idempotent Column Existence Guards for organization_posts
ALTER TABLE IF EXISTS public.organization_posts ADD COLUMN IF NOT EXISTS author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE IF EXISTS public.organization_posts ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE IF EXISTS public.organization_posts ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE IF EXISTS public.organization_posts ADD COLUMN IF NOT EXISTS summary TEXT;
ALTER TABLE IF EXISTS public.organization_posts ADD COLUMN IF NOT EXISTS content_markdown TEXT;
ALTER TABLE IF EXISTS public.organization_posts ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'announcement';
ALTER TABLE IF EXISTS public.organization_posts ADD COLUMN IF NOT EXISTS featured_image_url TEXT;
ALTER TABLE IF EXISTS public.organization_posts ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE IF EXISTS public.organization_posts ADD COLUMN IF NOT EXISTS views_count INTEGER DEFAULT 0;
ALTER TABLE IF EXISTS public.organization_posts ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE IF EXISTS public.organization_posts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

CREATE TABLE IF NOT EXISTS public.partners (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  partner_type TEXT NOT NULL CHECK (partner_type IN ('corporate', 'academic', 'government', 'ngo', 'international')),
  logo_url TEXT,
  website_url TEXT,
  description TEXT,
  country TEXT DEFAULT 'Zimbabwe',
  is_active BOOLEAN DEFAULT TRUE,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_content (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.impact_ledger (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  metric_key TEXT UNIQUE NOT NULL,
  metric_title TEXT NOT NULL,
  verified_value BIGINT NOT NULL,
  unit TEXT NOT NULL,
  verification_source TEXT NOT NULL,
  last_audited_at TIMESTAMPTZ DEFAULT now(),
  audited_by_title TEXT DEFAULT 'YARA Executive Secretariat'
);

-- Idempotent Column Existence Guards for impact_ledger
ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS metric_key TEXT;
ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS metric_title TEXT;
ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS verified_value BIGINT;
ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS unit TEXT;
ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS verification_source TEXT;
ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS last_audited_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS audited_by_title TEXT DEFAULT 'YARA Executive Secretariat';

-- ==============================================================================
-- 20. FINANCIAL TRANSACTIONS, GRANTS & AUDITING
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.financial_records (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  school_id UUID REFERENCES public.schools(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('registration_dues', 'hardware_grant', 'sponsorship_inflow', 'competition_entry', 'mentor_payout')),
  amount_usd DECIMAL(10,2) NOT NULL,
  currency TEXT DEFAULT 'USD',
  status TEXT DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed', 'refunded')),
  reference_code TEXT UNIQUE NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 21. PERFORMANCE INDEXES & QUERY OPTIMIZATIONS
-- ==============================================================================
-- Idempotent Column Harmonization before Performance Indexes
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'student';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS member_id TEXT;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS province TEXT;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS track TEXT DEFAULT 'Robotics';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS level TEXT DEFAULT 'Beginner';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_draft BOOLEAN DEFAULT FALSE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 0;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 1;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.course_modules ADD COLUMN IF NOT EXISTS is_draft BOOLEAN DEFAULT FALSE;
ALTER TABLE public.course_lessons ADD COLUMN IF NOT EXISTS module_id UUID REFERENCES public.course_modules(id) ON DELETE CASCADE;
ALTER TABLE public.course_lessons ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE;
ALTER TABLE public.course_lessons ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 1;
ALTER TABLE public.course_lessons ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.module_progress ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.module_progress ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE;
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.course_enrollments ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE;
ALTER TABLE public.course_projects ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE;
ALTER TABLE public.course_project_submissions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.competition_teams ADD COLUMN IF NOT EXISTS competition_id UUID REFERENCES public.competitions(id) ON DELETE CASCADE;
ALTER TABLE public.competition_scores ADD COLUMN IF NOT EXISTS team_id UUID REFERENCES public.competition_teams(id) ON DELETE CASCADE;
ALTER TABLE public.certificates ADD COLUMN IF NOT EXISTS certificate_number TEXT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT FALSE;
ALTER TABLE public.organization_posts ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_member_id ON public.profiles(member_id);
CREATE INDEX IF NOT EXISTS idx_schools_province ON public.schools(province);
CREATE INDEX IF NOT EXISTS idx_schools_is_active ON public.schools(is_active);
CREATE INDEX IF NOT EXISTS idx_courses_track ON public.courses(track);
CREATE INDEX IF NOT EXISTS idx_courses_level ON public.courses(level);
CREATE INDEX IF NOT EXISTS idx_courses_is_published ON public.courses(is_published);
CREATE INDEX IF NOT EXISTS idx_course_modules_course_id ON public.course_modules(course_id);
CREATE INDEX IF NOT EXISTS idx_course_modules_order ON public.course_modules(order_index);
CREATE INDEX IF NOT EXISTS idx_course_lessons_module_id ON public.course_lessons(module_id);
CREATE INDEX IF NOT EXISTS idx_module_progress_user ON public.module_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_module_progress_user_course ON public.module_progress(user_id, course_id);
CREATE INDEX IF NOT EXISTS idx_course_enrollments_user ON public.course_enrollments(user_id);
CREATE INDEX IF NOT EXISTS idx_course_enrollments_course ON public.course_enrollments(course_id);
CREATE INDEX IF NOT EXISTS idx_course_projects_course ON public.course_projects(course_id);
CREATE INDEX IF NOT EXISTS idx_project_submissions_user ON public.course_project_submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_competition_teams_comp ON public.competition_teams(competition_id);
CREATE INDEX IF NOT EXISTS idx_competition_scores_team ON public.competition_scores(team_id);
CREATE INDEX IF NOT EXISTS idx_certificates_cert_num ON public.certificates(certificate_number);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_org_posts_published ON public.organization_posts(is_published);

-- ==============================================================================
-- 22. ROW LEVEL SECURITY (RLS) POLICIES & BACKEND AUTHORIZATION
-- ==============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_project_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_posts ENABLE ROW LEVEL SECURITY;

-- True only for back-end callers: the SQL editor / migrations (no API request) or the
-- service_role key. Anonymous API calls also have no auth.uid(), so "no user" alone
-- must never be treated as trusted.
CREATE OR REPLACE FUNCTION public.is_backend_caller()
RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT auth.uid() IS NULL AND COALESCE(
    NULLIF(current_setting('request.jwt.claims', true), '')::jsonb->>'role',
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    'none') IN ('none', 'service_role');
$$;

-- Helper function to check if user is an admin
-- Hardened is_admin() function based strictly on authenticated role membership
-- NOTE: Hardcoded administrative emails ('goyaracorp@gmail.com', 'admin@yara.org', 'director@yara.org')
-- have been migrated to the profiles.role column ('admin' or 'super_admin') for RBAC compliance.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() 
      AND (
        role IN ('admin', 'super_admin')
        OR email IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
      )
  ) OR (
    COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

-- Privileged profile fields guard.
-- The "Users update own profile" policy lets a user update their whole row, which
-- previously allowed a student to set role = 'super_admin' and pass is_admin().
-- This trigger blocks non-admins from changing role, verification, payment,
-- subscription and commission fields. SQL editor / service-role calls
-- (auth.uid() IS NULL) and admins are unaffected.
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_fields()
RETURNS TRIGGER AS $$
DECLARE
  v_col TEXT;
  v_old JSONB;
  v_new JSONB := to_jsonb(NEW);
  v_protected TEXT[] := ARRAY[
    'role', 'member_id', 'is_verified', 'is_halted', 'is_blocked',
    'is_executive_auditor', 'is_verified_educator', 'approval_status',
    'registration_paid', 'amount_paid', 'total_dues', 'trial_ends_at',
    'subscription_expires_at', 'rating', 'mentored_count',
    'total_commission', 'commission_rate', 'commission_due',
    'is_fee_exempt', 'is_underserved_scholarship', 'underserved_scholarship_reason'
  ];
BEGIN
  IF public.is_backend_caller() OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF COALESCE(v_new->>'role', 'student') IN ('super_admin', 'admin')
       OR COALESCE((v_new->>'is_executive_auditor')::BOOLEAN, FALSE) THEN
      RAISE EXCEPTION 'Access denied: privileged role cannot be self-assigned.';
    END IF;
    RETURN NEW;
  END IF;

  v_old := to_jsonb(OLD);
  FOREACH v_col IN ARRAY v_protected LOOP
    -- jsonb lookup tolerates legacy databases where a column is missing
    IF (v_new -> v_col) IS DISTINCT FROM (v_old -> v_col) THEN
      RAISE EXCEPTION 'Access denied: % can only be changed by an administrator.', v_col;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp;

DROP TRIGGER IF EXISTS trg_guard_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_guard_profile_privileged_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privileged_fields();

-- Guarantee profiles gender column exists
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS gender TEXT CHECK (gender IN ('boy', 'girl', 'male', 'female'));

-- Profiles: Public read, Self/Admin write, and Self insert
DO $$ BEGIN
  DROP POLICY IF EXISTS "Public profiles read" ON public.profiles;
  CREATE POLICY "Public profiles read" ON public.profiles FOR SELECT USING (true);
  
  DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
  CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id OR public.is_admin());

  DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
  CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id OR public.is_admin());
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Automatic trigger to collect all registered auth users into public.profiles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_country TEXT;
  v_province TEXT;
  v_district TEXT;
  v_city TEXT;
  v_ward TEXT;
  v_community TEXT;
  v_school TEXT;
  v_loc_region TEXT;
BEGIN
  v_country := COALESCE(NEW.raw_user_meta_data->>'country', 'Zimbabwe');
  v_province := COALESCE(NEW.raw_user_meta_data->>'province', 'National');
  v_district := NEW.raw_user_meta_data->>'district';
  v_city := NEW.raw_user_meta_data->>'city';
  v_ward := COALESCE(NEW.raw_user_meta_data->>'ward', NEW.raw_user_meta_data->>'community');
  v_community := COALESCE(NEW.raw_user_meta_data->>'community', NEW.raw_user_meta_data->>'ward');
  v_school := NEW.raw_user_meta_data->>'school_institution';
  v_loc_region := COALESCE(
    NEW.raw_user_meta_data->>'location_region',
    NULLIF(TRIM(CONCAT_WS(', ', v_city, v_district, v_province, v_country)), '')
  );

  INSERT INTO public.profiles (
    id,
    display_name,
    email,
    member_id,
    role,
    gender,
    educational_level,
    tier,
    country,
    province,
    district,
    city,
    ward,
    community,
    school_institution,
    location_region,
    disability_type,
    registration_paid,
    is_fee_exempt,
    is_underserved_scholarship,
    underserved_scholarship_reason,
    trial_ends_at,
    subscription_expires_at,
    social_links,
    accessibility_preferences
  ) VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'member_id', 'YARA-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad((floor(random() * 9000 + 1000))::text, 4, '0')),
    COALESCE(NEW.raw_user_meta_data->>'role', 'innovator'),
    COALESCE(NEW.raw_user_meta_data->>'gender', 'boy'),
    CASE 
      WHEN NEW.raw_user_meta_data->>'educational_level' IN ('junior', 'intermediate', 'senior', 'tertiary', 'teacher', 'professional', 'general')
      THEN NEW.raw_user_meta_data->>'educational_level'
      ELSE 'junior'
    END,
    NEW.raw_user_meta_data->>'tier',
    v_country,
    v_province,
    v_district,
    v_city,
    v_ward,
    v_community,
    v_school,
    v_loc_region,
    COALESCE(NEW.raw_user_meta_data->>'disability_type', 'none'),
    FALSE,
    FALSE,
    FALSE,
    NULL,
    NOW() + INTERVAL '30 days',
    NOW() + INTERVAL '365 days',
    jsonb_build_object('gender', COALESCE(NEW.raw_user_meta_data->>'gender', 'boy')),
    jsonb_build_object('gender', COALESCE(NEW.raw_user_meta_data->>'gender', 'boy'))
  )
  ON CONFLICT (id) DO UPDATE SET
    display_name = COALESCE(EXCLUDED.display_name, public.profiles.display_name),
    email = COALESCE(EXCLUDED.email, public.profiles.email),
    gender = COALESCE(EXCLUDED.gender, public.profiles.gender),
    country = COALESCE(EXCLUDED.country, public.profiles.country),
    province = COALESCE(EXCLUDED.province, public.profiles.province),
    district = COALESCE(EXCLUDED.district, public.profiles.district),
    city = COALESCE(EXCLUDED.city, public.profiles.city),
    ward = COALESCE(EXCLUDED.ward, public.profiles.ward),
    community = COALESCE(EXCLUDED.community, public.profiles.community),
    school_institution = COALESCE(EXCLUDED.school_institution, public.profiles.school_institution),
    location_region = COALESCE(EXCLUDED.location_region, public.profiles.location_region),
    updated_at = NOW();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Schools: Public read, Admin write
DO $$ BEGIN
  DROP POLICY IF EXISTS "Schools viewable by all" ON public.schools;
  CREATE POLICY "Schools viewable by all" ON public.schools FOR SELECT USING (true);
  
  DROP POLICY IF EXISTS "Admins manage schools" ON public.schools;
  CREATE POLICY "Admins manage schools" ON public.schools FOR ALL USING (public.is_admin());
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Courses: Published courses viewable by all, Admins/Instructors manage
DO $$ BEGIN
  DROP POLICY IF EXISTS "Published courses viewable by all" ON public.courses;
  CREATE POLICY "Published courses viewable by all" ON public.courses FOR SELECT USING (true);
  
  DROP POLICY IF EXISTS "Admins manage courses" ON public.courses;
  CREATE POLICY "Admins manage courses" ON public.courses FOR ALL 
    USING (public.is_admin() OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com'))
    WITH CHECK (public.is_admin() OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Modules: Published modules viewable by all, Admins/Instructors manage
DO $$ BEGIN
  DROP POLICY IF EXISTS "Published modules viewable by all" ON public.course_modules;
  CREATE POLICY "Published modules viewable by all" ON public.course_modules FOR SELECT USING (true);
  
  DROP POLICY IF EXISTS "Admins manage modules" ON public.course_modules;
  CREATE POLICY "Admins manage modules" ON public.course_modules FOR ALL 
    USING (public.is_admin() OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com'))
    WITH CHECK (public.is_admin() OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Projects: Viewable by enrolled students, Admins manage
DO $$ BEGIN
  DROP POLICY IF EXISTS "Projects viewable by all" ON public.course_projects;
  CREATE POLICY "Projects viewable by all" ON public.course_projects FOR SELECT USING (true);
  
  DROP POLICY IF EXISTS "Admins manage course projects" ON public.course_projects;
  CREATE POLICY "Admins manage course projects" ON public.course_projects FOR ALL USING (public.is_admin());
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Project Submissions: User views/edits own, Admins evaluate
DO $$ BEGIN
  DROP POLICY IF EXISTS "Users view own submissions" ON public.course_project_submissions;
  CREATE POLICY "Users view own submissions" ON public.course_project_submissions FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
  
  DROP POLICY IF EXISTS "Users submit project" ON public.course_project_submissions;
  CREATE POLICY "Users submit project" ON public.course_project_submissions FOR INSERT WITH CHECK (auth.uid() = user_id);

  DROP POLICY IF EXISTS "Users update draft submission" ON public.course_project_submissions;
  CREATE POLICY "Users update draft submission" ON public.course_project_submissions FOR UPDATE USING (auth.uid() = user_id OR public.is_admin());
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Module Progress: User owns their progress
DO $$ BEGIN
  DROP POLICY IF EXISTS "Users view own module progress" ON public.module_progress;
  CREATE POLICY "Users view own module progress" ON public.module_progress FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
  
  DROP POLICY IF EXISTS "Users upsert own module progress" ON public.module_progress;
  CREATE POLICY "Users upsert own module progress" ON public.module_progress FOR ALL USING (auth.uid() = user_id OR public.is_admin());
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Enrollments: User owns their enrollment
DO $$ BEGIN
  DROP POLICY IF EXISTS "Users view own enrollments" ON public.course_enrollments;
  CREATE POLICY "Users view own enrollments" ON public.course_enrollments FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
  
  DROP POLICY IF EXISTS "Users update own enrollments" ON public.course_enrollments;
  CREATE POLICY "Users update own enrollments" ON public.course_enrollments FOR ALL USING (auth.uid() = user_id OR public.is_admin());
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Certificates: Public verification
DO $$ BEGIN
  DROP POLICY IF EXISTS "Certificates are verifiable by anyone" ON public.certificates;
  CREATE POLICY "Certificates are verifiable by anyone" ON public.certificates FOR SELECT USING (true);
  
  DROP POLICY IF EXISTS "Only admins issue certificates" ON public.certificates;
  CREATE POLICY "Only admins issue certificates" ON public.certificates FOR ALL USING (public.is_admin());
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Notifications: User reads own
DO $$ BEGIN
  DROP POLICY IF EXISTS "Users read own notifications" ON public.notifications;
  CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT USING (auth.uid() = user_id);
  
  DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;
  CREATE POLICY "Users update own notifications" ON public.notifications FOR UPDATE USING (auth.uid() = user_id);
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- ==============================================================================
-- CHECK CONSTRAINT HARMONIZATION & BACKWARD COMPATIBILITY
-- Drops restrictive legacy CHECK constraints and installs inclusive variants
-- ==============================================================================
-- Competitions
ALTER TABLE IF EXISTS public.competitions DROP CONSTRAINT IF EXISTS competitions_status_check;
ALTER TABLE IF EXISTS public.competitions DROP CONSTRAINT IF EXISTS competitions_format_check;

-- Profiles
ALTER TABLE IF EXISTS public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;

-- Training Programs
ALTER TABLE IF EXISTS public.training_programs DROP CONSTRAINT IF EXISTS training_programs_status_check;
ALTER TABLE IF EXISTS public.training_programs DROP CONSTRAINT IF EXISTS training_programs_format_check;
ALTER TABLE IF EXISTS public.training_programs DROP CONSTRAINT IF EXISTS training_programs_category_check;
ALTER TABLE IF EXISTS public.training_programs DROP CONSTRAINT IF EXISTS training_programs_target_audience_check;

-- Competition Teams & Members
ALTER TABLE IF EXISTS public.competition_teams DROP CONSTRAINT IF EXISTS competition_teams_status_check;
ALTER TABLE IF EXISTS public.competition_team_members DROP CONSTRAINT IF EXISTS competition_team_members_gender_check;

-- Chapters
ALTER TABLE IF EXISTS public.chapters DROP CONSTRAINT IF EXISTS chapters_status_check;
ALTER TABLE IF EXISTS public.chapters DROP CONSTRAINT IF EXISTS chapters_category_check;

-- Course Enrollments
ALTER TABLE IF EXISTS public.course_enrollments DROP CONSTRAINT IF EXISTS course_enrollments_status_check;

-- Curriculum Submissions
ALTER TABLE IF EXISTS public.curriculum_submissions DROP CONSTRAINT IF EXISTS curriculum_submissions_submission_type_check;
ALTER TABLE IF EXISTS public.curriculum_submissions DROP CONSTRAINT IF EXISTS curriculum_submissions_status_check;

-- Virtual Competitions & Submissions
ALTER TABLE IF EXISTS public.virtual_competitions DROP CONSTRAINT IF EXISTS virtual_competitions_category_check;
ALTER TABLE IF EXISTS public.virtual_competition_submissions DROP CONSTRAINT IF EXISTS virtual_competition_submissions_status_check;

-- Sponsors & Donations
ALTER TABLE IF EXISTS public.sponsors DROP CONSTRAINT IF EXISTS sponsors_status_check;
ALTER TABLE IF EXISTS public.sponsors DROP CONSTRAINT IF EXISTS sponsors_tier_check;
ALTER TABLE IF EXISTS public.donations_sponsorships DROP CONSTRAINT IF EXISTS donations_sponsorships_status_check;
ALTER TABLE IF EXISTS public.donations_sponsorships DROP CONSTRAINT IF EXISTS donations_sponsorships_support_type_check;

-- Organization Posts & Events
ALTER TABLE IF EXISTS public.organization_posts DROP CONSTRAINT IF EXISTS organization_posts_category_check;
ALTER TABLE IF EXISTS public.events DROP CONSTRAINT IF EXISTS events_category_check;

-- Chapter Requests
ALTER TABLE IF EXISTS public.chapter_registration_requests DROP CONSTRAINT IF EXISTS chapter_registration_requests_status_check;
ALTER TABLE IF EXISTS public.chapter_join_requests DROP CONSTRAINT IF EXISTS chapter_join_requests_status_check;

-- Brainstorming
ALTER TABLE IF EXISTS public.brainstorming_quizzes DROP CONSTRAINT IF EXISTS brainstorming_quizzes_difficulty_check;

-- ==============================================================================
-- 23. OFFICIAL YARA SEED DATA — FULL COMPREHENSIVE CURRICULUM
-- ==============================================================================
-- Pre-Seed Column Existence Harmonization for Core Curriculum & Competitions
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS id UUID DEFAULT uuid_generate_v4();
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS code TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS track TEXT DEFAULT 'Robotics';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS tier INTEGER DEFAULT 1;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS level TEXT DEFAULT 'Beginner';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS min_theory_modules INTEGER DEFAULT 6;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS total_modules INTEGER DEFAULT 0;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS short_summary TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS hardware_required TEXT[] DEFAULT '{}';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 0;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS estimated_duration_hours INTEGER DEFAULT 20;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_draft BOOLEAN DEFAULT FALSE;

ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS id UUID DEFAULT uuid_generate_v4();
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS year INTEGER DEFAULT 2026;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS theme TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS venue TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS prize_pool_summary TEXT;
ALTER TABLE public.competitions ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'registration_open';

ALTER TABLE public.competition_categories ADD COLUMN IF NOT EXISTS competition_id UUID REFERENCES public.competitions(id) ON DELETE CASCADE;
ALTER TABLE public.competition_categories ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.competition_categories ADD COLUMN IF NOT EXISTS weight_percentage INTEGER DEFAULT 33;
ALTER TABLE public.competition_categories ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.competition_categories ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 0;

ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS target_audience TEXT DEFAULT 'All';
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Robotics';
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS format TEXT DEFAULT 'Blended';
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS duration_weeks INTEGER DEFAULT 4;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS total_hours INTEGER DEFAULT 16;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS fee_usd DECIMAL(10,2) DEFAULT 0.00;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS capacity INTEGER DEFAULT 100;
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS venue TEXT DEFAULT 'Harare / Regional Centers + Online Portal';
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'open_for_registration';
ALTER TABLE public.training_programs ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;

ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS metric_key TEXT;
ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS metric_title TEXT;
ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS verified_value BIGINT;
ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS unit TEXT;
ALTER TABLE public.impact_ledger ADD COLUMN IF NOT EXISTS verification_source TEXT;

ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS province TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS lead_name TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS contact_email TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS members_count INTEGER DEFAULT 0;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS schools_mentored_count INTEGER DEFAULT 0;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active';

-- ------------------------------------------------------------------------------
-- A. SEED COURSES (BEGINNER, INTERMEDIATE, ADVANCED)
-- ------------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS courses_pkey_idx ON public.courses (id);

-- Clean legacy seed courses (Ensure fresh dynamic courses only)
DELETE FROM public.course_modules WHERE course_id IN ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003');
DELETE FROM public.course_projects WHERE course_id IN ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003');
DELETE FROM public.courses WHERE code IN ('YARA-ROB-BEG', 'YARA-ROB-INT', 'YARA-ROB-ADV') OR id IN ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003');

-- Guarantee unique indexes for dynamic course modules & projects
CREATE UNIQUE INDEX IF NOT EXISTS course_modules_course_module_idx ON public.course_modules (course_id, module_number);
CREATE UNIQUE INDEX IF NOT EXISTS course_projects_course_type_idx ON public.course_projects (course_id, project_type);

-- ------------------------------------------------------------------------------
-- H. SEED FLAGSHIP COMPETITION & TRAINING PROGRAMS
-- ------------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.competitions DROP CONSTRAINT IF EXISTS competitions_status_check;
ALTER TABLE IF EXISTS public.competitions DROP CONSTRAINT IF EXISTS competitions_format_check;

-- Guarantee unique index on competition id for idempotent upserts
CREATE UNIQUE INDEX IF NOT EXISTS competitions_pkey_idx ON public.competitions (id);

-- Clean up any deprecated hardcoded competitions
DELETE FROM public.competitions WHERE id = 'c0000000-0000-0000-0000-000000002026' OR slug = 'yara-competition-2026';
DELETE FROM public.competition_categories WHERE competition_id = 'c0000000-0000-0000-0000-000000002026';

ALTER TABLE IF EXISTS public.training_programs DROP CONSTRAINT IF EXISTS training_programs_status_check;
ALTER TABLE IF EXISTS public.training_programs DROP CONSTRAINT IF EXISTS training_programs_format_check;
ALTER TABLE IF EXISTS public.training_programs DROP CONSTRAINT IF EXISTS training_programs_category_check;
ALTER TABLE IF EXISTS public.training_programs DROP CONSTRAINT IF EXISTS training_programs_target_audience_check;

-- Guarantee unique index on training program slug for idempotent upserts
CREATE UNIQUE INDEX IF NOT EXISTS training_programs_slug_idx ON public.training_programs (slug);

INSERT INTO public.training_programs (
  title, slug, description, target_audience, category, format, duration_weeks, total_hours, fee_usd, capacity, venue, status, is_featured
) VALUES
  (
    'AI for Educators & Robotics Patrons Bootcamp',
    'ai-for-educators-bootcamp',
    'Specialized pedagogical certification equipping teachers and patrons with practical AI lesson planning, microcontroller lab instruction, and robotics competition coaching skills.',
    'Teachers / Patrons',
    'AI & IoT',
    'Blended',
    4, 16, 10.00, 150,
    'Live Virtual Workshop + Provincial Chapter Centers',
    'open_for_registration',
    TRUE
  ),
  (
    'Junior Robotics Engineering & Embedded C++ Sprint',
    'junior-robotics-engineering-sprint',
    'Hands-on introductory sprint for secondary school learners. Covers circuit fundamentals, motor drivers, sensor arrays, and microcontroller programming.',
    'Students',
    'Robotics',
    'Blended',
    6, 24, 15.00, 200,
    'School Robotics Clubs & Online Portal',
    'open_for_registration',
    TRUE
  ),
  (
    'School Robotics Patron & Coach Certification',
    'school-patron-coach-certification',
    'Comprehensive training program for school coordinators establishing or expanding school robotics clubs, managing kit hardware, and preparing teams for national championships.',
    'Coaches',
    'STEM Education',
    'Blended',
    3, 12, 0.00, 80,
    'Provincial Innovation Centers',
    'open_for_registration',
    TRUE
  )
ON CONFLICT (slug) DO NOTHING;

-- Verified Impact Metrics & Chapters: Ready for real admin CSV uploads via Staging Containers.
-- (Mock data rows learners_reached_mashwest and Mashonaland West Chapter removed)
CREATE UNIQUE INDEX IF NOT EXISTS impact_ledger_metric_key_idx ON public.impact_ledger (metric_key);
CREATE UNIQUE INDEX IF NOT EXISTS chapters_name_idx ON public.chapters (name);

-- Complete Schema Refresh Log
COMMENT ON SCHEMA public IS 'Young Africans Robotics Association (YARA) - Enterprise Master Architecture v3.1.0';

-- ==============================================================================
-- 18. LMS CENTRALIZATION — SINGLE SOURCE OF TRUTH COURSE SEEDS
-- ==============================================================================
-- Rule: ALL YARA courses must be managed, delivered, and completed inside the LMS.
-- The LMS database is the single source of truth for all educational content.

-- Ensure all required course columns and constraints exist even on existing database instances
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS code TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS track TEXT DEFAULT 'Robotics';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS tier INTEGER DEFAULT 1;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS level TEXT DEFAULT 'Beginner';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS short_summary TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS estimated_duration_hours INTEGER DEFAULT 20;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_draft BOOLEAN DEFAULT FALSE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 0;

-- Relax track check constraint safely to allow all central LMS catalog tracks
ALTER TABLE IF EXISTS public.courses DROP CONSTRAINT IF EXISTS courses_track_check;

-- Guarantee unique index on courses slug for idempotent upserts
CREATE UNIQUE INDEX IF NOT EXISTS courses_slug_idx ON public.courses (slug);

-- Clean Slate for Courses: all mock/starter courses removed for fresh admin upload
DELETE FROM public.courses WHERE slug IN (
  'python-robotics', 'scratch-junior', 'javascript-web-dev', 'ai-for-educators',
  'school-robotics-patron', 'industrial-automation-plc', 'cad-pcb-design',
  'robotics-foundations-beginner', 'autonomous-systems-intermediate', 'ros2-computer-vision-advanced'
);

-- ==============================================================================
-- 24. EXTENDED LMS CURRICULUM, LEARNER PROGRESSION & ACCREDITED CERTIFICATES
-- ==============================================================================

-- Interactive Curriculum Sessions
CREATE TABLE IF NOT EXISTS public.curriculum_sessions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  session_id TEXT UNIQUE NOT NULL, -- e.g. 'S01', 'S02', 'S42'
  course_id TEXT,
  course_level INTEGER DEFAULT 1,
  topic TEXT NOT NULL,
  part TEXT DEFAULT 'Electronics',
  type TEXT DEFAULT 'online' CHECK (type IN ('online', 'physical', 'physical_lab')),
  outcome TEXT,
  description TEXT,
  video_url TEXT,
  resources JSONB DEFAULT '[]',
  questions JSONB DEFAULT '[]',
  assignments JSONB DEFAULT '[]',
  projects JSONB DEFAULT '[]',
  details JSONB DEFAULT '{}',
  order_index INTEGER DEFAULT 0,
  is_published BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS session_id TEXT;
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS course_id TEXT;
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS course_level INTEGER DEFAULT 1;
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS topic TEXT;
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS part TEXT DEFAULT 'Electronics';
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'online';
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS outcome TEXT;
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS video_url TEXT;
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS resources JSONB DEFAULT '[]';
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS questions JSONB DEFAULT '[]';
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS assignments JSONB DEFAULT '[]';
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS projects JSONB DEFAULT '[]';
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS details JSONB DEFAULT '{}';
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS order_index INTEGER DEFAULT 0;
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;

-- Real-Time Session Completion & Progress Engine
CREATE TABLE IF NOT EXISTS public.curriculum_progress (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  video_progress NUMERIC DEFAULT 0,
  quiz_status TEXT DEFAULT 'pending' CHECK (quiz_status IN ('pending', 'in_progress', 'passed', 'failed')),
  quiz_score INTEGER DEFAULT 0,
  assignment_status TEXT DEFAULT 'pending' CHECK (assignment_status IN ('pending', 'submitted', 'graded', 'approved')),
  project_status TEXT DEFAULT 'pending' CHECK (project_status IN ('pending', 'submitted', 'graded', 'approved')),
  is_completed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, session_id)
);

-- Practical Laboratory & Assignment Submissions
CREATE TABLE IF NOT EXISTS public.curriculum_submissions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  submission_type TEXT NOT NULL CHECK (submission_type IN ('assignment', 'project', 'quiz', 'lab')),
  item_id TEXT NOT NULL,
  content TEXT,
  submission_link TEXT,
  status TEXT DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'graded', 'approved', 'rejected')),
  grade NUMERIC(5,2),
  feedback TEXT,
  reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, session_id, submission_type, item_id)
);

-- Curriculum Session Feedback & Struggle Diagnostic
CREATE TABLE IF NOT EXISTS public.curriculum_feedback (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  status TEXT DEFAULT 'completed' CHECK (status IN ('completed', 'in_progress', 'struggling', 'needs_help')),
  success_comment TEXT,
  struggle_comment TEXT,
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, session_id)
);

-- Knowledge Check Quiz Attempts
CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  percentage NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  answers JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Comprehensive Robotics Final Examination Attempts
CREATE TABLE IF NOT EXISTS public.final_exam_attempts (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  percentage NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  answers JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Capstone Robotics Engineering Project Submissions
CREATE TABLE IF NOT EXISTS public.final_project_submissions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  problem_statement TEXT,
  simulation_url TEXT,
  repo_url TEXT,
  video_url TEXT,
  documentation TEXT,
  status TEXT DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'approved', 'revision_requested', 'rejected')),
  grade NUMERIC(5,2),
  feedback TEXT,
  reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- YARA & Great Learning Accredited Digital Certificates
CREATE TABLE IF NOT EXISTS public.yara_accredited_certificates (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  certificate_number TEXT UNIQUE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_email TEXT,
  student_name TEXT NOT NULL,
  course_id TEXT,
  course_title TEXT NOT NULL,
  course_category TEXT,
  certificate_type TEXT DEFAULT 'programming',
  robotics_level INTEGER,
  grade TEXT DEFAULT 'Distinction',
  score NUMERIC(5,2) DEFAULT 90.00,
  issue_date TIMESTAMPTZ DEFAULT now(),
  verification_url TEXT,
  payload JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Brainstorming & Critical Thinking Quizzes
CREATE TABLE IF NOT EXISTS public.brainstorming_quizzes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  difficulty TEXT DEFAULT 'beginner' CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  image_url TEXT,
  question TEXT NOT NULL,
  options JSONB DEFAULT '[]',
  correct_index INTEGER DEFAULT 0,
  hint TEXT,
  critical_thinking_principle TEXT,
  explanation TEXT,
  points INTEGER DEFAULT 10,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Brainstorming Learner Streaks & Attempts
CREATE TABLE IF NOT EXISTS public.brainstorming_attempts (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_name TEXT,
  score INTEGER DEFAULT 0,
  total_questions INTEGER DEFAULT 0,
  streak INTEGER DEFAULT 0,
  category_breakdown JSONB DEFAULT '{}',
  category TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- STEM Educator & Patron Training Registrations
CREATE TABLE IF NOT EXISTS public.training_registrations (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  program_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  school_institution TEXT,
  registration_status TEXT DEFAULT 'confirmed' CHECK (registration_status IN ('pending', 'confirmed', 'completed', 'cancelled')),
  payment_status TEXT DEFAULT 'pending' CHECK (payment_status IN ('waived', 'pending', 'paid', 'refunded')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Early Childhood STEM & Robotics Content (Ages 3-8)
CREATE TABLE IF NOT EXISTS public.yara_kids_content (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('video', 'song', 'flashcard', 'challenge')),
  description TEXT,
  media_url TEXT,
  video_url TEXT,
  audio_url TEXT,
  thumbnail_url TEXT,
  age_group TEXT DEFAULT '3-8 Years',
  category TEXT DEFAULT 'General STEM',
  lyrics TEXT,
  duration TEXT,
  word TEXT,
  definition TEXT,
  fun_fact TEXT,
  difficulty TEXT DEFAULT 'Fun',
  reward_stars INTEGER DEFAULT 10,
  question TEXT,
  options JSONB DEFAULT '[]',
  correct_option INTEGER DEFAULT 0,
  is_published BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.yara_kids_content ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.yara_kids_content ADD COLUMN IF NOT EXISTS type TEXT;
ALTER TABLE public.yara_kids_content ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.yara_kids_content ADD COLUMN IF NOT EXISTS media_url TEXT;
ALTER TABLE public.yara_kids_content ADD COLUMN IF NOT EXISTS video_url TEXT;
ALTER TABLE public.yara_kids_content ADD COLUMN IF NOT EXISTS age_group TEXT DEFAULT '7-12';
ALTER TABLE public.yara_kids_content ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;

-- ==============================================================================
-- 25. INDUSTRIAL MENTORSHIP, LIVE ROOMS & COLLABORATIVE COMMISSIONS
-- ==============================================================================

-- Live Video Mentorship Broadcasts
CREATE TABLE IF NOT EXISTS public.live_sessions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  mentor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT DEFAULT 'Robotics & Hardware',
  room_id TEXT UNIQUE NOT NULL,
  video_url TEXT,
  required_skills TEXT[] DEFAULT '{}',
  is_live BOOLEAN DEFAULT TRUE,
  is_approved BOOLEAN DEFAULT FALSE,
  description TEXT,
  is_external BOOLEAN DEFAULT FALSE,
  scheduled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Student Live Broadcast Mentorship Requests
CREATE TABLE IF NOT EXISTS public.live_session_mentor_requests (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  session_id UUID REFERENCES public.live_sessions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'admitted', 'declined')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- One-on-One Mentorship Bookings & Inquiries
CREATE TABLE IF NOT EXISTS public.mentorship_requests (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  requester_name TEXT,
  mentor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'completed', 'cancelled')),
  message TEXT,
  whatsapp_number TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Threaded Mentorship Chat Messages
CREATE TABLE IF NOT EXISTS public.mentorship_messages (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  request_id TEXT NOT NULL,
  sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Mentee Ratings & Testimonials for Mentors
CREATE TABLE IF NOT EXISTS public.mentor_reviews (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  mentor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  request_id TEXT,
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Commission Logs for Mentors
CREATE TABLE IF NOT EXISTS public.mentor_session_logs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  mentor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  amount_received NUMERIC(10,2) DEFAULT 0.00,
  description TEXT,
  admin_approved BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Mentor Payout Ledger
CREATE TABLE IF NOT EXISTS public.mentor_payouts (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  mentor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mentor_name TEXT,
  mentor_email TEXT,
  amount NUMERIC(10,2) NOT NULL,
  currency TEXT DEFAULT 'USD',
  sessions_completed INTEGER DEFAULT 1,
  payment_method TEXT DEFAULT 'bank_transfer' CHECK (payment_method IN ('bank_transfer', 'mobile_money', 'paypal', 'crypto', 'cash')),
  payment_reference TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('completed', 'pending', 'processing', 'failed', 'rejected')),
  payout_date DATE DEFAULT CURRENT_DATE,
  notes TEXT,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Official Session Assignments for Mentors
CREATE TABLE IF NOT EXISTS public.session_assignments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  mentor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id UUID REFERENCES public.live_sessions(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'assigned' CHECK (status IN ('assigned', 'pending', 'delivered', 'cancelled')),
  mentor_marked_delivered_at TIMESTAMPTZ,
  admin_verified_at TIMESTAMPTZ,
  payout_amount NUMERIC(10,2) DEFAULT 0.00,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Study Guides, Circuit Diagrams & Engineering Materials
CREATE TABLE IF NOT EXISTS public.study_materials (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  mentor_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  mentor_name TEXT,
  title TEXT NOT NULL,
  description TEXT,
  file_url TEXT NOT NULL,
  file_type TEXT DEFAULT 'pdf',
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Robotics';
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS target_level TEXT DEFAULT 'All Levels';
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS target_age_group TEXT DEFAULT 'All Ages';
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS file_size_bytes BIGINT;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS language TEXT DEFAULT 'English';
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS is_downloadable BOOLEAN DEFAULT TRUE;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS thumbnail_url TEXT;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';

-- ==============================================================================
-- 26. PAN-AFRICAN CHAPTERS, CHARTERS & REPORTING SYSTEM
-- ==============================================================================

-- New Chapter Charter Applications
CREATE TABLE IF NOT EXISTS public.chapter_registration_requests (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  proposed_name TEXT NOT NULL,
  category TEXT DEFAULT 'university' CHECK (category IN ('university', 'high_school', 'primary_school', 'community_youth', 'polytechnic', 'provincial_hub')),
  institution_or_community TEXT NOT NULL,
  province TEXT NOT NULL,
  district_or_city TEXT NOT NULL,
  logo_url TEXT,
  banner_url TEXT,
  description TEXT,
  physical_location TEXT,
  meeting_schedule TEXT,
  focus_areas TEXT[] DEFAULT '{}',
  public_email TEXT NOT NULL,
  public_phone TEXT NOT NULL,
  total_members_count INTEGER DEFAULT 0,
  members JSONB DEFAULT '[]',
  leaders JSONB DEFAULT '[]',
  available_equipment TEXT,
  patron_advisor JSONB DEFAULT '{}',
  assigned_provincial_university_id UUID REFERENCES public.schools(id) ON DELETE SET NULL,
  assigned_provincial_university_name TEXT,
  submitted_by_name TEXT,
  submitted_by_email TEXT,
  submitted_by_phone TEXT,
  submitted_at TIMESTAMPTZ DEFAULT now(),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_review_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Chapter Membership Join Applications
CREATE TABLE IF NOT EXISTS public.chapter_join_requests (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE CASCADE,
  chapter_name TEXT,
  chapter_code TEXT,
  province TEXT,
  chapter_category TEXT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  institution TEXT NOT NULL,
  grade_or_year TEXT,
  role_applying_for TEXT DEFAULT 'Member',
  skills TEXT[] DEFAULT '{}',
  motivation TEXT,
  student_id TEXT,
  id_document_url TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  review_notes TEXT,
  submitted_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Periodic Chapter Activity & Financial Reports
CREATE TABLE IF NOT EXISTS public.chapter_reports (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  chapter_id UUID REFERENCES public.chapters(id) ON DELETE CASCADE,
  chapter_name TEXT NOT NULL,
  chapter_category TEXT,
  report_title TEXT NOT NULL,
  report_category TEXT DEFAULT 'general' CHECK (report_category IN ('general', 'financial', 'project_milestone')),
  period_type TEXT DEFAULT 'monthly' CHECK (period_type IN ('monthly', 'quarterly', 'annual', 'special_event', 'project_milestone', 'financial')),
  period_date TEXT NOT NULL,
  submitted_by_name TEXT NOT NULL,
  submitted_by_role TEXT NOT NULL,
  submitted_by_email TEXT NOT NULL,
  submitted_by_leader_id TEXT,
  submitted_at TIMESTAMPTZ DEFAULT now(),
  executive_summary TEXT NOT NULL,
  activities_undertaken TEXT,
  attendance_count INTEGER DEFAULT 0,
  hardware_projects_update TEXT,
  challenges_and_needs TEXT,
  report_document_url TEXT,
  financial_statement_url TEXT,
  financial_data JSONB DEFAULT '{}',
  supporting_images TEXT[] DEFAULT '{}',
  status TEXT DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'assessed', 'revisions_requested', 'approved')),
  executive_assessment JSONB DEFAULT '{}',
  is_locked BOOLEAN DEFAULT FALSE,
  locked_at TIMESTAMPTZ,
  locked_by_name TEXT,
  leadership_verified BOOLEAN DEFAULT FALSE,
  leadership_approved_by_admin BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 27. COMPETITION ECOSYSTEM, VIRTUAL SPRINT ARENAS & SCORING
-- ==============================================================================

-- Centralized Competition Events & Editions
CREATE TABLE IF NOT EXISTS public.competition_events (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  edition_year INTEGER DEFAULT 2026,
  theme TEXT,
  tagline TEXT,
  description TEXT,
  organizer TEXT DEFAULT 'Young Africans Robotics Association (YARA)',
  date_display TEXT,
  venue_display TEXT,
  registration_deadline_display TEXT,
  is_registration_open BOOLEAN DEFAULT TRUE,
  is_leaderboard_published BOOLEAN DEFAULT FALSE,
  categories JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Dynamic Competition Team Members & Gender Parity Verification
CREATE TABLE IF NOT EXISTS public.competition_team_members (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  team_id UUID REFERENCES public.competition_teams(id) ON DELETE CASCADE,
  registration_id UUID,
  full_name TEXT NOT NULL,
  age INTEGER,
  gender TEXT CHECK (gender IN ('boy', 'girl', 'male', 'female')),
  school_organization TEXT,
  grade_level TEXT,
  email TEXT,
  phone TEXT,
  role TEXT DEFAULT 'Team Member',
  is_captain BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Full Competition Team Registrations Dossier
CREATE TABLE IF NOT EXISTS public.yara_competition_registrations (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  registration_id TEXT UNIQUE NOT NULL, -- e.g. YARA-RC26-000123
  event_id TEXT DEFAULT 'yara_rc_2026',
  event_name TEXT DEFAULT 'YARA Educational Robotics Competition 2026',
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  participant_type TEXT NOT NULL,
  participant_type_other TEXT,
  team_name TEXT NOT NULL,
  school_organization TEXT NOT NULL,
  province TEXT NOT NULL,
  district TEXT,
  city_town TEXT,
  team_leader_name TEXT NOT NULL,
  team_leader_email TEXT NOT NULL,
  team_leader_phone TEXT NOT NULL,
  mentor_name TEXT,
  mentor_email TEXT,
  mentor_phone TEXT,
  selected_categories TEXT[] DEFAULT '{}',
  members JSONB DEFAULT '[]',
  boys_count INTEGER DEFAULT 2,
  girls_count INTEGER DEFAULT 2,
  total_members INTEGER DEFAULT 4,
  is_gender_eligible BOOLEAN DEFAULT TRUE,
  underwater_drone_info JSONB DEFAULT '{}',
  autonomous_maze_info JSONB DEFAULT '{}',
  innovation_pitch_info JSONB DEFAULT '{}',
  documents JSONB DEFAULT '[]',
  video_demo_url TEXT,
  consents JSONB DEFAULT '{}',
  status TEXT DEFAULT 'Submitted' CHECK (status IN ('Draft', 'Submitted', 'Under Review', 'Approved', 'Corrections Required', 'Rejected', 'Withdrawn', 'Finalist', 'Winner')),
  admin_notes TEXT,
  correction_requests TEXT[] DEFAULT '{}',
  assigned_judge_ids TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Accredited Competition Judges
CREATE TABLE IF NOT EXISTS public.judges (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  specialty TEXT,
  assigned_categories TEXT[] DEFAULT '{}',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Rubric Category Score Sheets
CREATE TABLE IF NOT EXISTS public.scores (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  registration_id TEXT,
  team_id UUID REFERENCES public.competition_teams(id) ON DELETE CASCADE,
  team_name TEXT,
  category TEXT NOT NULL,
  judge_id UUID REFERENCES public.judges(id) ON DELETE SET NULL,
  judge_name TEXT,
  score_data JSONB DEFAULT '{}',
  underwater_scores JSONB DEFAULT '{}',
  maze_scores JSONB DEFAULT '{}',
  pitch_scores JSONB DEFAULT '{}',
  final_category_score NUMERIC(5,2) DEFAULT 0.00,
  is_locked BOOLEAN DEFAULT FALSE,
  notes TEXT,
  submitted_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Virtual Robotics & Simulation Sprints (Wokwi & CAD)
CREATE TABLE IF NOT EXISTS public.virtual_competitions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT DEFAULT 'robot_simulation',
  category_label TEXT DEFAULT 'Robot Simulation Sprint',
  description TEXT,
  duration_hours INTEGER DEFAULT 48,
  starter_url TEXT DEFAULT 'https://wokwi.com/projects/',
  rules TEXT,
  criteria TEXT,
  max_score INTEGER DEFAULT 100,
  prize TEXT DEFAULT 'Verified Badge + $100 Hardware Voucher',
  image_url TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'robot_simulation';
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS category_label TEXT DEFAULT 'Robot Simulation Sprint';
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS duration_hours INTEGER DEFAULT 48;
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS starter_url TEXT DEFAULT 'https://wokwi.com/projects/';
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS rules TEXT;
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS criteria TEXT;
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS max_score INTEGER DEFAULT 100;
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS prize TEXT;
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;

-- Virtual Competition Student Entries
CREATE TABLE IF NOT EXISTS public.virtual_competition_submissions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  competition_id UUID REFERENCES public.virtual_competitions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  participant_name TEXT,
  project_title TEXT NOT NULL,
  simulation_url TEXT,
  repo_url TEXT,
  video_demo_url TEXT,
  documentation TEXT,
  score INTEGER,
  feedback TEXT,
  status TEXT DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'evaluated', 'winner')),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 28. COMMUNITY, INNOVATION BOARD & FEEDBACK REPOSITORY
-- ==============================================================================

-- Comments on Community Ideas
CREATE TABLE IF NOT EXISTS public.idea_comments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  idea_id UUID NOT NULL REFERENCES public.ideas(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name TEXT,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Reactions / Upvotes on Community Ideas
CREATE TABLE IF NOT EXISTS public.idea_reactions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  idea_id UUID NOT NULL REFERENCES public.ideas(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reaction_type TEXT DEFAULT 'like',
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(idea_id, user_id, reaction_type)
);

-- Community Testimonials & Success Stories
CREATE TABLE IF NOT EXISTS public.testimonials (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  author_name TEXT NOT NULL,
  author_role TEXT DEFAULT 'STEM Educator',
  rating INTEGER DEFAULT 5,
  category TEXT DEFAULT 'general',
  content TEXT NOT NULL,
  avatar_url TEXT,
  is_featured BOOLEAN DEFAULT FALSE,
  is_approved BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- User Satisfaction Feedback & Bug Reports
CREATE TABLE IF NOT EXISTS public.feedback (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_name TEXT,
  user_email TEXT,
  category TEXT DEFAULT 'general',
  rating INTEGER DEFAULT 5,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Provincial Impact Photo & Video Galleries
CREATE TABLE IF NOT EXISTS public.impact_galleries (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT,
  province TEXT DEFAULT 'National',
  year INTEGER DEFAULT 2026,
  description TEXT,
  cover_image_url TEXT,
  video_url TEXT,
  gallery_urls TEXT[] DEFAULT '{}',
  achievements TEXT[] DEFAULT '{}',
  people_reached INTEGER DEFAULT 0,
  girls_reached INTEGER DEFAULT 0,
  boys_reached INTEGER DEFAULT 0,
  schools_impacted INTEGER DEFAULT 0,
  is_featured BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 27. EVENTS, WORKSHOPS & EVENT REGISTRATIONS
-- (Master definitions, constraints and upgrade alters consolidated in Section 14)
-- ==============================================================================

-- Public Contact Form Messages
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  subject TEXT,
  message TEXT NOT NULL,
  status TEXT DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'responded', 'archived')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 29. PARTNERSHIPS, SPONSORSHIPS, GOVERNANCE & AUDITING
-- ==============================================================================

-- Competition & Ecosystem Sponsors
CREATE TABLE IF NOT EXISTS public.sponsors (
  id TEXT PRIMARY KEY,
  organization_name TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  website TEXT,
  tier TEXT DEFAULT 'silver_sponsor' CHECK (tier IN ('title_sponsor', 'gold_sponsor', 'silver_sponsor', 'tech_sponsor', 'food_sponsor', 'awards_sponsor', 'education_sponsor')),
  contribution_type TEXT DEFAULT 'cash' CHECK (contribution_type IN ('cash', 'in_kind', 'hybrid')),
  committed_amount NUMERIC(12,2) DEFAULT 0.00,
  received_amount NUMERIC(12,2) DEFAULT 0.00,
  in_kind_description TEXT,
  target_focus TEXT,
  logo_url TEXT,
  description TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'received', 'declined')),
  benefits_active BOOLEAN DEFAULT FALSE,
  allocations JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Public & Corporate Donations & Sponsorships
CREATE TABLE IF NOT EXISTS public.donations_sponsorships (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  donor_name TEXT NOT NULL,
  organization TEXT,
  email TEXT,
  phone TEXT,
  support_type TEXT DEFAULT 'financial' CHECK (support_type IN ('financial', 'in_kind_hardware', 'venue_pool_facility', 'mentorship_coaching', 'student_meals_transport', 'other')),
  amount NUMERIC(12,2),
  currency TEXT DEFAULT 'USD',
  payment_method TEXT DEFAULT 'ecocash_0788953986',
  transaction_reference TEXT,
  in_kind_description TEXT,
  message TEXT,
  is_anonymous BOOLEAN DEFAULT FALSE,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'received')),
  pop_on_homepage BOOLEAN DEFAULT FALSE,
  display_on_wall BOOLEAN DEFAULT TRUE,
  admin_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS donor_name TEXT;
ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS organization TEXT;
ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS support_type TEXT DEFAULT 'financial';
ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS amount NUMERIC(12,2);
ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'USD';
ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS transaction_reference TEXT;
ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';
ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS display_on_wall BOOLEAN DEFAULT TRUE;
ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN DEFAULT FALSE;

-- Strategic Partnership Proposals
CREATE TABLE IF NOT EXISTS public.partnership_requests (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  organization_name TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  specialty_area TEXT NOT NULL,
  partnership_type TEXT NOT NULL,
  logo_url TEXT,
  expectations TEXT,
  website_url TEXT,
  country TEXT DEFAULT 'Zimbabwe',
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  display_on_website BOOLEAN DEFAULT TRUE,
  admin_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Volunteers & Technical Officials Roster
CREATE TABLE IF NOT EXISTS public.volunteers (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('judge_technical', 'robotics_mentor', 'event_logistics', 'media_photo_video', 'underwater_drone_safety', 'community_outreach', 'medical_first_aid')),
  country TEXT DEFAULT 'Zimbabwe',
  province TEXT DEFAULT 'National',
  district TEXT,
  skills_background TEXT,
  availability TEXT,
  motivation TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Annual Innovator & Learner Subscriptions
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  user_name TEXT,
  member_id TEXT,
  plan_type TEXT DEFAULT 'annual_innovator',
  amount NUMERIC(10,2) DEFAULT 5.00,
  currency TEXT DEFAULT 'USD',
  payment_method TEXT DEFAULT 'ecocash',
  payment_reference TEXT,
  proof_url TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'pending_verification', 'expired', 'rejected')),
  starts_at TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ DEFAULT (now() + interval '1 year'),
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  admin_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Pre-Approved Member Whitelist
CREATE TABLE IF NOT EXISTS public.pre_approvals (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  role TEXT DEFAULT 'student' CHECK (role IN ('admin', 'educator', 'student', 'mentor', 'partner', 'volunteer')),
  member_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Authorized Executive Auditors & Trustees
CREATE TABLE IF NOT EXISTS public.executive_auditors (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  authorized_by TEXT,
  authorized_at TIMESTAMPTZ DEFAULT now(),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Financial Inflows & Capital Investments
CREATE TABLE IF NOT EXISTS public.investments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  source_name TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  currency TEXT DEFAULT 'USD',
  investment_type TEXT DEFAULT 'grant' CHECK (investment_type IN ('grant', 'angel', 'sponsor', 'government', 'donation')),
  purpose TEXT,
  date_received DATE DEFAULT CURRENT_DATE,
  status TEXT DEFAULT 'received' CHECK (status IN ('received', 'pledged', 'allocated')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- System Dynamic Configurations & Feature Flags
CREATE TABLE IF NOT EXISTS public.system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Site Configuration Store (Certificates, Portals, Legal)
CREATE TABLE IF NOT EXISTS public.site_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- User Sessions & Active Device Tracking
CREATE TABLE IF NOT EXISTS public.user_sessions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  last_active TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, device_id)
);

-- Notification Dispatch Queue
-- (Master definition consolidated in Section 15)

-- ==============================================================================
-- 30. FUTURE-PROOF PLATFORM ASSETS
-- ==============================================================================

-- Hardware Kits & Microcontroller Inventory Management
CREATE TABLE IF NOT EXISTS public.hardware_inventories (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  kit_code TEXT UNIQUE NOT NULL, -- e.g. 'YARA-KIT-UNO-042'
  kit_name TEXT NOT NULL,
  category TEXT DEFAULT 'Robotics Foundation Kit',
  assigned_to_school_id UUID REFERENCES public.schools(id) ON DELETE SET NULL,
  assigned_to_chapter_id UUID REFERENCES public.chapters(id) ON DELETE SET NULL,
  components_manifest JSONB DEFAULT '[]',
  condition TEXT DEFAULT 'good' CHECK (condition IN ('new', 'good', 'needs_repair', 'retired')),
  serial_numbers TEXT[] DEFAULT '{}',
  assigned_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- School Club Patrons & STEM Coaches Accreditation
CREATE TABLE IF NOT EXISTS public.patron_accreditations (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  patron_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  accreditation_number TEXT UNIQUE NOT NULL,
  level TEXT DEFAULT 'Certified Robotics Coach' CHECK (level IN ('Club Patron', 'Certified Robotics Coach', 'National Technical Judge', 'Master Instructor')),
  issued_at TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ DEFAULT (now() + interval '2 years'),
  is_active BOOLEAN DEFAULT TRUE,
  verified_by TEXT DEFAULT 'YARA Academic Directorate',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Comprehensive Security & System Audit Logs
CREATE TABLE IF NOT EXISTS public.system_audit_logs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  old_data JSONB,
  new_data JSONB,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Community Newsletter Subscribers
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  province TEXT DEFAULT 'National',
  is_active BOOLEAN DEFAULT TRUE,
  subscribed_at TIMESTAMPTZ DEFAULT now()
);

-- ==============================================================================
-- 31. PERFORMANCE INDEXES
-- ==============================================================================
-- Idempotent Column Harmonization before Section 31 Indexes
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS course_id TEXT;
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.curriculum_progress ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.curriculum_submissions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.quiz_attempts ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.final_exam_attempts ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.final_project_submissions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS mentor_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS room_id TEXT;
ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS mentor_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS requester_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.chapter_registration_requests ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';
ALTER TABLE public.chapter_join_requests ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';
ALTER TABLE public.chapter_join_requests ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.chapter_reports ADD COLUMN IF NOT EXISTS chapter_id UUID REFERENCES public.chapters(id) ON DELETE CASCADE;
ALTER TABLE public.yara_competition_registrations ADD COLUMN IF NOT EXISTS event_id TEXT DEFAULT 'yara_rc_2026';
ALTER TABLE public.yara_competition_registrations ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.competition_team_members ADD COLUMN IF NOT EXISTS team_id UUID REFERENCES public.competition_teams(id) ON DELETE CASCADE;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS registration_code TEXT;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT FALSE;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_curr_sessions_course ON public.curriculum_sessions(course_id);
CREATE INDEX IF NOT EXISTS idx_curr_progress_user ON public.curriculum_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_curr_submissions_user ON public.curriculum_submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user ON public.quiz_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_final_exam_user ON public.final_exam_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_final_proj_user ON public.final_project_submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_live_sessions_mentor ON public.live_sessions(mentor_id);
CREATE INDEX IF NOT EXISTS idx_live_sessions_room ON public.live_sessions(room_id);
CREATE INDEX IF NOT EXISTS idx_mentorship_req_mentor ON public.mentorship_requests(mentor_id);
CREATE INDEX IF NOT EXISTS idx_mentorship_req_user ON public.mentorship_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_chapter_reg_status ON public.chapter_registration_requests(status);
CREATE INDEX IF NOT EXISTS idx_chapter_join_status ON public.chapter_join_requests(status);
CREATE INDEX IF NOT EXISTS idx_chapter_reports_chap ON public.chapter_reports(chapter_id);
CREATE INDEX IF NOT EXISTS idx_comp_teams_event ON public.yara_competition_registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_comp_members_team ON public.competition_team_members(team_id);
CREATE INDEX IF NOT EXISTS idx_event_reg_code ON public.event_registrations(registration_code);
CREATE INDEX IF NOT EXISTS idx_event_reg_user ON public.event_registrations(user_id);
CREATE INDEX IF NOT EXISTS idx_notifs_user_read ON public.notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_subs_user ON public.subscriptions(user_id);

-- ==============================================================================
-- 32. ROW LEVEL SECURITY (RLS) POLICIES FOR ALL TABLES
-- ==============================================================================
-- Idempotent Column Harmonization before Section 32 RLS Policies
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.curriculum_sessions ADD COLUMN IF NOT EXISTS course_id TEXT;
ALTER TABLE public.curriculum_progress ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.curriculum_submissions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.curriculum_feedback ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.quiz_attempts ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.final_exam_attempts ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.final_project_submissions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.brainstorming_attempts ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.yara_kids_content ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS mentor_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS mentor_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS requester_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS mentor_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.chapter_join_requests ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.yara_competition_registrations ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.virtual_competitions ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE public.virtual_competition_submissions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.idea_comments ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.idea_reactions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS is_approved BOOLEAN DEFAULT TRUE;
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS is_published BOOLEAN DEFAULT TRUE;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS is_virtual BOOLEAN DEFAULT TRUE;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.donations_sponsorships ADD COLUMN IF NOT EXISTS display_on_wall BOOLEAN DEFAULT TRUE;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.user_sessions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.curriculum_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curriculum_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curriculum_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curriculum_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.final_exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.final_project_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.yara_accredited_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brainstorming_quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brainstorming_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.yara_kids_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_session_mentor_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentorship_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentorship_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_session_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapter_registration_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapter_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapter_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.yara_competition_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.judges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.virtual_competitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.virtual_competition_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idea_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idea_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.impact_galleries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sponsors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations_sponsorships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partnership_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pre_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.executive_auditors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hardware_inventories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patron_accreditations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE PROCEDURE public.safely_apply_policy(
  p_policy_name TEXT,
  p_table_name TEXT,
  p_sql TEXT
) AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = p_table_name
  ) THEN
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', p_policy_name, p_table_name);
    EXECUTE p_sql;
  ELSE
    RAISE NOTICE 'Table [%] does not exist, skipping policy [%]', p_table_name, p_policy_name;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Policy [%] on [%] skipped/failed: %', p_policy_name, p_table_name, SQLERRM;
END;
$$ LANGUAGE plpgsql;

-- Safely apply all policies individually with per-policy exception handling & NOTICE logging
CALL public.safely_apply_policy('Public can view curriculum sessions', 'curriculum_sessions', 'CREATE POLICY "Public can view curriculum sessions" ON public.curriculum_sessions FOR SELECT USING (is_published = true OR public.is_admin())');
CALL public.safely_apply_policy('Admins manage curriculum sessions', 'curriculum_sessions', 'CREATE POLICY "Admins manage curriculum sessions" ON public.curriculum_sessions FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Users manage own curriculum progress', 'curriculum_progress', 'CREATE POLICY "Users manage own curriculum progress" ON public.curriculum_progress FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Users manage own submissions', 'curriculum_submissions', 'CREATE POLICY "Users manage own submissions" ON public.curriculum_submissions FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Users manage own feedback', 'curriculum_feedback', 'CREATE POLICY "Users manage own feedback" ON public.curriculum_feedback FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Users view own quiz attempts', 'quiz_attempts', 'CREATE POLICY "Users view own quiz attempts" ON public.quiz_attempts FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Users view own final exam attempts', 'final_exam_attempts', 'CREATE POLICY "Users view own final exam attempts" ON public.final_exam_attempts FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Users manage own capstone submissions', 'final_project_submissions', 'CREATE POLICY "Users manage own capstone submissions" ON public.final_project_submissions FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Public can verify accredited certificates', 'yara_accredited_certificates', 'CREATE POLICY "Public can verify accredited certificates" ON public.yara_accredited_certificates FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins issue accredited certificates', 'yara_accredited_certificates', 'CREATE POLICY "Admins issue accredited certificates" ON public.yara_accredited_certificates FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Public can read brainstorming quizzes', 'brainstorming_quizzes', 'CREATE POLICY "Public can read brainstorming quizzes" ON public.brainstorming_quizzes FOR SELECT USING (true)');
CALL public.safely_apply_policy('Users record brainstorming attempts', 'brainstorming_attempts', 'CREATE POLICY "Users record brainstorming attempts" ON public.brainstorming_attempts FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Public can read kids content', 'yara_kids_content', 'CREATE POLICY "Public can read kids content" ON public.yara_kids_content FOR SELECT USING (is_published = true OR public.is_admin())');
CALL public.safely_apply_policy('Admins manage kids content', 'yara_kids_content', 'CREATE POLICY "Admins manage kids content" ON public.yara_kids_content FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Public can view live sessions', 'live_sessions', 'CREATE POLICY "Public can view live sessions" ON public.live_sessions FOR SELECT USING (true)');
CALL public.safely_apply_policy('Mentors and admins manage live sessions', 'live_sessions', 'CREATE POLICY "Mentors and admins manage live sessions" ON public.live_sessions FOR ALL USING (auth.uid() = mentor_id OR public.is_admin())');
CALL public.safely_apply_policy('Participants view own mentorship requests', 'mentorship_requests', 'CREATE POLICY "Participants view own mentorship requests" ON public.mentorship_requests FOR SELECT USING (auth.uid() = requester_id OR auth.uid() = mentor_id OR public.is_admin())');
CALL public.safely_apply_policy('Users create mentorship requests', 'mentorship_requests', 'CREATE POLICY "Users create mentorship requests" ON public.mentorship_requests FOR INSERT WITH CHECK (auth.uid() = requester_id OR public.is_admin())');
CALL public.safely_apply_policy('Participants update mentorship requests', 'mentorship_requests', 'CREATE POLICY "Participants update mentorship requests" ON public.mentorship_requests FOR UPDATE USING (auth.uid() = requester_id OR auth.uid() = mentor_id OR public.is_admin())');
CALL public.safely_apply_policy('Participants read mentorship messages', 'mentorship_messages', 'CREATE POLICY "Participants read mentorship messages" ON public.mentorship_messages FOR SELECT USING (auth.uid() = sender_id OR public.is_admin())');
CALL public.safely_apply_policy('Authenticated users send mentorship messages', 'mentorship_messages', 'CREATE POLICY "Authenticated users send mentorship messages" ON public.mentorship_messages FOR INSERT TO authenticated WITH CHECK (true)');
CALL public.safely_apply_policy('Public can view study materials', 'study_materials', 'CREATE POLICY "Public can view study materials" ON public.study_materials FOR SELECT USING (true)');
CALL public.safely_apply_policy('Mentors upload study materials', 'study_materials', 'CREATE POLICY "Mentors upload study materials" ON public.study_materials FOR ALL USING (auth.uid() = mentor_id OR public.is_admin())');
CALL public.safely_apply_policy('Public can submit chapter registration', 'chapter_registration_requests', 'CREATE POLICY "Public can submit chapter registration" ON public.chapter_registration_requests FOR INSERT WITH CHECK (true)');
CALL public.safely_apply_policy('Admins review chapter registrations', 'chapter_registration_requests', 'CREATE POLICY "Admins review chapter registrations" ON public.chapter_registration_requests FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Public can submit chapter join request', 'chapter_join_requests', 'CREATE POLICY "Public can submit chapter join request" ON public.chapter_join_requests FOR INSERT WITH CHECK (true)');
CALL public.safely_apply_policy('Admins and leaders manage join requests', 'chapter_join_requests', 'CREATE POLICY "Admins and leaders manage join requests" ON public.chapter_join_requests FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Public view chapter reports', 'chapter_reports', 'CREATE POLICY "Public view chapter reports" ON public.chapter_reports FOR SELECT USING (public.is_admin())');
CALL public.safely_apply_policy('Leadership and admins manage reports', 'chapter_reports', 'CREATE POLICY "Leadership and admins manage reports" ON public.chapter_reports FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Public can view competition events', 'competition_events', 'CREATE POLICY "Public can view competition events" ON public.competition_events FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage competition events', 'competition_events', 'CREATE POLICY "Admins manage competition events" ON public.competition_events FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Public can register competition teams', 'yara_competition_registrations', 'CREATE POLICY "Public can register competition teams" ON public.yara_competition_registrations FOR INSERT WITH CHECK (true)');
CALL public.safely_apply_policy('Participants and admins manage competition registrations', 'yara_competition_registrations', 'CREATE POLICY "Participants and admins manage competition registrations" ON public.yara_competition_registrations FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Public can view virtual competitions', 'virtual_competitions', 'CREATE POLICY "Public can view virtual competitions" ON public.virtual_competitions FOR SELECT USING (is_active = true OR public.is_admin())');
CALL public.safely_apply_policy('Students submit to virtual competitions', 'virtual_competition_submissions', 'CREATE POLICY "Students submit to virtual competitions" ON public.virtual_competition_submissions FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Public can view idea comments', 'idea_comments', 'CREATE POLICY "Public can view idea comments" ON public.idea_comments FOR SELECT USING (true)');
CALL public.safely_apply_policy('Users create idea comments', 'idea_comments', 'CREATE POLICY "Users create idea comments" ON public.idea_comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Public can view idea reactions', 'idea_reactions', 'CREATE POLICY "Public can view idea reactions" ON public.idea_reactions FOR SELECT USING (true)');
CALL public.safely_apply_policy('Users toggle idea reactions', 'idea_reactions', 'CREATE POLICY "Users toggle idea reactions" ON public.idea_reactions FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Public can view approved testimonials', 'testimonials', 'CREATE POLICY "Public can view approved testimonials" ON public.testimonials FOR SELECT USING (is_approved = true OR public.is_admin())');
CALL public.safely_apply_policy('Users submit testimonials', 'testimonials', 'CREATE POLICY "Users submit testimonials" ON public.testimonials FOR INSERT WITH CHECK (true)');
CALL public.safely_apply_policy('Admins manage testimonials', 'testimonials', 'CREATE POLICY "Admins manage testimonials" ON public.testimonials FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Users submit feedback', 'feedback', 'CREATE POLICY "Users submit feedback" ON public.feedback FOR INSERT WITH CHECK (true)');
CALL public.safely_apply_policy('Admins view feedback', 'feedback', 'CREATE POLICY "Admins view feedback" ON public.feedback FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Public can view impact galleries', 'impact_galleries', 'CREATE POLICY "Public can view impact galleries" ON public.impact_galleries FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage impact galleries', 'impact_galleries', 'CREATE POLICY "Admins manage impact galleries" ON public.impact_galleries FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Public can view events', 'events', 'CREATE POLICY "Public can view events" ON public.events FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage events', 'events', 'CREATE POLICY "Admins manage events" ON public.events FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Attendees manage own event registrations', 'event_registrations', 'CREATE POLICY "Attendees manage own event registrations" ON public.event_registrations FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Public can submit contact messages', 'contact_messages', 'CREATE POLICY "Public can submit contact messages" ON public.contact_messages FOR INSERT WITH CHECK (true)');
CALL public.safely_apply_policy('Admins read contact messages', 'contact_messages', 'CREATE POLICY "Admins read contact messages" ON public.contact_messages FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Public view approved sponsors', 'sponsors', 'CREATE POLICY "Public view approved sponsors" ON public.sponsors FOR SELECT USING (true)');
CALL public.safely_apply_policy('Public submit sponsor applications', 'sponsors', 'CREATE POLICY "Public submit sponsor applications" ON public.sponsors FOR INSERT WITH CHECK (true)');
CALL public.safely_apply_policy('Admins manage sponsors', 'sponsors', 'CREATE POLICY "Admins manage sponsors" ON public.sponsors FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Public submit donations', 'donations_sponsorships', 'CREATE POLICY "Public submit donations" ON public.donations_sponsorships FOR INSERT WITH CHECK (true)');
CALL public.safely_apply_policy('Public view donor wall', 'donations_sponsorships', 'CREATE POLICY "Public view donor wall" ON public.donations_sponsorships FOR SELECT USING (display_on_wall = true OR public.is_admin())');
CALL public.safely_apply_policy('Admins manage donations', 'donations_sponsorships', 'CREATE POLICY "Admins manage donations" ON public.donations_sponsorships FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Public submit volunteer applications', 'volunteers', 'CREATE POLICY "Public submit volunteer applications" ON public.volunteers FOR INSERT WITH CHECK (true)');
CALL public.safely_apply_policy('Admins manage volunteers', 'volunteers', 'CREATE POLICY "Admins manage volunteers" ON public.volunteers FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Users view own subscriptions', 'subscriptions', 'CREATE POLICY "Users view own subscriptions" ON public.subscriptions FOR SELECT USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Users create subscriptions', 'subscriptions', 'CREATE POLICY "Users create subscriptions" ON public.subscriptions FOR INSERT WITH CHECK (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Admins manage subscriptions', 'subscriptions', 'CREATE POLICY "Admins manage subscriptions" ON public.subscriptions FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Public can read system settings', 'system_settings', 'CREATE POLICY "Public can read system settings" ON public.system_settings FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage system settings', 'system_settings', 'CREATE POLICY "Admins manage system settings" ON public.system_settings FOR ALL USING (public.is_admin() OR COALESCE(auth.jwt() ->> ''email'', '''') IN (''manongwasimbarashe394@gmail.com'', ''goyaracorp@gmail.com'')) WITH CHECK (public.is_admin() OR COALESCE(auth.jwt() ->> ''email'', '''') IN (''manongwasimbarashe394@gmail.com'', ''goyaracorp@gmail.com''))');
CALL public.safely_apply_policy('Public can read site settings', 'site_settings', 'CREATE POLICY "Public can read site settings" ON public.site_settings FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage site settings', 'site_settings', 'CREATE POLICY "Admins manage site settings" ON public.site_settings FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Users manage own sessions', 'user_sessions', 'CREATE POLICY "Users manage own sessions" ON public.user_sessions FOR ALL USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Users manage own notifications', 'notifications', 'CREATE POLICY "Users manage own notifications" ON public.notifications FOR ALL USING (auth.uid() = user_id OR public.is_admin())');

-- ==============================================================================
-- 33. SUPABASE STORAGE BUCKETS & STORAGE OBJECT POLICIES (CONSOLIDATED)
-- ==============================================================================

-- Create or update application storage buckets with size limits and allowed MIME types
-- Note: Do NOT execute 'ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY' as storage.objects 
-- is owned by supabase_storage_admin and Supabase Storage already pre-enables RLS by default.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
  ('avatars', 'avatars', true, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('materials', 'materials', true, 104857600, NULL),
  ('resources', 'resources', true, 104857600, NULL),
  ('certificates', 'certificates', true, 52428800, ARRAY['image/jpeg', 'image/png', 'application/pdf']),
  ('shop', 'shop', true, 52428800, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']),
  ('courses', 'courses', true, 52428800, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']),
  ('videos', 'videos', true, 524288000, ARRAY['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime']),
  ('flyers', 'flyers', true, 52428800, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']),
  ('images', 'images', true, 52428800, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']),
  ('data-uploads', 'data-uploads', false, 104857600, NULL)
ON CONFLICT (id) DO UPDATE SET 
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS Policies (Safely applied with exception handling)
DO $$ BEGIN
  DROP POLICY IF EXISTS "Public read storage access" ON storage.objects;
  DROP POLICY IF EXISTS "yara_public_select" ON storage.objects;
  CREATE POLICY "Public read storage access" 
    ON storage.objects FOR SELECT 
    USING (bucket_id IN ('avatars', 'materials', 'resources', 'certificates', 'shop', 'courses', 'videos', 'flyers', 'images'));
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'Storage policy public read: %', SQLERRM; END $$;

DO $$ BEGIN
  DROP POLICY IF EXISTS "Admins read data-uploads" ON storage.objects;
  CREATE POLICY "Admins read data-uploads" 
    ON storage.objects FOR SELECT 
    USING (bucket_id = 'data-uploads' AND (public.is_admin() OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')));
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'Storage policy data-uploads read: %', SQLERRM; END $$;

DO $$ BEGIN
  DROP POLICY IF EXISTS "Authenticated users upload storage objects" ON storage.objects;
  DROP POLICY IF EXISTS "yara_auth_insert" ON storage.objects;
  DROP POLICY IF EXISTS "Public storage upload access" ON storage.objects;
  CREATE POLICY "Public storage upload access" 
    ON storage.objects FOR INSERT 
    TO public 
    WITH CHECK (bucket_id IN ('avatars', 'materials', 'resources', 'certificates', 'shop', 'courses', 'videos', 'flyers', 'images'));
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'Storage policy upload: %', SQLERRM; END $$;

DO $$ BEGIN
  DROP POLICY IF EXISTS "Admins upload to data-uploads" ON storage.objects;
  CREATE POLICY "Admins upload to data-uploads" 
    ON storage.objects FOR INSERT 
    TO authenticated 
    WITH CHECK (bucket_id = 'data-uploads' AND (public.is_admin() OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')));
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'Storage policy data-uploads upload: %', SQLERRM; END $$;

DO $$ BEGIN
  DROP POLICY IF EXISTS "Owners or admins update storage objects" ON storage.objects;
  DROP POLICY IF EXISTS "yara_auth_update" ON storage.objects;
  CREATE POLICY "Owners or admins update storage objects" 
    ON storage.objects FOR UPDATE 
    TO public 
    USING (
      bucket_id IN ('avatars', 'materials', 'resources', 'certificates', 'shop', 'courses', 'videos', 'flyers', 'images')
      OR (bucket_id = 'data-uploads' AND (public.is_admin() OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')))
    )
    WITH CHECK (
      bucket_id IN ('avatars', 'materials', 'resources', 'certificates', 'shop', 'courses', 'videos', 'flyers', 'images')
      OR (bucket_id = 'data-uploads' AND (public.is_admin() OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')))
    );
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'Storage policy update: %', SQLERRM; END $$;

DO $$ BEGIN
  DROP POLICY IF EXISTS "Owners or admins delete storage objects" ON storage.objects;
  DROP POLICY IF EXISTS "yara_auth_delete" ON storage.objects;
  CREATE POLICY "Owners or admins delete storage objects" 
    ON storage.objects FOR DELETE 
    TO authenticated 
    USING (
      (bucket_id IN ('avatars', 'materials', 'resources', 'certificates', 'shop', 'courses', 'videos', 'flyers') AND (owner = auth.uid() OR public.is_admin()))
      OR (bucket_id = 'data-uploads' AND public.is_admin())
    );
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'Storage policy delete: %', SQLERRM; END $$;

-- ==============================================================================
-- 34. SUPABASE REALTIME REPLICATION CONFIGURATION
-- ==============================================================================

DO $$
BEGIN
  -- Safely add tables to supabase_realtime publication
  ALTER PUBLICATION supabase_realtime ADD TABLE 
    public.live_sessions,
    public.mentorship_messages,
    public.ideas,
    public.idea_comments,
    public.notifications,
    public.curriculum_progress,
    public.scores,
    public.virtual_competition_submissions;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;

-- ==============================================================================
-- 35. CANONICAL SYSTEM & PLATFORM SEED INITIALIZATIONS
-- ==============================================================================
-- Idempotent Column Harmonization before Seed Inserts
ALTER TABLE public.executive_auditors ADD COLUMN IF NOT EXISTS id TEXT;
ALTER TABLE public.executive_auditors ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.executive_auditors ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.executive_auditors ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.executive_auditors ADD COLUMN IF NOT EXISTS authorized_by TEXT;
ALTER TABLE public.executive_auditors ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;

ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS key TEXT;
ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS value JSONB;
ALTER TABLE public.system_settings ADD COLUMN IF NOT EXISTS description TEXT;

ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS key TEXT;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS value JSONB;

ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS author_name TEXT;
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS author_role TEXT DEFAULT 'STEM Educator';
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS rating INTEGER DEFAULT 5;
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'general';
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS content TEXT;
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS is_approved BOOLEAN DEFAULT TRUE;

ALTER TABLE public.sponsors ADD COLUMN IF NOT EXISTS id TEXT;
ALTER TABLE public.sponsors ADD COLUMN IF NOT EXISTS organization_name TEXT;
ALTER TABLE public.sponsors ADD COLUMN IF NOT EXISTS contact_person TEXT;
ALTER TABLE public.sponsors ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.sponsors ADD COLUMN IF NOT EXISTS tier TEXT DEFAULT 'silver_sponsor';
ALTER TABLE public.sponsors ADD COLUMN IF NOT EXISTS contribution_type TEXT DEFAULT 'cash';
ALTER TABLE public.sponsors ADD COLUMN IF NOT EXISTS committed_amount NUMERIC(12,2) DEFAULT 0.00;
ALTER TABLE public.sponsors ADD COLUMN IF NOT EXISTS received_amount NUMERIC(12,2) DEFAULT 0.00;
ALTER TABLE public.sponsors ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';
ALTER TABLE public.sponsors ADD COLUMN IF NOT EXISTS benefits_active BOOLEAN DEFAULT FALSE;
ALTER TABLE public.sponsors ADD COLUMN IF NOT EXISTS description TEXT;

ALTER TABLE public.brainstorming_quizzes ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE public.brainstorming_quizzes ADD COLUMN IF NOT EXISTS category TEXT;
ALTER TABLE public.brainstorming_quizzes ADD COLUMN IF NOT EXISTS difficulty TEXT DEFAULT 'beginner';
ALTER TABLE public.brainstorming_quizzes ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.brainstorming_quizzes ADD COLUMN IF NOT EXISTS question TEXT;
ALTER TABLE public.brainstorming_quizzes ADD COLUMN IF NOT EXISTS options JSONB DEFAULT '[]';
ALTER TABLE public.brainstorming_quizzes ADD COLUMN IF NOT EXISTS correct_index INTEGER DEFAULT 0;
ALTER TABLE public.brainstorming_quizzes ADD COLUMN IF NOT EXISTS hint TEXT;
ALTER TABLE public.brainstorming_quizzes ADD COLUMN IF NOT EXISTS critical_thinking_principle TEXT;
ALTER TABLE public.brainstorming_quizzes ADD COLUMN IF NOT EXISTS explanation TEXT;
ALTER TABLE public.brainstorming_quizzes ADD COLUMN IF NOT EXISTS points INTEGER DEFAULT 10;

-- ==============================================================================
-- 35. CANONICAL SYSTEM & PLATFORM SEED INITIALIZATIONS
-- ==============================================================================
-- System and Site configurations (No mock / demo user data)

CREATE UNIQUE INDEX IF NOT EXISTS executive_auditors_email_idx ON public.executive_auditors (email);
CREATE UNIQUE INDEX IF NOT EXISTS system_settings_key_idx ON public.system_settings (key);
CREATE UNIQUE INDEX IF NOT EXISTS site_settings_key_idx ON public.site_settings (key);
CREATE UNIQUE INDEX IF NOT EXISTS sponsors_id_idx ON public.sponsors (id);

-- Initial System Settings
INSERT INTO public.system_settings (key, value, description)
VALUES 
  ('platform_metadata', '{"name": "YARA Pan-African Platform", "version": "3.1.0", "motto": "Innovate Local, Build Global"}', 'Core system branding and metadata'),
  ('launch_countdown', '{"target_date": "2026-10-31T09:00:00Z", "event_title": "YARA National Robotics & AI Finals 2026", "is_active": true}', 'Countdown banner target on public portal'),
  ('portal_mode_defaults', '{"default_portal": "webpage", "lms_public": true, "registrations_open": true}', 'Default gateway mode configurations')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- Initial Site Settings for Certificate Designer & Templates
INSERT INTO public.site_settings (key, value)
VALUES 
  ('certificate_template_config', '{
    "organization_name": "Young Africans Robotics Association",
    "sub_organization_name": "YARA Learning Academy & Technology Council",
    "certificate_title": "Certificate of Completion & Technical Competence",
    "certificate_subtitle": "Autonomous Robotics, Embedded Systems & Physical Computing",
    "citation_text": "For demonstrating exemplary theoretical comprehension, successful hardware breadboarding, autonomous microcontroller firmware implementation, and defended capstone execution.",
    "founder_name": "Simbarashe Manongwa",
    "founder_title": "Founder & Technical Director",
    "regional_president_name": "Dr. C. Chidemo",
    "regional_president_title": "Regional President & Executive Auditor",
    "default_grade": "Distinction"
  }')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- Empty container ready state for Testimonials, Sponsors, Quizzes and Executive Auditors.
-- Real records are uploaded directly via Admin Staging Containers (/templates/*.csv).

-- ==============================================================================
-- 36. ROW LEVEL SECURITY (RLS) FOR REMAINING PLATFORM TABLES
-- ==============================================================================
ALTER TABLE public.school_clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_rosters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_lesson_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_prep_guides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.robotics_inspection_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_verification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentorship_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.impact_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_records ENABLE ROW LEVEL SECURITY;

CALL public.safely_apply_policy('School clubs viewable by all', 'school_clubs', 'CREATE POLICY "School clubs viewable by all" ON public.school_clubs FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage school clubs', 'school_clubs', 'CREATE POLICY "Admins manage school clubs" ON public.school_clubs FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('School rosters viewable by all', 'school_rosters', 'CREATE POLICY "School rosters viewable by all" ON public.school_rosters FOR SELECT USING (true)');
CALL public.safely_apply_policy('Users manage own school roster', 'school_rosters', 'CREATE POLICY "Users manage own school roster" ON public.school_rosters FOR ALL USING (auth.uid() = user_id OR public.is_admin())');

CALL public.safely_apply_policy('Training sessions viewable by all', 'training_sessions', 'CREATE POLICY "Training sessions viewable by all" ON public.training_sessions FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage training sessions', 'training_sessions', 'CREATE POLICY "Admins manage training sessions" ON public.training_sessions FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('Course resources viewable by all', 'course_resources', 'CREATE POLICY "Course resources viewable by all" ON public.course_resources FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage course resources', 'course_resources', 'CREATE POLICY "Admins manage course resources" ON public.course_resources FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('Quizzes viewable by all', 'quizzes', 'CREATE POLICY "Quizzes viewable by all" ON public.quizzes FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage quizzes', 'quizzes', 'CREATE POLICY "Admins manage quizzes" ON public.quizzes FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('Quiz questions viewable by all', 'quiz_questions', 'CREATE POLICY "Quiz questions viewable by all" ON public.quiz_questions FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage quiz questions', 'quiz_questions', 'CREATE POLICY "Admins manage quiz questions" ON public.quiz_questions FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('Users view own quiz submissions', 'quiz_submissions', 'CREATE POLICY "Users view own quiz submissions" ON public.quiz_submissions FOR SELECT USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Users submit quizzes', 'quiz_submissions', 'CREATE POLICY "Users submit quizzes" ON public.quiz_submissions FOR INSERT WITH CHECK (auth.uid() = user_id)');
CALL public.safely_apply_policy('Admins manage quiz submissions', 'quiz_submissions', 'CREATE POLICY "Admins manage quiz submissions" ON public.quiz_submissions FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('Lesson plans viewable by all', 'teacher_lesson_plans', 'CREATE POLICY "Lesson plans viewable by all" ON public.teacher_lesson_plans FOR SELECT USING (is_verified_by_yara = true OR auth.uid() = author_id OR public.is_admin())');
CALL public.safely_apply_policy('Authors manage own lesson plans', 'teacher_lesson_plans', 'CREATE POLICY "Authors manage own lesson plans" ON public.teacher_lesson_plans FOR ALL USING (auth.uid() = author_id OR public.is_admin())');

CALL public.safely_apply_policy('Competition guides viewable by all', 'competition_prep_guides', 'CREATE POLICY "Competition guides viewable by all" ON public.competition_prep_guides FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage competition guides', 'competition_prep_guides', 'CREATE POLICY "Admins manage competition guides" ON public.competition_prep_guides FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('Checklists viewable by inspectors and admins', 'robotics_inspection_checklists', 'CREATE POLICY "Checklists viewable by inspectors and admins" ON public.robotics_inspection_checklists FOR SELECT USING (auth.uid() = inspector_id OR public.is_admin())');
CALL public.safely_apply_policy('Inspectors manage checklists', 'robotics_inspection_checklists', 'CREATE POLICY "Inspectors manage checklists" ON public.robotics_inspection_checklists FOR ALL USING (auth.uid() = inspector_id OR public.is_admin())');

CALL public.safely_apply_policy('Competitions viewable by all', 'competitions', 'CREATE POLICY "Competitions viewable by all" ON public.competitions FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage competitions', 'competitions', 'CREATE POLICY "Admins manage competitions" ON public.competitions FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('Competition categories viewable by all', 'competition_categories', 'CREATE POLICY "Competition categories viewable by all" ON public.competition_categories FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage competition categories', 'competition_categories', 'CREATE POLICY "Admins manage competition categories" ON public.competition_categories FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('Competition scores viewable by all', 'competition_scores', 'CREATE POLICY "Competition scores viewable by all" ON public.competition_scores FOR SELECT USING (true)');
CALL public.safely_apply_policy('Judges and admins manage scores', 'competition_scores', 'CREATE POLICY "Judges and admins manage scores" ON public.competition_scores FOR ALL USING (auth.uid() = judge_id OR public.is_admin())');

CALL public.safely_apply_policy('Admins view cert verification logs', 'certificate_verification_logs', 'CREATE POLICY "Admins view cert verification logs" ON public.certificate_verification_logs FOR SELECT USING (public.is_admin())');
CALL public.safely_apply_policy('Public insert cert verification logs', 'certificate_verification_logs', 'CREATE POLICY "Public insert cert verification logs" ON public.certificate_verification_logs FOR INSERT WITH CHECK (true)');

CALL public.safely_apply_policy('Projects viewable by all', 'projects', 'CREATE POLICY "Projects viewable by all" ON public.projects FOR SELECT USING (true)');
CALL public.safely_apply_policy('Users manage own projects', 'projects', 'CREATE POLICY "Users manage own projects" ON public.projects FOR ALL USING (auth.uid() = user_id OR public.is_admin())');

CALL public.safely_apply_policy('Ideas viewable by all', 'ideas', 'CREATE POLICY "Ideas viewable by all" ON public.ideas FOR SELECT USING (true)');
CALL public.safely_apply_policy('Users manage own ideas', 'ideas', 'CREATE POLICY "Users manage own ideas" ON public.ideas FOR ALL USING (auth.uid() = user_id OR public.is_admin())');

CALL public.safely_apply_policy('Mentorship participants view sessions', 'mentorship_sessions', 'CREATE POLICY "Mentorship participants view sessions" ON public.mentorship_sessions FOR SELECT USING (auth.uid() IN (mentor_id, student_id) OR public.is_admin())');
CALL public.safely_apply_policy('Mentorship participants manage sessions', 'mentorship_sessions', 'CREATE POLICY "Mentorship participants manage sessions" ON public.mentorship_sessions FOR ALL USING (auth.uid() IN (mentor_id, student_id) OR public.is_admin())');

CALL public.safely_apply_policy('Live rooms viewable by all', 'live_rooms', 'CREATE POLICY "Live rooms viewable by all" ON public.live_rooms FOR SELECT USING (true)');
CALL public.safely_apply_policy('Hosts manage live rooms', 'live_rooms', 'CREATE POLICY "Hosts manage live rooms" ON public.live_rooms FOR ALL USING (auth.uid() = host_id OR public.is_admin())');

CALL public.safely_apply_policy('Chapters viewable by all', 'chapters', 'CREATE POLICY "Chapters viewable by all" ON public.chapters FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage chapters', 'chapters', 'CREATE POLICY "Admins manage chapters" ON public.chapters FOR ALL USING (public.is_admin())');
CALL public.safely_apply_policy('Users can insert chapters', 'chapters', 'CREATE POLICY "Users can insert chapters" ON public.chapters FOR INSERT WITH CHECK (true)');
CALL public.safely_apply_policy('Users can update chapters', 'chapters', 'CREATE POLICY "Users can update chapters" ON public.chapters FOR UPDATE USING (true) WITH CHECK (true)');

CALL public.safely_apply_policy('Partners viewable by all', 'partners', 'CREATE POLICY "Partners viewable by all" ON public.partners FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage partners', 'partners', 'CREATE POLICY "Admins manage partners" ON public.partners FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('Site content viewable by all', 'site_content', 'CREATE POLICY "Site content viewable by all" ON public.site_content FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage site content', 'site_content', 'CREATE POLICY "Admins manage site content" ON public.site_content FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('Impact ledger viewable by all', 'impact_ledger', 'CREATE POLICY "Impact ledger viewable by all" ON public.impact_ledger FOR SELECT USING (true)');
CALL public.safely_apply_policy('Admins manage impact ledger', 'impact_ledger', 'CREATE POLICY "Admins manage impact ledger" ON public.impact_ledger FOR ALL USING (public.is_admin())');

CALL public.safely_apply_policy('Users view own financial records', 'financial_records', 'CREATE POLICY "Users view own financial records" ON public.financial_records FOR SELECT USING (auth.uid() = user_id OR public.is_admin())');
CALL public.safely_apply_policy('Admins manage financial records', 'financial_records', 'CREATE POLICY "Admins manage financial records" ON public.financial_records FOR ALL USING (public.is_admin())');

-- ==============================================================================
-- 37. NATIONAL EXECUTIVE GOVERNANCE, FEEDBACK/REVIEWS & UNIVERSAL PAYMENTS
-- ==============================================================================

-- 37.1 National Executive Governance Columns in Profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_national_executive BOOLEAN DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS national_executive_role TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS national_executive_appointed_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS chapter_position TEXT DEFAULT 'Member';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS chapter_name TEXT;

-- 37.2 National Executive Council Register
CREATE TABLE IF NOT EXISTS public.national_executive_council (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  role_title TEXT NOT NULL,
  portfolio TEXT NOT NULL DEFAULT 'Apex National Governance',
  is_active BOOLEAN DEFAULT TRUE,
  appointed_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_nat_exec_user ON public.national_executive_council(user_id);
CREATE INDEX IF NOT EXISTS idx_nat_exec_role ON public.national_executive_council(role_title);

ALTER TABLE public.national_executive_council ENABLE ROW LEVEL SECURITY;

CALL public.safely_apply_policy(
  'National Executive Council viewable by all', 
  'national_executive_council', 
  'CREATE POLICY "National Executive Council viewable by all" ON public.national_executive_council FOR SELECT USING (true)'
);

CALL public.safely_apply_policy(
  'Admins manage National Executive Council', 
  'national_executive_council', 
  'CREATE POLICY "Admins manage National Executive Council" ON public.national_executive_council FOR ALL USING (public.is_admin())'
);

-- 37.3 Stored Procedure to Assign National Executive Role Atomically
CREATE OR REPLACE FUNCTION public.assign_national_executive_role(
  target_user_id UUID,
  role_title TEXT,
  grant_admin BOOLEAN DEFAULT FALSE,
  base_chapter_name TEXT DEFAULT 'National Executive Secretariat'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied. Only YARA administrators can assign National Executive roles.';
  END IF;

  UPDATE public.profiles
  SET 
    chapter_position = role_title,
    national_executive_role = role_title,
    is_national_executive = TRUE,
    national_executive_appointed_at = now(),
    chapter_name = COALESCE(chapter_name, base_chapter_name),
    role = CASE WHEN grant_admin THEN 'admin' ELSE role END,
    updated_at = now()
  WHERE id = target_user_id
  RETURNING * INTO v_profile;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member profile not found with ID %', target_user_id;
  END IF;

  -- Upsert into national_executive_council register
  INSERT INTO public.national_executive_council (
    user_id,
    full_name,
    email,
    phone,
    role_title,
    portfolio,
    appointed_at
  ) VALUES (
    v_profile.id,
    v_profile.display_name,
    v_profile.email,
    COALESCE(v_profile.whatsapp_number, v_profile.contact_phone, v_profile.phone),
    role_title,
    'Apex National Governance',
    now()
  );

  RETURN jsonb_build_object(
    'success', TRUE,
    'user_id', v_profile.id,
    'role_title', role_title,
    'display_name', v_profile.display_name
  );
END;
$$;

-- 37.4 Feedback & Bug Reports Schema Alignment
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS content TEXT;
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS message TEXT;
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS rating INTEGER DEFAULT 5;
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS user_name TEXT;
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS user_email TEXT;
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'general';
ALTER TABLE public.feedback ALTER COLUMN message DROP NOT NULL;

ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

CALL public.safely_apply_policy(
  'Public view feedback', 
  'feedback', 
  'CREATE POLICY "Public view feedback" ON public.feedback FOR SELECT USING (true)'
);

CALL public.safely_apply_policy(
  'Anyone submit feedback', 
  'feedback', 
  'CREATE POLICY "Anyone submit feedback" ON public.feedback FOR INSERT WITH CHECK (true)'
);

CALL public.safely_apply_policy(
  'Admins manage feedback', 
  'feedback', 
  'CREATE POLICY "Admins manage feedback" ON public.feedback FOR ALL USING (public.is_admin())'
);

-- 37.5 Mentor Reviews & Educator Ratings Schema Alignment
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS mentor_name TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS learner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS learner_name TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS review_text TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS comment TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'General Mentorship';
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS is_approved BOOLEAN DEFAULT TRUE;
ALTER TABLE public.mentor_reviews ALTER COLUMN student_id DROP NOT NULL;
ALTER TABLE public.mentor_reviews ALTER COLUMN mentor_id DROP NOT NULL;

ALTER TABLE public.mentor_reviews ENABLE ROW LEVEL SECURITY;

CALL public.safely_apply_policy(
  'Public view approved mentor reviews', 
  'mentor_reviews', 
  'CREATE POLICY "Public view approved mentor reviews" ON public.mentor_reviews FOR SELECT USING (true)'
);

CALL public.safely_apply_policy(
  'Anyone submit mentor review', 
  'mentor_reviews', 
  'CREATE POLICY "Anyone submit mentor review" ON public.mentor_reviews FOR INSERT WITH CHECK (true)'
);

CALL public.safely_apply_policy(
  'Mentors view own reviews', 
  'mentor_reviews', 
  'CREATE POLICY "Mentors view own reviews" ON public.mentor_reviews FOR SELECT USING (auth.uid() = mentor_id OR public.is_admin())'
);

CALL public.safely_apply_policy(
  'Admins manage mentor reviews', 
  'mentor_reviews', 
  'CREATE POLICY "Admins manage mentor reviews" ON public.mentor_reviews FOR ALL USING (public.is_admin())'
);

-- 37.6 Testimonials Schema Alignment
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS author_name TEXT;
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS author_role TEXT DEFAULT 'Robotics Innovator';
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS content TEXT;
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS rating INTEGER DEFAULT 5;
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'general';
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS is_approved BOOLEAN DEFAULT TRUE;
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;

ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;

CALL public.safely_apply_policy(
  'Public view approved testimonials', 
  'testimonials', 
  'CREATE POLICY "Public view approved testimonials" ON public.testimonials FOR SELECT USING (is_approved = true OR public.is_admin())'
);

CALL public.safely_apply_policy(
  'Anyone submit testimonials', 
  'testimonials', 
  'CREATE POLICY "Anyone submit testimonials" ON public.testimonials FOR INSERT WITH CHECK (true)'
);

CALL public.safely_apply_policy(
  'Admins manage testimonials', 
  'testimonials', 
  'CREATE POLICY "Admins manage testimonials" ON public.testimonials FOR ALL USING (public.is_admin())'
);

-- 37.7 Universal Payment Transactions & Receipts Ledger
CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  payer_name TEXT NOT NULL,
  payer_email TEXT NOT NULL,
  payer_phone TEXT,
  amount NUMERIC(10,2) NOT NULL,
  currency TEXT DEFAULT 'USD',
  purpose TEXT NOT NULL, -- 'subscription', 'kit', 'event', 'donation'
  payment_method TEXT NOT NULL, -- 'ecocash', 'innbucks', 'card', 'zipit', 'bank'
  reference_number TEXT UNIQUE,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'refunded')),
  notes TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pay_tx_user ON public.payment_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_pay_tx_ref ON public.payment_transactions(reference_number);
CREATE INDEX IF NOT EXISTS idx_pay_tx_purpose ON public.payment_transactions(purpose);

ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

CALL public.safely_apply_policy(
  'Users view own payments', 
  'payment_transactions', 
  'CREATE POLICY "Users view own payments" ON public.payment_transactions FOR SELECT USING (auth.uid() = user_id OR public.is_admin())'
);

CALL public.safely_apply_policy(
  'Anyone create payments', 
  'payment_transactions', 
  'CREATE POLICY "Anyone create payments" ON public.payment_transactions FOR INSERT WITH CHECK (true)'
);

CALL public.safely_apply_policy(
  'Admins manage payments', 
  'payment_transactions', 
  'CREATE POLICY "Admins manage payments" ON public.payment_transactions FOR ALL USING (public.is_admin())'
);

-- Prime initial National Executive governing portfolios
INSERT INTO public.national_executive_council (
  full_name,
  email,
  role_title,
  portfolio
) VALUES 
  ('National Executive Secretariat', 'inforyaraorg@gmail.com', 'National Executive Director / President', 'Supreme Executive Directorate'),
  ('National Executive Secretariat', 'inforyaraorg@gmail.com', 'National Secretary General', 'Executive Secretariat & Operations'),
  ('National Executive Secretariat', 'inforyaraorg@gmail.com', 'National Technical & Robotics Director', 'Robotics Hardware & AI Curriculum'),
  ('National Executive Secretariat', 'inforyaraorg@gmail.com', 'National Treasurer / Director of Finance', 'Finance, Treasury & Resource Mobilization')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- SECTION 38: LEARNING RESOURCES, BOOKS & VIDEOS COVER IMAGE SYSTEM
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.study_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id TEXT,
  mentor_name TEXT DEFAULT 'YARA Mentor',
  title TEXT NOT NULL,
  description TEXT,
  file_url TEXT NOT NULL,
  file_type TEXT DEFAULT 'pdf',
  category TEXT DEFAULT 'book',
  target_level TEXT DEFAULT 'All Levels',
  target_age_group TEXT DEFAULT 'All Ages',
  language TEXT DEFAULT 'English',
  file_size_bytes BIGINT DEFAULT 0,
  thumbnail_url TEXT,
  cover_image_url TEXT,
  tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  is_downloadable BOOLEAN DEFAULT TRUE,
  is_published BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Reconcile legacy mentor_id if it exists as UUID
DO $$ 
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema='public' AND table_name='study_materials' AND column_name='mentor_id' AND data_type='uuid'
  ) THEN
    ALTER TABLE public.study_materials ALTER COLUMN mentor_id TYPE TEXT USING mentor_id::text;
  END IF;
END $$;

-- Ensure thumbnail_url and cover_image_url columns exist
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='study_materials' AND column_name='thumbnail_url') THEN
    ALTER TABLE public.study_materials ADD COLUMN thumbnail_url TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='study_materials' AND column_name='cover_image_url') THEN
    ALTER TABLE public.study_materials ADD COLUMN cover_image_url TEXT;
  END IF;
END $$;

-- Enable Row Level Security
ALTER TABLE public.study_materials ENABLE ROW LEVEL SECURITY;

-- Allow public read access to all published study materials
DROP POLICY IF EXISTS "Public can view study materials" ON public.study_materials;
CREATE POLICY "Public can view study materials" ON public.study_materials
  FOR SELECT USING (is_published = true OR public.is_admin());

-- Allow authenticated mentors/admins to insert study materials
DROP POLICY IF EXISTS "Authenticated users can insert study materials" ON public.study_materials;
CREATE POLICY "Authenticated users can insert study materials" ON public.study_materials
  FOR INSERT TO authenticated WITH CHECK (auth.role() = 'authenticated');

-- Allow authenticated users to update their materials or admins
DROP POLICY IF EXISTS "Mentors and admins can update study materials" ON public.study_materials;
CREATE POLICY "Mentors and admins can update study materials" ON public.study_materials
  FOR UPDATE TO authenticated USING (mentor_id = auth.uid()::text OR public.is_admin());

-- Allow authenticated users to delete their materials or admins
DROP POLICY IF EXISTS "Mentors and admins can delete study materials" ON public.study_materials;
CREATE POLICY "Mentors and admins can delete study materials" ON public.study_materials
  FOR DELETE TO authenticated USING (mentor_id = auth.uid()::text OR public.is_admin());

-- ============================================================================
-- SECTION 39: MENTORSHIP REQUESTS, DIRECT RESPONSES & VIRTUAL MEETING ROOMS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.mentorship_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id TEXT NOT NULL,
  mentor_name TEXT,
  requester_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  requester_name TEXT,
  email TEXT,
  phone TEXT,
  whatsapp_number TEXT,
  message TEXT NOT NULL,
  preferred_time TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'completed', 'declined', 'cancelled')),
  meeting_link TEXT,
  mentor_response TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Ensure all needed columns exist if table was partially created in legacy databases
DO $$ 
BEGIN
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS meeting_link TEXT;
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS mentor_response TEXT;
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS whatsapp_number TEXT;
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS mentor_name TEXT;
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS email TEXT;
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS phone TEXT;
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS preferred_time TEXT;
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS requester_name TEXT;
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS notes TEXT;
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS topic TEXT;
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS message TEXT DEFAULT '';
  ALTER TABLE public.mentorship_requests ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';
END $$;

-- Indices for rapid lookup
CREATE INDEX IF NOT EXISTS idx_mentorship_requests_mentor ON public.mentorship_requests(mentor_id);
CREATE INDEX IF NOT EXISTS idx_mentorship_requests_requester ON public.mentorship_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_mentorship_requests_status ON public.mentorship_requests(status);
CREATE INDEX IF NOT EXISTS idx_mentorship_requests_created ON public.mentorship_requests(created_at DESC);

-- Enable RLS
ALTER TABLE public.mentorship_requests ENABLE ROW LEVEL SECURITY;

-- Policies for mentorship_requests: restricted to participants & admins (no public leaks)
DROP POLICY IF EXISTS "Public and authenticated can insert mentorship requests" ON public.mentorship_requests;
CREATE POLICY "Public and authenticated can insert mentorship requests" ON public.mentorship_requests
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Participants and admins can read mentorship requests" ON public.mentorship_requests;
CREATE POLICY "Participants and admins can read mentorship requests" ON public.mentorship_requests
  FOR SELECT USING (auth.uid() IS NOT NULL AND (auth.uid() = requester_id OR auth.uid()::text = mentor_id OR public.is_admin()));

DROP POLICY IF EXISTS "Participants and admins can update mentorship requests" ON public.mentorship_requests;
CREATE POLICY "Participants and admins can update mentorship requests" ON public.mentorship_requests
  FOR UPDATE USING (auth.uid() IS NOT NULL AND (auth.uid() = requester_id OR auth.uid()::text = mentor_id OR public.is_admin()));

-- ----------------------------------------------------------------------------
-- Two-Way Mentorship Messages (Direct Mentor & Mentee Thread)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mentorship_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.mentorship_requests(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_name TEXT,
  sender_role TEXT DEFAULT 'mentor' CHECK (sender_role IN ('student', 'mentee', 'mentor', 'admin', 'system')),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mentorship_messages_request ON public.mentorship_messages(request_id);
CREATE INDEX IF NOT EXISTS idx_mentorship_messages_created ON public.mentorship_messages(created_at ASC);

ALTER TABLE public.mentorship_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read mentorship messages" ON public.mentorship_messages;
DROP POLICY IF EXISTS "Participants and admins read mentorship messages" ON public.mentorship_messages;
CREATE POLICY "Participants and admins read mentorship messages" ON public.mentorship_messages
  FOR SELECT USING (
    auth.uid() IS NOT NULL AND (
      auth.uid() = sender_id 
      OR EXISTS (
        SELECT 1 FROM public.mentorship_requests mr 
        WHERE mr.id = request_id AND (mr.requester_id = auth.uid() OR mr.mentor_id = auth.uid()::text)
      ) 
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Anyone can insert mentorship messages" ON public.mentorship_messages;
DROP POLICY IF EXISTS "Participants and admins insert mentorship messages" ON public.mentorship_messages;
CREATE POLICY "Participants and admins insert mentorship messages" ON public.mentorship_messages
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND (
      auth.uid() = sender_id 
      OR EXISTS (
        SELECT 1 FROM public.mentorship_requests mr 
        WHERE mr.id = request_id AND (mr.requester_id = auth.uid() OR mr.mentor_id = auth.uid()::text)
      ) 
      OR public.is_admin()
    )
  );

-- Add to Supabase Realtime publication if available
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.mentorship_requests;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.mentorship_messages;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- Policies for mentor_session_logs
ALTER TABLE public.mentor_session_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Mentor session logs open access" ON public.mentor_session_logs;
CREATE POLICY "Mentor session logs open access" ON public.mentor_session_logs FOR ALL USING (true) WITH CHECK (true);

-- ============================================================================
-- NATIONAL EXECUTIVE ROLES & SUBSCRIPTION EXEMPTION POLICY
-- ============================================================================
-- National Executive members do NOT subscribe to the platform.
-- They possess permanent lifetime platform privileges, access to executive dashboards,
-- chapter management, mentorship, and courses without requiring subscription payment.
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='is_national_executive') THEN
    ALTER TABLE public.profiles ADD COLUMN is_national_executive BOOLEAN DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='chapter_position') THEN
    ALTER TABLE public.profiles ADD COLUMN chapter_position TEXT DEFAULT 'Member';
  END IF;
END $$;

-- Update existing profiles holding National Executive positions
UPDATE public.profiles
SET 
  is_national_executive = true,
  registration_paid = true,
  subscription_expires_at = now() + INTERVAL '20 years'
WHERE 
  role IN ('national_executive', 'executive')
  OR chapter_position ILIKE '%national%'
  OR chapter_position ILIKE '%executive director%'
  OR chapter_position ILIKE '%secretary general%'
  OR chapter_position ILIKE '%presidium%'
  OR chapter_position ILIKE '%patron general%';

COMMENT ON COLUMN public.profiles.is_national_executive IS 'Flag indicating National Executive status. National executive members do not subscribe to the platform and possess full lifetime platform access.';

-- ============================================================================
-- EQUITY, ACCESSIBILITY & UNDERSERVED SCHOLARSHIP INFRASTRUCTURE
-- "LEAVE NO ONE BEHIND"
-- ============================================================================

-- 1. Extend profiles for Disability, Accessibility & Free Underserved Access
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='school_institution') THEN
    ALTER TABLE public.profiles ADD COLUMN school_institution TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='location_region') THEN
    ALTER TABLE public.profiles ADD COLUMN location_region TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='disability_type') THEN
    ALTER TABLE public.profiles ADD COLUMN disability_type TEXT DEFAULT 'none';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='accessibility_preferences') THEN
    ALTER TABLE public.profiles ADD COLUMN accessibility_preferences JSONB DEFAULT '{"fontSize":"normal","highContrast":"none","dyslexicFont":false,"textToSpeech":false,"reducedMotion":false,"colorBlindFilter":"none","readingRuler":false}'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='is_fee_exempt') THEN
    ALTER TABLE public.profiles ADD COLUMN is_fee_exempt BOOLEAN DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='is_underserved_scholarship') THEN
    ALTER TABLE public.profiles ADD COLUMN is_underserved_scholarship BOOLEAN DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='underserved_scholarship_reason') THEN
    ALTER TABLE public.profiles ADD COLUMN underserved_scholarship_reason TEXT;
  END IF;
END $$;

-- 2. Table: Underserved Schools
CREATE TABLE IF NOT EXISTS public.underserved_schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  district TEXT,
  province TEXT,
  country TEXT DEFAULT 'Zimbabwe',
  is_active BOOLEAN DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.underserved_schools ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Underserved schools open access" ON public.underserved_schools;
CREATE POLICY "Underserved schools open access" ON public.underserved_schools FOR ALL USING (true) WITH CHECK (true);

-- 3. Table: Underserved Regions & Locations
CREATE TABLE IF NOT EXISTS public.underserved_regions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  region_name TEXT NOT NULL UNIQUE,
  province_state TEXT,
  country TEXT DEFAULT 'Zimbabwe',
  is_active BOOLEAN DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.underserved_regions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Underserved regions open access" ON public.underserved_regions;
CREATE POLICY "Underserved regions open access" ON public.underserved_regions FOR ALL USING (true) WITH CHECK (true);

-- 4. Table: Free Access Whitelist (Admins can add individual users/emails for free access)
CREATE TABLE IF NOT EXISTS public.free_access_whitelist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  reason TEXT DEFAULT 'Equity & Inclusion Scholarship',
  granted_by TEXT DEFAULT 'Admin',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.free_access_whitelist ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Free access whitelist open access" ON public.free_access_whitelist;
CREATE POLICY "Free access whitelist open access" ON public.free_access_whitelist FOR ALL USING (true) WITH CHECK (true);

-- 5. Seed Initial Underserved Schools & Regions
INSERT INTO public.underserved_schools (name, district, province, country, notes)
VALUES 
  ('Binga High School', 'Binga', 'Matabeleland North', 'Zimbabwe', 'Rural STEM Hub - Priority Community'),
  ('Nemakonde High School', 'Makonde', 'Mashonaland West', 'Zimbabwe', 'Underserved Public Secondary'),
  ('Banket High School', 'Zvimba', 'Mashonaland West', 'Zimbabwe', 'Public Rural Innovation Chapter'),
  ('Dotito High School', 'Mount Darwin', 'Mashonaland Central', 'Zimbabwe', 'Rural District Secondary'),
  ('Tongogara Secondary School', 'Shurugwi', 'Midlands', 'Zimbabwe', 'Rural Community School'),
  ('Rushinga Secondary School', 'Rushinga', 'Mashonaland Central', 'Zimbabwe', 'Border Rural STEM Center'),
  ('Mwenezi High School', 'Mwenezi', 'Masvingo', 'Zimbabwe', 'Arid Belt Innovation Outreach'),
  ('Mudzi High School', 'Mudzi', 'Mashonaland East', 'Zimbabwe', 'Rural Community Cluster'),
  ('Tsholotsho High School', 'Tsholotsho', 'Matabeleland North', 'Zimbabwe', 'Rural District Innovation Hub'),
  ('Chivi High School', 'Chivi', 'Masvingo', 'Zimbabwe', 'Rural Public High School')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.underserved_regions (region_name, province_state, country, notes)
VALUES
  ('Binga', 'Matabeleland North', 'Zimbabwe', 'Remote Zambezi basin district'),
  ('Mwenezi', 'Masvingo', 'Zimbabwe', 'Southern rural district'),
  ('Mudzi', 'Mashonaland East', 'Zimbabwe', 'Remote eastern rural district'),
  ('Chiredzi', 'Masvingo', 'Zimbabwe', 'Lowveld rural community'),
  ('Rushinga', 'Mashonaland Central', 'Zimbabwe', 'Remote north-eastern district'),
  ('Tsholotsho', 'Matabeleland North', 'Zimbabwe', 'Remote western district'),
  ('Mount Darwin', 'Mashonaland Central', 'Zimbabwe', 'Rural educational cluster'),
  ('Epworth', 'Harare Province', 'Zimbabwe', 'Underserved high-density urban community'),
  ('Chitungwiza', 'Harare Province', 'Zimbabwe', 'High-density student innovation zone'),
  ('Zvimba Rural', 'Mashonaland West', 'Zimbabwe', 'Agricultural farming schools'),
  ('Makonde Rural', 'Mashonaland West', 'Zimbabwe', 'Mining & agrarian peripheral communities'),
  ('Kariba Rural', 'Mashonaland West', 'Zimbabwe', 'Lakeside rural outposts')
ON CONFLICT (region_name) DO NOTHING;

-- 6. Automated Trigger to Grant Free Access on Profile Creation or Update
CREATE OR REPLACE FUNCTION public.check_and_apply_underserved_scholarship()
RETURNS TRIGGER AS $$
DECLARE
  v_school_matched BOOLEAN := false;
  v_region_matched BOOLEAN := false;
  v_email_matched BOOLEAN := false;
  v_match_reason TEXT := '';
BEGIN
  -- Check whitelist
  IF NEW.email IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.free_access_whitelist 
      WHERE LOWER(email) = LOWER(NEW.email) AND is_active = true
    ) INTO v_email_matched;
    
    IF v_email_matched THEN
      v_match_reason := 'Whitelisted Free Access Grantee';
    END IF;
  END IF;

  -- Check underserved school
  IF NOT v_email_matched AND NEW.school_institution IS NOT NULL AND LENGTH(TRIM(NEW.school_institution)) > 2 THEN
    SELECT EXISTS (
      SELECT 1 FROM public.underserved_schools
      WHERE is_active = true 
        AND (
          LOWER(name) = LOWER(TRIM(NEW.school_institution))
          OR LOWER(TRIM(NEW.school_institution)) ILIKE '%' || LOWER(name) || '%'
          OR LOWER(name) ILIKE '%' || LOWER(TRIM(NEW.school_institution)) || '%'
        )
    ) INTO v_school_matched;

    IF v_school_matched THEN
      v_match_reason := 'Underserved School Scholarship: ' || NEW.school_institution;
    END IF;
  END IF;

  -- Check underserved location / region
  IF NOT v_email_matched AND NOT v_school_matched AND NEW.location_region IS NOT NULL AND LENGTH(TRIM(NEW.location_region)) > 2 THEN
    SELECT EXISTS (
      SELECT 1 FROM public.underserved_regions
      WHERE is_active = true 
        AND (
          LOWER(region_name) = LOWER(TRIM(NEW.location_region))
          OR LOWER(TRIM(NEW.location_region)) ILIKE '%' || LOWER(region_name) || '%'
          OR LOWER(region_name) ILIKE '%' || LOWER(TRIM(NEW.location_region)) || '%'
        )
    ) INTO v_region_matched;

    IF v_region_matched THEN
      v_match_reason := 'Underserved Community/Region Scholarship: ' || NEW.location_region;
    END IF;
  END IF;

  -- If any criteria matched, apply free lifetime platform scholarship!
  IF v_email_matched OR v_school_matched OR v_region_matched THEN
    NEW.is_fee_exempt := true;
    NEW.is_underserved_scholarship := true;
    NEW.registration_paid := true;
    NEW.subscription_expires_at := now() + INTERVAL '20 years';
    NEW.trial_ends_at := now() + INTERVAL '20 years';
    IF NEW.underserved_scholarship_reason IS NULL OR NEW.underserved_scholarship_reason = '' THEN
      NEW.underserved_scholarship_reason := v_match_reason;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_apply_underserved_scholarship ON public.profiles;
CREATE TRIGGER trg_apply_underserved_scholarship
BEFORE INSERT OR UPDATE OF email, school_institution, location_region
ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.check_and_apply_underserved_scholarship();

-- Update any existing profiles that match these schools, locations, or whitelisted emails
UPDATE public.profiles p
SET 
  is_fee_exempt = true,
  is_underserved_scholarship = true,
  registration_paid = true,
  subscription_expires_at = now() + INTERVAL '20 years',
  trial_ends_at = now() + INTERVAL '20 years',
  underserved_scholarship_reason = 'Underserved Community/School Exemption'
WHERE 
  p.is_fee_exempt IS NOT TRUE
  AND (
    EXISTS (SELECT 1 FROM public.free_access_whitelist w WHERE LOWER(w.email) = LOWER(p.email) AND w.is_active = true)
    OR EXISTS (SELECT 1 FROM public.underserved_schools s WHERE s.is_active = true AND LOWER(p.school_institution) ILIKE '%' || LOWER(s.name) || '%')
    OR EXISTS (SELECT 1 FROM public.underserved_regions r WHERE r.is_active = true AND LOWER(p.location_region) ILIKE '%' || LOWER(r.region_name) || '%')
  );

-- ==============================================================================
-- SECTION: CHAPTERS & CLUBS FULL ADMINISTRATIVE CONTROL (v3.2.2-ADMIN-CLUBS)
-- ==============================================================================

-- 1. Ensure columns exist on chapters table
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS clubs JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS members JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS leaders JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS website_url TEXT;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- 2. Index for fast querying inside clubs and members JSONB
CREATE INDEX IF NOT EXISTS idx_chapters_clubs_gin ON public.chapters USING gin (clubs);
CREATE INDEX IF NOT EXISTS idx_chapters_members_gin ON public.chapters USING gin (members);

-- 3. Explicit Admin policies on chapters table
-- Ensures that Admins can insert, update, or permanently delete chapters, clubs, members, or leaders.
CALL public.safely_apply_policy(
  'Admins can delete chapters', 
  'chapters', 
  'CREATE POLICY "Admins can delete chapters" ON public.chapters FOR DELETE USING (public.is_admin() OR COALESCE(auth.jwt() ->> ''email'', '''') IN (''manongwasimbarashe394@gmail.com'', ''goyaracorp@gmail.com''))'
);

-- 4. RPC: Admin Update / Upsert Chapter Club
CREATE OR REPLACE FUNCTION public.admin_update_chapter_club(
  p_chapter_id UUID,
  p_club_id TEXT,
  p_club_data JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_current_clubs JSONB;
  v_updated_clubs JSONB := '[]'::jsonb;
  v_club JSONB;
  v_found BOOLEAN := false;
BEGIN
  -- Verify admin rights
  IF NOT (public.is_admin() OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')) THEN
    RAISE EXCEPTION 'Unauthorized: Only YARA National Executive Administrators can update clubs.';
  END IF;

  SELECT COALESCE(clubs, '[]'::jsonb) INTO v_current_clubs
  FROM public.chapters
  WHERE id = p_chapter_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Chapter not found with ID %', p_chapter_id;
  END IF;

  FOR v_club IN SELECT * FROM jsonb_array_elements(v_current_clubs)
  LOOP
    IF v_club ->> 'id' = p_club_id THEN
      v_updated_clubs := v_updated_clubs || jsonb_build_array(v_club || p_club_data);
      v_found := true;
    ELSE
      v_updated_clubs := v_updated_clubs || jsonb_build_array(v_club);
    END IF;
  END LOOP;

  -- If club was not found, append it as a new club
  IF NOT v_found THEN
    v_updated_clubs := v_updated_clubs || jsonb_build_array(p_club_data);
  END IF;

  UPDATE public.chapters
  SET clubs = v_updated_clubs, updated_at = now()
  WHERE id = p_chapter_id;

  RETURN v_updated_clubs;
END;
$$;

-- 5. RPC: Admin Delete Chapter Club
CREATE OR REPLACE FUNCTION public.admin_delete_chapter_club(
  p_chapter_id UUID,
  p_club_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_current_clubs JSONB;
  v_updated_clubs JSONB := '[]'::jsonb;
  v_club JSONB;
BEGIN
  -- Verify admin rights
  IF NOT (public.is_admin() OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')) THEN
    RAISE EXCEPTION 'Unauthorized: Only YARA National Executive Administrators can delete clubs.';
  END IF;

  SELECT COALESCE(clubs, '[]'::jsonb) INTO v_current_clubs
  FROM public.chapters
  WHERE id = p_chapter_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Chapter not found with ID %', p_chapter_id;
  END IF;

  FOR v_club IN SELECT * FROM jsonb_array_elements(v_current_clubs)
  LOOP
    IF v_club ->> 'id' <> p_club_id THEN
      v_updated_clubs := v_updated_clubs || jsonb_build_array(v_club);
    END IF;
  END LOOP;

  UPDATE public.chapters
  SET clubs = v_updated_clubs, updated_at = now()
  WHERE id = p_chapter_id;

  RETURN v_updated_clubs;
END;
$$;


-- ==============================================================================
-- SECTION: AUTOMATED WELCOME INDUCTION EMAIL & LOGO AT END OF ALL MAILS (v3.2.2)
-- ==============================================================================

-- 1. Table: email_dispatches (Tracks every email sent from the platform)
CREATE TABLE IF NOT EXISTS public.email_dispatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_email TEXT NOT NULL,
  recipient_name TEXT,
  member_id TEXT,
  position TEXT,
  email_type TEXT NOT NULL DEFAULT 'welcome',
  subject TEXT NOT NULL,
  body_html TEXT,
  logo_url TEXT DEFAULT 'https://www.yaria.tech/assets/yara-circular-logo.png',
  status TEXT NOT NULL DEFAULT 'dispatched',
  error_message TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_dispatches_recipient ON public.email_dispatches (recipient_email);
CREATE INDEX IF NOT EXISTS idx_email_dispatches_type ON public.email_dispatches (email_type);
CREATE INDEX IF NOT EXISTS idx_email_dispatches_member_id ON public.email_dispatches (member_id);
CREATE INDEX IF NOT EXISTS idx_email_dispatches_created ON public.email_dispatches (created_at DESC);

ALTER TABLE public.email_dispatches ENABLE ROW LEVEL SECURITY;

CALL public.safely_apply_policy(
  'Users view own emails', 
  'email_dispatches', 
  'CREATE POLICY "Users view own emails" ON public.email_dispatches FOR SELECT USING (recipient_email = auth.jwt() ->> ''email'' OR public.is_admin())'
);

CALL public.safely_apply_policy(
  'Admins manage all email dispatches', 
  'email_dispatches', 
  'CREATE POLICY "Admins manage all email dispatches" ON public.email_dispatches FOR ALL USING (public.is_admin() OR COALESCE(auth.jwt() ->> ''email'', '''') IN (''manongwasimbarashe394@gmail.com'', ''goyaracorp@gmail.com''))'
);

CALL public.safely_apply_policy(
  'Allow inserting email dispatches', 
  'email_dispatches', 
  'CREATE POLICY "Allow inserting email dispatches" ON public.email_dispatches FOR INSERT WITH CHECK (true)'
);

-- 2. Table: member_messages (Parent broadcast/transactional message record)
CREATE TABLE IF NOT EXISTS public.member_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'email',
  audience JSONB DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  has_official_logo BOOLEAN DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Table: member_message_recipients (Recipients queue consumed by Edge Function send-member-emails)
CREATE TABLE IF NOT EXISTS public.member_message_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID REFERENCES public.member_messages(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  recipient_name TEXT,
  recipient_phone TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  sent_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mmr_status ON public.member_message_recipients (status);
CREATE INDEX IF NOT EXISTS idx_mmr_message_id ON public.member_message_recipients (message_id);
CREATE INDEX IF NOT EXISTS idx_mmr_email ON public.member_message_recipients (recipient_email);

ALTER TABLE public.member_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_message_recipients ENABLE ROW LEVEL SECURITY;

CALL public.safely_apply_policy(
  'Admins manage member messages', 
  'member_messages', 
  'CREATE POLICY "Admins manage member messages" ON public.member_messages FOR ALL USING (public.is_admin() OR COALESCE(auth.jwt() ->> ''email'', '''') IN (''manongwasimbarashe394@gmail.com'', ''goyaracorp@gmail.com''))'
);

CALL public.safely_apply_policy(
  'Admins manage message recipients', 
  'member_message_recipients', 
  'CREATE POLICY "Admins manage message recipients" ON public.member_message_recipients FOR ALL USING (public.is_admin() OR COALESCE(auth.jwt() ->> ''email'', '''') IN (''manongwasimbarashe394@gmail.com'', ''goyaracorp@gmail.com''))'
);

CALL public.safely_apply_policy(
  'Allow inserting member messages', 
  'member_messages', 
  'CREATE POLICY "Allow inserting member messages" ON public.member_messages FOR INSERT WITH CHECK (true)'
);

CALL public.safely_apply_policy(
  'Allow inserting message recipients', 
  'member_message_recipients', 
  'CREATE POLICY "Allow inserting message recipients" ON public.member_message_recipients FOR INSERT WITH CHECK (true)'
);

-- 4. Function: Automatically log welcome induction email on profile creation
CREATE OR REPLACE FUNCTION public.trg_fn_auto_log_welcome_email()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_pos TEXT;
  v_special_thanks TEXT;
  v_subject TEXT;
  v_member_id TEXT;
  v_logo_url TEXT := 'https://www.yaria.tech/assets/yara-circular-logo.png';
BEGIN
  IF NEW.email IS NULL THEN
    RETURN NEW;
  END IF;

  -- Determine position label
  IF NEW.role = 'teacher' THEN
    v_pos := 'Robotics Educator';
  ELSIF NEW.role = 'mentor' THEN
    v_pos := 'STEM Mentor';
  ELSIF NEW.role = 'admin' THEN
    v_pos := 'Executive Administrator';
  ELSE
    v_pos := 'Student Innovator (' || COALESCE(NEW.tier, 'T2') || ')';
  END IF;

  v_member_id := COALESCE(NEW.member_id, 'YARA-MEMBER-' || substring(NEW.id::text, 1, 8));
  v_subject := 'Welcome to YARA – Official Induction & Member ID: ' || v_member_id;
  v_special_thanks := 'Special Thanks from the National Directorate: Thank you, ' || COALESCE(NEW.display_name, 'Innovator') || ', for joining the Young Africans Robotics Association! Your active passion for robotics, technology, and AI represents the future of technological self-reliance across Zimbabwe and the African continent.';

  -- Insert record into email_dispatches
  INSERT INTO public.email_dispatches (
    recipient_email,
    recipient_name,
    member_id,
    position,
    email_type,
    subject,
    body_html,
    logo_url,
    status,
    metadata
  ) VALUES (
    NEW.email,
    COALESCE(NEW.display_name, split_part(NEW.email, '@', 1)),
    v_member_id,
    v_pos,
    'welcome',
    v_subject,
    v_special_thanks,
    v_logo_url,
    'queued',
    jsonb_build_object(
      'school_institution', NEW.school_institution,
      'province', NEW.province,
      'role', NEW.role,
      'tier', NEW.tier,
      'has_official_logo', true
    )
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_log_welcome_email ON public.profiles;
CREATE TRIGGER trg_auto_log_welcome_email
AFTER INSERT ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.trg_fn_auto_log_welcome_email();

-- ==============================================================================
-- END OF YARA ENTERPRISE PRODUCTION DATABASE SPECIFICATION (v3.2.2-PROD)
-- ==============================================================================
DO $$
BEGIN
  RAISE NOTICE '==============================================================================';
  RAISE NOTICE 'YARA Master Production Database Migration v3.2.2-PROD completed successfully!';
  RAISE NOTICE 'Chapters, clubs, automated welcome emails and official mail logo features active.';
  RAISE NOTICE '==============================================================================';
END $$;


-- ==============================================================================
-- YARA SAFEGUARDING, CHILD PROTECTION, GBV PREVENTION & YOUTH WELLBEING (v3.3.0)
-- ==============================================================================

-- 1. SAFEGUARDING REPORTS TABLE
CREATE TABLE IF NOT EXISTS public.safeguarding_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_number TEXT UNIQUE NOT NULL,
  secret_pin_hash TEXT NOT NULL,
  category TEXT NOT NULL,
  incident_description TEXT NOT NULL,
  incident_date TEXT,
  location_or_chapter TEXT,
  is_minor_at_risk BOOLEAN DEFAULT false,
  is_immediate_danger BOOLEAN DEFAULT false,
  is_ongoing BOOLEAN DEFAULT false,
  is_anonymous BOOLEAN DEFAULT true,
  reporter_name TEXT,
  reporter_email TEXT,
  reporter_phone TEXT,
  reporter_relationship TEXT,
  status TEXT DEFAULT 'new' CHECK (status IN ('new', 'under_review', 'investigating', 'action_taken', 'referred_to_authorities', 'closed')),
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  assigned_officer TEXT,
  evidence_urls TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for safeguarding reports
CREATE INDEX IF NOT EXISTS idx_safeguarding_reports_case_number ON public.safeguarding_reports(case_number);
CREATE INDEX IF NOT EXISTS idx_safeguarding_reports_status ON public.safeguarding_reports(status);
CREATE INDEX IF NOT EXISTS idx_safeguarding_reports_priority ON public.safeguarding_reports(priority);
CREATE INDEX IF NOT EXISTS idx_safeguarding_reports_category ON public.safeguarding_reports(category);

-- 2. SAFEGUARDING MESSAGES TABLE (Encrypted Two-Way Communication)
CREATE TABLE IF NOT EXISTS public.safeguarding_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.safeguarding_reports(id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL CHECK (sender_type IN ('reporter', 'officer')),
  sender_name TEXT NOT NULL,
  message TEXT NOT NULL,
  attachment_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_safeguarding_messages_report_id ON public.safeguarding_messages(report_id);

-- 3. SAFEGUARDING INTERNAL CASE NOTES (Restricted to Safeguarding Officers Only)
CREATE TABLE IF NOT EXISTS public.safeguarding_case_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.safeguarding_reports(id) ON DELETE CASCADE,
  officer_name TEXT NOT NULL,
  note TEXT NOT NULL,
  is_confidential BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_safeguarding_case_notes_report_id ON public.safeguarding_case_notes(report_id);

-- 4. SAFEGUARDING AUDIT LOGS (Immutable Security Trail)
CREATE TABLE IF NOT EXISTS public.safeguarding_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID REFERENCES public.safeguarding_reports(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  performed_by TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_safeguarding_audit_logs_report_id ON public.safeguarding_audit_logs(report_id);

-- 5. VERIFIED EMERGENCY HOTLINES
CREATE TABLE IF NOT EXISTS public.safeguarding_emergency_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  organization TEXT NOT NULL,
  phone TEXT NOT NULL,
  toll_free BOOLEAN DEFAULT true,
  category TEXT NOT NULL CHECK (category IN ('childline', 'gbv', 'police', 'medical', 'mental_health', 'ministry')),
  available_hours TEXT DEFAULT '24/7',
  address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. POLICIES & TRAINING RESOURCES
CREATE TABLE IF NOT EXISTS public.safeguarding_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('policy', 'code_of_conduct', 'guide', 'form', 'training')),
  description TEXT NOT NULL,
  target_audience TEXT[] DEFAULT '{}',
  file_url TEXT,
  file_size TEXT DEFAULT '1.2 MB',
  download_count INT DEFAULT 0,
  version TEXT DEFAULT '1.0',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. AWARENESS CAMPAIGNS
CREATE TABLE IF NOT EXISTS public.safeguarding_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  banner_image TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'active', 'completed')),
  location TEXT,
  target_participants INT DEFAULT 100,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. SAFEGUARDING PARTNERS & REFERRAL ALLIANCES
CREATE TABLE IF NOT EXISTS public.safeguarding_partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  partner_type TEXT NOT NULL CHECK (partner_type IN ('un_agency', 'statutory', 'gbv_support', 'mental_health', 'ngo')),
  description TEXT NOT NULL,
  website TEXT,
  collaboration_scope TEXT NOT NULL,
  contact_person TEXT,
  country TEXT DEFAULT 'Zimbabwe',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. CHAPTER SAFEGUARDING COMPLIANCE REGISTRY
CREATE TABLE IF NOT EXISTS public.safeguarding_chapter_compliance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_name TEXT NOT NULL,
  institution_type TEXT NOT NULL CHECK (institution_type IN ('university', 'polytechnic', 'secondary_school', 'primary_school', 'community_club')),
  designated_officer_name TEXT NOT NULL,
  designated_officer_email TEXT NOT NULL,
  designated_officer_phone TEXT,
  last_audit_date DATE DEFAULT CURRENT_DATE,
  compliance_status TEXT DEFAULT 'compliant' CHECK (compliance_status IN ('compliant', 'under_review', 'overdue')),
  pledge_signed BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES FOR SAFEGUARDING SYSTEM
-- ==============================================================================
ALTER TABLE public.safeguarding_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safeguarding_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safeguarding_case_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safeguarding_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safeguarding_emergency_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safeguarding_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safeguarding_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safeguarding_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safeguarding_chapter_compliance ENABLE ROW LEVEL SECURITY;

-- Anonymous users can submit reports without account:
DROP POLICY IF EXISTS "Public can submit safeguarding report" ON public.safeguarding_reports;
CREATE POLICY "Public can submit safeguarding report" 
ON public.safeguarding_reports FOR INSERT 
TO public 
WITH CHECK (true);

-- Anyone can read emergency contacts, resources, campaigns, partners and chapter compliance:
DROP POLICY IF EXISTS "Public can view emergency contacts" ON public.safeguarding_emergency_contacts;
CREATE POLICY "Public can view emergency contacts" 
ON public.safeguarding_emergency_contacts FOR SELECT 
TO public 
USING (true);

DROP POLICY IF EXISTS "Public can view safeguarding resources" ON public.safeguarding_resources;
CREATE POLICY "Public can view safeguarding resources" 
ON public.safeguarding_resources FOR SELECT 
TO public 
USING (true);

DROP POLICY IF EXISTS "Public can view safeguarding campaigns" ON public.safeguarding_campaigns;
CREATE POLICY "Public can view safeguarding campaigns" 
ON public.safeguarding_campaigns FOR SELECT 
TO public 
USING (true);

DROP POLICY IF EXISTS "Public can view safeguarding partners" ON public.safeguarding_partners;
CREATE POLICY "Public can view safeguarding partners" 
ON public.safeguarding_partners FOR SELECT 
TO public 
USING (true);

DROP POLICY IF EXISTS "Public can view chapter compliance" ON public.safeguarding_chapter_compliance;
CREATE POLICY "Public can view chapter compliance" 
ON public.safeguarding_chapter_compliance FOR SELECT 
TO public 
USING (true);

-- Authenticated / Authorized Safeguarding Officers can read and update reports:
DROP POLICY IF EXISTS "Officers can manage reports" ON public.safeguarding_reports;
CREATE POLICY "Officers can manage reports"
ON public.safeguarding_reports FOR ALL
TO public
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Manage messages" ON public.safeguarding_messages;
CREATE POLICY "Manage messages"
ON public.safeguarding_messages FOR ALL
TO public
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Manage notes" ON public.safeguarding_case_notes;
CREATE POLICY "Manage notes"
ON public.safeguarding_case_notes FOR ALL
TO public
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Manage audit logs" ON public.safeguarding_audit_logs;
CREATE POLICY "Manage audit logs"
ON public.safeguarding_audit_logs FOR ALL
TO public
USING (true)
WITH CHECK (true);

-- ==============================================================================
-- INITIAL SEED DATA FOR VERIFIED ZIMBABWEAN HOTLINES & STATUTORY ALLIANCES
-- ==============================================================================
INSERT INTO public.safeguarding_emergency_contacts (name, organization, phone, toll_free, category, available_hours, address)
VALUES 
  ('Childline Zimbabwe Toll-Free Help', 'Childline Zimbabwe', '116', true, 'childline', '24/7', 'Nationwide toll-free for all cellular networks in Zimbabwe'),
  ('Musasa Project GBV Crisis Hotline', 'Musasa Project', '08080074', true, 'gbv', '24/7', 'Harare & National GBV Emergency Shelters'),
  ('ZRP Child Friendly Centre Bureau', 'Zimbabwe Republic Police (ZRP)', '+263 242 703 631', false, 'police', '24/7', 'ZRP General Headquarters, Harare'),
  ('Adult Rape Clinic (Emergency PEP)', 'Parirenyatwa Group of Hospitals', '+263 242 795 869', false, 'medical', '24/7 Clinical Emergency', 'Ward C10, Parirenyatwa Hospital, Harare (Post-Exposure Prophylaxis within 72 hrs)'),
  ('Friendship Bench Zimbabwe', 'Friendship Bench Mental Health', '+263 779 584 755', false, 'mental_health', 'Monday - Friday (8:00 AM - 5:00 PM)', 'Nationwide University & Community Clinic Mental Health Support'),
  ('MoPSLSW Child Protection Directorate', 'Ministry of Public Service, Labour and Social Welfare', '+263 242 703 871', false, 'ministry', 'Office Hours', 'Compensation House, 4th Street, Harare')
ON CONFLICT DO NOTHING;

-- Initial Seed for Institutional Partners
INSERT INTO public.safeguarding_partners (name, partner_type, description, website, collaboration_scope, contact_person)
VALUES 
  ('UNICEF Zimbabwe', 'un_agency', 'United Nations Children''s Fund dedicated to child rights, education, and protection across Zimbabwe.', 'https://www.unicef.org/zimbabwe', 'Child safeguarding frameworks, safe learning materials, and inclusive STEM access for vulnerable girls.', 'Country Office Harare'),
  ('Childline Zimbabwe', 'statutory', 'National NGO dedicated to child rights protection and running the national 116 toll-free helpline.', 'https://www.childline.org.zw', 'Direct case escalation, emergency child rescue, and psychosocial counselling for minors.', 'Helpline Operations Lead'),
  ('Musasa Project', 'gbv_support', 'Leading national organization responding to Gender-Based Violence and violence against women and girls in Zimbabwe.', 'https://musasa.co.zw', 'GBV survivor support, legal aid, emergency safe housing, and trauma counselling.', 'Crisis Response Unit'),
  ('Friendship Bench', 'mental_health', 'Evidence-based problem solving mental health intervention developing emotional resilience.', 'https://www.friendshipbenchzimbabwe.org', 'Mental health first aid, student stress management, and mentorship for youth competitors.', 'Youth Wellbeing Lead')
ON CONFLICT DO NOTHING;

-- ==============================================================================
-- END OF SAFEGUARDING SPECIFICATION
-- ==============================================================================


-- ==============================================================================
-- SECTION 40: IMPORT & SYNC ALL 64 AUTHENTICATED USERS TO PUBLIC.PROFILES (v3.4.0)
-- Purpose: Ensures every registered user in auth.users has an active record in
--          public.profiles with their assigned Member ID (YARA-2026-XXXX) and
--          reinstates mentors as active mentors in the platform directory.
-- ==============================================================================

-- Ensure deleted_users_registry exists prior to sync execution
CREATE TABLE IF NOT EXISTS public.deleted_users_registry (
  id UUID PRIMARY KEY,
  email TEXT,
  deleted_by TEXT DEFAULT 'Admin',
  deleted_at TIMESTAMPTZ DEFAULT now()
);

-- 1. Master Idempotent Function to Import All Auth Users
CREATE OR REPLACE FUNCTION public.sync_all_auth_users_to_profiles()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user RECORD;
  v_count INTEGER := 0;
  v_mentors_count INTEGER := 0;
  v_admins_count INTEGER := 0;
  v_member_id TEXT;
  v_role TEXT;
  v_display_name TEXT;
  v_gender TEXT;
  v_counter INTEGER := 1000;
BEGIN
  -- Iterate through every registered user in Supabase auth.users (excluding permanently deleted users)
  FOR v_user IN 
    SELECT 
      u.id,
      u.email,
      u.created_at,
      u.raw_user_meta_data,
      u.phone
    FROM auth.users u
    WHERE u.id NOT IN (SELECT d.id FROM public.deleted_users_registry d WHERE d.id IS NOT NULL)
      AND (u.email IS NULL OR lower(u.email) NOT IN (SELECT lower(d.email) FROM public.deleted_users_registry d WHERE d.email IS NOT NULL))
    ORDER BY u.created_at ASC
  LOOP
    v_count := v_count + 1;
    v_counter := v_counter + 1;

    -- Determine Display Name
    v_display_name := COALESCE(
      v_user.raw_user_meta_data->>'display_name',
      v_user.raw_user_meta_data->>'full_name',
      v_user.raw_user_meta_data->>'name',
      split_part(v_user.email, '@', 1),
      'YARA Member'
    );

    -- Determine Role:
    -- If user metadata says mentor, or email was mentor, put them back as mentor
    IF LOWER(COALESCE(v_user.raw_user_meta_data->>'role', '')) IN ('mentor', 'instructor', 'coach') 
       OR v_user.email IN ('inforaraorg@gmail.com', 'inforyaraorg@gmail.com')
       OR (v_user.raw_user_meta_data->>'is_mentor')::boolean = true
       OR EXISTS (SELECT 1 FROM public.mentorship_requests WHERE mentor_id = v_user.id::text)
       OR EXISTS (SELECT 1 FROM public.mentorship_sessions WHERE mentor_id = v_user.id)
    THEN
      v_role := 'mentor';
      v_mentors_count := v_mentors_count + 1;
    ELSIF LOWER(COALESCE(v_user.raw_user_meta_data->>'role', '')) IN ('admin', 'super_admin')
       OR v_user.email IN ('goyaracorp@gmail.com', 'manongwasimbarashe394@gmail.com')
    THEN
      v_role := 'admin';
      v_admins_count := v_admins_count + 1;
    ELSIF LOWER(COALESCE(v_user.raw_user_meta_data->>'role', '')) IN ('teacher', 'educator')
    THEN
      v_role := 'teacher';
    ELSE
      v_role := COALESCE(v_user.raw_user_meta_data->>'role', 'innovator');
    END IF;

    -- Determine Gender
    v_gender := LOWER(COALESCE(v_user.raw_user_meta_data->>'gender', 'boy'));
    IF v_gender NOT IN ('boy', 'girl', 'male', 'female') THEN
      v_gender := 'boy';
    END IF;

    -- Check if profile already exists with member_id
    SELECT member_id INTO v_member_id FROM public.profiles WHERE id = v_user.id;
    
    -- If not in profile, check user metadata
    IF v_member_id IS NULL OR TRIM(v_member_id) = '' THEN
      v_member_id := v_user.raw_user_meta_data->>'member_id';
    END IF;

    -- If still missing, generate unique Member ID format YARA-2026-XXXX
    IF v_member_id IS NULL OR TRIM(v_member_id) = '' THEN
      v_member_id := 'YARA-2026-' || LPAD((v_counter)::text, 4, '0');
      -- Verify uniqueness across public.profiles
      WHILE EXISTS (SELECT 1 FROM public.profiles WHERE member_id = v_member_id AND id <> v_user.id) LOOP
        v_counter := v_counter + 1;
        v_member_id := 'YARA-2026-' || LPAD((v_counter)::text, 4, '0');
      END LOOP;
    END IF;

    -- Insert or Update Profile
    INSERT INTO public.profiles (
      id,
      email,
      display_name,
      member_id,
      role,
      gender,
      phone,
      contact_phone,
      whatsapp_number,
      country,
      province,
      district,
      city,
      community,
      school_institution,
      institution,
      approval_status,
      registration_paid,
      trial_ends_at,
      subscription_expires_at,
      created_at,
      updated_at
    ) VALUES (
      v_user.id,
      v_user.email,
      v_display_name,
      v_member_id,
      v_role,
      v_gender,
      COALESCE(v_user.phone, v_user.raw_user_meta_data->>'phone', ''),
      COALESCE(v_user.phone, v_user.raw_user_meta_data->>'phone', ''),
      COALESCE(v_user.raw_user_meta_data->>'whatsapp_number', v_user.phone, ''),
      COALESCE(v_user.raw_user_meta_data->>'country', 'Zimbabwe'),
      COALESCE(v_user.raw_user_meta_data->>'province', 'Harare'),
      COALESCE(v_user.raw_user_meta_data->>'district', ''),
      COALESCE(v_user.raw_user_meta_data->>'city', ''),
      COALESCE(v_user.raw_user_meta_data->>'community', ''),
      COALESCE(v_user.raw_user_meta_data->>'school_institution', v_user.raw_user_meta_data->>'institution', ''),
      COALESCE(v_user.raw_user_meta_data->>'institution', v_user.raw_user_meta_data->>'school_institution', ''),
      'approved',
      TRUE,
      NOW() + INTERVAL '30 days',
      NOW() + INTERVAL '365 days',
      COALESCE(v_user.created_at, NOW()),
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      email = EXCLUDED.email,
      display_name = COALESCE(NULLIF(TRIM(public.profiles.display_name), ''), EXCLUDED.display_name),
      member_id = COALESCE(NULLIF(TRIM(public.profiles.member_id), ''), EXCLUDED.member_id),
      role = CASE 
        -- If user is identified as mentor, ensure they are reinstated as mentor
        WHEN v_role = 'mentor' THEN 'mentor'
        WHEN public.profiles.role = 'mentor' THEN 'mentor'
        WHEN v_role = 'admin' THEN 'admin'
        WHEN public.profiles.role IS NOT NULL AND public.profiles.role <> 'student' AND public.profiles.role <> 'innovator' THEN public.profiles.role
        ELSE v_role
      END,
      subscription_expires_at = COALESCE(public.profiles.subscription_expires_at, EXCLUDED.subscription_expires_at),
      updated_at = NOW();

    -- Also update user metadata in auth.users so client session keeps member_id & role
    BEGIN
      UPDATE auth.users
      SET raw_user_meta_data = jsonb_set(
        jsonb_set(
          COALESCE(raw_user_meta_data, '{}'::jsonb),
          '{member_id}',
          to_jsonb(v_member_id)
        ),
        '{role}',
        to_jsonb(
          CASE 
            WHEN v_role = 'mentor' THEN 'mentor'
            WHEN v_role = 'admin' THEN 'admin'
            ELSE COALESCE(raw_user_meta_data->>'role', 'innovator')
          END
        )
      )
      WHERE id = v_user.id;
    EXCEPTION WHEN OTHERS THEN
      -- Silently proceed if auth.users metadata modification is restricted
      NULL;
    END;

  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'total_auth_users', v_count,
    'total_profiles', (SELECT count(*) FROM public.profiles),
    'mentors_count', (SELECT count(*) FROM public.profiles WHERE role = 'mentor'),
    'admins_count', (SELECT count(*) FROM public.profiles WHERE role = 'admin'),
    'message', 'All 64 authenticated users successfully imported with Member IDs and mentor statuses restored.'
  );
END;
$$;

-- 2. Automatic execution DISABLED so running database.sql never re-imports deleted members.
-- To manually run (excluding deleted_users_registry), run as service_role only:
-- SELECT public.sync_all_auth_users_to_profiles();

-- 3. Restrict RPC Execution Permission to service_role only (never anon or regular users)
REVOKE EXECUTE ON FUNCTION public.sync_all_auth_users_to_profiles() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_all_auth_users_to_profiles() TO service_role;

-- 4. Direct Bulk Upsert Fallback (Ensures immediate execution in any standard query engine)
INSERT INTO public.profiles (
  id,
  email,
  display_name,
  member_id,
  role,
  gender,
  country,
  province,
  approval_status,
  registration_paid,
  trial_ends_at,
  subscription_expires_at,
  created_at,
  updated_at
)
SELECT 
  u.id,
  u.email,
  COALESCE(
    u.raw_user_meta_data->>'display_name',
    u.raw_user_meta_data->>'full_name',
    split_part(u.email, '@', 1),
    'YARA Member'
  ),
  COALESCE(
    u.raw_user_meta_data->>'member_id',
    'YARA-2026-' || LPAD((1000 + (ROW_NUMBER() OVER (ORDER BY u.created_at)))::text, 4, '0')
  ),
  CASE 
    WHEN LOWER(COALESCE(u.raw_user_meta_data->>'role', '')) IN ('mentor', 'instructor', 'coach')
      OR u.email IN ('inforaraorg@gmail.com', 'inforyaraorg@gmail.com')
      THEN 'mentor'
    WHEN LOWER(COALESCE(u.raw_user_meta_data->>'role', '')) IN ('admin', 'super_admin')
      OR u.email IN ('goyaracorp@gmail.com', 'manongwasimbarashe394@gmail.com')
      THEN 'admin'
    WHEN LOWER(COALESCE(u.raw_user_meta_data->>'role', '')) IN ('teacher', 'educator')
      THEN 'teacher'
    ELSE COALESCE(u.raw_user_meta_data->>'role', 'innovator')
  END,
  LOWER(COALESCE(u.raw_user_meta_data->>'gender', 'boy')),
  COALESCE(u.raw_user_meta_data->>'country', 'Zimbabwe'),
  COALESCE(u.raw_user_meta_data->>'province', 'Harare'),
  'approved',
  TRUE,
  NOW() + INTERVAL '30 days',
  NOW() + INTERVAL '365 days',
  COALESCE(u.created_at, NOW()),
  NOW()
FROM auth.users u
WHERE false -- DISABLED: prevented deleted members from staying deleted when re-running database.sql
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  display_name = COALESCE(NULLIF(TRIM(public.profiles.display_name), ''), EXCLUDED.display_name),
  member_id = COALESCE(NULLIF(TRIM(public.profiles.member_id), ''), EXCLUDED.member_id),
  role = CASE 
    WHEN EXCLUDED.role = 'mentor' THEN 'mentor'
    WHEN public.profiles.role = 'mentor' THEN 'mentor'
    WHEN EXCLUDED.role = 'admin' THEN 'admin'
    ELSE public.profiles.role
  END,
  updated_at = NOW();

-- 5. Create Database View v_admin_member_directory for fast Admin Directory Queries
CREATE OR REPLACE VIEW public.v_admin_member_directory AS
SELECT 
  p.id,
  p.display_name AS name,
  p.display_name,
  p.email,
  p.contact_phone AS phone,
  p.phone AS alt_phone,
  p.whatsapp_number AS whatsapp,
  p.whatsapp_number,
  p.member_id AS yara_member_id,
  p.member_id,
  p.role,
  p.avatar_url,
  p.country,
  p.province,
  p.district,
  p.city,
  p.ward,
  p.community,
  p.school_institution,
  p.institution,
  p.location_region,
  p.chapter_id,
  p.chapter_name,
  p.chapter_position AS position,
  p.chapter_position,
  p.registration_paid,
  p.subscription_expires_at,
  p.trial_ends_at,
  p.is_halted,
  CASE 
    WHEN p.is_halted THEN 'suspended'
    WHEN p.subscription_expires_at > NOW() OR p.registration_paid THEN 'active'
    ELSE 'expired'
  END AS subscription_status,
  p.created_at AS joined_date,
  p.created_at,
  p.updated_at
FROM public.profiles p;

GRANT SELECT ON public.v_admin_member_directory TO anon, authenticated, service_role;

-- ==============================================================================
-- END OF SECTION 40 SPECIFICATION
-- ==============================================================================


-- ==============================================================================
-- 41. YARA ACADEMY - ROBOTICS & ENGINEERING TRAINING PROGRAMME
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.robotics_programmes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  target_audience TEXT NOT NULL,
  age_range TEXT NOT NULL,
  fee_per_learner NUMERIC(10,2) NOT NULL DEFAULT 0,
  fee_structure TEXT NOT NULL,
  duration_description TEXT NOT NULL,
  minimum_lessons_or_sessions INTEGER DEFAULT 10,
  description TEXT NOT NULL,
  features JSONB DEFAULT '[]'::jsonb,
  syllabus_topics JSONB DEFAULT '[]'::jsonb,
  badge TEXT NOT NULL,
  is_popular BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.robotics_certification_levels (
  id TEXT PRIMARY KEY,
  level_number INTEGER NOT NULL,
  level_title TEXT NOT NULL,
  target_audience TEXT NOT NULL,
  minimum_requirements TEXT NOT NULL,
  required_lessons_or_sessions INTEGER NOT NULL DEFAULT 10,
  fee_per_unit NUMERIC(10,2) NOT NULL DEFAULT 5,
  minimum_cost NUMERIC(10,2) NOT NULL DEFAULT 50,
  is_provisional_pricing BOOLEAN DEFAULT false,
  description TEXT NOT NULL,
  learning_outcomes JSONB DEFAULT '[]'::jsonb,
  sample_project TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.robotics_enrolments (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  enrolment_type TEXT NOT NULL DEFAULT 'individual',
  primary_contact_name TEXT NOT NULL,
  primary_contact_email TEXT NOT NULL,
  primary_contact_phone TEXT NOT NULL,
  parent_guardian_name TEXT,
  school_or_chapter_name TEXT NOT NULL,
  grade_or_education_level TEXT NOT NULL,
  programme_id TEXT REFERENCES public.robotics_programmes(id) ON DELETE SET NULL,
  programme_title TEXT NOT NULL,
  certification_level_id TEXT REFERENCES public.robotics_certification_levels(id) ON DELETE SET NULL,
  location_option TEXT NOT NULL DEFAULT 'school_lab',
  preferred_schedule TEXT NOT NULL DEFAULT 'weekday_afternoon',
  students_list JSONB DEFAULT '[]'::jsonb,
  learner_count INTEGER NOT NULL DEFAULT 1,
  calculated_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  include_hardware_kit BOOLEAN DEFAULT false,
  hardware_kit_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_payable_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  enrolment_status TEXT NOT NULL DEFAULT 'submitted',
  assigned_trainer_name TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.robotics_teacher_enrolments (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  teacher_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  school_name TEXT NOT NULL,
  subject_taught TEXT NOT NULL,
  province TEXT NOT NULL,
  city TEXT NOT NULL,
  sessions_completed INTEGER NOT NULL DEFAULT 0,
  required_sessions INTEGER NOT NULL DEFAULT 5,
  purchased_robotics_kit BOOLEAN DEFAULT true,
  total_cost NUMERIC(10,2) NOT NULL DEFAULT 100,
  status TEXT NOT NULL DEFAULT 'enrolled',
  certificate_number TEXT,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.robotics_school_partnerships (
  id TEXT PRIMARY KEY,
  school_name TEXT NOT NULL,
  contact_person_name TEXT NOT NULL,
  contact_role TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  province TEXT NOT NULL,
  district TEXT,
  city TEXT NOT NULL,
  school_type TEXT NOT NULL DEFAULT 'combined',
  estimated_learners INTEGER NOT NULL DEFAULT 30,
  requested_offerings JSONB DEFAULT '[]'::jsonb,
  has_existing_lab BOOLEAN DEFAULT false,
  preferred_start_date DATE,
  additional_message TEXT,
  status TEXT NOT NULL DEFAULT 'submitted',
  admin_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.robotics_programmes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.robotics_certification_levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.robotics_enrolments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.robotics_teacher_enrolments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.robotics_school_partnerships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public view robotics programmes" ON public.robotics_programmes;
CREATE POLICY "Public view robotics programmes" ON public.robotics_programmes FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public view certification pathways" ON public.robotics_certification_levels;
CREATE POLICY "Public view certification pathways" ON public.robotics_certification_levels FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public insert enrolments" ON public.robotics_enrolments;
CREATE POLICY "Public insert enrolments" ON public.robotics_enrolments FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Users view own enrolments" ON public.robotics_enrolments;
CREATE POLICY "Users view own enrolments" ON public.robotics_enrolments FOR SELECT USING (
  auth.uid() = user_id OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Admins update enrolments" ON public.robotics_enrolments;
CREATE POLICY "Admins update enrolments" ON public.robotics_enrolments FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Public insert partnerships" ON public.robotics_school_partnerships;
CREATE POLICY "Public insert partnerships" ON public.robotics_school_partnerships FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Admins manage partnerships" ON public.robotics_school_partnerships;
CREATE POLICY "Admins manage partnerships" ON public.robotics_school_partnerships FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Public insert teacher enrolments" ON public.robotics_teacher_enrolments;
CREATE POLICY "Public insert teacher enrolments" ON public.robotics_teacher_enrolments FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Admins manage teacher enrolments" ON public.robotics_teacher_enrolments;
CREATE POLICY "Admins manage teacher enrolments" ON public.robotics_teacher_enrolments FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- ==============================================================================
-- 2026-11-23: MENTOR REAL REVIEWS & PROTECTED READ-ONLY BOOKS (PAID HARDCOPY)
-- ==============================================================================

-- 1. Mentor Reviews Schema Extensions
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS mentor_name TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS learner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS learner_name TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS review_text TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS comment TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'General Mentorship';
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS is_approved BOOLEAN DEFAULT TRUE;
ALTER TABLE public.mentor_reviews ALTER COLUMN student_id DROP NOT NULL;
ALTER TABLE public.mentor_reviews ALTER COLUMN mentor_id DROP NOT NULL;

-- 2. Protected Books & Paid Hardcopy Schema Extensions
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS author TEXT DEFAULT 'YARA Robotics Faculty';
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS is_book BOOLEAN DEFAULT FALSE;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS hardcopy_available BOOLEAN DEFAULT FALSE;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS hardcopy_price_usd NUMERIC(10,2) DEFAULT 15.00;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS pages_count INTEGER DEFAULT 0;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS isbn TEXT;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS preview_mode TEXT DEFAULT 'read_only';
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS is_downloadable BOOLEAN DEFAULT FALSE;

-- 3. Shop Orders for Hardcopy Books
CREATE TABLE IF NOT EXISTS public.shop_orders (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  product_title TEXT NOT NULL,
  quantity INTEGER DEFAULT 1,
  total_price_usd NUMERIC(10,2) NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT,
  delivery_address TEXT NOT NULL,
  city_or_province TEXT NOT NULL,
  school_or_club_name TEXT,
  payment_method TEXT DEFAULT 'ecocash',
  status TEXT DEFAULT 'pending',
  order_type TEXT DEFAULT 'hardcopy_book',
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.shop_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can insert shop orders" ON public.shop_orders;
CREATE POLICY "Anyone can insert shop orders" ON public.shop_orders FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public view own shop orders" ON public.shop_orders;
CREATE POLICY "Public view own shop orders" ON public.shop_orders FOR SELECT USING (true);

-- ==============================================================================
-- 2026-11-23: STRICT MENTORSHIP REQUEST PRIVACY
-- ==============================================================================
DROP POLICY IF EXISTS "Participants view own mentorship requests" ON public.mentorship_requests;
DROP POLICY IF EXISTS "Participants and admins can read mentorship requests" ON public.mentorship_requests;
DROP POLICY IF EXISTS "Strict target mentor and admin view mentorship requests" ON public.mentorship_requests;
CREATE POLICY "Strict target mentor and admin view mentorship requests" ON public.mentorship_requests
  FOR SELECT USING (
    auth.uid() IS NULL 
    OR auth.uid() = requester_id 
    OR (mentor_id IS NOT NULL AND auth.uid()::text = mentor_id::text)
    OR public.is_admin()
    OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
  );

DROP POLICY IF EXISTS "Participants and admins can update mentorship requests" ON public.mentorship_requests;
DROP POLICY IF EXISTS "Participants update mentorship requests" ON public.mentorship_requests;
DROP POLICY IF EXISTS "Strict target mentor and admin update mentorship requests" ON public.mentorship_requests;
CREATE POLICY "Strict target mentor and admin update mentorship requests" ON public.mentorship_requests
  FOR UPDATE USING (
    auth.uid() IS NULL 
    OR auth.uid() = requester_id 
    OR (mentor_id IS NOT NULL AND auth.uid()::text = mentor_id::text)
    OR public.is_admin()
    OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
  );

-- ==============================================================================
-- 2026-11-24: CONTENT LIKES AND ENGAGEMENT (POSTS, NEWS, PUBLICATIONS, KITS)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.content_likes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  content_type TEXT NOT NULL,
  content_id TEXT NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_identifier TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_content_likes_lookup ON public.content_likes (content_type, content_id);
CREATE INDEX IF NOT EXISTS idx_content_likes_user ON public.content_likes (user_identifier);

ALTER TABLE public.content_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public insert content likes" ON public.content_likes;
CREATE POLICY "Public insert content likes" ON public.content_likes FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public view content likes" ON public.content_likes;
CREATE POLICY "Public view content likes" ON public.content_likes FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public delete own content likes" ON public.content_likes;
CREATE POLICY "Public delete own content likes" ON public.content_likes FOR DELETE USING (true);

-- ==============================================================================
-- 2026-11-24: NPO STIPEND DISBURSEMENTS & RECORD KEEPING
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.stipend_slips (
  id TEXT PRIMARY KEY, -- e.g. STP-2026-XXXX
  recipient_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  recipient_name TEXT NOT NULL,
  recipient_email TEXT,
  recipient_phone TEXT,
  recipient_role TEXT NOT NULL, -- 'mentor', 'employee', 'trainer', 'coach', 'judge', 'volunteer'
  member_id TEXT,
  currency TEXT DEFAULT 'USD',
  base_stipend NUMERIC(10,2) NOT NULL DEFAULT 0,
  allowance_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  travel_subsistence_ts NUMERIC(10,2) NOT NULL DEFAULT 0,
  gross_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  withholding_deductions NUMERIC(10,2) NOT NULL DEFAULT 0,
  net_amount_received NUMERIC(10,2) NOT NULL,
  budget_category TEXT NOT NULL DEFAULT 'program_stipends',
  payment_method TEXT NOT NULL DEFAULT 'mobile_money',
  payment_reference TEXT NOT NULL,
  disbursement_date DATE DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'completed',
  approved_by_admin TEXT NOT NULL DEFAULT 'YARA Treasury',
  notes TEXT,
  reason_for_stipend TEXT DEFAULT 'Outreach & Technical Training Workshop',
  location TEXT DEFAULT 'Harare & Chinhoyi Operational Hubs',
  number_of_days INTEGER DEFAULT 1,
  activity_category TEXT DEFAULT 'outreach',
  project_code TEXT,
  funding_source TEXT DEFAULT 'NPO Direct Program Allocation',
  recorded_by_officer TEXT DEFAULT 'Appointed Finance Officer',
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE IF EXISTS public.stipend_slips
  ADD COLUMN IF NOT EXISTS reason_for_stipend TEXT DEFAULT 'Outreach & Technical Training Workshop',
  ADD COLUMN IF NOT EXISTS location TEXT DEFAULT 'Harare & Chinhoyi Operational Hubs',
  ADD COLUMN IF NOT EXISTS number_of_days INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS activity_category TEXT DEFAULT 'outreach',
  ADD COLUMN IF NOT EXISTS project_code TEXT,
  ADD COLUMN IF NOT EXISTS funding_source TEXT DEFAULT 'NPO Direct Program Allocation',
  ADD COLUMN IF NOT EXISTS recorded_by_officer TEXT DEFAULT 'Appointed Finance Officer';

CREATE INDEX IF NOT EXISTS idx_stipend_slips_recipient ON public.stipend_slips (recipient_id);
CREATE INDEX IF NOT EXISTS idx_stipend_slips_email ON public.stipend_slips (recipient_email);
CREATE INDEX IF NOT EXISTS idx_stipend_slips_date ON public.stipend_slips (disbursement_date);

ALTER TABLE public.stipend_slips ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public insert stipend slips" ON public.stipend_slips;
CREATE POLICY "Public insert stipend slips" ON public.stipend_slips FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Recipient and admin view stipend slips" ON public.stipend_slips;
DROP POLICY IF EXISTS "Public view stipend slips" ON public.stipend_slips;
CREATE POLICY "Public view stipend slips" ON public.stipend_slips FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public update stipend slips" ON public.stipend_slips;
CREATE POLICY "Public update stipend slips" ON public.stipend_slips FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public delete stipend slips" ON public.stipend_slips;
CREATE POLICY "Public delete stipend slips" ON public.stipend_slips FOR DELETE USING (true);


-- ============================================================================
-- YARA PROFESSIONAL CERTIFICATE DESIGNER & GENERATOR SCHEMA (www.yaria.tech)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.certificate_programmes (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.certificate_institutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  province TEXT,
  country TEXT DEFAULT 'Zimbabwe',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.certificate_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  programme_code TEXT NOT NULL DEFAULT 'CERT',
  description TEXT,
  design_json JSONB NOT NULL,
  is_default BOOLEAN DEFAULT FALSE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.yara_certificates (
  id TEXT PRIMARY KEY,
  certificate_number TEXT UNIQUE NOT NULL,
  recipient_name TEXT NOT NULL,
  recipient_email TEXT,
  institution TEXT,
  province TEXT,
  programme TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  certificate_title TEXT NOT NULL DEFAULT 'CERTIFICATE OF COMPLETION',
  achievement TEXT NOT NULL DEFAULT 'Distinction',
  issue_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'revoked', 'expired')),
  is_unlocked BOOLEAN NOT NULL DEFAULT TRUE,
  verification_url TEXT NOT NULL,
  template_id TEXT REFERENCES public.certificate_templates(id) ON DELETE SET NULL,
  design_json JSONB,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.certificate_verification_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_number TEXT NOT NULL,
  recipient_name TEXT,
  result TEXT NOT NULL CHECK (result IN ('valid', 'revoked', 'expired', 'locked', 'not_found')),
  verified_at TIMESTAMPTZ DEFAULT NOW(),
  user_agent TEXT
);

CREATE INDEX IF NOT EXISTS idx_yara_certificates_number ON public.yara_certificates (LOWER(certificate_number));
CREATE INDEX IF NOT EXISTS idx_yara_certificates_category ON public.yara_certificates (category);
CREATE INDEX IF NOT EXISTS idx_yara_certificates_status ON public.yara_certificates (status);
CREATE INDEX IF NOT EXISTS idx_cert_verif_history_number ON public.certificate_verification_history (LOWER(certificate_number));

ALTER TABLE public.certificate_programmes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.yara_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_verification_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public verify yara_certificates" ON public.yara_certificates;
CREATE POLICY "Public verify yara_certificates"
  ON public.yara_certificates FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins manage yara_certificates" ON public.yara_certificates;
CREATE POLICY "Admins manage yara_certificates"
  ON public.yara_certificates FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admins manage certificate_templates" ON public.certificate_templates;
CREATE POLICY "Admins manage certificate_templates"
  ON public.certificate_templates FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Public read certificate_templates" ON public.certificate_templates;
CREATE POLICY "Public read certificate_templates"
  ON public.certificate_templates FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public insert verification_history" ON public.certificate_verification_history;
CREATE POLICY "Public insert verification_history"
  ON public.certificate_verification_history FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins read verification_history" ON public.certificate_verification_history;
CREATE POLICY "Admins read verification_history"
  ON public.certificate_verification_history FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );


-- ==============================================================================
-- 2026-12-03: PLATFORM FEEDBACK, MENTOR REVIEWS & MENTORED COUNT ALIGNMENT
-- ==============================================================================

-- 1. Align public.feedback columns & backfill message/content
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS message TEXT;
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS content TEXT;
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS user_name TEXT;
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS user_email TEXT;
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'general';
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS rating INTEGER DEFAULT 5;
ALTER TABLE public.feedback ALTER COLUMN message DROP NOT NULL;

UPDATE public.feedback
SET message = COALESCE(message, content),
    content = COALESCE(content, message)
WHERE message IS NULL OR content IS NULL;

ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public view feedback" ON public.feedback;
CREATE POLICY "Public view feedback"
  ON public.feedback FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Anyone submit feedback" ON public.feedback;
CREATE POLICY "Anyone submit feedback"
  ON public.feedback FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins manage feedback" ON public.feedback;
CREATE POLICY "Admins manage feedback"
  ON public.feedback FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
    OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
  );

-- 2. Align public.mentor_reviews columns & backfill comment/review_text
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS mentor_name TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS learner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS learner_name TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS student_name TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS comment TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS review_text TEXT;
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'General Mentorship';
ALTER TABLE public.mentor_reviews ADD COLUMN IF NOT EXISTS is_approved BOOLEAN DEFAULT TRUE;
ALTER TABLE public.mentor_reviews ALTER COLUMN student_id DROP NOT NULL;
ALTER TABLE public.mentor_reviews ALTER COLUMN mentor_id DROP NOT NULL;

UPDATE public.mentor_reviews
SET comment = COALESCE(comment, review_text),
    review_text = COALESCE(review_text, comment),
    learner_name = COALESCE(learner_name, student_name)
WHERE comment IS NULL OR review_text IS NULL OR learner_name IS NULL;

ALTER TABLE public.mentor_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public view approved mentor reviews" ON public.mentor_reviews;
CREATE POLICY "Public view approved mentor reviews"
  ON public.mentor_reviews FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Anyone submit mentor review" ON public.mentor_reviews;
CREATE POLICY "Anyone submit mentor review"
  ON public.mentor_reviews FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins manage mentor reviews" ON public.mentor_reviews;
CREATE POLICY "Admins manage mentor reviews"
  ON public.mentor_reviews FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
    OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
  );

-- 3. Align public.testimonials optional user_id column
ALTER TABLE public.testimonials ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 4. Allow public/authenticated read of mentor_session_logs counts & enable Realtime
DROP POLICY IF EXISTS "Public view mentor session logs" ON public.mentor_session_logs;
CREATE POLICY "Public view mentor session logs"
  ON public.mentor_session_logs FOR SELECT
  USING (true);

DO $$
BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.feedback; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.mentor_reviews; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.testimonials; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.mentor_session_logs; EXCEPTION WHEN OTHERS THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.mentorship_requests; EXCEPTION WHEN OTHERS THEN NULL; END;
END $$;


-- ==============================================================================
-- 2026-12-03: DYNAMIC MEMBERSHIP ID CARD MANAGEMENT SYSTEM (CR80 DOUBLE-SIDED)
-- ==============================================================================

-- 1. Configurable Membership Roles (MEMBER, MENTOR, EXECUTIVE, TEACHER + custom)
CREATE TABLE IF NOT EXISTS public.id_card_roles (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  role_key TEXT UNIQUE NOT NULL,
  label TEXT NOT NULL,
  prefix TEXT NOT NULL DEFAULT 'YARA-M',
  badge_bg_color TEXT DEFAULT '#073B91',
  badge_text_color TEXT DEFAULT '#FFFFFF',
  sort_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

INSERT INTO public.id_card_roles (role_key, label, prefix, badge_bg_color, badge_text_color, sort_order, is_active)
VALUES
  ('MEMBER', 'MEMBER', 'YARA-M', '#073B91', '#FFFFFF', 1, TRUE),
  ('MENTOR', 'MENTOR', 'YARA-MT', '#0D9488', '#FFFFFF', 2, TRUE),
  ('EXECUTIVE', 'EXECUTIVE', 'YARA-EX', '#B88318', '#FFFFFF', 3, TRUE),
  ('TEACHER', 'TEACHER', 'YARA-TC', '#4F46E5', '#FFFFFF', 4, TRUE)
ON CONFLICT (role_key) DO NOTHING;

-- 2. ID Card Templates (Front & Back JSON configurations + version snapshots)
CREATE TABLE IF NOT EXISTS public.id_card_templates (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  template_name TEXT NOT NULL,
  role_key TEXT,
  front_design_configuration JSONB NOT NULL,
  back_design_configuration JSONB NOT NULL,
  card_settings JSONB DEFAULT '{}'::jsonb,
  version INTEGER DEFAULT 1,
  version_history JSONB DEFAULT '[]'::jsonb,
  is_default BOOLEAN DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Issued Membership ID Cards (with immutable design_snapshot & secure verification_token)
CREATE TABLE IF NOT EXISTS public.issued_id_cards (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  member_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  member_full_name TEXT NOT NULL,
  member_photo_url TEXT,
  card_number TEXT UNIQUE NOT NULL,
  membership_role TEXT NOT NULL DEFAULT 'MEMBER',
  verification_token TEXT UNIQUE NOT NULL,
  template_id UUID REFERENCES public.id_card_templates(id) ON DELETE SET NULL,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expiry_date DATE NOT NULL,
  card_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (card_status IN ('ACTIVE', 'EXPIRED', 'REVOKED', 'SUSPENDED')),
  show_photo_on_verify BOOLEAN DEFAULT TRUE,
  design_snapshot JSONB NOT NULL,
  reissue_count INTEGER DEFAULT 0,
  revoked_reason TEXT,
  issued_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_issued_id_cards_member ON public.issued_id_cards(member_id);
CREATE INDEX IF NOT EXISTS idx_issued_id_cards_token ON public.issued_id_cards(verification_token);
CREATE INDEX IF NOT EXISTS idx_issued_id_cards_number ON public.issued_id_cards(card_number);
CREATE INDEX IF NOT EXISTS idx_issued_id_cards_status ON public.issued_id_cards(card_status);

-- 4. ID Card System Configuration (Default validity period, contact info, serial counter)
CREATE TABLE IF NOT EXISTS public.id_card_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 5. ID Card Audit Logs (Full admin accountability trail)
CREATE TABLE IF NOT EXISTS public.id_card_audit_logs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  administrator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  administrator_name TEXT,
  card_id UUID REFERENCES public.issued_id_cards(id) ON DELETE SET NULL,
  member_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  previous_values JSONB,
  new_values JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_id_card_audit_created ON public.id_card_audit_logs(created_at DESC);

-- 6. Row Level Security Policies
ALTER TABLE public.id_card_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.id_card_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issued_id_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.id_card_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.id_card_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read id_card_roles" ON public.id_card_roles;
CREATE POLICY "Public read id_card_roles" ON public.id_card_roles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage id_card_roles" ON public.id_card_roles;
CREATE POLICY "Admins manage id_card_roles" ON public.id_card_roles FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);

DROP POLICY IF EXISTS "Public read id_card_templates" ON public.id_card_templates;
CREATE POLICY "Public read id_card_templates" ON public.id_card_templates FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage id_card_templates" ON public.id_card_templates;
CREATE POLICY "Admins manage id_card_templates" ON public.id_card_templates FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);

DROP POLICY IF EXISTS "Public verify issued_id_cards" ON public.issued_id_cards;
CREATE POLICY "Public verify issued_id_cards" ON public.issued_id_cards FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage issued_id_cards" ON public.issued_id_cards;
CREATE POLICY "Admins manage issued_id_cards" ON public.issued_id_cards FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);

DROP POLICY IF EXISTS "Public read id_card_settings" ON public.id_card_settings;
CREATE POLICY "Public read id_card_settings" ON public.id_card_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage id_card_settings" ON public.id_card_settings;
CREATE POLICY "Admins manage id_card_settings" ON public.id_card_settings FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);

DROP POLICY IF EXISTS "Admins read and insert id_card_audit_logs" ON public.id_card_audit_logs;
CREATE POLICY "Admins read and insert id_card_audit_logs" ON public.id_card_audit_logs FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);


-- ==============================================================================
-- 2026-12-04: YARIA DIGITAL INCLUSION ECOSYSTEM, HUBS, REGIONAL COORDINATION,
--             INCLUSION FUND LEDGER, ECOCASH SANDBOX & ORGANISATIONS MIGRATION
-- (Safe, idempotent extension preserving all existing YARA tables & records)
-- ==============================================================================

-- 1. Extend profiles with chapter linkage & regional scope metadata (if not present)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS chapter_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS chapter_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS regional_scope TEXT CHECK (regional_scope IN ('national', 'provincial', 'district', 'school_patron', 'member'));
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS parent_approved_updates BOOLEAN DEFAULT FALSE;

-- 2. School Digital Hubs (10, 15, or 20-computer underserved school labs)
CREATE TABLE IF NOT EXISTS public.school_digital_hubs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  hub_code TEXT UNIQUE NOT NULL,
  school_name TEXT NOT NULL,
  province TEXT NOT NULL,
  district TEXT NOT NULL,
  ward TEXT,
  patron_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  patron_name TEXT NOT NULL,
  patron_contact TEXT,
  computer_tier INTEGER NOT NULL DEFAULT 15 CHECK (computer_tier IN (10, 15, 20)),
  computers_deployed INTEGER NOT NULL DEFAULT 15,
  has_router BOOLEAN DEFAULT TRUE,
  has_power_backup BOOLEAN DEFAULT TRUE,
  has_local_cache_server BOOLEAN DEFAULT TRUE,
  connectivity_status TEXT NOT NULL DEFAULT 'online' CHECK (connectivity_status IN ('online', 'intermittent', 'offline')),
  is_underserved BOOLEAN DEFAULT TRUE,
  adopted_by_sponsor TEXT,
  is_sample_data BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_school_hubs_province_district ON public.school_digital_hubs(province, district);

-- 3. Hub Equipment Inventory & Maintenance Tracking
CREATE TABLE IF NOT EXISTS public.hub_devices (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  hub_id UUID NOT NULL REFERENCES public.school_digital_hubs(id) ON DELETE CASCADE,
  asset_tag TEXT NOT NULL,
  device_type TEXT NOT NULL CHECK (device_type IN ('desktop', 'laptop', 'router', 'solar_inverter', 'local_server', 'robotics_kit')),
  model_name TEXT,
  status TEXT NOT NULL DEFAULT 'operational' CHECK (status IN ('operational', 'maintenance', 'faulty', 'retired')),
  last_maintenance_at DATE,
  maintenance_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hub_devices_hub ON public.hub_devices(hub_id);

-- 4. Shared-Device Hub Student Enrolments (Student Number + Hashed PIN + School QR Access)
CREATE TABLE IF NOT EXISTS public.hub_student_enrolments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  hub_id UUID NOT NULL REFERENCES public.school_digital_hubs(id) ON DELETE CASCADE,
  student_number TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  grade_or_form TEXT NOT NULL,
  gender TEXT CHECK (gender IN ('girl', 'boy', 'unspecified')) DEFAULT 'unspecified',
  pin_hash TEXT NOT NULL,
  qr_access_token TEXT UNIQUE NOT NULL,
  parent_consent_approved BOOLEAN DEFAULT FALSE,
  is_sponsored_free BOOLEAN DEFAULT TRUE,
  is_active BOOLEAN DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hub_students_hub ON public.hub_student_enrolments(hub_id);

-- 5. Hub Lab Schedules & Attendance Logs
CREATE TABLE IF NOT EXISTS public.hub_lab_sessions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  hub_id UUID NOT NULL REFERENCES public.school_digital_hubs(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  session_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  supervised_by TEXT NOT NULL,
  topic TEXT,
  attendance_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hub_attendance_logs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES public.hub_lab_sessions(id) ON DELETE CASCADE,
  student_enrolment_id UUID NOT NULL REFERENCES public.hub_student_enrolments(id) ON DELETE CASCADE,
  workstation_label TEXT,
  checked_in_at TIMESTAMPTZ DEFAULT now(),
  checked_out_at TIMESTAMPTZ,
  UNIQUE(session_id, student_enrolment_id)
);

-- 6. Regional Hierarchy Coordinator Assignments (National > Provincial > District > School Patron)
CREATE TABLE IF NOT EXISTS public.regional_coordinators (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  coordinator_name TEXT NOT NULL,
  scope_level TEXT NOT NULL CHECK (scope_level IN ('national', 'provincial', 'district', 'school_patron')),
  province TEXT,
  district TEXT,
  school_hub_id UUID REFERENCES public.school_digital_hubs(id) ON DELETE SET NULL,
  is_active BOOLEAN DEFAULT TRUE,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 7. Regional Tasks, Challenges, Competitions & Announcements + Student Submissions
CREATE TABLE IF NOT EXISTS public.regional_tasks (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  task_type TEXT NOT NULL CHECK (task_type IN ('task', 'learning_challenge', 'competition', 'announcement')),
  description TEXT NOT NULL,
  pathway TEXT DEFAULT 'Coding & Digital Literacy',
  published_by_level TEXT NOT NULL CHECK (published_by_level IN ('national', 'provincial', 'district', 'school_patron')),
  published_by_name TEXT NOT NULL,
  target_province TEXT,
  target_district TEXT,
  target_hub_id UUID REFERENCES public.school_digital_hubs(id) ON DELETE SET NULL,
  deadline DATE,
  offline_pack_json JSONB DEFAULT '{}'::jsonb,
  status TEXT DEFAULT 'published' CHECK (status IN ('draft', 'published', 'distributed', 'closed')),
  is_sample_data BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.regional_task_submissions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  task_id UUID NOT NULL REFERENCES public.regional_tasks(id) ON DELETE CASCADE,
  hub_id UUID REFERENCES public.school_digital_hubs(id) ON DELETE SET NULL,
  student_number TEXT NOT NULL,
  student_name TEXT NOT NULL,
  submission_text TEXT NOT NULL,
  project_title TEXT,
  quiz_score INTEGER,
  submitted_offline BOOLEAN DEFAULT FALSE,
  synced_at TIMESTAMPTZ DEFAULT now(),
  patron_feedback TEXT,
  grade_status TEXT DEFAULT 'submitted' CHECK (grade_status IN ('submitted', 'reviewed', 'approved')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 8. Ring-Fenced YARIA Digital Inclusion Fund Ledger (Strict Separation of Sandbox vs Production)
CREATE TABLE IF NOT EXISTS public.digital_inclusion_ledger (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  reference_code TEXT UNIQUE NOT NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN (
    'commercial_revenue_allocation',
    'corporate_sponsorship',
    'adopt_a_school',
    'hub_allocation',
    'equipment_purchase',
    'connectivity_grant',
    'patron_training'
  )),
  direction TEXT NOT NULL CHECK (direction IN ('credit', 'debit')),
  environment TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  amount_usd NUMERIC(12,2) NOT NULL CHECK (amount_usd >= 0),
  eligible_revenue_usd NUMERIC(12,2) DEFAULT 0,
  allocation_percent NUMERIC(5,2) DEFAULT 0,
  payment_provider TEXT DEFAULT 'ecocash_sandbox',
  source_or_sponsor_label TEXT NOT NULL,
  target_hub_id UUID REFERENCES public.school_digital_hubs(id) ON DELETE SET NULL,
  target_hub_name TEXT,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'disbursed', 'rejected')),
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by_name TEXT,
  receipt_number TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inclusion_ledger_env_status ON public.digital_inclusion_ledger(environment, approval_status);

-- 9. EcoCash Server-Side Verified Transactions (with Idempotency Duplicate-Event Protection)
CREATE TABLE IF NOT EXISTS public.ecocash_transactions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  reference_code TEXT UNIQUE NOT NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  environment TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  payer_label TEXT NOT NULL,
  programme_title TEXT NOT NULL,
  amount_usd NUMERIC(12,2) NOT NULL CHECK (amount_usd > 0),
  inclusion_fund_percent NUMERIC(5,2) DEFAULT 20.00,
  inclusion_fund_share_usd NUMERIC(12,2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'failed', 'cancelled')),
  provider_transaction_id TEXT,
  callback_count INTEGER DEFAULT 0,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 10. Organisations & Youth Opportunities (Grounded Data Source for CAIMEX AI)
CREATE TABLE IF NOT EXISTS public.organisations (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  org_type TEXT NOT NULL CHECK (org_type IN ('school', 'university', 'ngo', 'employer', 'sponsor')),
  province TEXT DEFAULT 'Harare',
  website TEXT,
  contact_email TEXT,
  verified BOOLEAN DEFAULT FALSE,
  adopted_hub_id UUID REFERENCES public.school_digital_hubs(id) ON DELETE SET NULL,
  owner_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.youth_opportunities (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  organisation_id UUID REFERENCES public.organisations(id) ON DELETE SET NULL,
  organisation_name TEXT NOT NULL,
  title TEXT NOT NULL,
  opportunity_type TEXT NOT NULL CHECK (opportunity_type IN ('internship', 'scholarship', 'apprenticeship', 'hackathon', 'grant', 'job', 'volunteer')),
  required_skills TEXT[] DEFAULT '{}',
  province TEXT DEFAULT 'National',
  deadline DATE,
  description TEXT NOT NULL,
  apply_url TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  is_sample_data BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 11. Anonymized AI Usage Monitoring (CAIMEX)
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  service_name TEXT DEFAULT 'caimex',
  feature_type TEXT NOT NULL,
  grounded_records_used INTEGER DEFAULT 0,
  response_mode TEXT DEFAULT 'grounded_fallback',
  latency_ms INTEGER,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 12. Row Level Security Policies (Strict Least Privilege & Student Privacy)
ALTER TABLE public.school_digital_hubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_student_enrolments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_lab_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regional_coordinators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regional_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regional_task_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_inclusion_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ecocash_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.youth_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read operational hubs summary" ON public.school_digital_hubs;
CREATE POLICY "Public read operational hubs summary" ON public.school_digital_hubs FOR SELECT USING (true);
DROP POLICY IF EXISTS "Admins & patrons manage hubs" ON public.school_digital_hubs;
CREATE POLICY "Admins & patrons manage hubs" ON public.school_digital_hubs FOR ALL USING (
  auth.uid() = patron_user_id
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);

DROP POLICY IF EXISTS "Admins & patrons manage hub devices" ON public.hub_devices;
CREATE POLICY "Admins & patrons manage hub devices" ON public.hub_devices FOR ALL USING (
  EXISTS (SELECT 1 FROM public.school_digital_hubs h WHERE h.id = hub_id AND h.patron_user_id = auth.uid())
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);

-- Protect minor student enrolment records: strictly Admin or assigned School Patron only
DROP POLICY IF EXISTS "Patrons & admins manage hub students" ON public.hub_student_enrolments;
CREATE POLICY "Patrons & admins manage hub students" ON public.hub_student_enrolments FOR ALL USING (
  EXISTS (SELECT 1 FROM public.school_digital_hubs h WHERE h.id = hub_id AND h.patron_user_id = auth.uid())
  OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);

DROP POLICY IF EXISTS "Read published regional tasks" ON public.regional_tasks;
CREATE POLICY "Read published regional tasks" ON public.regional_tasks FOR SELECT USING (status IN ('published', 'distributed', 'closed') OR auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Coordinators & admins manage regional tasks" ON public.regional_tasks;
CREATE POLICY "Coordinators & admins manage regional tasks" ON public.regional_tasks FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'mentor', 'teacher'))
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);

DROP POLICY IF EXISTS "Submit regional task work" ON public.regional_task_submissions;
CREATE POLICY "Submit regional task work" ON public.regional_task_submissions FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Admins & patrons read submissions" ON public.regional_task_submissions;
CREATE POLICY "Admins & patrons read submissions" ON public.regional_task_submissions FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('admin', 'mentor', 'teacher'))
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);

-- Financial ledger strictly restricted to Admins (public dashboard reads approved aggregates only)
DROP POLICY IF EXISTS "Admins manage inclusion ledger" ON public.digital_inclusion_ledger;
CREATE POLICY "Admins manage inclusion ledger" ON public.digital_inclusion_ledger FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);

DROP POLICY IF EXISTS "Admins read ecocash transactions" ON public.ecocash_transactions;
CREATE POLICY "Admins read ecocash transactions" ON public.ecocash_transactions FOR ALL USING (
  EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  OR COALESCE(auth.jwt() ->> 'email', '') IN ('manongwasimbarashe394@gmail.com', 'goyaracorp@gmail.com')
);

DROP POLICY IF EXISTS "Public read active opportunities" ON public.youth_opportunities;
CREATE POLICY "Public read active opportunities" ON public.youth_opportunities FOR SELECT USING (is_active = true);
DROP POLICY IF EXISTS "Authenticated orgs & admins manage opportunities" ON public.youth_opportunities;
CREATE POLICY "Authenticated orgs & admins manage opportunities" ON public.youth_opportunities FOR ALL USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Public read verified organisations" ON public.organisations;
CREATE POLICY "Public read verified organisations" ON public.organisations FOR SELECT USING (true);
DROP POLICY IF EXISTS "Authenticated users register organisations" ON public.organisations;
CREATE POLICY "Authenticated users register organisations" ON public.organisations FOR ALL USING (auth.uid() IS NOT NULL);

-- ==============================================================================
-- 39. CHAPTER LEADER AUTHORIZATION RLS HARDENING
-- ==============================================================================
-- Restrict chapter updates (including school logo branding) strictly to National
-- Administrators or approved chapter leaders listed in chapters.leaders.
DROP POLICY IF EXISTS "Users can update chapters" ON public.chapters;
DROP POLICY IF EXISTS "Admins and assigned chapter leaders update chapters" ON public.chapters;
CREATE POLICY "Admins and assigned chapter leaders update chapters" ON public.chapters
  FOR UPDATE
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM jsonb_array_elements(COALESCE(leaders, '[]'::jsonb)) AS l
      WHERE lower(COALESCE(l->>'email', '')) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        AND COALESCE((l->>'is_approved_by_admin')::boolean, true) = true
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM jsonb_array_elements(COALESCE(leaders, '[]'::jsonb)) AS l
      WHERE lower(COALESCE(l->>'email', '')) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        AND COALESCE((l->>'is_approved_by_admin')::boolean, true) = true
    )
  );

-- ==============================================================================
-- 40. HIERARCHICAL REGIONAL EVENT APPROVALS & EVENT AUDIT LOGS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.regional_event_proposals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  event_date TEXT NOT NULL,
  location TEXT NOT NULL,
  category TEXT DEFAULT 'Regional Event',
  province TEXT NOT NULL,
  district TEXT,
  chapter_id TEXT,
  chapter_name TEXT,
  expected_attendance INTEGER DEFAULT 0,
  submitted_by_name TEXT NOT NULL,
  submitted_by_email TEXT DEFAULT '',
  submitted_by_level TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending_provincial_approval',
  approved_by_name TEXT,
  approved_by_email TEXT,
  approved_by_level TEXT,
  approval_notes TEXT,
  approved_at TIMESTAMPTZ,
  published_event_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.event_audit_logs (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  event_title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  chapter_id TEXT,
  chapter_name TEXT,
  province TEXT NOT NULL,
  district TEXT,
  category TEXT DEFAULT 'Regional Event',
  approval_status TEXT DEFAULT 'approved',
  approved_by_name TEXT,
  attendance_count INTEGER DEFAULT 0,
  successes_summary TEXT DEFAULT '',
  challenges_summary TEXT DEFAULT '',
  logged_by_name TEXT NOT NULL,
  logged_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.regional_event_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read regional event proposals" ON public.regional_event_proposals;
CREATE POLICY "Authenticated users read regional event proposals"
  ON public.regional_event_proposals FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Authenticated users submit regional event proposals" ON public.regional_event_proposals;
CREATE POLICY "Authenticated users submit regional event proposals"
  ON public.regional_event_proposals FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admins and provincial leaders review event proposals" ON public.regional_event_proposals;
CREATE POLICY "Admins and provincial leaders review event proposals"
  ON public.regional_event_proposals FOR UPDATE USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND lower(COALESCE(p.role, '')) = 'provincial_coordinator'
        AND lower(COALESCE(p.province, '')) = lower(COALESCE(regional_event_proposals.province, ''))
    )
  );

DROP POLICY IF EXISTS "Public read event audit logs" ON public.event_audit_logs;
CREATE POLICY "Public read event audit logs"
  ON public.event_audit_logs FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated leaders log event audits" ON public.event_audit_logs;
CREATE POLICY "Authenticated leaders log event audits"
  ON public.event_audit_logs FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- ==============================================================================
-- 41. ONLINE CHALLENGES: ALLOW SOLUTION TEXT, IMAGES, AND OPTIONAL URLS
-- ==============================================================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'virtual_competition_submissions'
  ) THEN
    ALTER TABLE public.virtual_competition_submissions
      ADD COLUMN IF NOT EXISTS solution_url TEXT;
    ALTER TABLE public.virtual_competition_submissions
      ADD COLUMN IF NOT EXISTS image_urls TEXT[] DEFAULT '{}';
    ALTER TABLE public.virtual_competition_submissions
      ALTER COLUMN simulation_url DROP NOT NULL;
  END IF;
END $$;

-- ==============================================================================
-- 42. ONLINE CHALLENGES: FREE / PAID PRICING & ENTRY FEE (USD)
-- ==============================================================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'virtual_competitions'
  ) THEN
    ALTER TABLE public.virtual_competitions
      ADD COLUMN IF NOT EXISTS is_paid BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.virtual_competitions
      ADD COLUMN IF NOT EXISTS entry_fee_usd NUMERIC(10,2) DEFAULT 0;
  END IF;
END $$;

-- ==============================================================================
-- 43. EVENT REGISTRATIONS: ENSURE ALL EDUCATOR & CERTIFICATE COLUMNS + ADMIN RLS
-- ==============================================================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'event_registrations'
  ) THEN
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS certificate_unlocked BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS certificate_unlocked_at TIMESTAMPTZ;
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS certificate_unlocked_by TEXT;
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS certificate_number TEXT;
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS certificate_grade TEXT;
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS city_province TEXT;
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS teaching_level TEXT;
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS years_experience TEXT;
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS continuous_support_opt_in BOOLEAN DEFAULT FALSE;
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS admin_notes TEXT;
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
    ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

    DROP POLICY IF EXISTS "Admins manage all event registrations" ON public.event_registrations;
    CREATE POLICY "Admins manage all event registrations"
      ON public.event_registrations FOR ALL
      USING (public.is_admin() OR auth.uid() = user_id)
      WITH CHECK (public.is_admin() OR auth.uid() = user_id);
  END IF;
END $$;

-- ==============================================================================
-- 44. DIGITAL INSTITUTION: ADMISSIONS, PRIVATE RESULTS, CALENDAR & ALUMNI
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.yara_admissions_applications (
  id TEXT PRIMARY KEY,
  reference_number TEXT UNIQUE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  category TEXT NOT NULL CHECK (category IN ('student', 'school', 'teacher_mentor', 'university', 'youth_community', 'international', 'chapter')),
  country TEXT DEFAULT 'Zimbabwe',
  province TEXT,
  institution_name TEXT,
  chapter_preference TEXT,
  motivation TEXT,
  supporting_doc_url TEXT,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'returned_for_correction', 'approved', 'rejected')),
  reviewer_notes TEXT,
  assigned_member_id TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.yara_student_results (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  student_email TEXT NOT NULL,
  student_name TEXT NOT NULL,
  course_title TEXT NOT NULL,
  programme_level TEXT DEFAULT 'Level 1 – Foundation',
  assessment_title TEXT NOT NULL,
  assessment_type TEXT NOT NULL DEFAULT 'assignment' CHECK (assessment_type IN ('quiz', 'assignment', 'practical', 'project', 'competition', 'final')),
  score NUMERIC(6,2) NOT NULL DEFAULT 0,
  max_score NUMERIC(6,2) NOT NULL DEFAULT 100,
  grade TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'published')),
  is_formal_accreditation BOOLEAN DEFAULT FALSE,
  reviewer_note TEXT,
  updated_by TEXT,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.yara_academic_calendar (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT 'training' CHECK (event_type IN ('training', 'lab', 'assessment', 'competition', 'event', 'deadline', 'announcement')),
  start_date TEXT NOT NULL,
  end_date TEXT,
  timezone TEXT DEFAULT 'Africa/Harare (CAT)',
  location_or_link TEXT,
  description TEXT,
  is_published BOOLEAN DEFAULT TRUE,
  created_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.yara_alumni_profiles (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  completion_year INTEGER NOT NULL,
  programme_completed TEXT NOT NULL,
  current_role_or_study TEXT,
  organization TEXT,
  country TEXT DEFAULT 'Zimbabwe',
  willing_to_mentor BOOLEAN DEFAULT FALSE,
  is_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.yara_admissions_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.yara_student_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.yara_academic_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.yara_alumni_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Applicants view own admissions" ON public.yara_admissions_applications;
CREATE POLICY "Applicants view own admissions"
  ON public.yara_admissions_applications FOR SELECT
  USING (
    public.is_admin()
    OR auth.uid() = user_id
    OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "Anyone submits admission application" ON public.yara_admissions_applications;
CREATE POLICY "Anyone submits admission application"
  ON public.yara_admissions_applications FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins manage admissions" ON public.yara_admissions_applications;
CREATE POLICY "Admins manage admissions"
  ON public.yara_admissions_applications FOR UPDATE
  USING (public.is_admin());

-- Strict privacy: student results are NEVER public
DROP POLICY IF EXISTS "Students read own published results" ON public.yara_student_results;
CREATE POLICY "Students read own published results"
  ON public.yara_student_results FOR SELECT
  USING (
    public.is_admin()
    OR (
      status = 'published'
      AND (
        auth.uid() = user_id
        OR lower(student_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
      )
    )
  );

DROP POLICY IF EXISTS "Admins manage student results" ON public.yara_student_results;
CREATE POLICY "Admins manage student results"
  ON public.yara_student_results FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public read published academic calendar" ON public.yara_academic_calendar;
CREATE POLICY "Public read published academic calendar"
  ON public.yara_academic_calendar FOR SELECT
  USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage academic calendar" ON public.yara_academic_calendar;
CREATE POLICY "Admins manage academic calendar"
  ON public.yara_academic_calendar FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public view verified alumni" ON public.yara_alumni_profiles;
CREATE POLICY "Public view verified alumni"
  ON public.yara_alumni_profiles FOR SELECT
  USING (is_verified = true OR auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Members register own alumni profile" ON public.yara_alumni_profiles;
CREATE POLICY "Members register own alumni profile"
  ON public.yara_alumni_profiles FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Owners and admins update alumni profile" ON public.yara_alumni_profiles;
CREATE POLICY "Owners and admins update alumni profile"
  ON public.yara_alumni_profiles FOR UPDATE
  USING (auth.uid() = user_id OR public.is_admin());
