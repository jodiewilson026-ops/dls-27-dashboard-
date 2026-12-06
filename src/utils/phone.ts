/**
 * Ugandan Phone Number (+256) normalization, validation, and privacy helpers.
 * Supports MTN (077/078/076), Airtel (070/075/074), UTL/Lyca/Africell (071/072/079),
 * and Ugandan regional/landline numbers (+2562 / +2563) in E.164 format (+256XXXXXXXXX).
 */

const UGANDA_E164_REGEX = /^\+256[237]\d{8}$/;

export interface UgandanPhoneParseResult {
  valid: boolean;
  e164: string;
  error?: string;
}

export function normalizeUgandanPhone(raw: string): UgandanPhoneParseResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      e164: '',
      error: 'Enter your Ugandan phone number (e.g. +256771234567 or 0771234567).',
    };
  }

  const compact = trimmed.replace(/[\s\-().]/g, '');

  // Reject any explicit non-Ugandan country code cleanly
  if (compact.startsWith('+') && !compact.startsWith('+256')) {
    return {
      valid: false,
      e164: '',
      error: 'Only Ugandan phone numbers (+256) are accepted (e.g. +256771234567).',
    };
  }
  if (compact.startsWith('00') && !compact.startsWith('00256')) {
    return {
      valid: false,
      e164: '',
      error: 'Only Ugandan phone numbers (+256) are accepted (e.g. +256771234567).',
    };
  }

  let candidate = compact;
  if (candidate.startsWith('00256')) {
    candidate = `+256${candidate.slice(5)}`;
  } else if (candidate.startsWith('+2560')) {
    candidate = `+256${candidate.slice(5)}`;
  } else if (candidate.startsWith('2560')) {
    candidate = `+256${candidate.slice(4)}`;
  } else if (candidate.startsWith('256')) {
    candidate = `+${candidate}`;
  } else if (/^0[237]\d{8}$/.test(candidate)) {
    candidate = `+256${candidate.slice(1)}`;
  } else if (/^[37]\d{8}$/.test(candidate)) {
    candidate = `+256${candidate}`;
  }

  if (!UGANDA_E164_REGEX.test(candidate)) {
    return {
      valid: false,
      e164: '',
      error:
        'Invalid Ugandan phone number. Use +256 followed by 9 digits (e.g. +256771234567 or 0771234567).',
    };
  }

  return { valid: true, e164: candidate };
}

export function isValidUgandanPhone(raw: string): boolean {
  return normalizeUgandanPhone(raw).valid;
}

export function phoneToClaimKey(e164Phone: string): string {
  return (e164Phone || '').replace(/\D/g, '').slice(0, 20);
}

export function maskPhoneForDisplay(phone?: string | null): string {
  if (!phone) return 'Verified Player';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 9) return 'Verified Player';
  return `+${digits.slice(0, 3)} ${digits.slice(3, 5)}• ••• ${digits.slice(-3)}`;
}

export function formatUgandanPhonePretty(phone?: string | null): string {
  if (!phone) return '—';
  const normalized = normalizeUgandanPhone(phone);
  const e164 = normalized.valid ? normalized.e164 : phone;
  const digits = e164.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('256')) {
    return `+256 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9, 12)}`;
  }
  return e164;
}
