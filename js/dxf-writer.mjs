// AutoCAD R12 (AC1009) ASCII DXF Die-Cut & 1:1 Fig. 1 Sidewall Mold Engraving Exporter (Exact Inches)
// Emits CUTLINE, optional BLEED, and for sidewall_fig1_mold: 1:1 CNC MOLD_ENGRAVE vector strokes + MOLD_GUIDE
import { BLEED_IN, PT_PER_IN } from './utqg-constants.mjs';

function d4(v) { return Number(v).toFixed(4); }
function pushPair(out, code, val) { out.push(String(code), String(val)); }

function pushLayerDef(out, name, colorNum) {
  pushPair(out, 0, 'LAYER');
  pushPair(out, 2, name);
  pushPair(out, 70, 0);
  pushPair(out, 62, colorNum);
  pushPair(out, 6, 'CONTINUOUS');
}

function pushLine(out, layer, x1, y1, x2, y2) {
  pushPair(out, 0, 'LINE');
  pushPair(out, 8, layer);
  pushPair(out, 10, d4(x1)); pushPair(out, 20, d4(y1)); pushPair(out, 30, '0.0000');
  pushPair(out, 11, d4(x2)); pushPair(out, 21, d4(y2)); pushPair(out, 31, '0.0000');
}

function pushClosedRectPolyline(out, layer, x0, y0, x1, y1) {
  const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  pushPair(out, 0, 'POLYLINE');
  pushPair(out, 8, layer);
  pushPair(out, 66, 1);
  pushPair(out, 70, 1);
  for (const [x, y] of pts) {
    pushPair(out, 0, 'VERTEX');
    pushPair(out, 8, layer);
    pushPair(out, 10, d4(x)); pushPair(out, 20, d4(y)); pushPair(out, 30, '0.0000');
  }
  pushPair(out, 0, 'SEQEND');
  pushPair(out, 8, layer);
}

// Single-stroke CNC engraving glyph vectors (normalized width 0..0.62, height 0..1.0, Y-up)
const CNC_GLYPHS = {
  A: [[0,0,0.3,1],[0.3,1,0.6,0],[0.11,0.35,0.49,0.35]],
  B: [[0,0,0,1],[0,1,0.45,1],[0.45,1,0.58,0.86],[0.58,0.86,0.58,0.64],[0.58,0.64,0.45,0.52],[0,0.52,0.48,0.52],[0.48,0.52,0.6,0.38],[0.6,0.38,0.6,0.14],[0.6,0.14,0.46,0],[0.46,0,0,0]],
  C: [[0.6,0.82,0.46,1],[0.46,1,0.16,1],[0.16,1,0,0.82],[0,0.82,0,0.18],[0,0.18,0.16,0],[0.16,0,0.46,0],[0.46,0,0.6,0.18]],
  D: [[0,0,0,1],[0,1,0.42,1],[0.42,1,0.6,0.8],[0.6,0.8,0.6,0.2],[0.6,0.2,0.42,0],[0.42,0,0,0]],
  E: [[0.56,1,0,1],[0,1,0,0],[0,0,0.56,0],[0,0.52,0.44,0.52]],
  I: [[0.14,1,0.46,1],[0.3,1,0.3,0],[0.14,0,0.46,0]],
  M: [[0,0,0,1],[0,1,0.3,0.42],[0.3,0.42,0.6,1],[0.6,1,0.6,0]],
  N: [[0,0,0,1],[0,1,0.58,0],[0.58,0,0.58,1]],
  O: [[0.16,1,0.44,1],[0.44,1,0.6,0.82],[0.6,0.82,0.6,0.18],[0.6,0.18,0.44,0],[0.44,0,0.16,0],[0.16,0,0,0.18],[0,0.18,0,0.82],[0,0.82,0.16,1]],
  P: [[0,0,0,1],[0,1,0.46,1],[0.46,1,0.6,0.84],[0.6,0.84,0.6,0.62],[0.6,0.62,0.46,0.48],[0.46,0.48,0,0.48]],
  R: [[0,0,0,1],[0,1,0.46,1],[0.46,1,0.6,0.84],[0.6,0.84,0.6,0.62],[0.6,0.62,0.46,0.48],[0.46,0.48,0,0.48],[0.34,0.48,0.6,0]],
  T: [[0,1,0.6,1],[0.3,1,0.3,0]],
  U: [[0,1,0,0.2],[0,0.2,0.16,0],[0.16,0,0.44,0],[0.44,0,0.6,0.2],[0.6,0.2,0.6,1]],
  W: [[0,1,0.14,0],[0.14,0,0.3,0.58],[0.3,0.58,0.46,0],[0.46,0,0.6,1]],
  '0': [[0.16,1,0.44,1],[0.44,1,0.6,0.82],[0.6,0.82,0.6,0.18],[0.6,0.18,0.44,0],[0.44,0,0.16,0],[0.16,0,0,0.18],[0,0.18,0,0.82],[0,0.82,0.16,1],[0.08,0.22,0.52,0.78]],
  '1': [[0.14,0.82,0.32,1],[0.32,1,0.32,0],[0.12,0,0.52,0]],
  '2': [[0.02,0.82,0.18,1],[0.18,1,0.44,1],[0.44,1,0.58,0.84],[0.58,0.84,0.58,0.66],[0.58,0.66,0,0],[0,0,0.6,0]],
  '3': [[0.04,0.84,0.18,1],[0.18,1,0.44,1],[0.44,1,0.58,0.84],[0.58,0.84,0.58,0.64],[0.58,0.64,0.42,0.52],[0.24,0.52,0.42,0.52],[0.42,0.52,0.6,0.38],[0.6,0.38,0.6,0.16],[0.6,0.16,0.44,0],[0.44,0,0.16,0],[0.16,0,0.02,0.16]],
  '4': [[0.46,0,0.46,1],[0.46,1,0,0.34],[0,0.34,0.6,0.34]],
  '5': [[0.56,1,0.06,1],[0.06,1,0.04,0.56],[0.04,0.56,0.44,0.56],[0.44,0.56,0.6,0.42],[0.6,0.42,0.6,0.16],[0.6,0.16,0.44,0],[0.44,0,0.16,0],[0.16,0,0.02,0.16]],
  '6': [[0.54,0.86,0.4,1],[0.4,1,0.16,1],[0.16,1,0,0.78],[0,0.78,0,0.18],[0,0.18,0.16,0],[0.16,0,0.44,0],[0.44,0,0.6,0.18],[0.6,0.18,0.6,0.42],[0.6,0.42,0.44,0.56],[0.44,0.56,0,0.56]],
  '7': [[0,1,0.6,1],[0.6,1,0.2,0]],
  '8': [[0.16,1,0.44,1],[0.44,1,0.58,0.84],[0.58,0.84,0.58,0.64],[0.58,0.64,0.44,0.52],[0.44,0.52,0.16,0.52],[0.16,0.52,0.02,0.64],[0.02,0.64,0.02,0.84],[0.02,0.84,0.16,1],[0.16,0.52,0,0.38],[0,0.38,0,0.16],[0,0.16,0.16,0],[0.16,0,0.44,0],[0.44,0,0.6,0.16],[0.6,0.16,0.6,0.38],[0.6,0.38,0.44,0.52]],
  '9': [[0.06,0.14,0.2,0],[0.2,0,0.44,0],[0.44,0,0.6,0.22],[0.6,0.22,0.6,0.82],[0.6,0.82,0.44,1],[0.44,1,0.16,1],[0.16,1,0,0.82],[0,0.82,0,0.58],[0,0.58,0.16,0.44],[0.16,0.44,0.6,0.44]]
};

function pushCncEngraveText(out, layer, text, centerXIn, baseYIn, charHIn) {
  const stepX = charHIn * 0.78;
  const spaceW = charHIn * 0.48;
  const str = String(text || '').toUpperCase();
  let totalW = 0;
  for (let i = 0; i < str.length; i += 1) {
    totalW += str[i] === ' ' ? spaceW : (i === str.length - 1 ? charHIn * 0.6 : stepX);
  }
  let curX = centerXIn - totalW / 2;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === ' ') { curX += spaceW; continue; }
    const segs = CNC_GLYPHS[ch];
    if (segs) {
      for (const [x1, y1, x2, y2] of segs) {
        pushLine(out, layer, curX + x1 * charHIn, baseYIn + y1 * charHIn, curX + x2 * charHIn, baseYIn + y2 * charHIn);
      }
    }
    curX += stepX;
  }
}

export function generateLabelR12Dxf(layout, options = {}) {
  if (!layout) throw new Error('Cannot export DXF from invalid/blocked label layout.');
  const useBleed = options.includeBleed !== undefined ? Boolean(options.includeBleed) : Boolean(layout.includeBleed);
  const hasMold = Boolean(layout.moldSpec);
  const wIn = layout.trimWIn;
  const hIn = layout.trimHIn;
  const extMinX = useBleed ? -BLEED_IN : 0;
  const extMinY = useBleed ? -BLEED_IN : 0;
  const extMaxX = useBleed ? wIn + BLEED_IN : wIn;
  const extMaxY = useBleed ? hIn + BLEED_IN : hIn;

  const layerCount = 1 + (useBleed ? 1 : 0) + (hasMold ? 2 : 0);
  const out = [];

  pushPair(out, 0, 'SECTION'); pushPair(out, 2, 'HEADER');
  pushPair(out, 9, '$ACADVER'); pushPair(out, 1, 'AC1009');
  pushPair(out, 9, '$INSUNITS'); pushPair(out, 70, 1);
  pushPair(out, 9, '$MEASUREMENT'); pushPair(out, 70, 0);
  pushPair(out, 9, '$EXTMIN'); pushPair(out, 10, d4(extMinX)); pushPair(out, 20, d4(extMinY)); pushPair(out, 30, '0.0000');
  pushPair(out, 9, '$EXTMAX'); pushPair(out, 10, d4(extMaxX)); pushPair(out, 20, d4(extMaxY)); pushPair(out, 30, '0.0000');
  pushPair(out, 0, 'ENDSEC');

  pushPair(out, 0, 'SECTION'); pushPair(out, 2, 'TABLES');
  pushPair(out, 0, 'TABLE'); pushPair(out, 2, 'LTYPE'); pushPair(out, 70, 1);
  pushPair(out, 0, 'LTYPE'); pushPair(out, 2, 'CONTINUOUS'); pushPair(out, 70, 0);
  pushPair(out, 3, 'Solid line'); pushPair(out, 72, 65); pushPair(out, 73, 0); pushPair(out, 40, '0.0');
  pushPair(out, 0, 'ENDTAB');

  pushPair(out, 0, 'TABLE'); pushPair(out, 2, 'LAYER'); pushPair(out, 70, layerCount);
  pushLayerDef(out, 'CUTLINE', 1);
  if (useBleed) pushLayerDef(out, 'BLEED', 5);
  if (hasMold) {
    pushLayerDef(out, 'MOLD_ENGRAVE', 3);
    pushLayerDef(out, 'MOLD_GUIDE', 2);
  }
  pushPair(out, 0, 'ENDTAB'); pushPair(out, 0, 'ENDSEC');

  pushPair(out, 0, 'SECTION'); pushPair(out, 2, 'BLOCKS'); pushPair(out, 0, 'ENDSEC');

  pushPair(out, 0, 'SECTION'); pushPair(out, 2, 'ENTITIES');
  pushClosedRectPolyline(out, 'CUTLINE', 0, 0, wIn, hIn);
  if (useBleed) pushClosedRectPolyline(out, 'BLEED', -BLEED_IN, -BLEED_IN, wIn + BLEED_IN, hIn + BLEED_IN);
  if (hasMold) {
    const ms = layout.moldSpec;
    const charHIn = ms.charMm / 25.4;
    const shoulderYIn = (layout.trimH - ms.shoulderY) / PT_PER_IN;
    const maxSecYIn = (layout.trimH - ms.maxSectionY) / PT_PER_IN;
    pushLine(out, 'MOLD_GUIDE', 0.25, shoulderYIn, wIn - 0.25, shoulderYIn);
    pushLine(out, 'MOLD_GUIDE', 0.25, maxSecYIn, wIn - 0.25, maxSecYIn);
    for (const ln of ms.engraveLines) {
      const cxIn = ln.cxPt / PT_PER_IN;
      const baseYIn = (layout.trimH - ln.baselinePt) / PT_PER_IN;
      pushCncEngraveText(out, 'MOLD_ENGRAVE', ln.text, cxIn, baseYIn, charHIn);
    }
  }
  pushPair(out, 0, 'ENDSEC');
  pushPair(out, 0, 'EOF');
  return out.join('\r\n') + '\r\n';
}
