# YARIA Administrator & School Patron Operations Guide

---

## Part 1: National & Platform Administrators (`/admin`, `/inclusion-fund`, `/regional-portal`)

### 1. Mandatory Chapter Membership on Registration
- Every new member registering at `/auth` must either:
  - Select their existing YARA/YARIA chapter from the dropdown, **or**
  - Click **`+ Create New Chapter`** to register a new High School, Primary School, University, or Community/Rural Hub chapter immediately.

### 2. Digital Membership ID Cards (`/admin` -> Membership Management -> ID Card Designer)
- Customize every front/back visual element of the double-sided CR80 (`85.60 × 53.98 mm`) card without editing source code.
- Configure official roles (`MEMBER`, `MENTOR`, `EXECUTIVE`, `TEACHER`), validity durations, Executive Director signature, contact info, and print 300-DPI single or bulk PDF sheets.
- Verify any card publicly via its **back-side QR code** at `/verify/<token>` (displays only safe public verification status; never exposes personal email, phone, or internal UUIDs).

### 3. Digital Inclusion Fund Governance (`/inclusion-fund`)
- **Strict Transparency**: Verified Production totals and Sandbox/Simulated totals are permanently segregated.
- **Allocating Grants to Rural Hubs**:
  1. Sign in as a YARIA Administrator.
  2. Select the target underserved rural hub, allocation category (Computer Lab Setup, Equipment/Kits, Connectivity, or Patron Training), and amount.
  3. Confirm the allocation dialog — records start as `PENDING`.
  4. Review and click **Approve** -> **Mark Disbursed** (each action requires explicit confirmation and stamps the approving administrator's name and receipt number).

### 4. Regional Governance (`/regional-portal`)
- Scope hierarchy is enforced automatically:
  - **National Administrator**: All provinces, districts, and hubs.
  - **Provincial Coordinator**: Only districts and hubs inside their assigned province.
  - **District Coordinator**: Only hubs inside their assigned province and district.
  - **School Patron**: Only their assigned school digital hub.

---

## Part 2: School Patrons (`/digital-hub`)

### 1. Enrolling Underserved Rural Students (No Smartphone or Email Needed)
1. Open `/digital-hub` and switch to **School Patron Lab Console**.
2. Select your school hub (10, 15, or 20-computer tier).
3. Enter the student's full name, Form/Grade, gender, a 4-digit PIN (or auto-generate), and verify **Parent/Guardian Consent**.
4. Issue the generated **Student Number** (e.g., `YARIA-STU-003`), **4-digit PIN**, and **School QR Access Pass**.

### 2. Shared-Computer Safety & Patron-Assisted PIN Reset
- Shared lab computers automatically log out inactive students after **5 minutes** (`300 seconds`) to protect student privacy on shared workstations.
- If a learner forgets their PIN, the School Patron can issue a fresh 4-digit PIN immediately from the **Enrolled Students** table (PINs are stored only as salted SHA-256 hashes).

### 3. Running Offline Lab Sessions & Syncing Work
1. While the school router has connectivity, click **Cache Offline Pack** so regional challenges and quizzes are stored locally on the lab browser/server.
2. During power or internet outages, students continue logging in with Student Number + PIN, completing quizzes, and submitting projects **offline** (queued automatically).
3. When connectivity returns, click **Sync Now** (or reconnect online) — all pending student submissions upload cleanly to Regional & National dashboards.
