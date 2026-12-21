/* Construction — Settings adapter for the shared Company Settings shell.
   Shared settings shell; only the registry, storage key and domain tabs differ. */
(function (root) {
  'use strict';
  const VS = root.CompanySettings;
  if (!VS) return;
  const esc = VS.esc;
  const NAV_KEY = 'vs_build:navConfig';
  const ADMIN_ONLY = ['settings'];

  function registry() {
    return BASE_MODULES
      .filter(m => !root.AUTH || !AUTH.canRead || AUTH.canRead(m[0]))
      .map(m => ({ id: m[0], label: t(m[1]), icon: m[2], adminOnly: ADMIN_ONLY.indexOf(m[0]) !== -1 }));
  }

  function readNav() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(NAV_KEY)); } catch (_) { return {}; }
    if (!raw) return {};
    // legacy shape here is a bare array of module ids
    if (Array.isArray(raw)) return { order: raw.filter(x => typeof x === 'string'), labels: {}, hidden: {} };
    return { order: raw.order || [], labels: raw.labels || {}, hidden: raw.hidden || {} };
  }

  function writeNav(next) {
    try { localStorage.setItem(NAV_KEY, JSON.stringify(next)); } catch (_) { /* private mode */ }
    if (typeof root.applyNavConfig === 'function') root.applyNavConfig(next);
  }

  VS.register({
    storagePrefix: 'vs_build',
    languageKey: 'vs_build:language',
    modules: registry,
    readNav: readNav,
    writeNav: writeNav,
    isAdmin: () => !root.AUTH || !AUTH.canWrite || AUTH.canWrite('settings'),
    toast: msg => root.toast(msg),
    render: () => root.render()
  });

  const brandTab = () => VS.card(t('settings.brand'), '', `
<div class="setting-row"><label>${t('settings.logo')}</label><img id="brandLogoPreview" style="width:54px;height:54px;border-radius:50%;object-fit:cover;background:var(--brand)" alt="" src="${esc(brandConfig.logo || CONFIG.DEFAULT_LOGO)}"><input type="file" accept="image/*" aria-label="${esc(t('settings.logo'))}" onchange="previewLogo&&previewLogo(event)"></div>
<label class="setting-row">${t('settings.company')}<input id="brandCompany" value="${esc(brandConfig.company || '')}"></label>
<label class="setting-row">${t('settings.system')}<input id="brandSystem" value="${esc(brandConfig.system || '')}"></label>
<footer class="vs-actions"><button class="vs-btn vs-btn-primary" onclick="saveBrand()">${t('common.save')}</button><button class="vs-btn vs-btn-ghost" onclick="resetBrand()">${t('common.reset')}</button></footer>`);

  const languageTab = () => VS.card(t('settings.language'), '', `
<label class="setting-row">${t('settings.language')}
<select class="compact-select" onchange="setLanguage(this.value)">${LANGS.map(x => `<option value="${esc(x.code)}" ${lang === x.code ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>`);

  const themeTab = () => VS.card(t('settings.theme'), '', `
<footer class="vs-actions"><button class="vs-btn vs-btn-soft" onclick="toggleTheme()">${t('settings.themeToggle')}</button></footer>`);

  const notificationsTab = () => {
    const s = STORE.get();
    return VS.card(t('settings.notifications'), t('settings.notificationsHint') || '', `
<label class="setting-row">${t('settings.notifications')}<input id="thresholdInput" type="number" min="1" max="100" value="${s.threshold || 70}"></label>
<footer class="vs-actions"><button class="vs-btn vs-btn-primary" onclick="saveThreshold()">${t('common.save')}</button></footer>`);
  };

  const permissionsTab = () => VS.card(t('settings.staff'), t('settings.rolesLocal'), `
<div class="kv-row"><span class="muted">${t('settings.currentRole')}</span> <b>${esc(AUTH.user || '')} · ${esc(AUTH.role)}</b></div>
<div class="vs-table-wrap"><table class="rbac-table vs-table"><thead><tr><th>${t('settings.staff')}</th>${BASE_MODULES.map(m => `<th title="${esc(t(m[1]))}">${m[2]}</th>`).join('')}</tr></thead>
<tbody>${Object.keys(RBAC).map(r => `<tr><td><b>${esc(r)}</b></td>${BASE_MODULES.map(m => `<td style="text-align:center">${RBAC[r][m[0]] || '·'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);

  const integrationsTab = () => {
    const supa = !!(root.CONFIG && CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
    const row = (name, on, detail) => `<tr><td class="vs-mod"><span class="vs-mod-name">${esc(name)}</span></td><td><span class="vs-badge${on ? '' : ' vs-badge-muted'}">${esc(on ? VS.t('connected') : VS.t('notConfigured'))}</span></td><td class="muted">${esc(detail)}</td></tr>`;
    return VS.card(VS.t('tabIntegrations'), VS.t('noSecrets'), `
<div class="vs-table-wrap"><table class="vs-table"><thead><tr><th>${VS.t('colModule')}</th><th>${VS.t('colStatus')}</th><th>${VS.t('colDetail')}</th></tr></thead>
<tbody>${row('Supabase', supa, supa ? String(CONFIG.SUPABASE_URL).replace(/^https?:\/\//, '').split('.')[0] + '.supabase.co' : '—')}</tbody></table></div>`);
  };

  const syncTab = () => {
    const s = STORE.get();
    const last = s.lastSync ? new Date(s.lastSync).toLocaleString() : '—';
    return VS.card(VS.t('tabSync'), '', `
<div class="kv-row"><span class="muted">${VS.t('lastSync')}</span> <b>${esc(last)}</b></div>
<footer class="vs-actions"><button class="vs-btn vs-btn-primary" onclick="document.getElementById('syncBtn')&&document.getElementById('syncBtn').click()">${VS.t('syncNow')}</button></footer>`);
  };

  const backupTab = () => VS.card(VS.t('tabBackup'), '', `
<p class="vs-note">${esc(VS.t('backupNote'))}</p>
<footer class="vs-actions"><button class="vs-btn vs-btn-primary" onclick="exportAudit()">${VS.t('exportData')}</button></footer>`);

  const historyTab = () => {
    const s = STORE.get();
    const rows = (s.audit || []).slice(0, 25);
    return VS.card(VS.t('tabHistory'), `${(s.audit || []).length} ${t('audit.title').toLowerCase()}`, rows.length ? `
<div class="vs-table-wrap"><table class="vs-table"><thead><tr><th>${VS.t('colWhen')}</th><th>${VS.t('colModule')}</th><th>${VS.t('colAction')}</th><th>${VS.t('colDetail')}</th></tr></thead>
<tbody>${rows.map(a => `<tr><td>${esc(new Date(a.at).toLocaleString())}</td><td>${esc(a.module || '')}</td><td>${esc(a.action || '')}</td><td class="muted">${esc(a.detail || '')}</td></tr>`).join('')}</tbody></table></div>
<footer class="vs-actions"><button class="vs-btn vs-btn-ghost" onclick="openAudit()">${t('settings.open')}</button><button class="vs-btn vs-btn-ghost" onclick="exportAudit()">${t('common.export')}</button></footer>`
      : `<p class="muted">${esc(VS.t('noHistory'))}</p>`);
  };

  function tabs() {
    return [
      { id: 'sidebar', label: VS.t('tabSidebar') },
      { id: 'brand', label: VS.t('tabBrand'), render: brandTab },
      { id: 'language', label: VS.t('tabLanguage'), render: languageTab },
      { id: 'theme', label: t('settings.theme'), render: themeTab },
      { id: 'notifications', label: t('settings.notifications'), render: notificationsTab },
      { id: 'permissions', label: VS.t('tabPermissions'), render: permissionsTab },
      { id: 'integrations', label: VS.t('tabIntegrations'), render: integrationsTab },
      { id: 'sync', label: VS.t('tabSync'), render: syncTab },
      { id: 'backup', label: VS.t('tabBackup'), render: backupTab },
      { id: 'history', label: VS.t('tabHistory'), render: historyTab }
    ];
  }

  root.buildSettingsPage = function () {
    if (!AUTH.canWrite('settings')) return `<div class="card empty">${t('rbac.denied')}</div>`;
    return heading('settings.title', 'settings.subtitle') + VS.render(tabs());
  };
  root.buildSettingsTabs = tabs;

  function repaintIfOnSettings() {
    const route = location.hash.replace(/^#\/?/, '').split('/')[0];
    if (route === 'settings' && typeof root.render === 'function') root.render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', repaintIfOnSettings);
  else repaintIfOnSettings();
})(window);
