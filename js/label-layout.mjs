// Deterministic 49 CFR §575.104 & §574.5 Vector Label Layout Engine for UTQGLabel Local v1.0.1
// Strictly enforces zero text overflow, exact verbatim Part II copy, >=5.2pt compact floor, >=3.97mm sidewall cap height
import {
  HELVETICA_CAP_RATIO, PT_PER_IN, capHeightMm, fitFontSizeSingleLine,
  fontSizeForCapMm, measureTextPt, wrapTextStrict
} from './text-metrics.mjs';
import { TEMPERATURE_GRADES, TRACTION_GRADES, UTQG_STATUTORY_TEXT } from './utqg-constants.mjs';

function makeEmptyLayout(norm, modeSpec) {
  return {
    mode: norm.labelMode,
    trimKey: modeSpec.trimKey,
    trimW: modeSpec.trimW,
    trimH: modeSpec.trimH,
    trimWIn: modeSpec.wIn,
    trimHIn: modeSpec.hIn,
    bgColor: 'white',
    colorMode: norm.colorMode,
    includeBleed: norm.includeBleed,
    includeCutline: norm.includeCutline,
    rects: [],
    lines: [],
    ellipses: [],
    texts: [],
    minBodyFontSizePt: 99,
    sidewallCapHeightMm: null,
    moldSpec: null
  };
}

function addText(lay, x, y, text, fs, bold, color, align = 'left') {
  if (!text) return;
  lay.texts.push({ x, y, text, fs, bold, color, align });
  if (fs < lay.minBodyFontSizePt) lay.minBodyFontSizePt = fs;
}

function placeCircledGradeRow(lay, cx, baselineY, items, selected, fs, spacingPt, accentColor) {
  const widths = items.map((it) => measureTextPt(it, fs, true));
  const totalW = widths.reduce((a, b) => a + b, 0) + spacingPt * (items.length - 1);
  let curX = cx - totalW / 2;
  const capH = fs * HELVETICA_CAP_RATIO;
  const midY = baselineY - capH * 0.48;

  items.forEach((it, idx) => {
    const w = widths[idx];
    const itemCx = curX + w / 2;
    const isSel = it === selected;
    addText(lay, itemCx, baselineY, it, fs, true, isSel ? accentColor : 'black', 'center');
    if (isSel) {
      const rx = Math.max(w / 2 + 3.0, 5.6);
      const ry = Math.max(capH / 2 + 2.4, 5.2);
      lay.ellipses.push({ cx: itemCx, cy: midY, rx, ry, sw: 1.15, color: accentColor });
    }
    curX += w + spacingPt;
  });
}

function placeBarcode(lay, barcode, boxX, boxY, boxW, boxH, minModW = 0.50) {
  if (!barcode || barcode.type === 'none') return { ok: true };
  const rawModW = boxW / barcode.totalModules;
  if (rawModW < minModW) {
    return {
      ok: false,
      error: {
        code: 'BARCODE_TOO_WIDE',
        field: 'barcodeValue',
        message: `${barcode.type.toUpperCase()} barcode (${barcode.totalModules} modules) cannot fit cleanly in ${boxW.toFixed(0)} pt width (min module ${minModW} pt; shorten value or use 4"x6" Combined mode).`
      }
    };
  }
  const modW = Math.min(rawModW, 1.35);
  const drawW = modW * barcode.totalModules;
  const startX = boxX + (boxW - drawW) / 2;
  const textZoneH = 9.5;
  const barTop = boxY + 1;
  const barH = Math.max(14, boxH - textZoneH - 2);
  const guardExtra = barcode.type === 'ean13' ? 3.2 : 0;

  for (const b of barcode.bars) {
    lay.rects.push({
      x: startX + b.xMod * modW,
      y: barTop,
      w: b.wMod * modW,
      h: barH + (b.guard ? guardExtra : 0),
      fill: 'black'
    });
  }
  const humanFit = fitFontSizeSingleLine(barcode.humanText, boxW - 4, 7.4, 5.4, true);
  if (!humanFit.ok) {
    return { ok: false, error: { code: 'TEXT_OVERFLOW', field: 'barcodeValue', message: 'Barcode human-readable text overflows label width.' } };
  }
  addText(lay, boxX + boxW / 2, boxY + boxH - 1.5, barcode.humanText, humanFit.fs, true, 'black', 'center');
  return { ok: true };
}

function placePart2Block(lay, x, startY, width, maxY, fs, lineH, { headingFs = fs + 0.3, paraGap = 2.4, accentColor = 'black', inlineHeading = false } = {}) {
  let y = startY;
  const hdrWrap = wrapTextStrict(UTQG_STATUTORY_TEXT.part2Header, width, fs, true);
  if (!hdrWrap.ok) return { ok: false, error: { code: 'TEXT_OVERFLOW', field: 'labelMode', message: 'Part II statutory header overflowed column width.' } };
  for (const ln of hdrWrap.lines) {
    y += lineH;
    addText(lay, x, y, ln, fs, true, 'black', 'left');
  }
  y += paraGap;

  const sections = [
    [UTQG_STATUTORY_TEXT.treadwearHeading, UTQG_STATUTORY_TEXT.treadwearBody],
    [UTQG_STATUTORY_TEXT.tractionHeading, UTQG_STATUTORY_TEXT.tractionBody],
    [UTQG_STATUTORY_TEXT.temperatureHeading, UTQG_STATUTORY_TEXT.temperatureBody]
  ];

  for (const [heading, body] of sections) {
    if (inlineHeading) {
      const prefix = `${heading}:`;
      const prefixW = measureTextPt(prefix, headingFs, true, 1.0);
      const gapX = 2.2;
      const firstAvail = width - prefixW - gapX;
      const words = body.split(/[ \t]+/).filter(Boolean);
      let firstLine = '';
      let consumed = 0;
      for (let i = 0; i < words.length; i += 1) {
        const cand = firstLine ? `${firstLine} ${words[i]}` : words[i];
        if (measureTextPt(cand, fs, false, 1.0) <= firstAvail) {
          firstLine = cand;
          consumed = i + 1;
        } else {
          break;
        }
      }
      y += lineH;
      addText(lay, x, y, prefix, headingFs, true, accentColor, 'left');
      if (firstLine) addText(lay, x + prefixW + gapX, y, firstLine, fs, false, 'black', 'left');
      const rest = words.slice(consumed).join(' ');
      if (rest) {
        const restWrap = wrapTextStrict(rest, width, fs, false);
        if (!restWrap.ok) return { ok: false, error: { code: 'TEXT_OVERFLOW', field: 'labelMode', message: `Part II "${heading}" body overflowed.` } };
        for (const ln of restWrap.lines) {
          y += lineH;
          addText(lay, x, y, ln, fs, false, 'black', 'left');
        }
      }
      y += paraGap;
    } else {
      const bodyWrap = wrapTextStrict(body, width, fs, false);
      if (!bodyWrap.ok) return { ok: false, error: { code: 'TEXT_OVERFLOW', field: 'labelMode', message: `Part II "${heading}" body overflowed.` } };
      y += lineH;
      addText(lay, x, y, heading, headingFs, true, accentColor, 'left');
      for (const ln of bodyWrap.lines) {
        y += lineH;
        addText(lay, x, y, ln, fs, false, 'black', 'left');
      }
      y += paraGap;
    }
  }

  if (y > maxY) {
    return {
      ok: false,
      error: {
        code: 'TEXT_OVERFLOW',
        field: 'labelMode',
        message: `Part II statutory explanation exceeded vertical frame (${y.toFixed(1)} pt > ${maxY.toFixed(1)} pt).`
      }
    };
  }
  return { ok: true, endY: y };
}

function layoutCombined4x6(norm, lay, accentColor) {
  const errors = [];
  const W = lay.trimW; // 288
  const H = lay.trimH; // 432
  const pad = 8;
  const innerW = W - pad * 2; // 272
  lay.rects.push({ x: pad, y: pad, w: innerW, h: H - pad * 2, stroke: 'black', sw: 1.2 });

  // Brand & Tire Header (y: 8..68)
  const contentX = pad + 6;
  const contentW = innerW - 12; // 260
  const brandFit = fitFontSizeSingleLine(norm.brand, contentW, 13.5, 7.0, true);
  if (!brandFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'brandName', message: 'Brand Name exceeds 4"x6" header width at minimum 7.0 pt.' });
  else addText(lay, W / 2, 23, norm.brand, brandFit.fs, true, 'black', 'center');

  const modelFit = fitFontSizeSingleLine(norm.modelLine, contentW, 9.0, 6.2, false);
  if (!modelFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'modelLine', message: 'Model Line exceeds 4"x6" header width.' });
  else addText(lay, W / 2, 34, norm.modelLine, modelFit.fs, false, 'black', 'center');

  const sizeLine = norm.serviceDesc ? `${norm.tireSize} ${norm.serviceDesc}` : norm.tireSize;
  if (norm.skuCode) {
    const leftW = 148;
    const rightW = 104;
    const szFit = fitFontSizeSingleLine(sizeLine, leftW, 11.0, 6.8, true);
    const skuText = `SKU: ${norm.skuCode}`;
    const skuFit = fitFontSizeSingleLine(skuText, rightW, 7.6, 5.6, false);
    if (!szFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'tireSize', message: 'Tire Size + Service Desc overflows left metadata slot.' });
    else addText(lay, contentX, 48, sizeLine, szFit.fs, true, 'black', 'left');
    if (!skuFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'skuCode', message: 'SKU Code overflows right metadata slot.' });
    else addText(lay, contentX + contentW, 48, skuText, skuFit.fs, false, 'black', 'right');
  } else {
    const szFit = fitFontSizeSingleLine(sizeLine, contentW, 11.5, 6.8, true);
    if (!szFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'tireSize', message: 'Tire Size + Service Desc overflows label width.' });
    else addText(lay, W / 2, 48, sizeLine, szFit.fs, true, 'black', 'center');
  }

  const tinFit = fitFontSizeSingleLine(norm.dotTinFormatted, contentW, 8.2, 6.0, true);
  if (!tinFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'dotTin', message: 'DOT TIN overflows label width.' });
  else addText(lay, W / 2, 60, norm.dotTinFormatted, tinFit.fs, true, 'black', 'center');

  // Part I Title Bar (y: 66..81)
  lay.rects.push({ x: pad, y: 66, w: innerW, h: 15, fill: 'black' });
  addText(lay, W / 2, 76.8, UTQG_STATUTORY_TEXT.part1Title, 9.0, true, 'white', 'center');

  // Part I 3-Column Grade Grid (y: 81..132)
  const colW = innerW / 3;
  lay.lines.push({ x1: pad, y1: 132, x2: W - pad, y2: 132, sw: 0.9, color: 'black' });
  lay.lines.push({ x1: pad + colW, y1: 81, x2: pad + colW, y2: 132, sw: 0.7, color: 'black' });
  lay.lines.push({ x1: pad + colW * 2, y1: 81, x2: pad + colW * 2, y2: 132, sw: 0.7, color: 'black' });

  const c1 = pad + colW * 0.5;
  const c2 = pad + colW * 1.5;
  const c3 = pad + colW * 2.5;
  addText(lay, c1, 94, 'TREADWEAR', 7.2, true, 'black', 'center');
  addText(lay, c1, 120, norm.treadwear, 19.0, true, accentColor, 'center');

  addText(lay, c2, 94, 'TRACTION', 7.2, true, 'black', 'center');
  placeCircledGradeRow(lay, c2, 117, TRACTION_GRADES, norm.traction, 8.4, 9.5, accentColor);

  addText(lay, c3, 94, 'TEMPERATURE', 7.2, true, 'black', 'center');
  placeCircledGradeRow(lay, c3, 117, TEMPERATURE_GRADES, norm.temperature, 9.0, 14.0, accentColor);

  // Optional Barcode Band
  let nextY = 136;
  if (norm.barcode && norm.barcode.type !== 'none') {
    const bcRes = placeBarcode(lay, norm.barcode, pad + 8, 136, innerW - 16, 42, 0.58);
    if (!bcRes.ok) errors.push(bcRes.error);
    lay.lines.push({ x1: pad, y1: 182, x2: W - pad, y2: 182, sw: 0.8, color: 'black' });
    nextY = 186;
  }

  // Part II Explanation Banner & Verbatim Text
  lay.rects.push({ x: pad, y: nextY, w: innerW, h: 13, fill: 'black' });
  addText(lay, W / 2, nextY + 9.4, UTQG_STATUTORY_TEXT.part2Title, 7.6, true, 'white', 'center');
  const hasBc = norm.barcode && norm.barcode.type !== 'none';
  const p2Res = placePart2Block(lay, contentX, nextY + 15, contentW, H - pad - 4, hasBc ? 5.65 : 6.1, hasBc ? 6.75 : 7.35, {
    headingFs: hasBc ? 6.0 : 6.5,
    paraGap: hasBc ? 2.5 : 3.4,
    accentColor
  });
  if (!p2Res.ok) errors.push(p2Res.error);
  return errors;
}

function layoutCompact4x3(norm, lay, accentColor) {
  const errors = [];
  const W = lay.trimW; // 288
  const H = lay.trimH; // 216
  const pad = 4.5;
  const innerW = W - pad * 2; // 279
  const innerH = H - pad * 2; // 207
  lay.rects.push({ x: pad, y: pad, w: innerW, h: innerH, stroke: 'black', sw: 1.0 });

  const splitX = 104;
  lay.lines.push({ x1: splitX, y1: pad, x2: splitX, y2: H - pad, sw: 0.8, color: 'black' });

  // Left Column: Part I + Tire Meta + Compact Barcode (x: 4.5..104, inner w=91.5)
  const lx = pad + 4;
  const lw = splitX - pad - 8; // 91.5
  const lcx = pad + (splitX - pad) / 2;
  lay.rects.push({ x: pad, y: pad, w: splitX - pad, h: 12.5, fill: 'black' });
  addText(lay, lcx, pad + 8.9, UTQG_STATUTORY_TEXT.part1Title, 6.4, true, 'white', 'center');

  const brandFit = fitFontSizeSingleLine(norm.brand, lw, 7.8, 5.2, true);
  if (!brandFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'brandName', message: 'Brand Name overflows 4"x3" Compact left column (min 5.2 pt).' });
  else addText(lay, lcx, 26.5, norm.brand, brandFit.fs, true, 'black', 'center');

  const modelFit = fitFontSizeSingleLine(norm.modelLine, lw, 6.2, 5.2, false);
  if (!modelFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'modelLine', message: 'Model Line overflows 4"x3" Compact left column (min 5.2 pt).' });
  else addText(lay, lcx, 35.0, norm.modelLine, modelFit.fs, false, 'black', 'center');

  const sizeLine = norm.serviceDesc ? `${norm.tireSize} ${norm.serviceDesc}` : norm.tireSize;
  const szFit = fitFontSizeSingleLine(sizeLine, lw, 8.0, 5.2, true);
  if (!szFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'tireSize', message: 'Tire Size overflows 4"x3" Compact left column.' });
  else addText(lay, lcx, 45.0, sizeLine, szFit.fs, true, 'black', 'center');

  const tinFit = fitFontSizeSingleLine(norm.dotTinFormatted, lw, 6.2, 5.2, true);
  if (!tinFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'dotTin', message: 'DOT TIN overflows 4"x3" Compact left column.' });
  else addText(lay, lcx, 54.0, norm.dotTinFormatted, tinFit.fs, true, 'black', 'center');

  lay.lines.push({ x1: pad, y1: 58, x2: splitX, y2: 58, sw: 0.65, color: 'black' });

  // Grades in Left Column
  addText(lay, lx, 71, 'TREADWEAR', 6.0, true, 'black', 'left');
  addText(lay, splitX - 4, 73, norm.treadwear, 13.0, true, accentColor, 'right');
  lay.lines.push({ x1: pad, y1: 79, x2: splitX, y2: 79, sw: 0.5, color: 'black' });

  addText(lay, lcx, 89, 'TRACTION', 6.0, true, 'black', 'center');
  placeCircledGradeRow(lay, lcx, 104, TRACTION_GRADES, norm.traction, 7.2, 8.8, accentColor);
  lay.lines.push({ x1: pad, y1: 112, x2: splitX, y2: 112, sw: 0.5, color: 'black' });

  addText(lay, lcx, 122, 'TEMPERATURE', 6.0, true, 'black', 'center');
  placeCircledGradeRow(lay, lcx, 137, TEMPERATURE_GRADES, norm.temperature, 7.6, 13.5, accentColor);

  if (norm.barcode && norm.barcode.type !== 'none') {
    lay.lines.push({ x1: pad, y1: 146, x2: splitX, y2: 146, sw: 0.5, color: 'black' });
    const bcRes = placeBarcode(lay, norm.barcode, lx, 149, lw, 56, 0.48);
    if (!bcRes.ok) errors.push(bcRes.error);
  } else if (norm.skuCode) {
    lay.lines.push({ x1: pad, y1: 148, x2: splitX, y2: 148, sw: 0.5, color: 'black' });
    const skuText = `SKU: ${norm.skuCode}`;
    const skuFit = fitFontSizeSingleLine(skuText, lw, 6.6, 5.2, true);
    if (!skuFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'skuCode', message: 'SKU overflows 4"x3" Compact left column.' });
    else addText(lay, lcx, 165, skuText, skuFit.fs, true, 'black', 'center');
  }

  // Right Column: Verbatim Part II (>= 5.2pt strictly enforced)
  const rx = splitX + 4;
  const rw = (W - pad) - splitX - 8; // 171.5
  lay.rects.push({ x: splitX, y: pad, w: (W - pad) - splitX, h: 12.5, fill: 'black' });
  addText(lay, splitX + ((W - pad) - splitX) / 2, pad + 8.9, UTQG_STATUTORY_TEXT.part2Title, 6.2, true, 'white', 'center');

  const p2Res = placePart2Block(lay, rx, pad + 13.5, rw, H - pad - 2.5, 5.25, 6.0, {
    headingFs: 5.35,
    paraGap: 2.0,
    accentColor,
    inlineHeading: true
  });
  if (!p2Res.ok) errors.push(p2Res.error);
  return errors;
}

function layoutSplitPart1(norm, lay, accentColor) {
  const errors = [];
  const W = lay.trimW; // 288
  const H = lay.trimH; // 180
  const pad = 7;
  const innerW = W - pad * 2; // 274
  lay.rects.push({ x: pad, y: pad, w: innerW, h: H - pad * 2, stroke: 'black', sw: 1.1 });

  lay.rects.push({ x: pad, y: pad, w: innerW, h: 14, fill: 'black' });
  addText(lay, W / 2, pad + 10.2, UTQG_STATUTORY_TEXT.part1Title, 8.6, true, 'white', 'center');

  const cx = pad + 6;
  const cw = innerW - 12; // 262
  const leftW = 140;
  const rightW = 114;

  const brandFit = fitFontSizeSingleLine(norm.brand, leftW, 10.2, 6.2, true);
  if (!brandFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'brandName', message: 'Brand Name overflows Split Part I left metadata slot.' });
  else addText(lay, cx, 32, norm.brand, brandFit.fs, true, 'black', 'left');

  const modelFit = fitFontSizeSingleLine(norm.modelLine, leftW, 7.6, 5.6, false);
  if (!modelFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'modelLine', message: 'Model Line overflows Split Part I left metadata slot.' });
  else addText(lay, cx, 42, norm.modelLine, modelFit.fs, false, 'black', 'left');

  const sizeLine = norm.serviceDesc ? `${norm.tireSize} ${norm.serviceDesc}` : norm.tireSize;
  const szFit = fitFontSizeSingleLine(sizeLine, rightW, 10.0, 6.2, true);
  if (!szFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'tireSize', message: 'Tire Size overflows Split Part I right metadata slot.' });
  else addText(lay, cx + cw, 32, sizeLine, szFit.fs, true, 'black', 'right');

  if (norm.skuCode) {
    const skuText = `SKU: ${norm.skuCode}`;
    const skuFit = fitFontSizeSingleLine(skuText, rightW, 7.2, 5.4, false);
    if (!skuFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'skuCode', message: 'SKU overflows Split Part I right metadata slot.' });
    else addText(lay, cx + cw, 42, skuText, skuFit.fs, false, 'black', 'right');
  }

  const tinFit = fitFontSizeSingleLine(norm.dotTinFormatted, cw, 7.8, 5.8, true);
  if (!tinFit.ok) errors.push({ code: 'TEXT_OVERFLOW', field: 'dotTin', message: 'DOT TIN overflows Split Part I width.' });
  else addText(lay, W / 2, 53.5, norm.dotTinFormatted, tinFit.fs, true, 'black', 'center');

  // Grades Row
  const hasBc = norm.barcode && norm.barcode.type !== 'none';
  const gTop = 58;
  const gBot = hasBc ? 105 : 146;
  const colW = innerW / 3;
  lay.lines.push({ x1: pad, y1: gTop, x2: W - pad, y2: gTop, sw: 0.8, color: 'black' });
  lay.lines.push({ x1: pad, y1: gBot, x2: W - pad, y2: gBot, sw: 0.8, color: 'black' });
  lay.lines.push({ x1: pad + colW, y1: gTop, x2: pad + colW, y2: gBot, sw: 0.65, color: 'black' });
  lay.lines.push({ x1: pad + colW * 2, y1: gTop, x2: pad + colW * 2, y2: gBot, sw: 0.65, color: 'black' });

  const lblY = gTop + (hasBc ? 12 : 18);
  const valY = gTop + (hasBc ? 35 : 58);
  addText(lay, pad + colW * 0.5, lblY, 'TREADWEAR', 7.0, true, 'black', 'center');
  addText(lay, pad + colW * 0.5, valY + (hasBc ? 2 : 4), norm.treadwear, hasBc ? 17.5 : 22.0, true, accentColor, 'center');

  addText(lay, pad + colW * 1.5, lblY, 'TRACTION', 7.0, true, 'black', 'center');
  placeCircledGradeRow(lay, pad + colW * 1.5, valY, TRACTION_GRADES, norm.traction, hasBc ? 8.2 : 9.4, hasBc ? 9.2 : 10.5, accentColor);

  addText(lay, pad + colW * 2.5, lblY, 'TEMPERATURE', 7.0, true, 'black', 'center');
  placeCircledGradeRow(lay, pad + colW * 2.5, valY, TEMPERATURE_GRADES, norm.temperature, hasBc ? 8.8 : 10.0, hasBc ? 13.5 : 15.0, accentColor);

  if (hasBc) {
    const bcRes = placeBarcode(lay, norm.barcode, pad + 10, 108, innerW - 20, 44, 0.58);
    if (!bcRes.ok) errors.push(bcRes.error);
  }

  // Mandatory Part I cross-reference to Part II
  lay.lines.push({ x1: pad, y1: 156, x2: W - pad, y2: 156, sw: 0.7, color: accentColor });
  addText(lay, W / 2, 167.5, UTQG_STATUTORY_TEXT.part1SeeRef, 7.6, true, accentColor, 'center');
  return errors;
}

function layoutSplitPart2(norm, lay, accentColor) {
  const errors = [];
  const W = lay.trimW; // 288
  const H = lay.trimH; // 180
  const pad = 6;
  const innerW = W - pad * 2; // 276
  lay.rects.push({ x: pad, y: pad, w: innerW, h: H - pad * 2, stroke: 'black', sw: 1.0 });

  lay.rects.push({ x: pad, y: pad, w: innerW, h: 13.5, fill: 'black' });
  addText(lay, W / 2, pad + 9.6, UTQG_STATUTORY_TEXT.part2Title, 7.8, true, 'white', 'center');

  const p2Res = placePart2Block(lay, pad + 5, pad + 14.5, innerW - 10, H - pad - 3, 5.25, 6.02, {
    headingFs: 5.5,
    paraGap: 1.6,
    accentColor
  });
  if (!p2Res.ok) errors.push(p2Res.error);
  return errors;
}

function layoutSidewallFig1Mold(norm, lay, accentColor) {
  const errors = [];
  const W = lay.trimW; // 432 (6.00")
  const H = lay.trimH; // 180 (2.50")
  const pad = 8;
  const innerW = W - pad * 2; // 416
  lay.rects.push({ x: pad, y: pad, w: innerW, h: H - pad * 2, stroke: 'black', sw: 1.0 });

  // Engineering drawing title bar
  lay.rects.push({ x: pad, y: pad, w: innerW, h: 14, fill: 'black' });
  addText(lay, W / 2, pad + 10, '49 CFR §575.104 FIG. 1 — UPPER SIDEWALL MOLD ENGRAVING (1:1 SCALE)', 7.4, true, 'white', 'center');

  const shoulderY = 35;
  const maxSectionY = 144;
  lay.lines.push({ x1: pad + 10, y1: shoulderY, x2: W - pad - 10, y2: shoulderY, sw: 0.65, color: accentColor, dash: '4 2' });
  lay.lines.push({ x1: pad + 10, y1: maxSectionY, x2: W - pad - 10, y2: maxSectionY, sw: 0.65, color: accentColor, dash: '4 2' });

  addText(lay, pad + 12, shoulderY - 3, 'TIRE SHOULDER BOUNDARY (UPPER LIMIT)', 5.8, true, accentColor, 'left');
  addText(lay, pad + 12, maxSectionY + 8.5, `MAX SECTION WIDTH DATUM (${norm.sidewallSectionMm} MM SECTION · MOLD BETWEEN MAX SECTION & SHOULDER)`, 5.8, true, accentColor, 'left');

  // 1:1 Character height geometry
  const fs = fontSizeForCapMm(norm.sidewallCharMm);
  const capPt = fs * HELVETICA_CAP_RATIO;
  const actualCapMm = capHeightMm(fs);
  lay.sidewallCapHeightMm = actualCapMm;

  const zoneTop = shoulderY + 4;
  const zoneBot = maxSectionY - 4;
  const maxLineW = innerW - 8; // 408 pt (12pt margin from trim on each side)
  const engraveLines = [];

  if (norm.sidewallLayout === 'single_line') {
    const lineText = `TREADWEAR ${norm.treadwear} TRACTION ${norm.traction} TEMPERATURE ${norm.temperature}`;
    const lineW = measureTextPt(lineText, fs, true, 1.0);
    if (lineW > maxLineW) {
      errors.push({
        code: 'TEXT_OVERFLOW',
        field: 'sidewallLayout',
        message: `Single-line Fig. 1 mold text at ${norm.sidewallCharMm.toFixed(1)} mm (${lineW.toFixed(0)} pt) exceeds 6.00" mold frame (${maxLineW.toFixed(0)} pt). Switch to Stacked 3-Line layout or 4.0 mm height.`
      });
    } else {
      const baselineY = (zoneTop + zoneBot) / 2 + capPt / 2;
      addText(lay, W / 2, baselineY, lineText, fs, true, 'black', 'center');
      engraveLines.push({ text: lineText, cxPt: W / 2, baselinePt: baselineY });
    }
  } else {
    const rows = [
      `TREADWEAR ${norm.treadwear}`,
      `TRACTION ${norm.traction}`,
      `TEMPERATURE ${norm.temperature}`
    ];
    for (const r of rows) {
      if (measureTextPt(r, fs, true, 1.0) > maxLineW) {
        errors.push({ code: 'TEXT_OVERFLOW', field: 'sidewallCharMm', message: `Stacked mold line "${r}" exceeds 6.00" width at ${norm.sidewallCharMm} mm.` });
      }
    }
    const gap = Math.max(8.0, capPt * 0.45);
    const blockH = capPt * 3 + gap * 2;
    if (blockH > (zoneBot - zoneTop)) {
      errors.push({ code: 'TEXT_OVERFLOW', field: 'sidewallCharMm', message: `Stacked 3-line mold text at ${norm.sidewallCharMm} mm exceeds vertical sidewall molding zone (${(zoneBot - zoneTop).toFixed(0)} pt).` });
    } else {
      const startTop = (zoneTop + zoneBot - blockH) / 2;
      rows.forEach((txt, idx) => {
        const baselineY = startTop + capPt + idx * (capPt + gap);
        addText(lay, W / 2, baselineY, txt, fs, true, 'black', 'center');
        engraveLines.push({ text: txt, cxPt: W / 2, baselinePt: baselineY });
      });
    }
  }

  // Bottom 1:1 millimeter scale ruler (0..100 mm = 283.46 pt)
  const scaleX0 = pad + 12;
  const scaleY = 165;
  const mmToPt = PT_PER_IN / 25.4;
  lay.lines.push({ x1: scaleX0, y1: scaleY, x2: scaleX0 + 100 * mmToPt, y2: scaleY, sw: 0.7, color: 'black' });
  for (let mm = 0; mm <= 100; mm += 25) {
    const tx = scaleX0 + mm * mmToPt;
    lay.lines.push({ x1: tx, y1: scaleY - 3, x2: tx, y2: scaleY + 2, sw: 0.65, color: 'black' });
    addText(lay, tx, scaleY - 4.5, `${mm}mm`, 5.4, false, 'black', mm === 0 ? 'left' : 'center');
  }
  const specTag = `CHAR H: ${norm.sidewallCharMm.toFixed(1)} MM (${(norm.sidewallCharMm / 25.4).toFixed(3)}") >= 3.97 MM MIN`;
  addText(lay, W - pad - 12, shoulderY - 3, specTag, 5.8, true, 'black', 'right');

  lay.moldSpec = {
    charMm: norm.sidewallCharMm,
    sectionMm: norm.sidewallSectionMm,
    layout: norm.sidewallLayout,
    shoulderY,
    maxSectionY,
    engraveLines
  };
  return errors;
}

export function buildUtqgLayout(norm, modeSpec) {
  const lay = makeEmptyLayout(norm, modeSpec);
  const accentColor = norm.colorMode === 'cmyk_red_accent' ? 'safetyRed' : 'black';
  let errors = [];
  if (norm.labelMode === 'tread_combined_4x6') errors = layoutCombined4x6(norm, lay, accentColor);
  else if (norm.labelMode === 'tread_compact_4x3') errors = layoutCompact4x3(norm, lay, accentColor);
  else if (norm.labelMode === 'tread_split_part1') errors = layoutSplitPart1(norm, lay, accentColor);
  else if (norm.labelMode === 'tread_split_part2') errors = layoutSplitPart2(norm, lay, accentColor);
  else if (norm.labelMode === 'sidewall_fig1_mold') errors = layoutSidewallFig1Mold(norm, lay, accentColor);
  else errors = [{ code: 'INVALID_LABEL_MODE', field: 'labelMode', message: `Unsupported mode "${norm.labelMode}".` }];

  if (errors.length > 0) return { ok: false, errors, layout: null };
  return { ok: true, errors: [], layout: lay };
}
