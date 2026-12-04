import crypto from 'crypto';

/**
 * Modular Econet A2P SMS & OTP Notification Service (Server-Side Only)
 * - Subject to approved Econet A2P partner API credentials.
 * - Never claims live Econet network access or zero-rating without explicit approval.
 * - Masks recipient phone numbers in logs for privacy.
 */

export interface EconetSmsDispatchResult {
  messageId: string;
  mode: 'live_a2p' | 'sandbox_dry_run';
  partnerApprovalRequired: boolean;
  maskedRecipient: string;
  senderId: string;
  status: 'queued' | 'simulated_sandbox';
  notice: string;
  timestamp: string;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 4)}****${digits.slice(-3)}`;
}

export async function dispatchEconetA2PSms(input: {
  recipientPhone: string;
  message: string;
  purpose: 'otp' | 'notification' | 'patron_alert';
}): Promise<EconetSmsDispatchResult> {
  const cleanPhone = (input.recipientPhone || '').trim();
  const cleanMsg = (input.message || '').trim();
  if (!cleanPhone || cleanPhone.length < 9) {
    throw new Error('Valid recipient phone number is required.');
  }
  if (!cleanMsg || cleanMsg.length > 480) {
    throw new Error('SMS message must be between 1 and 480 characters.');
  }

  const apiKey = (process.env.ECONET_SMS_API_KEY || '').trim();
  const baseUrl = (process.env.ECONET_SMS_BASE_URL || '').trim();
  const senderId = (process.env.ECONET_SMS_SENDER_ID || 'YARIA').trim();
  const isProd = (process.env.ECONET_SMS_ENV || 'sandbox').toLowerCase() === 'production';

  const hasApprovedConfig =
    isProd &&
    Boolean(apiKey) &&
    apiKey !== 'your-econet-sms-api-key-here' &&
    Boolean(baseUrl);

  const msgId = `SMS-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  if (hasApprovedConfig) {
    try {
      const res = await fetch(`${baseUrl.replace(/\/$/, '')}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          senderId,
          to: cleanPhone,
          text: cleanMsg
        })
      });
      if (res.ok) {
        return {
          messageId: msgId,
          mode: 'live_a2p',
          partnerApprovalRequired: false,
          maskedRecipient: maskPhone(cleanPhone),
          senderId,
          status: 'queued',
          notice: 'Dispatched via configured Econet A2P SMS gateway.',
          timestamp: new Date().toISOString()
        };
      }
    } catch (err) {
      console.warn('[Econet SMS] Upstream A2P call failed:', (err as Error)?.message);
    }
  }

  return {
    messageId: msgId,
    mode: 'sandbox_dry_run',
    partnerApprovalRequired: true,
    maskedRecipient: maskPhone(cleanPhone),
    senderId,
    status: 'simulated_sandbox',
    notice:
      'Sandbox dry-run only. Live Econet A2P SMS delivery requires approved Econet partner API credentials in server environment variables.',
    timestamp: new Date().toISOString()
  };
}
