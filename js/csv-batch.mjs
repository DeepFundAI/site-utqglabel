// Strict Zero-Dependency RFC-4180 Batch CSV Parser & 16-Column Modality-Gated Validator for UTQGLabel Local v1.0.1
import { sanitizeFilename } from './export-utils.mjs';
import { FIELD_LIMITS, TREAD_MODES } from './utqg-constants.mjs';
import { createBlankState } from './presets.mjs';
import { evaluateUtqg } from './utqg-rules.mjs';
import { findControlChars, findNonWinAnsiChars } from './winansi.mjs';

export const MAX_BATCH_ROWS = 100;

export const BATCH_CSV_HEADERS = [
  'row_id', 'label_mode', 'tire_class', 'brand_name', 'model_line', 'tire_size',
  'service_desc', 'sku_code', 'treadwear', 'traction', 'temperature',
  'tin_format', 'dot_tin', 'barcode_type', 'barcode_value', 'copies'
];

const ALLOWED_HEADERS = new Set(BATCH_CSV_HEADERS);
const BATCH_SUPPORTED_MODES = new Set(TREAD_MODES);
const PART2_FORBIDDEN_NONEMPTY_COLS = [
  'brand_name', 'model_line', 'tire_size', 'service_desc', 'sku_code',
  'treadwear', 'traction', 'temperature', 'tin_format', 'dot_tin', 'barcode_value'
];

export function parseRfc4180Strict(csvText) {
  const clean = String(csvText ?? '').replace(/^\uFEFF/, '');
  if (!clean.trim()) return { ok: false, error: 'CSV input is empty.', rows: [] };
  const rows = [];
  let row = [], field = '', inQuotes = false, i = 0;

  while (i < clean.length) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false;
        const next = clean[i + 1];
        if (next !== undefined && next !== ',' && next !== '\r' && next !== '\n') {
          return { ok: false, error: `Invalid character "${next}" immediately after closing quote on row ${rows.length + 1}.`, rows: [] };
        }
        i += 1; continue;
      }
      field += ch; i += 1; continue;
    }
    if (ch === '"') {
      if (field.length > 0) return { ok: false, error: `Unexpected quote inside unquoted field on row ${rows.length + 1}.`, rows: [] };
      inQuotes = true; i += 1; continue;
    }
    if (ch === ',') { row.push(field); field = ''; i += 1; continue; }
    if (ch === '\r' || ch === '\n') {
      row.push(field); field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      if (ch === '\r' && clean[i + 1] === '\n') i += 2;
      else i += 1;
      continue;
    }
    field += ch; i += 1;
  }
  if (inQuotes) return { ok: false, error: 'Unclosed double-quoted CSV field.', rows: [] };
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return { ok: true, error: '', rows };
}

export function evaluateBatchCsv(csvText) {
  const parsed = parseRfc4180Strict(csvText);
  if (!parsed.ok) return { ok: false, fatalError: parsed.error, results: [], totalCopies: 0 };
  if (parsed.rows.length < 2) return { ok: false, fatalError: 'CSV must contain a header row and at least 1 data row.', results: [], totalCopies: 0 };

  const headers = parsed.rows[0].map((h) => h.trim().toLowerCase());
  const seenHdr = new Set();
  const unknownHdrs = [];
  for (const h of headers) {
    if (!h) return { ok: false, fatalError: 'CSV contains an empty column header.', results: [], totalCopies: 0 };
    if (seenHdr.has(h)) return { ok: false, fatalError: `Duplicate CSV header "${h}" is prohibited.`, results: [], totalCopies: 0 };
    seenHdr.add(h);
    if (!ALLOWED_HEADERS.has(h)) unknownHdrs.push(h);
  }
  if (unknownHdrs.length > 0) {
    return { ok: false, fatalError: `Unknown CSV column header(s): ${unknownHdrs.join(', ')}. Expected exact 16-column template.`, results: [], totalCopies: 0 };
  }
  const missing = BATCH_CSV_HEADERS.filter((h) => !seenHdr.has(h));
  if (missing.length > 0) {
    return { ok: false, fatalError: `Missing required CSV header(s): ${missing.join(', ')}.`, results: [], totalCopies: 0 };
  }

  const dataRows = parsed.rows.slice(1);
  if (dataRows.length > MAX_BATCH_ROWS) {
    return { ok: false, fatalError: `Batch exceeds maximum limit (${dataRows.length} > ${MAX_BATCH_ROWS} rows). Split into chunks of <= 100 rows.`, results: [], totalCopies: 0 };
  }

  const results = [];
  const seenRowIds = new Map();
  const seenFileSlugs = new Map();
  let totalCopies = 0;

  for (let idx = 0; idx < dataRows.length; idx += 1) {
    const cells = dataRows[idx];
    const rowNum = idx + 2;
    if (cells.length !== headers.length) {
      results.push({
        rowNum, rowId: cells[0] || `Row-${rowNum}`, labelMode: '', copies: 0, ok: false,
        errors: [{ code: 'COLUMN_COUNT_MISMATCH', field: 'csv', message: `Row ${rowNum} has ${cells.length} columns; expected ${headers.length}.` }],
        advisories: [], evalResult: null, layout: null
      });
      continue;
    }

    const rawRec = {};
    const rec = {};
    for (let c = 0; c < headers.length; c += 1) {
      rawRec[headers[c]] = cells[c];
      rec[headers[c]] = cells[c].trim();
    }
    const extraErrors = [];

    for (const col of headers) {
      const ctrl = findControlChars(rawRec[col]);
      if (ctrl.length > 0) {
        extraErrors.push({ code: 'CONTROL_CHAR_NOT_ALLOWED', field: col, message: `Column "${col}" cannot contain control characters (${ctrl.join(', ')}).` });
      }
    }

    if (!rec.row_id) extraErrors.push({ code: 'MISSING_REQUIRED_FIELD', field: 'row_id', message: 'row_id is required.' });
    else {
      if (rec.row_id.length > FIELD_LIMITS.rowId) extraErrors.push({ code: 'FIELD_TOO_LONG', field: 'row_id', message: `row_id exceeds ${FIELD_LIMITS.rowId} chars.` });
      const badId = findNonWinAnsiChars(rec.row_id);
      if (badId.length > 0) extraErrors.push({ code: 'NON_WINANSI_CHAR', field: 'row_id', message: `row_id has non-WinAnsi chars (${badId.join(' ')}).` });
      const normId = rec.row_id.toLowerCase();
      const slugId = sanitizeFilename(rec.row_id);
      if (seenRowIds.has(normId)) {
        extraErrors.push({ code: 'DUPLICATE_ROW_ID', field: 'row_id', message: `Duplicate row_id "${rec.row_id}" (case-insensitive match with row ${seenRowIds.get(normId)}).` });
      } else if (seenFileSlugs.has(slugId)) {
        extraErrors.push({
          code: 'DUPLICATE_ROW_ID_FILENAME',
          field: 'row_id',
          message: `Row "${rec.row_id}" normalizes to filename slug "${slugId}", colliding with row ${seenFileSlugs.get(slugId)}. Use distinct filename-safe row_id values.`
        });
      } else {
        seenRowIds.set(normId, rowNum);
        seenFileSlugs.set(slugId, rowNum);
      }
    }

    let copies = 0;
    if (!/^\d+$/.test(rec.copies)) {
      extraErrors.push({ code: 'INVALID_COPIES', field: 'copies', message: `copies must be integer 1..${FIELD_LIMITS.maxCopies} (got "${rec.copies}").` });
    } else {
      copies = Number(rec.copies);
      if (copies < 1 || copies > FIELD_LIMITS.maxCopies) {
        extraErrors.push({ code: 'INVALID_COPIES', field: 'copies', message: `copies must be between 1 and ${FIELD_LIMITS.maxCopies} (got ${copies}).` });
      }
    }

    const mode = rec.label_mode;
    if (mode === 'sidewall_fig1_mold') {
      extraErrors.push({
        code: 'BATCH_MODE_REQUIRES_WORKBENCH',
        field: 'label_mode',
        message: 'Mode "sidewall_fig1_mold" requires character-height (mm), mold layout, and sidewall section-width settings. Use the Single Label Workbench (/) for Fig. 1 Sidewall Mold 1:1 DXF.'
      });
    } else if (!BATCH_SUPPORTED_MODES.has(mode)) {
      extraErrors.push({
        code: 'INVALID_LABEL_MODE',
        field: 'label_mode',
        message: `Unsupported batch label_mode "${mode}". Allowed: tread_combined_4x6, tread_compact_4x3, tread_split_part1, tread_split_part2.`
      });
    }

    if (mode === 'tread_split_part2') {
      for (const col of PART2_FORBIDDEN_NONEMPTY_COLS) {
        if (rec[col] !== '') {
          extraErrors.push({
            code: 'PART2_IRRELEVANT_FIELD_POPULATED',
            field: col,
            message: `Column "${col}" must be blank for generic Split Part II explanation labels (got "${rec[col]}").`
          });
        }
      }
      if (rec.barcode_type !== '' && rec.barcode_type !== 'none') {
        extraErrors.push({
          code: 'PART2_IRRELEVANT_FIELD_POPULATED',
          field: 'barcode_type',
          message: `Column "barcode_type" must be blank or "none" for Split Part II labels (got "${rec.barcode_type}").`
        });
      }
    }

    const st = createBlankState();
    st.labelMode = mode;
    st.tireClass = rec.tire_class;
    st.colorMode = 'cmyk_red_accent';
    st.brandName = rawRec.brand_name;
    st.modelLine = rawRec.model_line;
    st.tireSize = rawRec.tire_size;
    st.serviceDesc = rawRec.service_desc;
    st.skuCode = rawRec.sku_code;
    st.treadwear = rawRec.treadwear;
    st.traction = rec.traction;
    st.temperature = rec.temperature;
    st.tinFormat = mode === 'tread_split_part2' ? 'modern_13' : rec.tin_format;
    st.dotTin = rawRec.dot_tin;
    st.barcodeType = mode === 'tread_split_part2' ? 'none' : (rec.barcode_type || 'none');
    st.barcodeValue = rawRec.barcode_value;
    st.includeBleed = true;
    st.includeCutline = true;

    const skipEval = extraErrors.some((e) => e.code === 'BATCH_MODE_REQUIRES_WORKBENCH' || e.code === 'INVALID_LABEL_MODE');
    const ev = skipEval
      ? { ok: false, errors: [], advisories: [], modeSpec: null, layout: null }
      : evaluateUtqg(st, { strictUnusedBarcode: true });

    const allErrors = [...extraErrors, ...ev.errors];
    const ok = allErrors.length === 0 && ev.ok;
    if (ok) totalCopies += copies;

    results.push({
      rowNum, rowId: rec.row_id || `Row-${rowNum}`, labelMode: mode, copies, ok,
      errors: allErrors, advisories: ev.advisories || [], evalResult: ev, layout: ok ? ev.layout : null
    });
  }

  return { ok: results.every((r) => r.ok), fatalError: '', results, totalCopies };
}

export function getSampleBatchCsv() {
  return [
    BATCH_CSV_HEADERS.join(','),
    'TIRE-001,tread_combined_4x6,passenger_car,APEXROAD TIRE CO.,TOURING ALL-SEASON PRO,225/50R17,98V XL,APX-2255017-98V,500,AA,A,modern_13,DOT 1AB 9C2345 2426,ean13,5901234123457,2',
    'TIRE-002,tread_compact_4x3,passenger_car,CRESTLINE RUBBER,GRAND SPORT UHP,245/40ZR19,98Y XL,CR-2454019Y,320,AA,A,modern_13,DOT 1CD 8F4410 3126,code128,CR2454019Y,2',
    'TIRE-003,tread_split_part1,passenger_car,PACIFIC TREAD WORKS,ECO-DRIVE TOURING,205/55R16,91H,PTW-2055516,600,A,B,modern_13,DOT 1EF 4K7721 1826,code128,PTW-2055516,2',
    'TIRE-004,tread_split_part2,passenger_car,,,,,,,,,,,none,,2'
  ].join('\n');
}
