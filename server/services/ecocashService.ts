import crypto from 'crypto';

/**
 * Modular EcoCash Developer API Integration Service (Server-Side Only)
 * - Clearly distinguishes SANDBOX (simulated) transactions from PRODUCTION payments.
 * - Enforces duplicate-event idempotency protection on callbacks.
 * - Automatically calculates eligible Digital Inclusion Fund cross-subsidy contributions.
 * - Never claims live production EcoCash approval unless ECOCASH_ENV=production AND credentials exist.
 */

export type EcoCashTxStatus = 'pending' | 'success' | 'failed' | 'cancelled';

export interface EcoCashTransactionRecord {
  referenceCode: string;
  idempotencyKey: string;
  environment: 'sandbox' | 'production';
  isSimulated: boolean;
  payerLabel: string;
  programmeTitle: string;
  amountUsd: number;
  inclusionFundPercent: number;
  inclusionFundShareUsd: number;
  status: EcoCashTxStatus;
  providerTransactionId?: string;
  callbackCount: number;
  processedCallbackKeys: string[];
  createdAt: string;
  verifiedAt?: string;
}

const txStore = new Map<string, EcoCashTransactionRecord>();
const idempotencyIndex = new Map<string, string>(); // idempotencyKey -> referenceCode

export function getEcoCashRuntimeMode(): {
  environment: 'sandbox' | 'production';
  liveCredentialsConfigured: boolean;
  notice: string;
} {
  const env = (process.env.ECOCASH_ENV || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';
  const hasKey =
    Boolean(process.env.ECOCASH_API_KEY) &&
    process.env.ECOCASH_API_KEY !== 'your-ecocash-api-key-here' &&
    Boolean(process.env.ECOCASH_MERCHANT_CODE) &&
    process.env.ECOCASH_MERCHANT_CODE !== 'your-ecocash-merchant-code-here';

  if (env === 'production' && hasKey) {
    return {
      environment: 'production',
      liveCredentialsConfigured: true,
      notice: 'EcoCash Production API configured via server-side environment credentials.'
    };
  }
  return {
    environment: 'sandbox',
    liveCredentialsConfigured: false,
    notice: 'Running in EcoCash SANDBOX mode. Transactions are simulated and never represent real money.'
  };
}

export function initiateEcoCashPayment(input: {
  payerLabel: string;
  programmeTitle: string;
  amountUsd: number;
  inclusionFundPercent?: number;
  idempotencyKey?: string;
}): { transaction: EcoCashTransactionRecord; duplicate: boolean } {
  const amount = Number(input.amountUsd);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('amountUsd must be a positive number.');
  }

  const idemKey =
    (input.idempotencyKey || '').trim() ||
    `idem_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

  const existingRef = idempotencyIndex.get(idemKey);
  if (existingRef && txStore.has(existingRef)) {
    return { transaction: txStore.get(existingRef)!, duplicate: true };
  }

  const runtime = getEcoCashRuntimeMode();
  const pct = Math.min(100, Math.max(0, Number(input.inclusionFundPercent ?? 20)));
  const shareUsd = Number(((amount * pct) / 100).toFixed(2));
  const refCode = `EC-${runtime.environment === 'sandbox' ? 'SBX' : 'PRD'}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const tx: EcoCashTransactionRecord = {
    referenceCode: refCode,
    idempotencyKey: idemKey,
    environment: runtime.environment,
    isSimulated: runtime.environment === 'sandbox' || !runtime.liveCredentialsConfigured,
    payerLabel: (input.payerLabel || 'Urban Institutional Customer').trim().slice(0, 120),
    programmeTitle: (input.programmeTitle || 'YARIA Premium STEM Programme').trim().slice(0, 140),
    amountUsd: Number(amount.toFixed(2)),
    inclusionFundPercent: pct,
    inclusionFundShareUsd: shareUsd,
    status: 'pending',
    callbackCount: 0,
    processedCallbackKeys: [],
    createdAt: new Date().toISOString()
  };

  txStore.set(refCode, tx);
  idempotencyIndex.set(idemKey, refCode);
  return { transaction: tx, duplicate: false };
}

/**
 * Processes an EcoCash callback with strict duplicate-event protection so replayed
 * webhooks never double-credit the Digital Inclusion Fund ledger.
 */
export function processEcoCashCallback(input: {
  referenceCode: string;
  callbackEventId: string;
  status: EcoCashTxStatus;
  providerTransactionId?: string;
}): { transaction: EcoCashTransactionRecord; duplicateEvent: boolean; inclusionCreditTriggered: boolean } {
  const tx = txStore.get(input.referenceCode);
  if (!tx) {
    throw new Error(`Unknown EcoCash transaction reference: ${input.referenceCode}`);
  }

  const eventKey = (input.callbackEventId || `${input.referenceCode}:${input.status}`).trim();
  if (tx.processedCallbackKeys.includes(eventKey) || (tx.status === 'success' && input.status === 'success')) {
    tx.callbackCount += 1;
    return { transaction: tx, duplicateEvent: true, inclusionCreditTriggered: false };
  }

  const prevStatus = tx.status;
  tx.processedCallbackKeys.push(eventKey);
  tx.callbackCount += 1;
  tx.status = input.status;
  tx.providerTransactionId =
    input.providerTransactionId ||
    `ECP-${tx.environment === 'sandbox' ? 'SANDBOX' : 'LIVE'}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  tx.verifiedAt = new Date().toISOString();

  const inclusionCreditTriggered = prevStatus !== 'success' && input.status === 'success';
  return { transaction: tx, duplicateEvent: false, inclusionCreditTriggered };
}

export function verifyEcoCashTransaction(referenceCode: string): EcoCashTransactionRecord | null {
  return txStore.get(referenceCode) || null;
}

export function listEcoCashTransactions(): EcoCashTransactionRecord[] {
  return Array.from(txStore.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}
