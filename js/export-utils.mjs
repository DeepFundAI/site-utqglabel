// Offline Blob Download, Safe DOMParser SVG Mount & About Modal Helpers for UTQGLabel Local v1.0.1
export function sanitizeFilename(name, maxLen = 48) {
  const clean = String(name || 'utqglabel').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return (clean || 'utqglabel').slice(0, maxLen).replace(/-+$/, '') || 'utqglabel';
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadPdfBytes(bytes, filename) { triggerBlobDownload(new Blob([bytes], { type: 'application/pdf' }), filename); }
export function downloadSvgFile(svgText, filename) { triggerBlobDownload(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }), filename); }
export function downloadDxfFile(dxfText, filename) { triggerBlobDownload(new Blob([dxfText], { type: 'application/dxf;charset=utf-8' }), filename); }
export function downloadJsonFile(obj, filename) { triggerBlobDownload(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' }), filename); }

export function mountSvgSafely(containerEl, svgText) {
  if (!containerEl) return;
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  if (doc.querySelector('parsererror') || !doc.documentElement) {
    containerEl.textContent = 'SVG preview parse error.';
    return;
  }
  containerEl.replaceChildren(document.importNode(doc.documentElement, true));
}

export function wireAboutModal() {
  const openBtn = document.getElementById('about-open');
  const modal = document.getElementById('about-modal');
  const closeBtn = document.getElementById('about-close');
  if (!modal) return;
  const open = (ev) => { if (ev) ev.preventDefault(); modal.classList.add('open'); };
  const close = (ev) => {
    if (ev) ev.preventDefault();
    modal.classList.remove('open');
    if (window.location.hash === '#about-modal') window.history.replaceState(null, '', '#top');
  };
  openBtn?.addEventListener('click', open);
  closeBtn?.addEventListener('click', close);
  modal.addEventListener('click', (ev) => { if (ev.target === modal) close(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && modal.classList.contains('open')) close(); });
}
