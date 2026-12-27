// Main Workbench Controller for UTQGLabel Local v1.0.1 (Zero Inline Styles, CSP connect-src 'none')
import { fixEan13CheckDigit } from './barcode-encoder.mjs';
import { generateMultiUpSheetPdf, generateSingleLabelPdf } from './cmyk-pdf-writer.mjs';
import { validateDotTin } from './dot-tin-validator.mjs';
import { generateLabelR12Dxf } from './dxf-writer.mjs';
import {
  downloadDxfFile, downloadJsonFile, downloadPdfBytes, downloadSvgFile,
  mountSvgSafely, sanitizeFilename, wireAboutModal
} from './export-utils.mjs';
import { applyModeSwitchPreservingUserInput, clonePreset, createBlankState, parseImportedUtqgJson, PRESETS } from './presets.mjs';
import { renderLabelSvg } from './svg-renderer.mjs';
import { APP_VERSION, MODE_SPECS, PREPRESS_NOTICE } from './utqg-constants.mjs';
import { evaluateUtqg, roundDownTreadwearTo20 } from './utqg-rules.mjs';

const state = clonePreset('tread_combined_4x6');
const $ = (id) => document.getElementById(id);

const SCALAR_BINDINGS = [
  ['label-mode', 'labelMode', 'select'],
  ['tire-class', 'tireClass', 'select'],
  ['color-mode', 'colorMode', 'select'],
  ['brand-name', 'brandName', 'text'],
  ['model-line', 'modelLine', 'text'],
  ['tire-size', 'tireSize', 'text'],
  ['service-desc', 'serviceDesc', 'text'],
  ['sku-code', 'skuCode', 'text'],
  ['treadwear', 'treadwear', 'text'],
  ['traction', 'traction', 'select'],
  ['temperature', 'temperature', 'select'],
  ['tin-format', 'tinFormat', 'select'],
  ['dot-tin', 'dotTin', 'text'],
  ['barcode-type', 'barcodeType', 'select'],
  ['barcode-value', 'barcodeValue', 'text'],
  ['sidewall-char-mm', 'sidewallCharMm', 'select'],
  ['sidewall-layout', 'sidewallLayout', 'select'],
  ['sidewall-section-mm', 'sidewallSectionMm', 'text'],
  ['include-bleed', 'includeBleed', 'check'],
  ['include-cutline', 'includeCutline', 'check']
];

let lastEval = null;
let activePresetId = 'tread_combined_4x6';

function setStatus(msg) {
  const el = $('export-status');
  if (el) el.textContent = msg;
}

function buildPresetButtons() {
  const bar = $('preset-bar');
  if (!bar) return;
  if (bar.querySelectorAll('[data-preset]').length === 0) {
    bar.replaceChildren();
    for (const p of Object.values(PRESETS)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm';
      btn.dataset.preset = p.id;
      btn.textContent = p.label;
      bar.appendChild(btn);
    }
  }
  bar.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.preset;
      if (!PRESETS[id]) return;
      activePresetId = id;
      Object.assign(state, createBlankState(), clonePreset(id));
      hydrateFormFromState();
      renderAll();
      setStatus(`Loaded preset: ${PRESETS[id].label}`);
    });
  });
}

function syncSectionVisibility() {
  const mode = state.labelMode;
  const spec = MODE_SPECS[mode] || MODE_SPECS.tread_combined_4x6;

  document.querySelectorAll('[data-section]').forEach((el) => {
    const tokens = String(el.dataset.section || '').split(/[\s,]+/).filter(Boolean);
    let visible = false;
    for (const tk of tokens) {
      if (tk === mode) visible = true;
      else if (tk === 'tread' && spec.requiresTireMeta) visible = true;
      else if (tk === 'grades' && spec.requiresGrades) visible = true;
      else if (tk === 'barcode' && spec.supportsBarcode) visible = true;
      else if (tk === 'barcode_value' && spec.supportsBarcode && state.barcodeType !== 'none') visible = true;
      else if (tk === 'sidewall' && mode === 'sidewall_fig1_mold') visible = true;
    }
    el.classList.toggle('hidden', !visible);
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === activePresetId);
  });
}

function hydrateFormFromState() {
  for (const [id, key, kind] of SCALAR_BINDINGS) {
    const el = $(id);
    if (!el) continue;
    if (kind === 'check') el.checked = Boolean(state[key]);
    else el.value = state[key] ?? '';
  }
  syncSectionVisibility();
}

function renderSpecSummary(ev) {
  const box = $('spec-summary');
  if (!box) return;
  box.replaceChildren();
  const trimText = ev.trim ? `${ev.trim.wIn}" x ${ev.trim.hIn}" (${ev.trim.multiUpLabel})` : 'Blocked';
  const inkText = state.colorMode === 'cmyk_red_accent'
    ? 'DeviceCMYK 0 RGB · Black + Safety Red (0, 0.92, 0.88, 0) · 100% Tz'
    : 'DeviceCMYK 0 RGB · Mono Thermal Black (0, 0, 0, 1) · 100% Tz';
  const bleedSpec = ev.trim?.sheetBleedPt === 9
    ? '1:1 & 3-Up Letter: 1/8" (9 pt) bleed · Zero crop-mark overlap'
    : '1:1 PDF: 1/8" (9 pt) bleed · Multi-Up Letter: 1/16" (4.5 pt) safe bleed';
  const items = [
    ['Governing Rule', ev.cfr || 'Invalid Modality'],
    ['Trim & Imposition', trimText],
    ['Typography & Inks', inkText],
    ['Bleed & Prepress', bleedSpec]
  ];
  for (const [label, val] of items) {
    const div = document.createElement('div');
    div.className = 'spec-item';
    const strong = document.createElement('strong');
    strong.textContent = label;
    div.append(strong, document.createTextNode(val));
    box.appendChild(div);
  }
}

function renderMathSummary(ev) {
  const box = $('math-summary');
  if (!box) return;
  box.replaceChildren();
  if (!ev.math) { box.textContent = 'Enter UTQG parameters to inspect geometry and regulatory metrics.'; return; }
  const rows = [];
  if (ev.math.treadwear !== null) {
    rows.push(`Treadwear Index: ${ev.math.treadwear} (${ev.math.treadwearRatio100}x baseline 100 course wear)`);
  }
  if (ev.math.parsedRimIn !== null) {
    rows.push(`Parsed Rim Diameter: ${ev.math.parsedRimIn}"${ev.math.parsedWidthMm ? ` · Section ${ev.math.parsedWidthMm} mm` : ''}`);
  }
  if (ev.math.tinPlant && ev.math.tinWeek !== null && ev.math.tinFullYear !== null) {
    rows.push(`DOT TIN Plant "${ev.math.tinPlant}" · Mfg Week ${String(ev.math.tinWeek).padStart(2, '0')} / ${ev.math.tinFullYear}`);
  }
  if (ev.math.barcodeModules > 0) {
    rows.push(`Vector Barcode: ${state.barcodeType.toUpperCase()} (${ev.math.barcodeModules} total modules incl. quiet zones)`);
  }
  if (ev.math.sidewallCharMm !== null) {
    rows.push(`Fig. 1 Mold Char Height: ${ev.math.sidewallCharMm.toFixed(2)} mm (${ev.math.sidewallCharIn}") · Min 3.97 mm (5/32")`);
    rows.push(`Upper Sidewall Zone: Max Section ${ev.math.sidewallSectionMm} mm to Shoulder`);
  }
  if (ev.layout?.minBodyFontSizePt < 99) {
    rows.push(`Min Layout Font Size: ${ev.layout.minBodyFontSizePt.toFixed(2)} pt (100% Tz)`);
  }
  if (rows.length === 0) rows.push('Generic 49 CFR §575.104 Fig. 2 Part II statutory explanation label.');
  for (const line of rows) {
    const div = document.createElement('div');
    div.className = 'math-item';
    div.textContent = line;
    box.appendChild(div);
  }
}

function renderTinStatus() {
  const el = $('tin-status');
  if (!el) return;
  const spec = MODE_SPECS[state.labelMode];
  if (!spec || !spec.requiresTireMeta) { el.textContent = ''; el.className = 'tin-status'; return; }
  const v = validateDotTin(state.dotTin, state.tinFormat, { required: true });
  el.className = `tin-status ${v.ok ? 'ok' : 'err'}`;
  el.textContent = v.ok
    ? `DOT TIN VALID — ${v.formatted} (Plant "${v.plantCode}", Week ${String(v.week).padStart(2, '0')} / ${v.fullYear}).`
    : v.errors[0].message;
}

function renderValidationPanel(ev) {
  const panel = $('validation-panel');
  if (!panel) return;
  panel.replaceChildren();
  panel.className = `gate-box mb-10 ${ev.ok ? 'ok' : 'err'}`;
  const head = document.createElement('div');
  head.className = 'fw-700';
  head.textContent = ev.ok
    ? `COMPLIANT — ${ev.modeSpec.label} passed fail-closed 49 CFR §575.104 / §574.5 checks.`
    : `BLOCKED (${ev.errors.length} error${ev.errors.length > 1 ? 's' : ''}) — Resolve flagged field(s) to unlock export:`;
  panel.appendChild(head);
  if (ev.errors.length > 0) {
    const ul = document.createElement('ul');
    ul.className = 'gate-list';
    for (const e of ev.errors) {
      const li = document.createElement('li');
      li.textContent = `[${e.code}] ${e.message}`;
      ul.appendChild(li);
    }
    panel.appendChild(ul);
  }
  if (ev.advisories.length > 0) {
    const adv = document.createElement('div');
    adv.className = 'warn-box';
    adv.textContent = ev.advisories.map((a) => `[${a.code}] ${a.message}`).join(' | ');
    panel.appendChild(adv);
  }
  const badFields = new Set(ev.errors.map((e) => e.field));
  for (const [id, key] of SCALAR_BINDINGS) {
    const el = $(id);
    if (el) el.classList.toggle('invalid', badFields.has(key));
  }
}

function renderAll() {
  syncSectionVisibility();
  const ev = evaluateUtqg(state);
  lastEval = ev;
  renderTinStatus();
  renderSpecSummary(ev);
  renderMathSummary(ev);
  renderValidationPanel(ev);
  mountSvgSafely($('svg-preview'), renderLabelSvg(ev.layout));
  const disabled = !ev.ok;
  for (const id of ['btn-export-pdf-1up', 'btn-export-pdf-sheet', 'btn-export-svg', 'btn-export-dxf', 'btn-export-json']) {
    if ($(id)) $(id).disabled = disabled;
  }
}

function fileSlug() {
  const tag = state.tireSize || state.skuCode || state.treadwear || 'utqg';
  return sanitizeFilename(`utqglabel-${state.labelMode}-${tag}`);
}

function wireEvents() {
  for (const [id, key, kind] of SCALAR_BINDINGS) {
    const el = $(id);
    if (!el) continue;
    const onUpdate = () => {
      if (key === 'labelMode' && PRESETS[el.value]) {
        applyModeSwitchPreservingUserInput(state, el.value);
        activePresetId = '';
        hydrateFormFromState();
      } else {
        activePresetId = '';
        state[key] = kind === 'check' ? el.checked : el.value;
      }
      renderAll();
    };
    el.addEventListener('change', onUpdate);
    if (kind !== 'check') el.addEventListener('input', onUpdate);
  }

  $('btn-round-treadwear')?.addEventListener('click', () => {
    const res = roundDownTreadwearTo20(state.treadwear);
    if (!res.ok) { setStatus(`Treadwear assist blocked: ${res.error}`); return; }
    state.treadwear = res.value;
    if ($('treadwear')) $('treadwear').value = res.value;
    renderAll();
    setStatus(`Rounded Treadwear down to compliant 20-unit multiple: ${res.value}`);
  });

  $('btn-fix-ean13')?.addEventListener('click', () => {
    const res = fixEan13CheckDigit(state.barcodeValue);
    if (!res.ok) { setStatus(`EAN-13 assist blocked: ${res.error}`); return; }
    state.barcodeType = 'ean13';
    state.barcodeValue = res.ean13;
    if ($('barcode-type')) $('barcode-type').value = 'ean13';
    if ($('barcode-value')) $('barcode-value').value = res.ean13;
    renderAll();
    setStatus(`Computed GS1 EAN-13 Mod-10 check digit "${res.checkDigit}" -> ${res.ean13}`);
  });

  const safeRun = (fn) => { try { fn(); } catch (err) { setStatus(`Export blocked: ${err.message}`); } };
  $('btn-export-pdf-1up')?.addEventListener('click', () => safeRun(() => {
    downloadPdfBytes(generateSingleLabelPdf(lastEval.layout), `${fileSlug()}-1to1-cmyk.pdf`);
    const bleedText = state.includeBleed ? '1/8" (9 pt) bleed' : 'trim-only';
    setStatus(`Exported 1:1 DeviceCMYK PDF (${lastEval.trim.wIn}" x ${lastEval.trim.hIn}", ${bleedText}). ${PREPRESS_NOTICE}`);
  }));
  $('btn-export-pdf-sheet')?.addEventListener('click', () => safeRun(() => {
    const nUp = lastEval.trim.multiUpCols * lastEval.trim.multiUpRows;
    downloadPdfBytes(generateMultiUpSheetPdf(lastEval.layout), `${fileSlug()}-${nUp}up-letter-cmyk.pdf`);
    setStatus(`Exported ${lastEval.trim.multiUpLabel} DeviceCMYK Press Sheet PDF (zero crop-mark overlap).`);
  }));
  $('btn-export-svg')?.addEventListener('click', () => safeRun(() => {
    downloadSvgFile(renderLabelSvg(lastEval.layout), `${fileSlug()}-cutline.svg`);
    setStatus('Exported 3-layer Vector SVG (bleed-layer / artwork-layer / cutline-layer).');
  }));
  $('btn-export-dxf')?.addEventListener('click', () => safeRun(() => {
    downloadDxfFile(generateLabelR12Dxf(lastEval.layout), `${fileSlug()}-r12.dxf`);
    const extra = state.labelMode === 'sidewall_fig1_mold' ? ' + 1:1 MOLD_ENGRAVE CNC paths' : '';
    setStatus(`Exported AutoCAD R12 DXF (CUTLINE + optional BLEED${extra}).`);
  }));
  $('btn-export-json')?.addEventListener('click', () => safeRun(() => {
    downloadJsonFile({ format: 'utqglabel-local-v1', version: APP_VERSION, state }, `${fileSlug()}-state.json`);
    setStatus('Exported validated JSON state.');
  }));
  $('btn-import-json')?.addEventListener('click', () => $('json-file-input')?.click());
  $('json-file-input')?.addEventListener('change', async (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const next = parseImportedUtqgJson(await file.text());
      activePresetId = '';
      Object.assign(state, createBlankState(), next);
      hydrateFormFromState();
      renderAll();
      setStatus(lastEval?.ok ? `Imported JSON state (${state.labelMode}) — compliant.` : `Imported JSON state (${state.labelMode}) — see validation errors.`);
    } catch (err) {
      setStatus(`Import JSON rejected: ${err.message}`);
    }
  });
  wireAboutModal();
}

buildPresetButtons();
hydrateFormFromState();
wireEvents();
renderAll();
