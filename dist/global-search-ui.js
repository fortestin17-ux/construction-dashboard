/* Wires the header #globalSearch box (markup shipped unused since v1.0-1) to the
   D-01 header-global-search skill: cross-module scoring, `/` hotkey, <mark> highlighting.
   Routes a pick through the existing navigateConstructionNotification() so the result
   lands exactly like a notification click does (expand ancestors, flash card). */
(() => {
  'use strict';
  let searchKit = null;
  let panel = null;

  function sources() {
    const s = STORE.get();
    return [
      { module: 'sites', rows: s.sites || [], map: r => ({ id: r.id, title: r.name, go: { route: 'sites', id: r.id },
        fields: { id: r.id, title: r.name, body: r.address, who: r.manager } }) },
      { module: 'workers', rows: s.workers || [], map: r => ({ id: r.id, title: r.name, go: { route: 'workers', id: r.id },
        fields: { id: r.id, title: r.name, code: r.role, body: `${r.phone || ''} ${r.email || ''}` } }) },
      { module: 'swms', rows: s.swms || [], map: r => ({ id: r.id, title: r.category, go: { route: 'swms', id: r.id },
        fields: { id: r.id, title: r.category, who: r.signedBy } }) },
      { module: 'equipment', rows: s.equipment || [], map: r => ({ id: r.id, title: `${r.type} · ${r.serial}`, go: { route: 'equipment', id: r.id },
        fields: { id: r.id, title: r.type, code: r.serial } }) },
      { module: 'compliance', rows: s.incidents || [], map: r => ({ id: r.id, title: r.category, go: { route: 'compliance', id: r.id },
        fields: { id: r.id, title: r.category, body: r.summary } }) },
      { module: 'subcontractors', rows: s.subcontractors || [], map: r => ({ id: r.id, title: r.company, go: { route: 'subcontractors', id: r.id },
        fields: { id: r.id, title: r.company, who: r.contact, body: r.trade } }) },
    ];
  }

  async function ensure() {
    if (searchKit) return searchKit;
    const mod = await import('./vendor/skills/header-global-search.js');
    searchKit = mod.createGlobalSearch({ sources });
    return searchKit;
  }

  function closePanel() { if (panel) { panel.remove(); panel = null; } }

  function openPanel(input, groups, query, mod) {
    closePanel();
    panel = document.createElement('div');
    panel.className = 'gs-panel';
    panel.innerHTML = groups.length
      ? groups.map(g => `<div class="gs-group"><div class="gs-group-head">${esc(t('nav.' + g.module) || g.module)}<span class="muted">${g.total}</span></div>${g.items.map(it =>
          `<button type="button" class="gs-item" data-route="${esc(it.go.route)}" data-id="${esc(it.go.id)}">${mod.highlight(it.title, query)}</button>`).join('')}</div>`).join('')
      : `<div class="gs-empty">${esc(t('common.none'))}</div>`;
    panel.addEventListener('mousedown', e => {
      const btn = e.target.closest('[data-route]');
      if (!btn) return;
      e.preventDefault();
      const route = btn.dataset.route, id = btn.dataset.id;
      closePanel(); input.value = ''; input.blur();
      if (typeof window.navigateConstructionNotification === 'function') window.navigateConstructionNotification(route, id);
      else { current = route; location.hash = route; render(); }
    });
    input.insertAdjacentElement('afterend', panel);
  }

  function injectStyles() {
    if (document.getElementById('gs-panel-css')) return;
    const style = document.createElement('style');
    style.id = 'gs-panel-css';
    style.textContent = '.gs-panel{position:absolute;top:calc(100% + 4px);left:0;min-width:280px;max-width:420px;max-height:60vh;overflow:auto;background:var(--card,#fff);border:1px solid var(--border,#e2e2e2);border-radius:10px;box-shadow:0 10px 28px rgba(0,0,0,.18);z-index:9999;padding:6px}.gs-group-head{display:flex;justify-content:space-between;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;opacity:.6;padding:6px 8px 2px}.gs-item{display:block;width:100%;text-align:left;background:none;border:0;padding:7px 8px;border-radius:7px;font-size:13px;cursor:pointer;color:inherit}.gs-item:hover,.gs-item:focus{background:var(--hover,rgba(0,0,0,.06))}.gs-item mark{background:#ffe08a;color:inherit;border-radius:3px}.gs-empty{padding:12px;font-size:13px;opacity:.6}';
    document.head.appendChild(style);
  }

  function init() {
    const input = document.getElementById('globalSearch');
    if (!input || input.dataset.gsWired) return;
    input.dataset.gsWired = '1';
    injectStyles();
    const wrap = input.parentElement;
    if (wrap) wrap.style.position = wrap.style.position || 'relative';
    input.addEventListener('input', async () => {
      const q = input.value.trim();
      if (!q) { closePanel(); return; }
      const kit = await ensure();
      openPanel(input, kit.search(q), q, kit);
    });
    input.addEventListener('blur', () => setTimeout(closePanel, 150));
    input.addEventListener('keydown', e => { if (e.key === 'Escape') { input.value = ''; closePanel(); input.blur(); } });
    ensure().then(kit => {
      kit.bindSearchHotkey({ input: () => input, isSignedIn: () => !!(typeof AUTH !== 'undefined' && AUTH.user) });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
