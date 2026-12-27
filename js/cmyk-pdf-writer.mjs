// Native DeviceCMYK Vector PDF Writer for UTQGLabel Local v1.0.1
// 1:1 ISO TrimBox/BleedBox (1/8" bleed) & US Letter Multi-Up Press Sheets (zero crop-mark overlap)
// STRICT: ZERO copyright/brand/disclaimer marks inside or on exported 49 CFR §575.104 / §574.5 labels
import { BLEED_16TH_PT, BLEED_PT } from './utqg-constants.mjs';
import {
  assemblePdfDocument, drawCropMarksCmyk, drawEllipseCmyk, drawLineCmyk, drawRectCmyk, drawTextCmyk
} from './pdf-primitives.mjs';

const LETTER_W = 612;
const LETTER_H = 792;

function stampLabelOps(ops, layout, ox, oy, pageH, { bleedPt = 0, showCropMarks = false, cropOpts = {} } = {}) {
  const { trimW, trimH, bgColor } = layout;
  drawRectCmyk(ops, ox - bleedPt, oy - bleedPt, trimW + bleedPt * 2, trimH + bleedPt * 2, { fill: bgColor }, pageH);
  for (const r of layout.rects) {
    drawRectCmyk(ops, ox + r.x, oy + r.y, r.w, r.h, { fill: r.fill, stroke: r.stroke, sw: r.sw, dash: r.dash || '' }, pageH);
  }
  for (const l of layout.lines) {
    drawLineCmyk(ops, ox + l.x1, oy + l.y1, ox + l.x2, oy + l.y2, l.sw, l.color, pageH, l.dash || '');
  }
  for (const e of layout.ellipses || []) {
    drawEllipseCmyk(ops, ox + e.cx, oy + e.cy, e.rx, e.ry, e.sw, e.color, pageH);
  }
  for (const t of layout.texts) {
    drawTextCmyk(ops, ox + t.x, oy + t.y, t.text, t.fs, t.bold, t.color, pageH, t.align);
  }
  if (showCropMarks) {
    drawCropMarksCmyk(ops, ox, oy, trimW, trimH, pageH, cropOpts);
  }
}

export function generateSingleLabelPdf(layout, options = {}) {
  if (!layout) throw new Error('Cannot generate PDF from invalid/blocked label layout.');
  const useBleed = options.includeBleed !== undefined ? Boolean(options.includeBleed) : Boolean(layout.includeBleed);
  const bleedPt = useBleed ? BLEED_PT : 0;
  const margin = useBleed ? 27 : 0; // 9pt bleed + 18pt crop-mark collar outside trim
  const pageW = layout.trimW + margin * 2;
  const pageH = layout.trimH + margin * 2;
  const trimBox = [margin, margin, margin + layout.trimW, margin + layout.trimH];
  const bleedBox = [margin - bleedPt, margin - bleedPt, margin + layout.trimW + bleedPt, margin + layout.trimH + bleedPt];
  const ops = [];
  stampLabelOps(ops, layout, margin, margin, pageH, {
    bleedPt,
    showCropMarks: useBleed,
    cropOpts: { gap: bleedPt + 3, len: 10, sw: 0.45 }
  });
  return assemblePdfDocument([{ w: pageW, h: pageH, bleedBox, trimBox, ops }]);
}

export function getMultiUpGrid(trimKey, useBleed) {
  if (trimKey === 'tread_4x6') {
    // 4.00" x 6.00" (288 x 432 pt) -> 2 cols x 1 row = 2-Up on US Letter (612 x 792 pt)
    // X: 2*288=576, gx=16 (half=8), x0=10 -> 1/16" (4.5pt) safe bleed; Y: y0=180
    const bleedPt = useBleed ? BLEED_16TH_PT : 0;
    return {
      cols: 2, rows: 1, perPage: 2, x0: 10, y0: 180, gx: 16, gy: 0, bleedPt,
      outerX: useBleed ? { gap: 5.5, len: 3.5 } : { gap: 2.5, len: 6.5 },
      innerX: useBleed ? { gap: 5.2, len: 2.0 } : { gap: 2.5, len: 4.5 },
      outerY: useBleed ? { gap: 6.5, len: 12.0 } : { gap: 3.0, len: 12.0 },
      innerY: { gap: 0, len: 0 },
      sw: 0.4
    };
  }
  if (trimKey === 'tread_4x3') {
    // 4.00" x 3.00" (288 x 216 pt) -> 2 cols x 3 rows = 6-Up on US Letter (612 x 792 pt)
    // X: 2*288=576, gx=16 (half=8), x0=10; Y: 3*216=648, 2*30=60 (half=15), y0=42
    const bleedPt = useBleed ? BLEED_16TH_PT : 0;
    return {
      cols: 2, rows: 3, perPage: 6, x0: 10, y0: 42, gx: 16, gy: 30, bleedPt,
      outerX: useBleed ? { gap: 5.5, len: 3.5 } : { gap: 2.5, len: 6.5 },
      innerX: useBleed ? { gap: 5.2, len: 2.0 } : { gap: 2.5, len: 4.5 },
      outerY: useBleed ? { gap: 6.5, len: 12.0 } : { gap: 3.0, len: 12.0 },
      innerY: useBleed ? { gap: 6.0, len: 7.0 } : { gap: 3.0, len: 9.0 },
      sw: 0.4
    };
  }
  if (trimKey === 'sidewall_6x2_5') {
    // 6.00" x 2.50" (432 x 180 pt) -> 1 col x 3 rows = 3-Up on US Letter (612 x 792 pt)
    // X: 1*432=432, x0=90; Y: 3*180=540, 2*60=120 (half=30), y0=66 -> full 1/8" (9pt) bleed
    const bleedPt = useBleed ? BLEED_PT : 0;
    return {
      cols: 1, rows: 3, perPage: 3, x0: 90, y0: 66, gx: 0, gy: 60, bleedPt,
      outerX: useBleed ? { gap: 11.0, len: 14.0 } : { gap: 3.0, len: 14.0 },
      innerX: { gap: 0, len: 0 },
      outerY: useBleed ? { gap: 11.0, len: 12.0 } : { gap: 3.0, len: 12.0 },
      innerY: useBleed ? { gap: 11.0, len: 12.0 } : { gap: 3.0, len: 12.0 },
      sw: 0.4
    };
  }
  // Split Part I / Part II 4.00" x 2.50" (288 x 180 pt) -> 2 cols x 3 rows = 6-Up on US Letter
  const bleedPt = useBleed ? BLEED_16TH_PT : 0;
  return {
    cols: 2, rows: 3, perPage: 6, x0: 10, y0: 78, gx: 16, gy: 48, bleedPt,
    outerX: useBleed ? { gap: 5.5, len: 3.5 } : { gap: 2.5, len: 6.5 },
    innerX: useBleed ? { gap: 5.2, len: 2.0 } : { gap: 2.5, len: 4.5 },
    outerY: useBleed ? { gap: 6.5, len: 12.0 } : { gap: 3.0, len: 12.0 },
    innerY: useBleed ? { gap: 6.5, len: 12.0 } : { gap: 3.0, len: 12.0 },
    sw: 0.4
  };
}

export function generateMultiUpSheetPdf(layout, options = {}) {
  if (!layout) throw new Error('Cannot generate Multi-Up PDF from invalid/blocked label layout.');
  const useBleed = options.includeBleed !== undefined ? Boolean(options.includeBleed) : Boolean(layout.includeBleed);
  const grid = getMultiUpGrid(layout.trimKey, useBleed);
  const copies = options.copies ? Number(options.copies) : grid.perPage;
  const items = Array.from({ length: copies }, () => layout);
  return generateBatchMultiUpPdf(items, { includeBleed: useBleed });
}

export function generateBatchMultiUpPdf(layouts, options = {}) {
  if (!Array.isArray(layouts) || layouts.length === 0) {
    throw new Error('Batch Multi-Up PDF requires at least 1 compliant label layout.');
  }
  const useBleed = options.includeBleed !== undefined ? Boolean(options.includeBleed) : true;
  const order = ['tread_4x6', 'tread_4x3', 'tread_4x2_5', 'sidewall_6x2_5'];
  const pages = [];

  for (const key of order) {
    const group = layouts.filter((l) => l.trimKey === key);
    if (group.length === 0) continue;
    const grid = getMultiUpGrid(key, useBleed);
    for (let start = 0; start < group.length; start += grid.perPage) {
      const slice = group.slice(start, start + grid.perPage);
      const ops = [];
      slice.forEach((lay, idx) => {
        const r = Math.floor(idx / grid.cols);
        const c = idx % grid.cols;
        const ox = grid.x0 + c * (lay.trimW + grid.gx);
        const oy = grid.y0 + r * (lay.trimH + grid.gy);
        const cropOpts = {
          left: c === 0 ? grid.outerX : grid.innerX,
          right: c === grid.cols - 1 ? grid.outerX : grid.innerX,
          top: r === 0 ? grid.outerY : grid.innerY,
          bottom: r === grid.rows - 1 ? grid.outerY : grid.innerY,
          sw: grid.sw
        };
        stampLabelOps(ops, lay, ox, oy, LETTER_H, {
          bleedPt: grid.bleedPt,
          showCropMarks: true,
          cropOpts
        });
      });
      pages.push({ w: LETTER_W, h: LETTER_H, bleedBox: [0, 0, LETTER_W, LETTER_H], trimBox: [0, 0, LETTER_W, LETTER_H], ops });
    }
  }
  return assemblePdfDocument(pages);
}
