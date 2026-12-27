// Presets, Blank State & Strict JSON Importer for UTQGLabel Local v1.0.1
import {
  BARCODE_TYPES, COLOR_MODES, LABEL_MODES, SIDEWALL_LAYOUTS,
  TEMPERATURE_GRADES, TIN_FORMATS, TIRE_CLASSES, TRACTION_GRADES
} from './utqg-constants.mjs';

export function createBlankState() {
  return {
    labelMode: 'tread_combined_4x6',
    tireClass: 'passenger_car',
    colorMode: 'cmyk_red_accent',
    brandName: '',
    modelLine: '',
    tireSize: '',
    serviceDesc: '',
    skuCode: '',
    treadwear: '',
    traction: 'A',
    temperature: 'A',
    tinFormat: 'modern_13',
    dotTin: '',
    barcodeType: 'none',
    barcodeValue: '',
    sidewallCharMm: '5.0',
    sidewallLayout: 'stacked_3',
    sidewallSectionMm: '225',
    includeBleed: true,
    includeCutline: true
  };
}

export const PRESETS = {
  tread_combined_4x6: {
    id: 'tread_combined_4x6',
    label: '4"x6" Thermal Combined (EAN-13)',
    state: {
      labelMode: 'tread_combined_4x6',
      tireClass: 'passenger_car',
      colorMode: 'cmyk_red_accent',
      brandName: 'APEXROAD TIRE CO.',
      modelLine: 'TOURING ALL-SEASON PRO',
      tireSize: '225/50R17',
      serviceDesc: '98V XL',
      skuCode: 'APX-2255017-98V',
      treadwear: '500',
      traction: 'AA',
      temperature: 'A',
      tinFormat: 'modern_13',
      dotTin: 'DOT 1AB 9C2345 2426',
      barcodeType: 'ean13',
      barcodeValue: '5901234123457',
      includeBleed: true,
      includeCutline: true
    }
  },
  tread_compact_4x3: {
    id: 'tread_compact_4x3',
    label: '4"x3" Compact Dual-Col (Code 128)',
    state: {
      labelMode: 'tread_compact_4x3',
      tireClass: 'passenger_car',
      colorMode: 'mono_thermal',
      brandName: 'CRESTLINE RUBBER',
      modelLine: 'GRAND SPORT UHP',
      tireSize: '245/40ZR19',
      serviceDesc: '98Y XL',
      skuCode: 'CR-2454019Y',
      treadwear: '320',
      traction: 'AA',
      temperature: 'A',
      tinFormat: 'modern_13',
      dotTin: 'DOT 1CD 8F4410 3126',
      barcodeType: 'code128',
      barcodeValue: 'CR2454019Y',
      includeBleed: true,
      includeCutline: true
    }
  },
  tread_split_part1: {
    id: 'tread_split_part1',
    label: '4"x2.5" Split Part I (Grades)',
    state: {
      labelMode: 'tread_split_part1',
      tireClass: 'passenger_car',
      colorMode: 'cmyk_red_accent',
      brandName: 'PACIFIC TREAD WORKS',
      modelLine: 'ECO-DRIVE TOURING',
      tireSize: '205/55R16',
      serviceDesc: '91H',
      skuCode: 'PTW-2055516',
      treadwear: '600',
      traction: 'A',
      temperature: 'B',
      tinFormat: 'modern_13',
      dotTin: 'DOT 1EF 4K7721 1826',
      barcodeType: 'code128',
      barcodeValue: 'PTW-2055516',
      includeBleed: true,
      includeCutline: true
    }
  },
  tread_split_part2: {
    id: 'tread_split_part2',
    label: '4"x2.5" Split Part II (Explanation)',
    state: {
      labelMode: 'tread_split_part2',
      tireClass: 'passenger_car',
      colorMode: 'mono_thermal',
      includeBleed: true,
      includeCutline: true
    }
  },
  sidewall_fig1_mold: {
    id: 'sidewall_fig1_mold',
    label: 'Fig. 1 Sidewall Mold (1:1 DXF)',
    state: {
      labelMode: 'sidewall_fig1_mold',
      tireClass: 'passenger_car',
      colorMode: 'cmyk_red_accent',
      treadwear: '460',
      traction: 'AA',
      temperature: 'A',
      sidewallCharMm: '5.0',
      sidewallLayout: 'stacked_3',
      sidewallSectionMm: '225',
      includeBleed: true,
      includeCutline: true
    }
  }
};

export function clonePreset(id) {
  const entry = PRESETS[id];
  if (!entry) throw new Error(`Unknown preset "${id}".`);
  return Object.assign(createBlankState(), structuredClone(entry.state));
}

export function applyModeSwitchPreservingUserInput(targetState, nextMode) {
  if (!PRESETS[nextMode]) return targetState;
  const fallback = clonePreset(nextMode);
  targetState.labelMode = nextMode;
  for (const [k, v] of Object.entries(fallback)) {
    if (k === 'labelMode' || k === 'colorMode' || k === 'includeBleed' || k === 'includeCutline') continue;
    if (k === 'barcodeValue' && targetState.barcodeType === 'none') continue;
    if (targetState[k] === '' || targetState[k] === null || targetState[k] === undefined) {
      targetState[k] = v;
    }
  }
  return targetState;
}

const ALLOWED_KEYS = new Set(Object.keys(createBlankState()));
const BOOL_KEYS = new Set(['includeBleed', 'includeCutline']);

export function parseImportedUtqgJson(rawText) {
  let obj;
  try { obj = JSON.parse(String(rawText ?? '')); } catch { throw new Error('Invalid JSON syntax.'); }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('JSON root must be an object.');
  let payload = obj;
  if (Object.prototype.hasOwnProperty.call(obj, 'state')) {
    if (!obj.state || typeof obj.state !== 'object' || Array.isArray(obj.state)) {
      throw new Error('JSON "state" property must be a plain object.');
    }
    payload = obj.state;
  }
  const keys = Object.keys(payload);
  if (keys.length === 0) throw new Error('Imported JSON state cannot be an empty object {}.');
  for (const k of keys) {
    if (!ALLOWED_KEYS.has(k)) throw new Error(`Unknown state property "${k}".`);
  }

  const next = createBlankState();
  for (const k of keys) {
    const v = payload[k];
    if (BOOL_KEYS.has(k)) {
      if (typeof v !== 'boolean') throw new Error(`Property "${k}" must be boolean.`);
      next[k] = v;
    } else {
      if (typeof v !== 'string') throw new Error(`Property "${k}" must be a string.`);
      next[k] = v;
    }
  }
  if (!LABEL_MODES.includes(next.labelMode)) throw new Error(`Invalid labelMode "${next.labelMode}".`);
  if (!TIRE_CLASSES.includes(next.tireClass)) throw new Error(`Invalid tireClass "${next.tireClass}".`);
  if (!COLOR_MODES.includes(next.colorMode)) throw new Error(`Invalid colorMode "${next.colorMode}".`);
  if (next.traction && !TRACTION_GRADES.includes(next.traction)) throw new Error(`Invalid traction "${next.traction}".`);
  if (next.temperature && !TEMPERATURE_GRADES.includes(next.temperature)) throw new Error(`Invalid temperature "${next.temperature}".`);
  if (next.tinFormat && !TIN_FORMATS.includes(next.tinFormat)) throw new Error(`Invalid tinFormat "${next.tinFormat}".`);
  if (next.barcodeType && !BARCODE_TYPES.includes(next.barcodeType)) throw new Error(`Invalid barcodeType "${next.barcodeType}".`);
  if (next.sidewallLayout && !SIDEWALL_LAYOUTS.includes(next.sidewallLayout)) throw new Error(`Invalid sidewallLayout "${next.sidewallLayout}".`);
  return next;
}
