// Pure Browser-Local Vector Barcode Encoders (ISO/IEC 15417 Code 128-B & ISO/IEC 15420 EAN-13)
// Zero network dependencies, strict Mod-10 EAN-13 gate + explicit check-digit assistant
import { FIELD_LIMITS } from './utqg-constants.mjs';
import { findControlChars } from './winansi.mjs';

// Code 128 bar/space width patterns (6 elements: B S B S B S; Stop=106 has 7 elements)
const C128_PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112'
];

const EAN_L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const EAN_G = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
const EAN_R = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'];
const EAN_PARITY = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];

export function computeEan13CheckDigit(digits12) {
  const s = String(digits12 ?? '').trim();
  if (!/^\d{12}$/.test(s)) return null;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(s[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return String((10 - (sum % 10)) % 10);
}

export function fixEan13CheckDigit(rawValue) {
  const s = String(rawValue ?? '').trim();
  if (!/^\d{12,13}$/.test(s)) {
    return { ok: false, error: 'Enter 12 or 13 numeric digits to compute/fix the GS1 EAN-13 Mod-10 check digit.' };
  }
  const base12 = s.slice(0, 12);
  const checkDigit = computeEan13CheckDigit(base12);
  return { ok: true, ean13: `${base12}${checkDigit}`, checkDigit };
}

function bitsToBars(bits, quietLeft, guardSet = null) {
  const bars = [];
  let i = 0;
  while (i < bits.length) {
    if (bits[i] === '1') {
      const start = i;
      const isGuard = guardSet ? guardSet.has(i) : false;
      while (i < bits.length && bits[i] === '1' && (guardSet ? guardSet.has(i) === isGuard : true)) i += 1;
      bars.push({ xMod: quietLeft + start, wMod: i - start, guard: isGuard });
    } else {
      i += 1;
    }
  }
  return bars;
}

export function encodeCode128B(rawValue) {
  const raw = String(rawValue ?? '');
  const ctrl = findControlChars(raw);
  if (ctrl.length > 0) {
    return { ok: false, errorCode: 'CONTROL_CHAR_NOT_ALLOWED', error: `Code 128 value cannot contain control chars (${ctrl.join(', ')}).` };
  }
  const val = raw.trim();
  if (!val) {
    return { ok: false, errorCode: 'MISSING_BARCODE_VALUE', error: 'Code 128 barcode value is required when Code 128 is selected.' };
  }
  if (val.length > FIELD_LIMITS.barcodeCode128) {
    return { ok: false, errorCode: 'BARCODE_TOO_LONG', error: `Code 128 value exceeds ${FIELD_LIMITS.barcodeCode128} characters.` };
  }
  const codes = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < val.length; i += 1) {
    const cp = val.charCodeAt(i);
    if (cp < 32 || cp > 126) {
      return { ok: false, errorCode: 'CODE128_INVALID_CHAR', error: `Code 128-B supports printable ASCII (0x20-0x7E) only; invalid char "${val[i]}".` };
    }
    const sym = cp - 32;
    codes.push(sym);
    checksum += sym * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop

  let bits = '';
  for (const sym of codes) {
    const pat = C128_PATTERNS[sym];
    for (let k = 0; k < pat.length; k += 1) {
      bits += (k % 2 === 0 ? '1' : '0').repeat(Number(pat[k]));
    }
  }
  const quietLeft = 10;
  const quietRight = 10;
  return {
    ok: true,
    type: 'code128',
    value: val,
    humanText: val,
    quietLeft,
    quietRight,
    dataModules: bits.length,
    totalModules: quietLeft + bits.length + quietRight,
    bars: bitsToBars(bits, quietLeft, null)
  };
}

export function encodeEan13(rawValue) {
  const raw = String(rawValue ?? '');
  const ctrl = findControlChars(raw);
  if (ctrl.length > 0) {
    return { ok: false, errorCode: 'CONTROL_CHAR_NOT_ALLOWED', error: `EAN-13 value cannot contain control chars (${ctrl.join(', ')}).` };
  }
  const val = raw.trim();
  if (!val) {
    return { ok: false, errorCode: 'MISSING_BARCODE_VALUE', error: 'EAN-13 barcode value (13 digits) is required when EAN-13 is selected.' };
  }
  if (!/^\d{13}$/.test(val)) {
    return { ok: false, errorCode: 'EAN13_INVALID_LENGTH', error: `EAN-13 must be exactly 13 numeric digits (got "${val}"). Use Fix EAN-13 Check Digit for a 12-digit base.` };
  }
  const expected = computeEan13CheckDigit(val.slice(0, 12));
  if (val[12] !== expected) {
    return {
      ok: false,
      errorCode: 'EAN13_BAD_CHECK_DIGIT',
      error: `EAN-13 Mod-10 check digit mismatch: expected "${expected}" at position 13, got "${val[12]}".`
    };
  }

  const first = Number(val[0]);
  const parity = EAN_PARITY[first];
  let bits = '101'; // Left guard (0..2)
  for (let i = 0; i < 6; i += 1) {
    const d = Number(val[i + 1]);
    bits += parity[i] === 'L' ? EAN_L[d] : EAN_G[d];
  }
  bits += '01010'; // Center guard (45..49)
  for (let i = 7; i < 13; i += 1) {
    bits += EAN_R[Number(val[i])];
  }
  bits += '101'; // Right guard (92..94)

  const guardSet = new Set([0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94]);
  const quietLeft = 11;
  const quietRight = 7;
  return {
    ok: true,
    type: 'ean13',
    value: val,
    humanText: `${val[0]}  ${val.slice(1, 7)}  ${val.slice(7, 13)}`,
    groups: [val[0], val.slice(1, 7), val.slice(7, 13)],
    quietLeft,
    quietRight,
    dataModules: bits.length,
    totalModules: quietLeft + bits.length + quietRight,
    bars: bitsToBars(bits, quietLeft, guardSet)
  };
}

export function encodeBarcode(type, rawValue) {
  if (type === 'none') return { ok: true, type: 'none', bars: [], totalModules: 0 };
  if (type === 'code128') return encodeCode128B(rawValue);
  if (type === 'ean13') return encodeEan13(rawValue);
  return { ok: false, errorCode: 'INVALID_BARCODE_TYPE', error: `Unsupported barcode type "${type}".` };
}
