// WinAnsiEncoding (Windows-1252) strict validator & PDF string encoder for UTQGLabel Local v1.0.1
// STRICT: Never silently strips invalid characters; blocks control chars & non-WinAnsi input at compliance gate
export const WINANSI_80_9F = {
  '\u20AC': 0x80, '\u201A': 0x82, '\u0192': 0x83, '\u201E': 0x84,
  '\u2026': 0x85, '\u2020': 0x86, '\u2021': 0x87, '\u02C6': 0x88,
  '\u2030': 0x89, '\u0160': 0x8A, '\u2039': 0x8B, '\u0152': 0x8C,
  '\u017D': 0x8E, '\u2018': 0x91, '\u2019': 0x92, '\u201C': 0x93,
  '\u201D': 0x94, '\u2022': 0x95, '\u2013': 0x96, '\u2014': 0x97,
  '\u02DC': 0x98, '\u2122': 0x99, '\u0161': 0x9A, '\u203A': 0x9B,
  '\u0153': 0x9C, '\u017E': 0x9E, '\u0178': 0x9F
};

export function findControlChars(str) {
  const found = [];
  const seen = new Set();
  for (const ch of String(str ?? '')) {
    const code = ch.codePointAt(0);
    if ((code >= 0x00 && code <= 0x1F) || code === 0x7F) {
      const tag = ch === '\n' ? '\\n' : ch === '\r' ? '\\r' : ch === '\t' ? '\\t' : `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
      if (!seen.has(tag)) {
        seen.add(tag);
        found.push(tag);
      }
    }
  }
  return found;
}

export function isWinAnsiChar(ch) {
  const code = ch.codePointAt(0);
  if (code >= 0x20 && code <= 0x7E) return true;
  if (code >= 0xA0 && code <= 0xFF) return true;
  return Object.prototype.hasOwnProperty.call(WINANSI_80_9F, ch);
}

export function findNonWinAnsiChars(str) {
  const bad = [];
  const seen = new Set();
  for (const ch of String(str ?? '')) {
    if (!isWinAnsiChar(ch) && !seen.has(ch)) {
      seen.add(ch);
      bad.push(ch);
    }
  }
  return bad;
}

export function encodePdfWinAnsi(str) {
  let out = '';
  for (const ch of String(str ?? '')) {
    const code = ch.codePointAt(0);
    if ((code >= 0x00 && code <= 0x1F) || code === 0x7F) {
      throw new Error(`Unsupported control character U+${code.toString(16).toUpperCase().padStart(4, '0')}`);
    }
    if (ch === '\\') out += '\\\\';
    else if (ch === '(') out += '\\(';
    else if (ch === ')') out += '\\)';
    else if (code >= 0x20 && code <= 0x7E) out += ch;
    else if (Object.prototype.hasOwnProperty.call(WINANSI_80_9F, ch)) {
      out += String.fromCharCode(WINANSI_80_9F[ch]);
    } else if (code >= 0xA0 && code <= 0xFF) {
      out += String.fromCharCode(code);
    } else {
      throw new Error(`Unsupported non-WinAnsi character U+${code.toString(16).toUpperCase()}`);
    }
  }
  return out;
}
