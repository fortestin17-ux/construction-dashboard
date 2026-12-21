/* D-01 data-client-errors — best-effort browser error reporting, ported for a
   localStorage-only dashboard (no remote backend yet, so "scope" is always the
   local workspace rather than an async-resolved one; writeFailed/noScope stay
   as real reasons for parity with the skill's API). Capped at 20/load, deduped
   by fingerprint for 60s, noise-filtered, scrubbed of tokens/emails, retained
   90 days / 200 rows max. Admin-only viewer button next to the ops-tools launchers. */
(function (root) {
  'use strict';
  if (typeof STORE === 'undefined' || typeof AUTH === 'undefined') return;

  const MAX_PER_LOAD = 20, DEDUPE_WINDOW_MS = 60000, RETENTION_MS = 90 * 24 * 60 * 60 * 1000, MAX_STORED = 200;
  const IGNORED = [
    /ResizeObserver loop/i,
    /^Script error\.?$/i,
    /Non-Error promise rejection captured/i,
    /AbortError|The operation was aborted/i,
    /Extension context invalidated|chrome-extension:|moz-extension:/i,
    /Load failed$/i,
  ];
  const SECRET_RE = /(token|secret|password|api[-_]?key|authorization)[=:"'\s]+(?:bearer\s+)?[^\s&"']{6,}/gi;
  const BEARER_RE = /\bbearer\s+[A-Za-z0-9._~+/-]{8,}=*/gi;
  const EMAIL_RE = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;

  const scrub = (text, { keepEmails = false } = {}) => {
    let out = String(text ?? '');
    out = out.replace(SECRET_RE, m => `${m.split(/[=:"'\s]/)[0]}=«redacted»`);
    out = out.replace(BEARER_RE, 'Bearer «redacted»');
    if (!keepEmails) out = out.replace(EMAIL_RE, '«email»');
    return out;
  };
  const fingerprint = (message, stack) => {
    const msg = String(message || '').replace(/\d+/g, '#').slice(0, 160);
    const frame = String(stack || '').split('\n')[1] || '';
    const file = (frame.match(/([\w.-]+\.(?:js|mjs|ts|tsx)):(\d+)/) || [])[0] || '';
    return `${msg}|${file}`;
  };
  const normalise = input => {
    if (input instanceof Error) return { message: input.message, stack: input.stack, name: input.name };
    if (typeof input === 'string') return { message: input, stack: '', name: 'Error' };
    if (input && typeof input === 'object') return { message: input.message || String(input.reason || 'Unknown error'), stack: input.stack || '', name: input.name || 'Error' };
    return { message: String(input), stack: '', name: 'Error' };
  };

  let sent = 0, suppressed = 0, reporting = false;
  const seen = new Map();
  const ignorable = message => IGNORED.some(re => re.test(String(message || '')));
  const scopeOf = () => (typeof STORE !== 'undefined') ? { workspaceId: 'vs_build', appKey: 'construction' } : null;

  function writeRow(row) {
    const s = STORE.get();
    const cutoff = Date.now() - RETENTION_MS;
    const rows = (Array.isArray(s.clientErrors) ? s.clientErrors : []).filter(r => new Date(r.at).getTime() >= cutoff);
    rows.unshift(row);
    if (rows.length > MAX_STORED) rows.length = MAX_STORED;
    s.clientErrors = rows;
    STORE.set(s);
  }

  function report(input, extra = {}) {
    if (reporting) return { ok: false, reason: 'reentrant' };
    const e = normalise(input);
    if (ignorable(e.message)) { suppressed++; return { ok: false, reason: 'ignored' }; }
    const scope = scopeOf();
    if (!scope) { suppressed++; return { ok: false, reason: 'noScope' }; }
    if (sent >= MAX_PER_LOAD) { suppressed++; return { ok: false, reason: 'capped' }; }

    const key = fingerprint(e.message, e.stack), at = Date.now(), prev = seen.get(key);
    if (prev && at - prev.at < DEDUPE_WINDOW_MS) { prev.count++; prev.at = at; suppressed++; return { ok: false, reason: 'duplicate', count: prev.count }; }
    seen.set(key, { at, count: (prev?.count || 0) + 1 });

    const row = {
      workspaceId: scope.workspaceId, appKey: scope.appKey, at: new Date(at).toISOString(),
      actor: (typeof AUTH !== 'undefined' && AUTH.user) || null, name: e.name,
      message: scrub(e.message).slice(0, 500), stack: scrub(e.stack).slice(0, 4000), fingerprint: key,
      url: scrub(location.href, { keepEmails: true }).slice(0, 300),
      route: typeof current !== 'undefined' ? current : '',
      version: typeof CONFIG !== 'undefined' ? CONFIG.APP_VERSION : '',
      language: document.documentElement.lang || '', userAgent: String(navigator.userAgent || '').slice(0, 300),
      ...extra,
    };

    reporting = true;
    try { writeRow(row); sent++; return { ok: true, row }; }
    catch (error) { suppressed++; return { ok: false, reason: 'writeFailed', error }; }
    finally { reporting = false; }
  }

  function install(target) {
    const t = target || window;
    if (!t?.addEventListener) return () => {};
    const onError = ev => { report(ev?.error || ev?.message || 'Unknown error', { source: 'window.onerror', line: ev?.lineno, column: ev?.colno }); };
    const onRejection = ev => { report(ev?.reason ?? 'Unhandled rejection', { source: 'unhandledrejection' }); };
    t.addEventListener('error', onError);
    t.addEventListener('unhandledrejection', onRejection);
    return () => { t.removeEventListener('error', onError); t.removeEventListener('unhandledrejection', onRejection); };
  }

  root.CompanyErrors = {
    report, install, scrub, fingerprint, normalise,
    get stats() { return { sent, suppressed, distinct: seen.size, capped: sent >= MAX_PER_LOAD }; },
    reset() { sent = 0; suppressed = 0; seen.clear(); },
  };
  install(window);

  /* ---- admin-only viewer: grouped by fingerprint, export + clear ---- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isAdmin = () => typeof AUTH !== 'undefined' && (AUTH.role === 'admin' || AUTH.role === 'manager');

  function grouped() {
    const rows = STORE.get().clientErrors || [];
    const byFp = new Map();
    rows.forEach(r => {
      const g = byFp.get(r.fingerprint) || { fingerprint: r.fingerprint, count: 0, last: r };
      g.count++;
      if (new Date(r.at) > new Date(g.last.at)) g.last = r;
      byFp.set(r.fingerprint, g);
    });
    return [...byFp.values()].sort((a, b) => new Date(b.last.at) - new Date(a.last.at));
  }

  function exportJson() {
    const rows = STORE.get().clientErrors || [];
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `client-errors-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
  }

  function openViewer() {
    if (typeof modal === 'undefined') return;
    const groups = grouped();
    modal.innerHTML = `<div class="modal-card" style="width:min(720px,100%)"><div class="modal-head"><h2>Client errors <small class="muted">(${groups.length})</small></h2><button class="btn ghost" onclick="closeModal()">×</button></div><p><button class="btn soft" id="ceExport">Export JSON</button> <button class="btn soft" id="ceClear">Clear</button></p><div style="display:grid;gap:8px;max-height:60vh;overflow:auto">${groups.length ? groups.map(g => `<div class="notif-row"><div style="flex:1"><b>${esc(g.last.name)}</b> × ${g.count}<div class="muted" style="font-size:12px">${esc(g.last.message)}</div><div class="muted" style="font-size:11px">${esc(g.last.route)} · ${esc(g.last.version)} · ${esc(g.last.language)} · ${esc(g.last.at)}</div></div></div>`).join('') : '<div class="empty">No client errors recorded.</div>'}</div></div>`;
    modal.classList.remove('hidden');
    document.getElementById('ceExport').onclick = exportJson;
    document.getElementById('ceClear').onclick = () => { const s = STORE.get(); s.clientErrors = []; STORE.set(s); openViewer(); };
  }
  root.CompanyErrors.openViewer = openViewer;

  function mountButton() {
    if (!isAdmin() || document.getElementById('clientErrorsBtn')) return;
    const target = document.querySelector('.top-actions') || document.querySelector('.topbar .actions:last-child') || document.querySelector('.topbar');
    if (!target) return;
    const btn = document.createElement('button');
    btn.id = 'clientErrorsBtn'; btn.className = 'ops-tool-btn'; btn.type = 'button'; btn.title = 'Client errors';
    btn.innerHTML = '⚠ <span>Errors</span>';
    btn.onclick = openViewer;
    const anchor = target.querySelector('#helpBtn,#helpCenterBtn,#notificationBtn,#themeBtn,#logoutBtn');
    if (anchor && anchor.parentElement === target) target.insertBefore(btn, anchor); else target.appendChild(btn);
  }

  if (typeof boot === 'function') {
    const origBoot = boot;
    boot = function () { origBoot(); mountButton(); };
  }
  mountButton();
})(window);
