/* D-01 setting-change-log — the audit-trail *viewer*: filters by action/module/actor/date,
   free-text search across the rendered summary, stable-tiebreak paging, selection with
   bulk/clear-all delete (admin only, export offered first), JSON/CSV export of the current
   filter. `STORE.log` is the writer here (data-audit-log's role); this file only reads it.
   This app's audit entries are {at,user,role,module,action,detail} with no before/after
   diff payload, so the ported diffFields()/summarise() degenerate to the `detail` string —
   the diff-rendering pitfall from the source doesn't apply here. Entries have no stable id
   until now: normalizeAuditIds() backfills one for legacy rows, and STORE.log is wrapped to
   assign one to every new row, so selection/paging can't repeat or skip across filter
   changes. Replaces the old openAudit()/exportAudit() plain-table modal. */
(function () {
  'use strict';
  if (typeof STORE === 'undefined' || typeof AUTH === 'undefined') return;

  const isAdmin = () => AUTH.role === 'admin';
  const lower = (v) => String(v == null ? '' : v).toLowerCase();
  const esc = typeof window.esc === 'function' ? window.esc
    : (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const label = (k, fb) => (typeof t === 'function' ? t(k) : null) || fb;
  const tx = (en, vi, ko) => {
    const l = (document.documentElement.lang || (typeof lang !== 'undefined' ? lang : 'en') || 'en').toLowerCase();
    return l.startsWith('vi') ? vi : l.startsWith('ko') ? ko : en;
  };
  const modText = (v) => (typeof auditText === 'function' ? auditText(v) : v);

  /* ---- id backfill: once for legacy rows, then every STORE.log call ---- */
  function normalizeAuditIds() {
    const s = STORE.get();
    const audit = s.audit || [];
    if (!audit.length) return;
    if (audit.every((a) => a.id != null) && s.auditSeq != null) return;
    let seq = 0;
    for (let i = audit.length - 1; i >= 0; i--) {
      if (audit[i].id == null) audit[i].id = ++seq; else seq = Math.max(seq, audit[i].id);
    }
    s.auditSeq = seq;
    STORE.set(s);
  }
  normalizeAuditIds();

  /* ---- fix a pre-existing clobber: every write path in app.js does
     `STORE.log(...); STORE.set(s)` where `s` was captured by `STORE.get()` *before*
     the log call — STORE.log does its own internal get+push+set round-trip against a
     separately-parsed copy, so the caller's later `STORE.set(s)` always overwrites that
     fresh audit entry with the stale pre-log array. In practice this means the audit
     trail has never actually persisted anything from toggleZoneLock/markInspected/
     delRec/etc (confirmed live: a markInspected click shows its toast and updates the
     row, but `STORE.get().audit` comes back empty afterwards). Fixed at the STORE.set
     layer, not by reordering 17 call sites in app.js: if the on-disk audit array is
     longer than the one about to be written, something (STORE.log) persisted since this
     caller's snapshot was taken — merge the missing entries back in before writing. */
  if (typeof STORE.set === 'function' && !STORE._auditSetWrapped) {
    const originalSet = STORE.set.bind(STORE);
    const auditKey = (e) => (e.id != null ? 'i' + e.id : e.at + '|' + e.action + '|' + e.module + '|' + e.detail);
    STORE.set = function (s) {
      try {
        const onDisk = JSON.parse(localStorage.getItem('vs_build') || '{}');
        const diskAudit = Array.isArray(onDisk.audit) ? onDisk.audit : [];
        const incoming = Array.isArray(s.audit) ? s.audit : [];
        if (diskAudit.length > incoming.length) {
          const seen = new Set(incoming.map(auditKey));
          const missing = diskAudit.filter((e) => !seen.has(auditKey(e)));
          if (missing.length) s.audit = missing.concat(incoming).slice(0, 500);
        }
      } catch { /* ignore, fall through to the unmerged write */ }
      return originalSet(s);
    };
    STORE._auditSetWrapped = true;
  }

  if (typeof STORE.log === 'function' && !STORE._changeLogWrapped) {
    const originalLog = STORE.log.bind(STORE);
    STORE.log = function (mod, act, det) {
      originalLog(mod, act, det);
      const s = STORE.get();
      if (s.audit && s.audit.length && s.audit[0].id == null) {
        s.auditSeq = (s.auditSeq || 0) + 1;
        s.audit[0].id = s.auditSeq;
        STORE.set(s);
      }
    };
    STORE._changeLogWrapped = true;
  }

  /* ---- ported from setting-change-log/scripts/index.js ---- */
  const NOTABLE = new Set(['delete', 'denied', 'import', 'restore']);

  function diffFields(before, after) {
    const a = before && typeof before === 'object' ? before : {};
    const b = after && typeof after === 'object' ? after : {};
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    const out = [];
    for (const field of keys) {
      const x = a[field]; const y = b[field];
      if (JSON.stringify(x == null ? null : x) === JSON.stringify(y == null ? null : y)) continue;
      out.push({ field, before: x, after: y });
    }
    return out;
  }

  function summarise(entry, opts) {
    const max = (opts && opts.max) || 70;
    if (entry.label) return String(entry.label).slice(0, max);
    const d = diffFields(entry.before, entry.after);
    if (d.length) return d.map((f) => `${f.field}: ${short(f.before)} -> ${short(f.after)}`).join(' / ').slice(0, max);
    if (entry.after != null && typeof entry.after !== 'object') return String(entry.after).slice(0, max);
    return '';
    function short(v) {
      if (v == null) return '-';
      const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
      return s.length > 24 ? s.slice(0, 24) + '...' : s;
    }
  }

  function createChangeLog(opts) {
    opts = opts || {};
    const entriesFn = opts.entries || (() => []);
    const removeFn = opts.remove || (async () => {});
    const clearFn = opts.clear || (async () => {});
    const canDelete = opts.canDelete || (() => false);
    const pageSize = opts.pageSize || 25;
    let selection = new Set();

    const sorted = () => entriesFn().slice().sort((x, y) =>
      String(y.at || '').localeCompare(String(x.at || '')) || String(y.id || '').localeCompare(String(x.id || '')));

    function filter(f) {
      f = f || {};
      const q = lower(f.query).trim();
      return sorted().filter((e) => {
        if (f.action && e.action !== f.action) return false;
        if (f.module && e.module !== f.module) return false;
        if (f.actor && lower(e.actorName || e.actor) !== lower(f.actor)) return false;
        if (f.from && String(e.at || '') < f.from) return false;
        if (f.to && String(e.at || '') > (f.to + 'T23:59:59.999Z')) return false;
        if (!q) return true;
        return [e.action, e.module, e.targetId, e.label, e.actorName, e.actor, summarise(e)]
          .some((v) => lower(v).includes(q));
      });
    }

    const api = {
      filter,
      page(f, pageOpts) {
        pageOpts = pageOpts || {};
        const page = pageOpts.page || 0;
        const size = pageOpts.size || pageSize;
        const rows = filter(f);
        const start = Math.max(0, page) * size;
        return {
          total: rows.length, page, size,
          pages: Math.max(1, Math.ceil(rows.length / size)),
          rows: rows.slice(start, start + size).map((e) => api.view(e)),
        };
      },
      view(entry) {
        return {
          id: entry.id, at: entry.at, action: entry.action, module: entry.module,
          targetId: entry.targetId, actor: entry.actorName || entry.actor || '',
          summary: summarise(entry), notable: NOTABLE.has(entry.action),
          selected: selection.has(entry.id),
        };
      },
      facets() {
        const f = { action: new Set(), module: new Set(), actor: new Set() };
        entriesFn().forEach((e) => {
          if (e.action) f.action.add(e.action);
          if (e.module) f.module.add(e.module);
          const a = e.actorName || e.actor;
          if (a) f.actor.add(a);
        });
        return { action: [...f.action].sort(), module: [...f.module].sort(), actor: [...f.actor].sort() };
      },
      toggle(id, on) {
        const next = typeof on === 'boolean' ? on : !selection.has(id);
        if (next) selection.add(id); else selection.delete(id);
        return selection.size;
      },
      selectPage(f, pageOpts, on) {
        api.page(f, pageOpts).rows.forEach((r) => api.toggle(r.id, on !== false));
        return selection.size;
      },
      clearSelection() { selection = new Set(); return 0; },
      get selected() { return [...selection]; },
      get selectedCount() { return selection.size; },
      exportJson(f) {
        return JSON.stringify({ at: new Date().toISOString(), entries: filter(f) }, null, 2);
      },
      exportCsv(f) {
        const head = ['at', 'actor', 'action', 'module', 'targetId', 'summary'];
        const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
        return [head.join(',')].concat(filter(f).map((e) => {
          const v = api.view(e);
          return [v.at, v.actor, v.action, v.module, v.targetId, v.summary].map(q).join(',');
        })).join('\n');
      },
      async removeSelected() {
        if (!canDelete()) return { ok: false, reason: 'forbidden' };
        const ids = [...selection];
        if (!ids.length) return { ok: false, reason: 'empty' };
        await removeFn(ids);
        selection = new Set();
        return { ok: true, removed: ids.length };
      },
      async clearAll(opts2) {
        if (!canDelete()) return { ok: false, reason: 'forbidden' };
        const confirmed = opts2 && opts2.confirmed;
        if (!confirmed) return { ok: false, reason: 'needConfirm', total: entriesFn().length };
        const n = entriesFn().length;
        await clearFn();
        selection = new Set();
        return { ok: true, removed: n };
      },
    };
    return api;
  }

  const log = createChangeLog({
    entries: () => (STORE.get().audit || []).map((a) => ({
      id: a.id, at: a.at, actor: a.user, actorName: a.user,
      action: a.action, module: a.module, targetId: a.detail, label: a.detail || '',
    })),
    canDelete: isAdmin,
    remove: async (ids) => {
      const idSet = new Set(ids);
      const s = STORE.get();
      s.audit = (s.audit || []).filter((a) => !idSet.has(a.id));
      STORE.set(s);
    },
    clear: async () => {
      const s = STORE.get();
      s.audit = [];
      STORE.set(s);
    },
  });
  window.ChangeLog = log;

  function downloadText(name, text, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    a.click();
  }

  /* ---- modal UI ---- */
  let filters = {};
  let page = 0;

  function paint() {
    const p = log.page(filters, { page });
    const facets = log.facets();
    const canDel = isAdmin();
    const opt = (list, cur, textFn) => list.map((v) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(textFn ? textFn(v) : v)}</option>`).join('');

    modal.innerHTML = `<div class="modal-card" style="width:min(920px,100%)">
      <div class="modal-head"><h2>${esc(label('audit.title', 'Change history'))}</h2><button class="btn ghost" onclick="closeModal()">&times;</button></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
        <input id="clQuery" type="text" placeholder="${esc(label('common.search', 'Search...'))}" value="${esc(filters.query || '')}" style="flex:1;min-width:160px">
        <select id="clAction" aria-label="${esc(label('audit.action', 'Action'))}"><option value="">${esc(label('audit.action', 'Action'))} (all)</option>${opt(facets.action, filters.action)}</select>
        <select id="clModule" aria-label="${esc(label('audit.module', 'Module'))}"><option value="">${esc(label('audit.module', 'Module'))} (all)</option>${opt(facets.module, filters.module, modText)}</select>
        <select id="clActor" aria-label="${esc(label('audit.user', 'User'))}"><option value="">${esc(label('audit.user', 'User'))} (all)</option>${opt(facets.actor, filters.actor)}</select>
        <input id="clFrom" type="date" aria-label="${esc(tx('From date', 'Từ ngày', '시작일'))}" value="${esc(filters.from ? filters.from.slice(0, 10) : '')}">
        <input id="clTo" type="date" aria-label="${esc(tx('To date', 'Đến ngày', '종료일'))}" value="${esc(filters.to || '')}">
      </div>
      <div class="table-wrap"><table><thead><tr>
        ${canDel ? `<th aria-label="${esc(tx('Select all', 'Chọn tất cả', '전체 선택'))}"><input type="checkbox" id="clSelAll" aria-label="${esc(tx('Select all', 'Chọn tất cả', '전체 선택'))}"></th>` : ''}
        <th>${esc(label('audit.when', 'When'))}</th><th>${esc(label('audit.user', 'User'))}</th>
        <th>${esc(label('audit.module', 'Module'))}</th><th>${esc(label('audit.action', 'Action'))}</th>
        <th>${esc(label('audit.detail', 'Detail'))}</th>
      </tr></thead><tbody>${p.rows.length ? p.rows.map((r) => `<tr${r.notable ? ' style="font-weight:600"' : ''}>
        ${canDel ? `<td><input type="checkbox" class="clRow" data-id="${esc(r.id)}" aria-label="${esc(tx('Select', 'Chọn', '선택'))}: ${esc(r.summary || r.action || '')}"${r.selected ? ' checked' : ''}></td>` : ''}
        <td>${esc(new Date(r.at).toLocaleString())}</td><td>${esc(r.actor)}</td>
        <td>${esc(modText(r.module || ''))}</td><td>${esc(modText(r.action || ''))}</td>
        <td class="muted">${esc(r.summary)}</td>
      </tr>`).join('') : `<tr><td colspan="6" class="empty">${esc(label('audit.none', 'No entries.'))}</td></tr>`}</tbody></table></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:13px" class="muted">
        <span>${p.total} ${esc(label('audit.title', 'entries').toLowerCase())}${log.selectedCount ? ' · ' + log.selectedCount + ' selected' : ''}</span>
        <span><button class="btn ghost" id="clPrev" ${p.page <= 0 ? 'disabled' : ''}>&lt;</button> ${p.page + 1}/${p.pages} <button class="btn ghost" id="clNext" ${p.page >= p.pages - 1 ? 'disabled' : ''}>&gt;</button></span>
      </div>
      <footer class="vs-actions" style="margin-top:10px">
        <button class="btn ghost" id="clExportJson">Export JSON</button>
        <button class="btn ghost" id="clExportCsv">${esc(label('common.export', 'Export CSV'))}</button>
        ${canDel ? `<button class="btn danger" id="clDeleteSel" ${log.selectedCount ? '' : 'disabled'}>Delete selected</button>` : ''}
        ${canDel ? `<button class="btn danger" id="clClearAll">Clear all</button>` : ''}
      </footer>
    </div>`;
    modal.classList.remove('hidden');
    wire();
  }

  function wire() {
    const byId = (id) => document.getElementById(id);
    const refilter = () => {
      filters = {
        query: byId('clQuery').value,
        action: byId('clAction').value,
        module: byId('clModule').value,
        actor: byId('clActor').value,
        from: byId('clFrom').value,
        to: byId('clTo').value,
      };
      page = 0;
      log.clearSelection();
      paint();
    };
    ['clQuery', 'clAction', 'clModule', 'clActor', 'clFrom', 'clTo'].forEach((id) => {
      const el = byId(id);
      el.addEventListener(id === 'clQuery' ? 'input' : 'change', refilter);
    });
    const prev = byId('clPrev'), next = byId('clNext');
    if (prev) prev.onclick = () => { page = Math.max(0, page - 1); paint(); };
    if (next) next.onclick = () => { page = page + 1; paint(); };
    document.querySelectorAll('.clRow').forEach((cb) => {
      cb.onchange = () => { log.toggle(cb.dataset.id, cb.checked); paint(); };
    });
    const selAll = byId('clSelAll');
    if (selAll) selAll.onclick = () => { log.selectPage(filters, { page }, selAll.checked); paint(); };
    byId('clExportJson').onclick = () => downloadText('change-log_' + new Date().toISOString().slice(0, 10) + '.json', log.exportJson(filters), 'application/json');
    byId('clExportCsv').onclick = () => { downloadText('change-log_' + new Date().toISOString().slice(0, 10) + '.csv', log.exportCsv(filters), 'text/csv'); toast(t('common.export')); };
    const delBtn = byId('clDeleteSel');
    if (delBtn) delBtn.onclick = async () => {
      if (!confirm(t('common.confirmDelete'))) return;
      await log.removeSelected();
      page = 0;
      paint();
      toast(t('toast.deleted'));
    };
    const clearBtn = byId('clClearAll');
    if (clearBtn) clearBtn.onclick = async () => {
      const probe = await log.clearAll();
      if (!confirm('Delete all ' + probe.total + ' entries? Export first if you need a copy.')) return;
      await log.clearAll({ confirmed: true });
      page = 0;
      paint();
      toast(t('toast.deleted'));
    };
  }

  function openChangeLog() {
    filters = {};
    page = 0;
    log.clearSelection();
    paint();
  }
  window.openAudit = openChangeLog;
  window.openChangeLog = openChangeLog;
})();
