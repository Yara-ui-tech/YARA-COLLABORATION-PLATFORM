/**
 * Econet E-Novate Expo 2026 — YARA Promotional Partner Campaign Configuration
 * Automatically expires after 9 December 2026 (23:59:59 CAT / UTC+2)
 * so all Econet Expo marketing banners, tabs, and pages disappear cleanly from the platform.
 */

export const ECONET_EXPO_NAME = 'ECONET E-NOVATE EXPO';
export const ECONET_EXPO_EDITION = '2026 Edition';
export const ECONET_EXPO_DATES_LABEL = '8 — 9 DECEMBER 2026';
export const ECONET_EXPO_VENUE = 'HICC, HARARE';
export const ECONET_EXPO_REGISTER_URL = 'https://econetenovateexpo.co.zw';
export const ECONET_EXPO_REGISTER_DISPLAY = 'econetenovateexpo.co.zw';

// Expires at end of day on 9 December 2026 (Harare Time, CAT / UTC+2)
export const ECONET_EXPO_EXPIRY_ISO = '2026-12-09T23:59:59+02:00';
export const ECONET_EXPO_START_ISO = '2026-12-08T08:00:00+02:00';
export const ECONET_CERT_UNLOCK_ISO = '2026-12-08T00:00:00+02:00';

export function isEconetExpoActive(now: Date = new Date()): boolean {
  const expiryMs = new Date(ECONET_EXPO_EXPIRY_ISO).getTime();
  return now.getTime() <= expiryMs;
}

/**
 * Certificate of Representation unlocks starting 8 December 2026 (Harare Time).
 * Before 8 December, registered YARA members receive the "I am attending on behalf of YARA" Tag.
 */
export function isEconetCertificateAvailable(now: Date = new Date()): boolean {
  const unlockMs = new Date(ECONET_CERT_UNLOCK_ISO).getTime();
  return now.getTime() >= unlockMs && isEconetExpoActive(now);
}

export function getEconetExpoCountdown(now: Date = new Date()): {
  isLive: boolean;
  isExpired: boolean;
  days: number;
  hours: number;
  minutes: number;
} {
  const nowMs = now.getTime();
  const startMs = new Date(ECONET_EXPO_START_ISO).getTime();
  const expiryMs = new Date(ECONET_EXPO_EXPIRY_ISO).getTime();

  if (nowMs > expiryMs) {
    return { isLive: false, isExpired: true, days: 0, hours: 0, minutes: 0 };
  }
  if (nowMs >= startMs) {
    return { isLive: true, isExpired: false, days: 0, hours: 0, minutes: 0 };
  }

  const diff = Math.max(0, startMs - nowMs);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  return { isLive: false, isExpired: false, days, hours, minutes };
}
