// 49 CFR §575.104 (UTQG) & §574.5 (DOT TIN) Fail-Closed Compliance Rules Engine for UTQGLabel Local v1.0.1
import { encodeBarcode } from './barcode-encoder.mjs';
import { validateDotTin } from './dot-tin-validator.mjs';
import { buildUtqgLayout } from './label-layout.mjs';
import {
  BARCODE_TYPES, COLOR_MODES, FIELD_LIMITS, LABEL_MODES, MAX_SIDEWALL_CHAR_MM,
  MIN_SIDEWALL_CHAR_MM, MODE_SPECS, SIDEWALL_LAYOUTS, TEMPERATURE_GRADES,
  TIRE_CLASSES, TRACTION_GRADES
} from './utqg-constants.mjs';
import { findControlChars, findNonWinAnsiChars } from './winansi.mjs';

const EXEMPT_REASON_MAP = {
  winter_snow: 'Deep-tread winter-type snow tires are exempt from UTQG grading under 49 CFR §575.104(c)(1).',
  temp_spare: 'Space-saver / temporary-use spare tires are exempt from UTQG grading under 49 CFR §575.104(c)(1).',
  lt_truck: 'Light-Truck (LT) tires are excluded from passenger car UTQG scope under 49 CFR §575.104(c)(1).',
  limited_production: 'Limited-production tires qualifying under 49 CFR §575.104(c)(2) are exempt from UTQG grading.'
};

export function roundDownTreadwearTo20(rawVal) {
  const s = String(rawVal ?? '').trim();
  if (!/^\d+$/.test(s)) {
    return { ok: false, error: 'Enter a positive whole number before rounding down to a 20-unit multiple.' };
  }
  const n = Number(s);
  if (n < FIELD_LIMITS.minTreadwear) return { ok: true, value: String(FIELD_LIMITS.minTreadwear) };
  if (n > FIELD_LIMITS.maxTreadwear) return { ok: true, value: String(FIELD_LIMITS.maxTreadwear) };
  const floored = Math.floor(n / 20) * 20;
  return { ok: true, value: String(Math.max(FIELD_LIMITS.minTreadwear, floored)) };
}

export function inspectTireSizeExemption(tireSize) {
  const s = String(tireSize ?? '').trim().toUpperCase();
  if (!s) return { exempt: false, reason: '', rimIn: null, widthMm: null };
  const widthM = s.match(/(?:^|[PLT])(?:\s|-)*(\d{3})\s*\//);
  const widthMm = widthM ? Number(widthM[1]) : null;
  const rimM = s.match(/(?:ZR|RF|R|D|B|-)\s*(\d{1,2}(?:\.\d+)?)(?:\s*-?\s*(?:LT|C|XL|SL|LL))?(?=\s+\d{2,3}(?:\/\d{2,3})?[A-Z]|\s+M\+S|$)/);
  const rimIn = rimM ? Number(rimM[1]) : null;

  if (/^LT(?:\d|\s|\/|-)/.test(s) || /(?:\d|\s|-)LT(?:\b|$)/.test(s)) {
    return { exempt: true, reason: `Tire size "${s}" carries Light-Truck "LT" designation — exempt under 49 CFR §575.104(c)(1).`, rimIn, widthMm };
  }
  if (/^T(?:\s|-)*\d{2,3}\s*(?:\/|-)/.test(s)) {
    return { exempt: true, reason: `Tire size "${s}" carries Temporary-Use Spare "T" prefix — exempt under 49 CFR §575.104(c)(1).`, rimIn, widthMm };
  }
  if (/^ST(?:\d|\s|\/|-)/.test(s)) {
    return { exempt: true, reason: `Tire size "${s}" carries Special Trailer "ST" prefix — outside passenger car scope of 49 CFR §575.104(c)(1).`, rimIn, widthMm };
  }
  if (rimIn !== null && rimIn > 0 && rimIn <= 12) {
    return { exempt: true, reason: `Tire size "${s}" specifies rim diameter ${rimIn}" (<= 12") — 10"–12" rim tires are exempt under 49 CFR §575.104(c)(1).`, rimIn, widthMm };
  }
  return { exempt: false, reason: '', rimIn, widthMm };
}

function validateTextField(errors, rawVal, field, label, maxLen, { required = false, uppercase = true } = {}) {
  if (typeof rawVal !== 'string' && rawVal !== undefined && rawVal !== null) {
    errors.push({ code: 'INVALID_FIELD_TYPE', field, message: `${label} must be text.` });
    return '';
  }
  const raw = String(rawVal ?? '');
  const ctrl = findControlChars(raw);
  if (ctrl.length > 0) {
    errors.push({ code: 'CONTROL_CHAR_NOT_ALLOWED', field, message: `${label} cannot contain control characters (${ctrl.join(', ')}).` });
  }
  const badWin = findNonWinAnsiChars(raw);
  if (badWin.length > 0) {
    errors.push({ code: 'NON_WINANSI_CHAR', field, message: `${label} contains non-WinAnsi character(s): ${badWin.join(' ')}.` });
  }
  const trimmed = raw.trim();
  if (required && !trimmed) {
    errors.push({ code: 'MISSING_REQUIRED_FIELD', field, message: `${label} is required.` });
    return '';
  }
  const eff = uppercase ? trimmed.toUpperCase() : trimmed;
  if (uppercase && badWin.length === 0) {
    const badUp = findNonWinAnsiChars(eff);
    if (badUp.length > 0) {
      errors.push({ code: 'NON_WINANSI_CHAR', field, message: `${label} uppercases to non-WinAnsi character(s): ${badUp.join(' ')}.` });
    }
  }
  if (trimmed.length > maxLen || eff.length > maxLen) {
    errors.push({ code: 'FIELD_TOO_LONG', field, message: `${label} exceeds ${maxLen} characters (got ${Math.max(trimmed.length, eff.length)}).` });
  }
  return eff;
}

export function evaluateUtqg(rawState, opts = {}) {
  const st = rawState && typeof rawState === 'object' ? rawState : {};
  const errors = [];
  const advisories = [];

  if (!LABEL_MODES.includes(st.labelMode)) {
    errors.push({ code: 'INVALID_LABEL_MODE', field: 'labelMode', message: `Unsupported label mode "${st.labelMode}".` });
    return { ok: false, errors, advisories, modeSpec: null, cfr: '', trim: null, math: null, layout: null };
  }
  const modeSpec = MODE_SPECS[st.labelMode];

  if (!TIRE_CLASSES.includes(st.tireClass)) {
    errors.push({ code: 'INVALID_TIRE_CLASS', field: 'tireClass', message: `Unsupported tire class "${st.tireClass}".` });
  } else if (st.tireClass !== 'passenger_car') {
    errors.push({ code: 'UTQG_EXEMPT_TIRE_CLASS', field: 'tireClass', message: EXEMPT_REASON_MAP[st.tireClass] });
  }

  if (!COLOR_MODES.includes(st.colorMode)) {
    errors.push({ code: 'INVALID_COLOR_MODE', field: 'colorMode', message: `Unsupported color mode "${st.colorMode}".` });
  }

  // Validate tire metadata (required on tread labels with Part I; optional/checked on sidewall)
  const brand = modeSpec.requiresTireMeta
    ? validateTextField(errors, st.brandName, 'brandName', 'Brand Name', FIELD_LIMITS.brandName, { required: true, uppercase: true })
    : '';
  const modelLine = modeSpec.requiresTireMeta
    ? validateTextField(errors, st.modelLine, 'modelLine', 'Model / Tread Line', FIELD_LIMITS.modelLine, { required: true, uppercase: true })
    : '';
  const tireSize = modeSpec.requiresTireMeta
    ? validateTextField(errors, st.tireSize, 'tireSize', 'Tire Size', FIELD_LIMITS.tireSize, { required: true, uppercase: true })
    : '';
  const serviceDesc = modeSpec.requiresTireMeta
    ? validateTextField(errors, st.serviceDesc, 'serviceDesc', 'Load / Speed Service Desc', FIELD_LIMITS.serviceDesc, { required: false, uppercase: true })
    : '';
  const skuCode = modeSpec.requiresTireMeta
    ? validateTextField(errors, st.skuCode, 'skuCode', 'SKU / Article Code', FIELD_LIMITS.skuCode, { required: false, uppercase: true })
    : '';

  const sizeCheck = inspectTireSizeExemption(tireSize);
  if (modeSpec.requiresTireMeta && sizeCheck.exempt) {
    errors.push({ code: 'UTQG_EXEMPT_TIRE_CLASS', field: 'tireSize', message: sizeCheck.reason });
  }

  // Validate DOT TIN (49 CFR §574.5) on tread modes carrying Part I (strict: zero silent tinFormat fallback)
  let tinResult = { ok: true, formatted: '', normalized: '', plantCode: '', sizeTypeCode: '', week: null, year: null, fullYear: null, errors: [] };
  if (modeSpec.requiresTireMeta) {
    tinResult = validateDotTin(st.dotTin, st.tinFormat ?? '', { required: true });
    if (!tinResult.ok) errors.push(...tinResult.errors);
  }

  // Validate UTQG Grades (Treadwear / Traction / Temperature)
  let twNum = null;
  if (modeSpec.requiresGrades) {
    const twRaw = String(st.treadwear ?? '').trim();
    if (!twRaw) {
      errors.push({ code: 'MISSING_TREADWEAR', field: 'treadwear', message: 'Treadwear grade (20..1000, multiple of 20) is required.' });
    } else if (!/^\d+$/.test(twRaw)) {
      errors.push({ code: 'INVALID_TREADWEAR', field: 'treadwear', message: `Treadwear must be a positive whole number (got "${twRaw}").` });
    } else {
      twNum = Number(twRaw);
      if (twNum < FIELD_LIMITS.minTreadwear || twNum > FIELD_LIMITS.maxTreadwear) {
        errors.push({ code: 'TREADWEAR_OUT_OF_RANGE', field: 'treadwear', message: `Treadwear must be between ${FIELD_LIMITS.minTreadwear} and ${FIELD_LIMITS.maxTreadwear} (got ${twNum}).` });
      } else if (twNum % 20 !== 0) {
        errors.push({ code: 'TREADWEAR_NOT_MULTIPLE_OF_20', field: 'treadwear', message: `49 CFR §575.104(d)(2) requires Treadwear to be an exact multiple of 20 (got ${twNum}). Use "Round Down to 20" or enter a valid 20-unit grade.` });
      }
    }

    if (!TRACTION_GRADES.includes(st.traction)) {
      errors.push({ code: 'INVALID_TRACTION_GRADE', field: 'traction', message: `Traction grade must be AA, A, B, or C (got "${st.traction}").` });
    }
    if (!TEMPERATURE_GRADES.includes(st.temperature)) {
      errors.push({ code: 'INVALID_TEMPERATURE_GRADE', field: 'temperature', message: `Temperature grade must be A, B, or C (got "${st.temperature}").` });
    }
  }

  // Validate Barcode (only on modes supporting barcode)
  let barcode = { ok: true, type: 'none', bars: [], totalModules: 0 };
  if (modeSpec.supportsBarcode) {
    const bType = st.barcodeType ?? 'none';
    if (!BARCODE_TYPES.includes(bType)) {
      errors.push({ code: 'INVALID_BARCODE_TYPE', field: 'barcodeType', message: `Unsupported barcode type "${bType}".` });
    } else if (bType === 'none') {
      if (opts.strictUnusedBarcode && String(st.barcodeValue ?? '').trim() !== '') {
        errors.push({ code: 'BARCODE_VALUE_WHEN_NONE', field: 'barcodeValue', message: 'barcode_value must be blank when barcode_type is "none".' });
      }
    } else {
      barcode = encodeBarcode(bType, st.barcodeValue);
      if (!barcode.ok) {
        errors.push({ code: barcode.errorCode || 'INVALID_BARCODE', field: 'barcodeValue', message: barcode.error });
      }
    }
  }

  // Validate Sidewall Fig. 1 Mold Parameters
  let sidewallCharMm = 5.0;
  let sidewallSectionMm = 225;
  if (st.labelMode === 'sidewall_fig1_mold') {
    const chRaw = String(st.sidewallCharMm ?? '').trim();
    if (!/^\d+(?:\.\d+)?$/.test(chRaw)) {
      errors.push({ code: 'INVALID_SIDEWALL_CHAR_HEIGHT', field: 'sidewallCharMm', message: `Sidewall character height must be a positive decimal in mm (got "${chRaw}").` });
    } else {
      sidewallCharMm = Number(chRaw);
      if (sidewallCharMm < MIN_SIDEWALL_CHAR_MM) {
        errors.push({ code: 'SIDEWALL_CHAR_HEIGHT_BELOW_MIN', field: 'sidewallCharMm', message: `49 CFR §575.104(d)(1)(i)(A) mandates >= 5/32 in. (${MIN_SIDEWALL_CHAR_MM} mm) sidewall character height (got ${sidewallCharMm} mm).` });
      } else if (sidewallCharMm > MAX_SIDEWALL_CHAR_MM) {
        errors.push({ code: 'SIDEWALL_CHAR_HEIGHT_TOO_LARGE', field: 'sidewallCharMm', message: `Sidewall character height exceeds ${MAX_SIDEWALL_CHAR_MM} mm mold template limit (got ${sidewallCharMm} mm).` });
      }
    }
    if (!SIDEWALL_LAYOUTS.includes(st.sidewallLayout)) {
      errors.push({ code: 'INVALID_SIDEWALL_LAYOUT', field: 'sidewallLayout', message: `Sidewall layout must be single_line or stacked_3 (got "${st.sidewallLayout}").` });
    }
    const secRaw = String(st.sidewallSectionMm ?? '').trim();
    if (!/^\d+$/.test(secRaw)) {
      errors.push({ code: 'INVALID_SIDEWALL_SECTION', field: 'sidewallSectionMm', message: `Max section width reference must be a whole number in mm (got "${secRaw}").` });
    } else {
      sidewallSectionMm = Number(secRaw);
      if (sidewallSectionMm < FIELD_LIMITS.minSectionMm || sidewallSectionMm > FIELD_LIMITS.maxSectionMm) {
        errors.push({ code: 'SIDEWALL_SECTION_OUT_OF_RANGE', field: 'sidewallSectionMm', message: `Max section width must be between ${FIELD_LIMITS.minSectionMm} and ${FIELD_LIMITS.maxSectionMm} mm (got ${sidewallSectionMm}).` });
      }
    }
  }

  // Statutory advisories
  if (st.labelMode === 'tread_split_part1') {
    advisories.push({ code: 'SPLIT_TREAD_SPACING', message: '49 CFR §575.104(d)(1)(i)(B): Affix Split Part II explanation label within 1 inch (25.4 mm) of Part I on the tire tread.' });
  }
  if (st.labelMode === 'tread_compact_4x3') {
    advisories.push({ code: 'COMPACT_SHEET_BLEED', message: 'US Letter 6-Up sheet locks 1/16" (4.5 pt) safe bleed to keep crop marks strictly non-overlapping; 1:1 PDF uses full 1/8" (9 pt) bleed.' });
  }
  if (st.labelMode === 'sidewall_fig1_mold') {
    advisories.push({ code: 'SIDEWALL_MOLD_ZONE', message: '49 CFR §575.104 Fig. 1: Mold grades permanently into the upper sidewall between maximum section width and tire shoulder.' });
  }

  const normalized = {
    labelMode: st.labelMode,
    tireClass: st.tireClass,
    colorMode: st.colorMode,
    brand,
    modelLine,
    tireSize,
    serviceDesc,
    skuCode,
    treadwear: twNum !== null ? String(twNum) : '',
    traction: st.traction || '',
    temperature: st.temperature || '',
    tinFormat: modeSpec.requiresTireMeta ? (st.tinFormat ?? '') : (st.tinFormat || 'modern_13'),
    dotTinFormatted: tinResult.formatted,
    dotTinCore: tinResult.normalized,
    barcode,
    sidewallCharMm,
    sidewallLayout: st.sidewallLayout || 'stacked_3',
    sidewallSectionMm,
    includeBleed: Boolean(st.includeBleed),
    includeCutline: Boolean(st.includeCutline)
  };

  let layout = null;
  if (errors.length === 0) {
    const built = buildUtqgLayout(normalized, modeSpec);
    if (!built.ok) {
      errors.push(...built.errors);
    } else {
      layout = built.layout;
    }
  }

  const math = {
    treadwear: twNum,
    treadwearRatio100: twNum !== null ? (twNum / 100).toFixed(2) : null,
    parsedWidthMm: sizeCheck.widthMm,
    parsedRimIn: sizeCheck.rimIn,
    tinWeek: tinResult.week,
    tinYear: tinResult.year,
    tinFullYear: tinResult.fullYear,
    tinPlant: tinResult.plantCode,
    barcodeModules: barcode.ok ? barcode.totalModules : 0,
    sidewallCharMm: st.labelMode === 'sidewall_fig1_mold' ? sidewallCharMm : null,
    sidewallCharIn: st.labelMode === 'sidewall_fig1_mold' ? (sidewallCharMm / 25.4).toFixed(4) : null,
    sidewallSectionMm: st.labelMode === 'sidewall_fig1_mold' ? sidewallSectionMm : null
  };

  return {
    ok: errors.length === 0 && Boolean(layout),
    errors,
    advisories,
    modeSpec,
    cfr: modeSpec.cfr,
    trim: modeSpec,
    tinResult,
    barcode,
    math,
    layout
  };
}
