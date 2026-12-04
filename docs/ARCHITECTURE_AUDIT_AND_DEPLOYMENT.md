# YARIA Ecosystem — Architecture Audit, Security Review & Deployment Guide

> **Vision:** **YARIA — Your Potential, Your Pathway, Your Future**  
> Built directly on top of the existing YARA Collaboration Platform (`React 19 + TypeScript + Vite + Supabase + Express/Socket.IO`), preserving 100% of existing working modules, routes, and database records.

---

## 1. Existing System Architecture Audit (Preserved Modules)

Before adding new ecosystem capabilities, the existing platform was audited to ensure zero destructive rewrites or data loss:

| Layer | Existing Preserved Capability | Status |
| :--- | :--- | :--- |
| **Auth & Profiles** | Supabase Auth (`AuthContext`, `Auth.tsx`, `Profile.tsx`), chapter membership | Preserved & extended with **mandatory chapter selection or new chapter creation** during registration |
| **Digital Academy (LMS)** | `YaraLearning.tsx`, `unifiedCourseService.ts`, quizzes, certificates | Preserved & wired as grounded source for CAIMEX AI |
| **Dynamic ID Card System** | CR80 double-sided designer (`IdCardManagementAdminTab`), 300-DPI PDF export, back-only dynamic QR verification (`/verify/:token`) | Preserved & offline-hardened |
| **Certificate Studio** | `YaraCertificateStudioHub`, official YARA logo & seal, `/verify-certificate` | Preserved |
| **Econet E-Novate Expo 2026** | `/econet-expo` two-stage flow (tag now; Certificate of Representation from 8 Dec 2026) & Admin-only `/expo` deck with hands-free **Hey YARA** voice assistant | Preserved |
| **Safeguarding & Mentorship** | `/safeguarding/*`, `/mentorship`, mentor reviews & mentored counters, admin feedback sync | Preserved |

---

## 2. New Integrated YARIA Ecosystem Modules

1. **School Digital Hub Portal (`/digital-hub`)**
   - Supports 10, 15, and 20-computer underserved school labs (`school_digital_hubs`, `hub_devices`, `hub_lab_sessions`).
   - **Shared-Computer Student Access** without personal smartphones, email, or mobile data: Student Number + SHA-256 salted PIN login, School QR pass login, 5-minute inactivity auto-logout, and Patron-assisted PIN resets.
   - **Offline-First Sync (`offlineSyncService.ts`)**: Caches regional challenges locally for offline lab execution, queues student work & quiz scores while disconnected, and automatically syncs when connectivity returns.
2. **Regional Coordinator Portal (`/regional-portal`)**
   - Enforces `National Administrator > Provincial Coordinator > District Coordinator > School Patron > Student` hierarchy via `canCoordinatorManageTarget()`.
   - Publishes and cascades tasks, competitions, and announcements strictly within geographic boundaries, separating **Verified** vs **Sample** metrics.
3. **Digital Inclusion Fund & Public Aggregate Impact (`/inclusion-fund`)**
   - Implements the sustainable **Commercial Cross-Subsidy Model** (Urban commercial licences & Adopt-a-School sponsorships -> ring-fenced rural inclusion fund).
   - Server-side EcoCash Sandbox checkout (`server/services/ecocashService.ts`) with idempotent duplicate-callback replay protection, admin confirmation dialogs (`confirmAction`), and strict segregation of **Verified Production** vs **Sandbox / Simulated** funds.
4. **Organisation Portal (`/organisations`)**
   - Onboarding for schools, universities, NGOs, employers, and sponsors; Adopt-a-School hub linking; and verified youth opportunity publishing that feeds CAIMEX AI grounding.
5. **Youth Talent Passport & CAIMEX AI Advisor (`/talent-passport`)**
   - Displays skills, chapter identity, Academy progress, certificates, and Digital ID link alongside the server-side **CAIMEX AI Advisor** (`server/services/caimexService.ts`) with PII scrubbing, rate limiting, and strictly grounded recommendations.
6. **Guided 8-Stage Synthetic Demo (`/ecosystem-demo`)**
   - Prominently labeled `SYNTHETIC DEMONSTRATION DATA — SANDBOX MODE` for live stakeholder and expo walkthroughs.

---

## 3. Security & Secrets Hygiene Audit

- **`.gitignore` & Git Tracked Files**: Audited `git ls-files`; zero `.env` files or secret keys are committed. (`mobile/android/app/debug.keystore` is a standard Android debug keystore, not a production release key.)
- **Fixed Frontend Secret Exposure (`vite.config.ts`)**: Removed `process.env.GEMINI_API_KEY` from Vite client `define` so server-side AI keys are never embedded into browser JS bundles.
- **Advisory Findings for Production Hardening**:
  1. `src/lib/supabase.ts` contains public fallback `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (client-safe anon key protected by Supabase RLS, not a `service_role` key). In strict production deployments, inject both solely via environment variables.
  2. `server/index.ts` currently allows wildcard CORS for local development. Restrict `cors({ origin })` using `ALLOWED_ORIGINS` before exposing the Express backend publicly.
  3. Keep `VITE_GEMINI_API_KEY` unset in frontend builds so all AI calls route through server-side `/api/ai/caimex`.

---

## 4. Partner Credentials & Approvals Pending

The following external integrations are architecturally wired server-side with honest sandbox fallbacks and **require official partner credentials before enabling production mode**:

| Integration | Required Server Environment Variables | Current Mode |
| :--- | :--- | :--- |
| **CAIMEX AI** | `CAIMEX_API_KEY`, `CAIMEX_API_BASE_URL`, `CAIMEX_MODEL` | `grounded_local_fallback` (strictly grounded in live YARIA DB catalog) |
| **EcoCash Production** | `ECOCASH_ENV=production`, `ECOCASH_API_BASE_URL`, `ECOCASH_API_KEY`, `ECOCASH_MERCHANT_CODE`, `ECOCASH_WEBHOOK_SECRET` | `sandbox` (simulated funds only — never counted as real money) |
| **Econet A2P SMS / Zero-Rating** | `ECONET_SMS_ENV=production`, `ECONET_SMS_BASE_URL`, `ECONET_SMS_API_KEY`, `ECONET_SMS_SENDER_ID` | `sandbox_dry_run` (partner approval required for live A2P delivery and any zero-rating) |

---

## 5. Deployment Steps

1. **Database Migration (Idempotent & Non-Destructive)**:
   - Open your Supabase SQL Editor and run the `2026-12-04: YARIA DIGITAL INCLUSION ECOSYSTEM` block appended at the bottom of `database.sql`. All statements use `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
2. **Environment Configuration**:
   - Copy `.env.example` to `.env` (never commit `.env`) and populate Supabase + any approved partner keys.
3. **Verify Tests & Production Build**:
   ```bash
   npx tsx tests/yariaEcosystem.test.ts
   npm run build
   ```
4. **Deploy Frontend & Express Backend**:
   - Frontend builds to `dist/` (Vercel / Netlify / static CDN).
   - Backend runs via `npm run start:server` (or container/VM with server-only env vars) and reverse-proxies `/api/*`.
