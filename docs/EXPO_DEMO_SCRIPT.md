# YARIA Ecosystem — Live Expo Demonstration Script (5–7 Minutes)

> **Honesty Reminder for Presenters:** Always state clearly to judges, sponsors, and visitors that the live EcoCash checkout and Chiedza Rural Hub records in the demo run in **SANDBOX / SYNTHETIC DEMONSTRATION MODE** (no real money is charged, and partner APIs such as live EcoCash Production, CAIMEX LLM, and Econet A2P SMS await final partner credentials).

---

## Minute 0:00 – 1:00 | Vision & One-Click 8-Stage Ecosystem Walkthrough (`/ecosystem-demo`)
1. Open **`/ecosystem-demo`** and point out the amber **`SYNTHETIC DEMONSTRATION DATA — SANDBOX MODE`** badge.
2. Explain YARIA's core mission: *"Your Potential, Your Pathway, Your Future — ensuring a rural learner without a smartphone, personal email, or mobile data still accesses world-class digital skills, robotics, AI coaching, and verified opportunities."*
3. Click **`Run Full 8-Stage Live Demo`** and watch all 8 stages turn green live:
   - Urban school commercial purchase ($250 Sandbox) -> 25% ($62.50 Sandbox) automatically ring-fenced into the Digital Inclusion Fund -> Admin allocates & disburses to Chiedza Rural Hub (Makonde) -> Provincial Coordinator publishes Smart Irrigation Challenge -> District Coordinator cascades to Makonde -> Patron caches offline lab pack -> Rural Student (`YARIA-STU-001` / PIN `2026`) submits work **offline** -> Hub reconnects & syncs to National Impact Analytics.

---

## Minute 1:00 – 2:30 | Sustainable Cross-Subsidy & Replay Protection (`/inclusion-fund`)
1. Open **`/inclusion-fund`**.
2. Highlight the **Verified Production Fund** vs **Sandbox / Simulated Credits** cards (showing strict accounting honesty).
3. Run a sandbox EcoCash payment (try `Success`, `Failed`, or `Cancelled`), then click **`Test Duplicate Replay`** to demonstrate live idempotency protection (zero double-credits on repeated webhooks).

---

## Minute 2:30 – 4:00 | Rural Shared-Computer Lab & Offline Sync (`/digital-hub`)
1. Open **`/digital-hub`** (Student Kiosk view).
2. Toggle **`Simulate Offline Mode`** ON (proving the lab works with zero internet).
3. Log in with synthetic student **`YARIA-STU-001`** and PIN **`2026`** (or scan/click the School QR pass). Point out the live **5-minute shared-PC inactivity auto-logout timer**.
4. Submit a project offline -> show the **Pending Sync** counter increment -> toggle Offline Mode OFF -> click **`Sync Now`** and watch the submission synchronize.
5. Briefly show the **School Patron Lab Console** (10/15/20-PC inventory, maintenance tracking, and instant Patron PIN reset).

---

## Minute 4:00 – 5:15 | Delegated Regional Governance (`/regional-portal`)
1. Open **`/regional-portal`**.
2. Switch between **National**, **Provincial (Mashonaland West)**, **District (Makonde)**, and **Patron (Chiedza)** to demonstrate real geographic permission boundary enforcement (attempting to publish to another province triggers an immediate scope block).

---

## Minute 5:15 – 6:30 | Youth Talent Passport, CAIMEX AI & Verified Digital ID (`/talent-passport`, `/profile`, `/expo`)
1. Open **`/talent-passport`** and ask **CAIMEX AI** (`Opportunity Match` or `Skills Gap Analysis`). Emphasize PII scrubbing and 100% grounded recommendations drawn only from live YARIA courses and verified partner opportunities (`/organisations`).
2. Show the **CR80 Digital Membership ID Card** (`/profile`) with its back-only dynamic verification QR (`/verify/:token`).
3. *(Admin Only)* Launch **`/expo`** and say **"Hey YARA"** to conclude with the live voice-interactive exhibition deck!
