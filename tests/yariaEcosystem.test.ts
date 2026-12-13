import assert from 'node:assert/strict';

// Minimal in-memory localStorage polyfill for Node execution of frontend services
const memStorage = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => (memStorage.has(k) ? memStorage.get(k)! : null),
  setItem: (k: string, v: string) => {
    memStorage.set(k, String(v));
  },
  removeItem: (k: string) => {
    memStorage.delete(k);
  },
  clear: () => memStorage.clear()
};

import {
  authenticateHubStudent,
  authenticateHubStudentByQr,
  canCoordinatorManageTarget,
  enrollHubStudent,
  ensureSyntheticDemoSeed,
  hashStudentPin,
  listInclusionLedgerEntries,
  listOrganisations,
  listRegionalTasks,
  listSchoolDigitalHubs,
  listYouthOpportunities,
  patronResetStudentPin,
  publishRegionalTask,
  recordInclusionLedgerEntry,
  saveSchoolDigitalHub,
  submitStudentTaskWork,
  syncPendingOfflineSubmissions,
  listTaskSubmissions
} from '../src/services/yariaEcosystemService';
import {
  cacheTasksForOfflineHub,
  getCachedOfflinePacks,
  getPendingOfflineSubmissions
} from '../src/services/offlineSyncService';
import {
  checkCaimexRateLimit,
  minimizeStudentPii,
  runCaimexAssistant
} from '../server/services/caimexService';
import {
  getEcoCashRuntimeMode,
  initiateEcoCashPayment,
  processEcoCashCallback,
  verifyEcoCashTransaction
} from '../server/services/ecocashService';
import { dispatchEconetA2PSms } from '../server/services/econetSmsService';
import {
  issueIdCardForMember,
  verifyMemberIdToken
} from '../src/services/idCardManagementService';
import {
  createDefaultYaraDesign,
  populateDesignWithRecord
} from '../src/services/yaraCertificateStudioService';

async function runTests() {
  let passed = 0;
  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      passed += 1;
      console.log(`✅ PASS: ${name}`);
    } catch (err) {
      console.error(`❌ FAIL: ${name}`);
      console.error(err);
      process.exitCode = 1;
    }
  }

  // 0. Zero Mock Data Verification
  await test('Zero mock/sample data is auto-seeded in clean storage', async () => {
    const seed = await ensureSyntheticDemoSeed();
    assert.equal(seed.hubs.length, 0);
    assert.equal(seed.students.length, 0);
    assert.equal(seed.tasks.length, 0);
    assert.equal((await listSchoolDigitalHubs()).length, 0);
    assert.equal((await listRegionalTasks()).length, 0);
    assert.equal((await listOrganisations()).length, 0);
    assert.equal((await listYouthOpportunities()).length, 0);
  });

  // 1. Shared-Computer Student PIN Auth, QR Login & Patron PIN Reset
  await test('Shared-computer student enrolment, hashed PIN auth, wrong PIN rejection, QR auth & Patron PIN reset', async () => {
    const hub = await saveSchoolDigitalHub({
      hub_code: 'HUB-TEST-01',
      school_name: 'Unit Test Rural Hub',
      province: 'Mashonaland West',
      district: 'Makonde',
      patron_name: 'Unit Test Patron',
      computer_tier: 15,
      computers_deployed: 15,
      has_router: true,
      has_power_backup: true,
      has_local_cache_server: true,
      connectivity_status: 'online',
      is_underserved: true
    });

    const { student, issuedPin } = await enrollHubStudent({
      hub_id: hub.id,
      full_name: 'Tatenda Rural Student',
      grade_or_form: 'Form 2',
      gender: 'girl',
      pin: '4829',
      parent_consent_approved: true
    });

    assert.equal(issuedPin, '4829');
    assert.notEqual(student.pin_hash, '4829', 'PIN must never be stored in plaintext');
    assert.equal(student.pin_hash, await hashStudentPin(student.student_number, '4829'));

    const goodLogin = await authenticateHubStudent(student.student_number, '4829');
    assert.equal(goodLogin.success, true);

    const badLogin = await authenticateHubStudent(student.student_number, '0000');
    assert.equal(badLogin.success, false);

    const qrLogin = await authenticateHubStudentByQr(student.qr_access_token);
    assert.equal(qrLogin.success, true);
    assert.equal(qrLogin.student?.id, student.id);

    await patronResetStudentPin(student.id, '7711');
    assert.equal((await authenticateHubStudent(student.student_number, '4829')).success, false);
    assert.equal((await authenticateHubStudent(student.student_number, '7711')).success, true);
  });

  // 2. Offline Learning Pack Caching + Offline Submission Queue + Reconnect Sync
  await test('Offline learning pack cache, offline student submission queue, and reconnect sync', async () => {
    const hubs = await listSchoolDigitalHubs();
    const hub = hubs[0];
    const createdTask = await publishRegionalTask({
      title: 'Offline Robotics Sensor Task',
      task_type: 'task',
      description: 'Test offline task caching and student work sync.',
      pathway: 'Robotics, Electronics & IoT',
      published_by_level: 'provincial',
      published_by_name: 'Unit Test Coordinator',
      target_province: 'Mashonaland West',
      target_district: 'Makonde',
      target_hub_id: hub.id,
      status: 'distributed'
    });

    const packs = cacheTasksForOfflineHub([createdTask]);
    assert.ok(packs.length >= 1);
    assert.equal(getCachedOfflinePacks().length, packs.length);

    const sub = await submitStudentTaskWork(
      {
        task_id: createdTask.id,
        hub_id: hub.id,
        student_number: 'YARIA-STU-001',
        student_name: 'Tatenda Rural Student',
        project_title: 'Offline Solar Moisture Controller',
        submission_text: 'Completed offline in Makonde lab without mobile data.',
        quiz_score: 100,
        submitted_offline: true
      },
      true
    );

    assert.equal(sub.synced, false);
    assert.equal(getPendingOfflineSubmissions().length, 1);

    const syncRes = await syncPendingOfflineSubmissions();
    assert.equal(syncRes.syncedCount, 1);
    assert.equal(getPendingOfflineSubmissions().length, 0);

    const allSubs = await listTaskSubmissions();
    assert.ok(allSubs.some(s => s.id === sub.id && s.synced === true));
  });

  // 3. EcoCash Sandbox: Success, Failure, Cancellation, Cross-Subsidy & Duplicate Callback Protection
  await test('EcoCash sandbox mode, success/fail/cancel outcomes, cross-subsidy calc & duplicate callback protection', async () => {
    const runtime = getEcoCashRuntimeMode();
    assert.equal(runtime.environment, 'sandbox');
    assert.equal(runtime.liveCredentialsConfigured, false);

    // Success + duplicate replay protection
    const { transaction: tx1, duplicate: dup1 } = initiateEcoCashPayment({
      payerLabel: 'Harare Urban Academy',
      programmeTitle: 'Annual Robotics Licence',
      amountUsd: 250,
      inclusionFundPercent: 25,
      idempotencyKey: 'test-idem-success-01'
    });
    assert.equal(dup1, false);
    assert.equal(tx1.isSimulated, true);
    assert.equal(tx1.inclusionFundShareUsd, 62.5);

    // Repeating same idempotency key returns original tx without creating duplicate
    const { transaction: tx1Repeat, duplicate: dupRepeat } = initiateEcoCashPayment({
      payerLabel: 'Harare Urban Academy',
      programmeTitle: 'Annual Robotics Licence',
      amountUsd: 250,
      inclusionFundPercent: 25,
      idempotencyKey: 'test-idem-success-01'
    });
    assert.equal(dupRepeat, true);
    assert.equal(tx1Repeat.referenceCode, tx1.referenceCode);

    const cb1 = processEcoCashCallback({
      referenceCode: tx1.referenceCode,
      callbackEventId: 'evt-1',
      status: 'success'
    });
    assert.equal(cb1.duplicateEvent, false);
    assert.equal(cb1.inclusionCreditTriggered, true);

    // Replay exact same callback -> MUST NOT re-trigger credit
    const cb1Replay = processEcoCashCallback({
      referenceCode: tx1.referenceCode,
      callbackEventId: 'evt-1',
      status: 'success'
    });
    assert.equal(cb1Replay.duplicateEvent, true);
    assert.equal(cb1Replay.inclusionCreditTriggered, false);

    // Ledger idempotency protection
    await recordInclusionLedgerEntry({
      reference_code: tx1.referenceCode,
      entry_type: 'commercial_revenue_allocation',
      direction: 'credit',
      environment: 'sandbox',
      is_simulated: true,
      amount_usd: tx1.inclusionFundShareUsd,
      payment_provider: 'ecocash_sandbox',
      source_or_sponsor_label: 'Harare Urban Academy',
      approval_status: 'approved'
    });
    await recordInclusionLedgerEntry({
      reference_code: tx1.referenceCode,
      entry_type: 'commercial_revenue_allocation',
      direction: 'credit',
      environment: 'sandbox',
      is_simulated: true,
      amount_usd: tx1.inclusionFundShareUsd,
      payment_provider: 'ecocash_sandbox',
      source_or_sponsor_label: 'Harare Urban Academy',
      approval_status: 'approved'
    });
    const ledgerMatches = (await listInclusionLedgerEntries()).filter(
      e => e.reference_code === tx1.referenceCode
    );
    assert.equal(ledgerMatches.length, 1, 'Ledger must never double-credit the same reference_code');

    // Failed payment -> zero inclusion credit
    const { transaction: txFail } = initiateEcoCashPayment({
      payerLabel: 'Test Payer Fail',
      programmeTitle: 'Bootcamp Pass',
      amountUsd: 80,
      inclusionFundPercent: 20
    });
    const cbFail = processEcoCashCallback({
      referenceCode: txFail.referenceCode,
      callbackEventId: 'evt-fail',
      status: 'failed'
    });
    assert.equal(cbFail.inclusionCreditTriggered, false);
    assert.equal(verifyEcoCashTransaction(txFail.referenceCode)?.status, 'failed');

    // Cancelled payment -> zero inclusion credit
    const { transaction: txCancel } = initiateEcoCashPayment({
      payerLabel: 'Test Payer Cancel',
      programmeTitle: 'Bootcamp Pass',
      amountUsd: 80,
      inclusionFundPercent: 20
    });
    const cbCancel = processEcoCashCallback({
      referenceCode: txCancel.referenceCode,
      callbackEventId: 'evt-cancel',
      status: 'cancelled'
    });
    assert.equal(cbCancel.inclusionCreditTriggered, false);
    assert.equal(verifyEcoCashTransaction(txCancel.referenceCode)?.status, 'cancelled');
  });

  // 4. CAIMEX AI PII Minimization, Rate Limiting & Strictly Grounded Matching
  await test('CAIMEX AI scrubs student PII, enforces rate limits, and returns strictly grounded IDs', async () => {
    const scrubbed = minimizeStudentPii(
      'My email is student@school.co.zw, phone +263 77 123 4567, ID 63-123456 A 42.'
    );
    assert.ok(!scrubbed.includes('student@school.co.zw'));
    assert.ok(!scrubbed.includes('77 123 4567'));
    assert.ok(!scrubbed.includes('63-123456'));
    assert.ok(scrubbed.includes('[REDACTED_EMAIL]'));
    assert.ok(scrubbed.includes('[REDACTED_PHONE]'));
    assert.ok(scrubbed.includes('[REDACTED_ID]'));

    const allowedCourses = [
      { id: 'c-iot', title: 'ESP32 Robotics & IoT', category: 'Robotics' },
      { id: 'c-web', title: 'Web Development Fundamentals', category: 'Coding' }
    ];
    const allowedOpps = [
      {
        id: 'opp-iot-1',
        title: 'Embedded IoT Internship',
        organisation: 'ZimTech',
        type: 'internship',
        skills: ['ESP32', 'Robotics'],
        province: 'Harare'
      }
    ];

    const aiRes = await runCaimexAssistant({
      feature: 'opportunity_match',
      prompt: 'Match my ESP32 robotics skills to opportunities',
      skills: ['ESP32', 'Robotics'],
      province: 'Harare',
      groundedCourses: allowedCourses,
      groundedOpportunities: allowedOpps
    });

    assert.equal(aiRes.mode, 'grounded_local_fallback');
    assert.ok(aiRes.recommendedCourseIds.every(id => allowedCourses.some(c => c.id === id)));
    assert.ok(aiRes.recommendedOpportunityIds.every(id => allowedOpps.some(o => o.id === id)));

    // Rate limit check
    const bucketKey = `test-rate-${Date.now()}`;
    let hitLimit = false;
    for (let i = 0; i < 25; i++) {
      const r = checkCaimexRateLimit(bucketKey);
      if (!r.allowed) {
        hitLimit = true;
        break;
      }
    }
    assert.equal(hitLimit, true, 'CAIMEX rate limiter must throttle excessive bursts');
  });

  // 5. Econet A2P SMS Honesty & Phone Masking
  await test('Econet A2P SMS runs safely in sandbox_dry_run with phone masking and approval notice', async () => {
    const sms = await dispatchEconetA2PSms({
      recipientPhone: '+263771234567',
      message: 'Your YARIA OTP is 123456',
      purpose: 'otp'
    });
    assert.equal(sms.mode, 'sandbox_dry_run');
    assert.equal(sms.partnerApprovalRequired, true);
    assert.ok(!sms.maskedRecipient.includes('771234'));
  });

  // 6. Regional Governance Permission Boundaries
  await test('Regional hierarchy enforces National > Provincial > District > School Patron scope boundaries', () => {
    assert.equal(
      canCoordinatorManageTarget({ level: 'national' }, { province: 'Matabeleland North', district: 'Binga' }),
      true
    );
    assert.equal(
      canCoordinatorManageTarget(
        { level: 'provincial', province: 'Mashonaland West' },
        { province: 'Mashonaland West', district: 'Makonde' }
      ),
      true
    );
    assert.equal(
      canCoordinatorManageTarget(
        { level: 'provincial', province: 'Mashonaland West' },
        { province: 'Matabeleland North', district: 'Binga' }
      ),
      false
    );
    assert.equal(
      canCoordinatorManageTarget(
        { level: 'district', province: 'Mashonaland West', district: 'Makonde' },
        { province: 'Mashonaland West', district: 'Hurungwe' }
      ),
      false
    );
    assert.equal(
      canCoordinatorManageTarget(
        { level: 'school_patron', hubId: 'hub-A' },
        { hubId: 'hub-B' }
      ),
      false
    );
  });

  // 7. Member ID QR Verification Privacy Check
  await test('Digital Member ID QR verification exposes only safe public fields (zero email/phone/UUID)', async () => {
    const issued = await issueIdCardForMember({
      memberId: 'internal-secret-uuid-999',
      memberFullName: 'Tendai Innovator',
      membershipRole: 'MEMBER',
      admin: { name: 'Test Admin' }
    });
    const verified = await verifyMemberIdToken(issued.verification_token);
    assert.equal(verified.found, true);
    assert.equal(verified.card?.member_full_name, 'Tendai Innovator');
    assert.equal(verified.card?.card_number, issued.card_number);
    const serialized = JSON.stringify(verified);
    assert.ok(!serialized.includes('internal-secret-uuid-999'), 'Internal user UUID must never leak in public QR verify');
    assert.ok(!serialized.includes('email'), 'Personal email must not appear in public verification response');
  });

  // 8. AI for Educators Certificate Exact Content & Order Check
  await test('AI for Educators certificate follows exact requested element order and wording', () => {
    const base = createDefaultYaraDesign({
      category: 'ai-for-educators',
      recipientName: 'Tarisai Ziwakaya',
      certificateNumber: 'YARA-AI-EDU-2026-9C8E',
      issueDate: '18 October 2026'
    });
    const populated = populateDesignWithRecord(base, {
      recipientName: 'Tarisai Ziwakaya',
      certificateNumber: 'YARA-AI-EDU-2026-9C8E',
      issueDate: '18 October 2026'
    });
    const textLayers = populated.layers
      .filter(l => l.visible && (l.text || l.bindingKey))
      .sort((a, b) => a.y - b.y);
    const orderedTexts = textLayers.map(l => l.text || '').join(' | ');
    const expectedSequence = [
      'YOUNG AFRICANS ROBOTICS ASSOCIATION (YARA)',
      'INNOVATE  •  EDUCATE  •  EMPOWER',
      'CERTIFICATE',
      'OF COMPLETION',
      'THIS IS TO CERTIFY THAT',
      'Tarisai Ziwakaya',
      'has successfully completed the',
      'AI FOR EDUCATORS\nTRAINING PROGRAMME',
      'In recognition of their commitment to understanding and applying',
      'YARA-AI-EDU-2026-9C8E',
      'Date of Completion:\n18 October 2026'
    ];
    let lastIdx = -1;
    for (const token of expectedSequence) {
      const idx = orderedTexts.indexOf(token);
      assert.ok(idx > lastIdx, `Expected "${token}" in vertical order on AI for Educators certificate`);
      lastIdx = idx;
    }
  });

  console.log(`\n🎉 Completed YARIA Ecosystem Automated Suite: ${passed}/9 tests passed.`);
}

runTests();
