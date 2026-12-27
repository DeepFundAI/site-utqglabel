// US DOT Tire Identification Number (TIN) Validator per 49 CFR §574.5 (UTQGLabel Local v1.0.1)
// STRICT: Blocks forbidden letters G, I, O, Q, S, Z; enforces §574.5(d) Sunday-based WW=01..52/53; blocks legacy_2char on/after 2025-W15
import { FIELD_LIMITS, TIN_FORMATS } from './utqg-constants.mjs';
import { findControlChars, findNonWinAnsiChars } from './winansi.mjs';

export const FORBIDDEN_TIN_LETTERS = new Set(['G', 'I', 'O', 'Q', 'S', 'Z']);
export const ALLOWED_TIN_CHAR_RE = /^[A-Z0-9]+$/;

export function getDotTinMaxWeeks(fullYear) {
  const isLeap = (fullYear % 4 === 0 && fullYear % 100 !== 0) || (fullYear % 400 === 0);
  const daysInYear = isLeap ? 366 : 365;
  const jan1Dow = new Date(Date.UTC(fullYear, 0, 1)).getUTCDay();
  const firstSunDay = ((7 - jan1Dow) % 7) + 1;
  return Math.floor((daysInYear - firstSunDay) / 7) + 1;
}

export function validateDotTin(rawInput, tinFormat = 'modern_13', { required = true } = {}) {
  const errors = [];
  const raw = String(rawInput ?? '');
  const trimmed = raw.trim();

  if (tinFormat === '' || tinFormat === null) {
    errors.push({ code: 'MISSING_TIN_FORMAT', field: 'tinFormat', message: 'DOT TIN format is required. Expected modern_13 or legacy_2char.' });
    return { ok: false, errors, normalized: '', formatted: '', plantCode: '', sizeTypeCode: '', week: null, year: null, fullYear: null };
  }
  if (!TIN_FORMATS.includes(tinFormat)) {
    errors.push({ code: 'INVALID_TIN_FORMAT', field: 'tinFormat', message: `Unsupported TIN format "${tinFormat}". Expected modern_13 or legacy_2char.` });
    return { ok: false, errors, normalized: '', formatted: '', plantCode: '', sizeTypeCode: '', week: null, year: null, fullYear: null };
  }

  const ctrl = findControlChars(raw);
  if (ctrl.length > 0) {
    errors.push({ code: 'CONTROL_CHAR_NOT_ALLOWED', field: 'dotTin', message: `DOT TIN cannot contain control characters (${ctrl.join(', ')}).` });
  }
  const nonWin = findNonWinAnsiChars(raw);
  if (nonWin.length > 0) {
    errors.push({ code: 'NON_WINANSI_CHAR', field: 'dotTin', message: `DOT TIN contains non-WinAnsi characters: ${nonWin.join(' ')}.` });
  }
  if (!trimmed) {
    if (required) {
      errors.push({ code: 'MISSING_DOT_TIN', field: 'dotTin', message: 'DOT Tire Identification Number (49 CFR §574.5) is required.' });
    }
    return { ok: errors.length === 0, errors, normalized: '', formatted: '', plantCode: '', sizeTypeCode: '', week: null, year: null, fullYear: null };
  }
  if (trimmed.length > FIELD_LIMITS.dotTin) {
    errors.push({ code: 'FIELD_TOO_LONG', field: 'dotTin', message: `DOT TIN input exceeds ${FIELD_LIMITS.dotTin} characters.` });
  }

  // Strip optional leading "DOT" prefix (with space/hyphen, or compact DOT<core> matching target TIN length)
  const upper = trimmed.toUpperCase();
  let body = upper;
  if (/^DOT(?:\s+|-)/.test(upper)) {
    body = upper.replace(/^DOT(?:\s+|-)+/, '');
  } else if (upper === 'DOT') {
    body = '';
  } else if (/^DOT[A-Z0-9\s-]+$/.test(upper)) {
    const strippedCore = upper.slice(3).replace(/[\s-]+/g, '');
    const fitsTarget = tinFormat === 'modern_13'
      ? strippedCore.length === 13
      : (strippedCore.length >= 8 && strippedCore.length <= 12);
    if (fitsTarget) body = upper.slice(3);
  }

  // Reject unexpected punctuation before stripping grouping spaces/hyphens
  if (!/^[A-Z0-9\s-]+$/.test(body)) {
    errors.push({ code: 'DOT_TIN_INVALID_CHAR', field: 'dotTin', message: 'DOT TIN may contain only letters, digits, spaces, or hyphens after optional "DOT" prefix.' });
    return { ok: false, errors, normalized: '', formatted: '', plantCode: '', sizeTypeCode: '', week: null, year: null, fullYear: null };
  }

  const core = body.replace(/[\s-]+/g, '');
  if (!core || !ALLOWED_TIN_CHAR_RE.test(core)) {
    errors.push({ code: 'DOT_TIN_INVALID_CHAR', field: 'dotTin', message: 'DOT TIN core must contain only alphanumeric characters.' });
    return { ok: false, errors, normalized: '', formatted: '', plantCode: '', sizeTypeCode: '', week: null, year: null, fullYear: null };
  }

  // Check forbidden letters G, I, O, Q, S, Z per 49 CFR §574.5(b)
  const forbiddenFound = [];
  for (const ch of core) {
    if (FORBIDDEN_TIN_LETTERS.has(ch) && !forbiddenFound.includes(ch)) forbiddenFound.push(ch);
  }
  if (forbiddenFound.length > 0) {
    errors.push({
      code: 'DOT_TIN_FORBIDDEN_LETTER',
      field: 'dotTin',
      message: `49 CFR §574.5 prohibits letters G, I, O, Q, S, Z in DOT TIN (found: ${forbiddenFound.join(', ')}).`
    });
  }

  if (tinFormat === 'modern_13') {
    if (core.length !== 13) {
      errors.push({
        code: 'DOT_TIN_INVALID_LENGTH',
        field: 'dotTin',
        message: `Modern 49 CFR §574.5 DOT TIN must be exactly 13 characters (3-char plant + 6-char size/type + 4-digit WWYY; got ${core.length}).`
      });
    }
  } else if (core.length < 8 || core.length > 12) {
    errors.push({
      code: 'DOT_TIN_INVALID_LENGTH',
      field: 'dotTin',
      message: `Legacy 2-char plant new-tire DOT TIN must be 8 to 12 characters (2-char plant + 2..6-char size/type + 4-digit WWYY; got ${core.length}).`
    });
  }

  let week = null;
  let year = null;
  let fullYear = null;
  if (core.length >= 4) {
    const wwyy = core.slice(-4);
    if (!/^\d{4}$/.test(wwyy)) {
      errors.push({
        code: 'DOT_TIN_INVALID_DATE_CODE',
        field: 'dotTin',
        message: `Trailing 4-character DOT date code must be numeric WWYY (got "${wwyy}").`
      });
    } else {
      week = Number(wwyy.slice(0, 2));
      year = Number(wwyy.slice(2, 4));
      fullYear = tinFormat === 'legacy_2char' && year >= 70 ? 1900 + year : 2000 + year;
      const maxWeeks = getDotTinMaxWeeks(fullYear);
      if (week < 1 || week > maxWeeks) {
        errors.push({
          code: 'DOT_TIN_INVALID_WEEK',
          field: 'dotTin',
          message: `DOT TIN week code WW must be 01..${maxWeeks} for year ${fullYear} per 49 CFR §574.5(d) Sunday-start calendar weeks (got "${wwyy.slice(0, 2)}").`
        });
      }
      // 49 CFR §574.5: 13-character TIN mandatory for all new tires manufactured on or after April 13, 2025 (2025-W15)
      if (tinFormat === 'legacy_2char' && (fullYear > 2025 || (fullYear === 2025 && week >= 15))) {
        errors.push({
          code: 'DOT_TIN_LEGACY_EXPIRED_2025',
          field: 'dotTin',
          message: `Legacy 2-char plant 8-12 char TIN is prohibited for date code ${wwyy} (${fullYear}-W${String(week).padStart(2, '0')} >= 2025-W15 / April 13, 2025). Switch to 13-character Modern §574.5 format.`
        });
      }
    }
  }

  const plantLen = tinFormat === 'modern_13' ? 3 : 2;
  const plantCode = core.length >= plantLen + 4 ? core.slice(0, plantLen) : '';
  const sizeTypeCode = core.length >= plantLen + 4 ? core.slice(plantLen, -4) : '';
  const wwyyStr = core.length >= 4 ? core.slice(-4) : '';
  const formatted = plantCode && wwyyStr ? `DOT ${plantCode} ${sizeTypeCode} ${wwyyStr}` : `DOT ${core}`;

  return {
    ok: errors.length === 0,
    errors,
    normalized: core,
    formatted,
    plantCode,
    sizeTypeCode,
    week,
    year,
    fullYear
  };
}
