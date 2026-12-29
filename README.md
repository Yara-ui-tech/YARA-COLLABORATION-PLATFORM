# YARA Digital Platform & Collaboration Ecosystem (`www.yaria.tech`)

**Young Africans Robotics Association (YARA)**  
*Empowering Africa Through Robotics, STEM and Innovation.*

YARA is a connected digital institution and youth innovation ecosystem for students, schools, universities, teachers, mentors, regional coordinators, partners, and alumni across Zimbabwe and Africa. It brings learning, membership, chapters, competitions, events, certificates, financial transparency, and administration together in one web platform.

---

## 1. Platform Overview — Four Connected Systems

| System | Purpose | Key Routes |
|---|---|---|
| **A. Institutional Website** | Public home, programmes, events, partnerships, admissions, impact, and certificate verification | `/`, `/about`, `/programs`, `/training`, `/events`, `/partners`, `/impact`, `/admissions`, `/verify` |
| **B. Student Self-Service Portal** | Simple university-style student dashboard with Student Number, Membership Status, 6 core tiles, and live Learning Progress | `/portal` (aliases: `/self-service`, `/student-portal`), `/profile`, `/learn`, `/resources`, `/mentorship`, `/contact` |
| **C. Digital Campus & Youth Network** | Chapters, school logos, robotics clubs, competitions, online challenges, project showcase, alumni network, and rural digital hubs | `/chapters`, `/schools`, `/competitions`, `/projects`, `/alumni`, `/digital-hub`, `/talent-passport`, `/organisations` |
| **D. National Admin & MIS** | Role-based management console for Master Admins, Provincial/District Coordinators, and School Patrons | `/admin`, `/regional-portal`, `/inclusion-fund` |

---

## 2. How the Platform Works (Step by Step)

### Sign Up & Chapters (`/auth`, `/chapters`)
1. Every new member creates an account and **must select an existing chapter** or choose **`+ Create New Chapter`** if their school/community chapter does not exist yet.
2. Chapter leaders can upload, preview, replace, and remove their **official school logo** (PNG, JPG, JPEG, or WebP up to 2 MB with magic-byte validation). Permissions ensure leaders only edit their own assigned chapter.

### Admissions & Application Tracking (`/admissions` / `/apply`)
1. Applicants choose a category: **Individual Student**, **School**, **Teacher / Mentor**, **University Student**, **Youth & Community**, **International**, or **New Chapter**.
2. Submitting generates a unique reference code (`YARA-APP-YYYY-XXXXX`) and automatically blocks duplicate active applications for the same email and category.
3. Applicants can track status (`submitted`, `under_review`, `returned_for_correction`, `approved`, `rejected`) in **Track My Application**.

### Student Self-Service Portal (`/portal`)
- Compact deep navy (`#101E48`) header with the YARA logo, **YARA PORTAL / STUDENT SELF-SERVICE**, and live Supabase notification bell.
- Time-aware greeting (`Good morning / Good afternoon / Good evening, [Name]!`).
- Two `#263C70` info boxes showing **Student Number** (`member_id`) and **Membership Status**.
- Clean white dashboard with **6 service tiles** (2 columns on mobile, 3 on desktop):
  - **My Courses** – Learning (`/learn`)
  - **My Results** – Assessments (strictly private `yara_student_results`)
  - **My Finances** – Statements (`financial_records` + `event_registrations`)
  - **Events** – Upcoming (`/events`)
  - **My Clubs** – Communities (`/chapters`)
  - **Certificates** – Achievements (`certificates` + verification)
- **Learning Progress** panel showing the programme name, current level, completion percentage, and `#3475C8` progress bar calculated from real completed modules via `calculateUserOverallProgress()`.

### E-Learning Academy & Rural School Digital Hubs (`/learn`, `/digital-hub`)
- Structured robotics, coding, electronics, AI, IoT, and digital literacy learning pathways.
- Rural hubs support shared school computers using **student number + PIN** or school-issued QR access, offline learning pack caching, and reconnect synchronisation.

### Online Challenges & Competitions (`/competitions`)
- Admins can create **Free** or **Paid** (with required USD entry fee) online challenges.
- Participants can submit any combination of:
  - Written solution (`writeup`)
  - Up to **5 uploaded solution images** (PNG/JPG/WebP, up to 5 MB each)
  - Optional **URL(s)** (Solution/Project URL, Simulation, GitHub, Video, or Schematic)

### Regional Coordination & Hierarchical Event Approvals (`/regional-portal`)
- **Strict Geographic Scoping**: Provincial coordinators see only members in their province; District coordinators see only their district; School patrons see only their school.
- **Event Approval Hierarchy**:
  - District / chapter / member event proposals → require **Provincial Leader** approval.
  - Provincial event proposals → require **National Admin** approval.
  - National Admin proposals → approved immediately.
- Approved events are published to Events and recorded in `event_audit_logs` for reporting.

### Automated Weekly, Monthly & Annual Chapter Reports (`/chapters`)
- Secretaries can submit **Weekly**, **Monthly**, **Quarterly**, or **Annual** reports directly on the platform (no external Google Drive link required).
- Every report captures **Activities Undertaken**, **Audited Events**, **What Succeeded**, and **Challenges Faced**.
- Ready-to-fill **Report Templates** can be downloaded anytime.
- The **Annual Report Compiler** automatically merges all weekly and monthly reports + audited events for a chapter and year into one downloadable document.

### Teachers, AI for Educators & Certificates (`/educator-portal`, `/admin`, `/verify`)
- **All Signed-Up Teachers (Grant AI Cert)** tab merges every signed-up teacher/educator profile with all AI for Educators event registrants and lets admins retroactively grant certificates.
- **Certificate Unlock Manager** (`CertificateUnlockAdminManager.tsx`) aggregates certificates from `event_registrations`, `yara_certificates`, `certificates`, and `yara_accredited_certificates`.
- **Certificate Studio** (`YaraCertificateStudioHub.tsx`) supports:
  - Visual template editing & **Bulk Layout Sync** (apply one template layout to all unlocked certificates in a category or across all categories while keeping each recipient's personal data).
  - **Sync Device → Cloud**, **Export Backup**, and **Import Backup** buttons to move locally cached mobile records directly into Supabase so desktop and phone match.
- Public verification (`/verify` and `/verify-certificate`) checks certificate status without exposing private student data.

### Digital Membership ID Cards & Alumni (`/profile`, `/alumni`, `/admin`)
- Configurable CR80 double-sided membership ID cards with unique member IDs, role badges, Executive Director signature, and QR verification tokens.
- Graduates can join the **Alumni Network** (`/alumni`), share career/university updates, and opt in to mentor younger innovators.

---

## 3. Tech Stack & Project Structure

- **Frontend**: React 19, Vite 6, TypeScript, Tailwind CSS v4, React Router v7, Lucide Icons, Motion
- **PDF & QR Export**: `jspdf`, `html2canvas`, `qrcode`
- **Backend / Realtime**: Express, Socket.IO (`server/index.ts`), optional `ALLOWED_ORIGINS` CORS configuration
- **Database / Auth / Storage**: Supabase (PostgreSQL, Row Level Security, Auth, Storage)

```text
├── database.sql                       # Full schema & incremental migration sections (latest: 39–44)
├── server/                            # Express + Socket.IO server & integration services
│   ├── index.ts                       # API entrypoint + CORS allowlist
│   └── services/                      # CAIMEX AI, EcoCash sandbox, Econet A2P SMS services
├── src/
│   ├── App.tsx                        # Routes across public, portal, campus & admin systems
│   ├── components/
│   │   ├── admin/                     # Admin Console tabs (Certificate Studio, Teachers, Challenges, etc.)
│   │   ├── chapters/                  # Chapter details, logo upload, Secretary & automated reports
│   │   ├── competition/               # Online challenge cards, submission modal, certificate modal
│   │   ├── public/                    # Public layout & navigation header
│   │   └── regional/                  # Scoped regional members & event approval panel
│   ├── pages/                         # Home, Admissions, StudentSelfServicePortal, AlumniPortal, etc.
│   ├── services/                      # Supabase & offline-resilient service layer
│   ├── types/                         # Shared TypeScript interfaces
│   └── utils/                         # Logo validation, report automation, device-to-cloud sync
└── tests/
    └── yariaEcosystem.test.ts         # Automated unit tests (14 checks)
```

---

## 4. Running Locally

### Prerequisites
- Node.js 18+ and npm
- A Supabase project (URL and anon key)

### Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Create your local environment file (`.env` / `.env.local`) with placeholder values replaced by your own keys — **never commit secrets to Git**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - Optional backend settings: `ALLOWED_ORIGINS`, `GEMINI_API_KEY`, partner API keys (kept server-side only)
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Optional backend API / realtime server:
   ```bash
   npm run server
   ```

---

## 5. Database Migrations (`database.sql`)

> **Important:** When updating an existing Supabase database, run **only the specific new section(s)** at the bottom of `database.sql` rather than re-running the entire file from line 1.

Recent migration sections added to `database.sql`:
- **Section 39**: Hardened `public.chapters` `UPDATE` RLS (admins and approved chapter leaders only).
- **Section 40 (at end)**: `regional_event_proposals` and `event_audit_logs` tables + RLS.
- **Section 41**: `virtual_competition_submissions` (`solution_url`, `image_urls`, nullable `simulation_url`).
- **Section 42**: `virtual_competitions` (`is_paid`, `entry_fee_usd`).
- **Section 43**: Ensures all `event_registrations` educator/certificate columns exist + `"Admins manage all event registrations"` RLS policy.
- **Section 44**: Digital Institution tables (`yara_admissions_applications`, `yara_student_results`, `yara_academic_calendar`, `yara_alumni_profiles`) + strict RLS.

*(Note: The legacy automatic `sync_all_auth_users_to_profiles()` execution in the earlier Section 40 import block has been disabled and revoked from `anon`/`authenticated` so deleted members are not automatically re-imported.)*

---

## 6. Testing & Building

- **Run automated unit tests**:
  ```bash
  npx tsx tests/yariaEcosystem.test.ts
  ```
  Covers zero mock data seeding, shared-computer PIN/QR auth, offline sync, EcoCash sandbox logic, CAIMEX PII scrubbing, Econet SMS sandbox mode, regional hierarchy scoping, Digital ID QR privacy, AI for Educators certificate order, chapter logo magic-byte validation & permissions, regional member scoping, hierarchical event approval, automated report compilation, and bulk certificate template sync.
- **Build for production**:
  ```bash
  npm run build
  ```

---

## 7. Security & External Integration Notes

- **Security**: Row Level Security (RLS) protects student results (never public), admissions records, event registrations, chapter updates, and financial records. No service-role keys are placed in frontend code. Public QR verification pages expose only approved non-private details.
- **Partner-Dependent Integrations**: Live production payment/messaging/AI connectors (EcoCash production gateway, Econet A2P SMS / zero-rating, and live CAIMEX AI API) run behind modular server-side boundaries in `server/services/` and require approved partner credentials before production activation.
