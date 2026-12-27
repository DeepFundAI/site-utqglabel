// Zero-Dependency ISO 32000-1 Native DeviceCMYK Vector PDF 1.4 Primitives for UTQGLabel Local v1.0.1
// STRICT: Emits ONLY DeviceCMYK operators (k/K) — ZERO DeviceRGB (rg/RG); explicit 100 Tz in EVERY BT...ET
import { CMYK_PALETTE } from './utqg-constants.mjs';
import { measureTextPt } from './text-metrics.mjs';
import { encodePdfWinAnsi } from './winansi.mjs';

const KAPPA = 0.5522847498;

export function f(n) { return Number(n).toFixed(3).replace(/0+$/, '').replace(/\.$/, '') || '0'; }
export function fSize(n) {
  const s = Number(n).toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  return s.includes('.') ? s : `${s}.00`;
}

function cmykOf(colorKey) {
  return (CMYK_PALETTE[colorKey] || CMYK_PALETTE.black).cmyk;
}

export function drawRectCmyk(ops, x, topY, w, h, { fill = '', stroke = '', sw = 0.65, dash = '' } = {}, pageH) {
  const py = pageH - topY - h;
  ops.push('q');
  if (fill) ops.push(`${cmykOf(fill)} k`);
  if (stroke) ops.push(`${cmykOf(stroke)} K ${f(sw)} w`);
  if (dash) ops.push(`[${dash}] 0 d`);
  const op = fill && stroke ? 'B' : fill ? 'f' : 'S';
  ops.push(`${f(x)} ${f(py)} ${f(w)} ${f(h)} re ${op}`);
  ops.push('Q');
}

export function drawLineCmyk(ops, x1, topY1, x2, topY2, sw, colorKey, pageH, dash = '') {
  const dashOp = dash ? `[${dash}] 0 d ` : '';
  ops.push(`q ${cmykOf(colorKey)} K ${f(sw)} w 0 J ${dashOp}${f(x1)} ${f(pageH - topY1)} m ${f(x2)} ${f(pageH - topY2)} l S Q`);
}

export function drawEllipseCmyk(ops, cx, topCy, rx, ry, sw, colorKey, pageH) {
  const cy = pageH - topCy;
  const ox = rx * KAPPA;
  const oy = ry * KAPPA;
  ops.push('q');
  ops.push(`${cmykOf(colorKey)} K ${f(sw)} w`);
  ops.push(`${f(cx + rx)} ${f(cy)} m`);
  ops.push(`${f(cx + rx)} ${f(cy + oy)} ${f(cx + ox)} ${f(cy + ry)} ${f(cx)} ${f(cy + ry)} c`);
  ops.push(`${f(cx - ox)} ${f(cy + ry)} ${f(cx - rx)} ${f(cy + oy)} ${f(cx - rx)} ${f(cy)} c`);
  ops.push(`${f(cx - rx)} ${f(cy - oy)} ${f(cx - ox)} ${f(cy - ry)} ${f(cx)} ${f(cy - ry)} c`);
  ops.push(`${f(cx + ox)} ${f(cy - ry)} ${f(cx + rx)} ${f(cy - oy)} ${f(cx + rx)} ${f(cy)} c`);
  ops.push('h S');
  ops.push('Q');
}

export function drawTextCmyk(ops, x, topY, text, fs, bold, colorKey, pageH, align = 'left') {
  const display = String(text ?? '');
  if (!display) return;
  const encoded = encodePdfWinAnsi(display);
  const fontKey = bold ? 'F2' : 'F1';
  let tx = x;
  if (align === 'center') tx = x - measureTextPt(display, fs, bold, 1.0) / 2;
  else if (align === 'right') tx = x - measureTextPt(display, fs, bold, 1.0);
  ops.push(`BT /${fontKey} ${fSize(fs)} Tf 100 Tz ${cmykOf(colorKey)} k ${f(tx)} ${f(pageH - topY)} Td (${encoded}) Tj ET`);
}

export function drawCropMarksCmyk(ops, x, topY, w, h, pageH, opts = {}) {
  const sw = opts.sw ?? 0.45;
  const fallback = { gap: opts.gap ?? 3, len: opts.len ?? 8 };
  const L = opts.left || fallback;
  const R = opts.right || fallback;
  const T = opts.top || fallback;
  const B = opts.bottom || fallback;
  if (L.len > 0) {
    drawLineCmyk(ops, x - L.gap - L.len, topY, x - L.gap, topY, sw, 'black', pageH);
    drawLineCmyk(ops, x - L.gap - L.len, topY + h, x - L.gap, topY + h, sw, 'black', pageH);
  }
  if (R.len > 0) {
    drawLineCmyk(ops, x + w + R.gap, topY, x + w + R.gap + R.len, topY, sw, 'black', pageH);
    drawLineCmyk(ops, x + w + R.gap, topY + h, x + w + R.gap + R.len, topY + h, sw, 'black', pageH);
  }
  if (T.len > 0) {
    drawLineCmyk(ops, x, topY - T.gap - T.len, x, topY - T.gap, sw, 'black', pageH);
    drawLineCmyk(ops, x + w, topY - T.gap - T.len, x + w, topY - T.gap, sw, 'black', pageH);
  }
  if (B.len > 0) {
    drawLineCmyk(ops, x, topY + h + B.gap, x, topY + h + B.gap + B.len, sw, 'black', pageH);
    drawLineCmyk(ops, x + w, topY + h + B.gap, x + w, topY + h + B.gap + B.len, sw, 'black', pageH);
  }
}

export function assemblePdfDocument(pages) {
  const objects = [];
  const addObj = (body) => { objects.push(body); return objects.length; };
  const catalogId = addObj('');
  const pagesId = addObj('');
  const f1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const fmtBox = (box) => `[${box.map((v) => f(v)).join(' ')}]`;
  const pageIds = [];
  for (const pg of pages) {
    const stream = pg.ops.join('\n') + '\n';
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    const mediaBox = `[0 0 ${f(pg.w)} ${f(pg.h)}]`;
    const bleedBox = pg.bleedBox ? ` /BleedBox ${fmtBox(pg.bleedBox)}` : '';
    const trimBox = pg.trimBox ? ` /TrimBox ${fmtBox(pg.trimBox)}` : '';
    pageIds.push(addObj(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox ${mediaBox}${bleedBox}${trimBox} /Resources << /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R >> >> /Contents ${contentId} 0 R >>`));
  }
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  const chunks = ['%PDF-1.4\n'];
  const offsets = [0];
  let byteLen = chunks[0].length;
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(byteLen);
    const block = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    chunks.push(block);
    byteLen += block.length;
  }
  const xrefPos = byteLen;
  chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= objects.length; i += 1) chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  chunks.push(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const text = chunks.join('');
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 0xff;
  return bytes;
}
