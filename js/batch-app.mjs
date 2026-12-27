// Offline RFC-4180 16-Column Batch CSV Controller for UTQGLabel Local v1.0.1 (CSP connect-src 'none')
import { generateBatchMultiUpPdf, generateSingleLabelPdf } from './cmyk-pdf-writer.mjs';
import { evaluateBatchCsv, getSampleBatchCsv } from './csv-batch.mjs';
import { generateLabelR12Dxf } from './dxf-writer.mjs';
import {
  downloadDxfFile, downloadPdfBytes, downloadSvgFile, sanitizeFilename, wireAboutModal
} from './export-utils.mjs';
import { renderLabelSvg } from './svg-renderer.mjs';

const $ = (id) => document.getElementById(id);
let lastBatch = null;

function setBatchExportError(msg) {
  const errBox = $('csv-errors');
  if (errBox) {
    errBox.classList.remove('hidden');
    errBox.textContent = msg;
  }
  const summary = $('csv-summary');
  if (summary) {
    summary.className = 'gate-box mt-10 err';
    summary.textContent = msg;
  }
}

function renderBatchTable(res) {
  const tb = $('csv-table-body');
  if (!tb) return;
  tb.replaceChildren();
  for (const r of res.results) {
    const tr = document.createElement('tr');
    const tdId = document.createElement('td');
    tdId.textContent = r.rowId;
    const tdMode = document.createElement('td');
    tdMode.textContent = r.evalResult?.modeSpec ? `${r.labelMode} (${r.evalResult.modeSpec.cfr})` : (r.labelMode || 'Invalid');
    const tdTrim = document.createElement('td');
    tdTrim.textContent = r.evalResult?.trim ? `${r.evalResult.trim.wIn}" x ${r.evalResult.trim.hIn}" (${r.evalResult.trim.multiUpLabel})` : '-';
    const tdCopies = document.createElement('td');
    tdCopies.textContent = r.copies > 0 ? String(r.copies) : 'ERR';
    const tdStatus = document.createElement('td');
    tdStatus.textContent = r.ok ? 'PASS' : 'BLOCKED';
    tdStatus.className = r.ok ? 'ok' : 'err';
    const tdDiag = document.createElement('td');
    tdDiag.textContent = r.ok
      ? (r.advisories.map((a) => `[${a.code}] ${a.message}`).join('; ') || 'Compliant')
      : r.errors.map((e) => `[${e.code}] ${e.message}`).join('; ');

    const tdAct = document.createElement('td');
    if (r.ok && r.layout) {
      for (const fmt of ['pdf', 'svg', 'dxf']) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sm';
        btn.dataset.rowExport = fmt;
        btn.dataset.rowId = r.rowId;
        btn.textContent = fmt.toUpperCase();
        btn.addEventListener('click', () => {
          try {
            const slug = sanitizeFilename(`utqglabel-${r.rowId}-${r.labelMode}`);
            if (fmt === 'pdf') downloadPdfBytes(generateSingleLabelPdf(r.layout), `${slug}-1to1-cmyk.pdf`);
            else if (fmt === 'svg') downloadSvgFile(renderLabelSvg(r.layout), `${slug}.svg`);
            else downloadDxfFile(generateLabelR12Dxf(r.layout), `${slug}-r12.dxf`);
          } catch (err) {
            setBatchExportError(`Row ${r.rowNum} (${r.rowId}) ${fmt.toUpperCase()} export failed: ${err.message}`);
          }
        });
        tdAct.appendChild(btn);
      }
    } else {
      tdAct.textContent = 'Blocked';
    }
    tr.append(tdId, tdMode, tdTrim, tdCopies, tdStatus, tdDiag, tdAct);
    tb.appendChild(tr);
  }
}

function evaluateAndRender() {
  const csv = $('csv-textarea')?.value || '';
  const res = evaluateBatchCsv(csv);
  lastBatch = res;

  const total = res.results.length;
  const pass = res.results.filter((r) => r.ok).length;
  const fail = total - pass;

  const summary = $('csv-summary');
  const errBox = $('csv-errors');
  if (summary) {
    summary.className = `gate-box mt-10 ${res.ok ? 'ok' : 'err'}`;
    if (res.fatalError) {
      summary.textContent = `FATAL CSV ERROR — Batch blocked: ${res.fatalError}`;
    } else if (res.ok) {
      summary.textContent = `BATCH COMPLIANT — ${pass}/${total} rows passed (${res.totalCopies} total labels). Ready for Multi-Up DeviceCMYK Sheet PDF.`;
    } else {
      summary.textContent = `BATCH BLOCKED — ${fail}/${total} row(s) failed compliance gates. Resolve every flagged row to unlock batch export.`;
    }
  }

  if (errBox) {
    if (res.fatalError) {
      errBox.classList.remove('hidden');
      errBox.textContent = res.fatalError;
    } else if (fail > 0) {
      errBox.classList.remove('hidden');
      const lines = res.results.filter((r) => !r.ok).map((r) => `Row ${r.rowNum} (${r.rowId}): ${r.errors.map((e) => `[${e.code}] ${e.message}`).join(' | ')}`);
      errBox.textContent = lines.join(' // ');
    } else {
      errBox.classList.add('hidden');
      errBox.textContent = '';
    }
  }

  renderBatchTable(res);
  if ($('btn-batch-pdf-sheet')) $('btn-batch-pdf-sheet').disabled = !res.ok;
}

function loadSample() {
  if ($('csv-textarea')) $('csv-textarea').value = getSampleBatchCsv();
  evaluateAndRender();
}

$('btn-load-sample-csv')?.addEventListener('click', loadSample);
$('btn-parse-csv')?.addEventListener('click', evaluateAndRender);
$('csv-textarea')?.addEventListener('input', evaluateAndRender);

$('csv-file-input')?.addEventListener('change', async (ev) => {
  const file = ev.target.files?.[0];
  ev.target.value = '';
  if (!file) return;
  try {
    if ($('csv-textarea')) $('csv-textarea').value = await file.text();
    evaluateAndRender();
  } catch (err) {
    setBatchExportError(`File read error: ${err.message}`);
  }
});

$('btn-batch-pdf-sheet')?.addEventListener('click', () => {
  if (!lastBatch || !lastBatch.ok) return;
  try {
    const expanded = [];
    for (const r of lastBatch.results) {
      for (let k = 0; k < r.copies; k += 1) expanded.push(r.layout);
    }
    const bytes = generateBatchMultiUpPdf(expanded, { includeBleed: true });
    downloadPdfBytes(bytes, `utqglabel-batch-${lastBatch.results.length}rows-${expanded.length}labels-cmyk.pdf`);
  } catch (err) {
    setBatchExportError(`Batch Multi-Up PDF export failed: ${err.message}`);
  }
});

wireAboutModal();
loadSample();
