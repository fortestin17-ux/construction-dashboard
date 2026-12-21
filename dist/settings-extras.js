/* Three settings tabs the shared Settings shell (settings-shell.js) already has i18n
   rows for or room for, but this dashboard's adapter (settings-construction.js) never
   wired up: Font (D-01 setting-font), Language overrides (D-01 setting-language-overrides)
   and an editable Worker roles list (D-01 setting-team-roles) feeding the worker-edit
   Role field, which was a free-text input. Ports behaviour only — settings-construction.js
   and settings-shell.js are untouched. */
(() => {
  'use strict';
  const tx = (en, vi, ko) => { const l = (document.documentElement.lang || lang || 'en').toLowerCase(); return l.startsWith('vi') ? vi : l.startsWith('ko') ? ko : en; };

  /* ---------------------------------------------------------------- font */
  const FONT_KEY = 'vs_build:font';
  const FONT_STACKS = {
    default: 'system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif',
    rounded: '"Nunito","Quicksand",system-ui,sans-serif',
    serif: 'Georgia,"Times New Roman",serif',
    compact: '"Inter","Segoe UI",system-ui,sans-serif',
  };
  const FONT_LABEL = k => ({ default: tx('Default', 'Mặc định', '기본'), rounded: tx('Rounded', 'Bo tròn', '둥근'), serif: tx('Serif', 'Serif', '세리프'), compact: tx('Compact', 'Gọn', '컴팩트') }[k] || k);
  function currentFont() { try { return localStorage.getItem(FONT_KEY) || 'default'; } catch (e) { return 'default'; } }
  function applyFont(key) {
    const stack = FONT_STACKS[key] || FONT_STACKS.default;
    let style = document.getElementById('vs-font-css');
    if (!style) { style = document.createElement('style'); style.id = 'vs-font-css'; document.head.appendChild(style); }
    style.textContent = `:root{--app-font:${stack}}body,input,button,select,textarea{font-family:var(--app-font)}`;
  }
  function fontTab() {
    const cur = currentFont();
    return CompanySettings.card(CompanySettings.t('tabFont'), '', `<div class="setting-row" style="flex-wrap:wrap;gap:8px">${Object.keys(FONT_STACKS).map(k =>
      `<button type="button" class="vs-btn ${k === cur ? 'vs-btn-primary' : 'vs-btn-soft'}" style="font-family:${FONT_STACKS[k]}" onclick="VS_EXTRAS.setFont('${k}')">${esc(FONT_LABEL(k))}</button>`).join('')}</div>`);
  }

  /* ---------------------------------------------------------------- language overrides */
  const OV_KEY = 'vs_build:i18nOverrides';
  function readOv() { try { return JSON.parse(localStorage.getItem(OV_KEY)) || {}; } catch (e) { return {}; } }
  function writeOv(v) { try { localStorage.setItem(OV_KEY, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  const origT = window.t;
  window.t = function (k, v = {}) {
    try {
      const bucket = readOv()[lang];
      if (bucket && typeof bucket[k] === 'string' && bucket[k]) {
        let s = bucket[k];
        Object.keys(v).forEach(x => { s = s.replaceAll('{' + x + '}', v[x]); });
        return s;
      }
    } catch (e) { /* ignore, fall through */ }
    return origT(k, v);
  };
  function languageOverridesTab() {
    const bucket = readOv()[lang] || {};
    const keys = Object.keys(DICT['en-AU']);
    const rows = Object.keys(bucket).map(k => `<tr><td><code>${esc(k)}</code></td><td><input onchange="VS_EXTRAS.updateOverride('${esc(k)}',this.value)" value="${esc(bucket[k])}"></td><td><button type="button" class="mini-btn" onclick="VS_EXTRAS.removeOverride('${esc(k)}')">✕</button></td></tr>`).join('');
    return CompanySettings.card(tx('Language overrides', 'Ghi đè ngôn ngữ', '언어 재정의'),
      tx('Editing overrides for the current language — switch language above first if needed.', 'Đang sửa ghi đè cho ngôn ngữ hiện tại — đổi ngôn ngữ ở trên trước nếu cần.', '현재 언어의 재정의를 편집 중입니다. 필요하면 위에서 언어를 먼저 바꾸세요.'), `
<div class="vs-table-wrap"><table class="vs-table"><thead><tr><th>${esc(tx('Key', 'Khoá', '키'))}</th><th>${esc(tx('Override text', 'Văn bản ghi đè', '재정의 텍스트'))}</th><th></th></tr></thead>
<tbody>${rows || `<tr><td colspan="3" class="muted">${esc(tx('No overrides yet.', 'Chưa có ghi đè.', '아직 재정의가 없습니다.'))}</td></tr>`}</tbody></table></div>
<div class="setting-row"><input id="vsOvKeyInput" list="vsOvKeyList" placeholder="data-i18n key"><datalist id="vsOvKeyList">${keys.map(k => `<option value="${esc(k)}">`).join('')}</datalist>
<input id="vsOvTextInput" placeholder="${esc(tx('override text', 'văn bản ghi đè', '재정의 텍스트'))}">
<button type="button" class="vs-btn vs-btn-primary" onclick="VS_EXTRAS.addOverride()">+ ${esc(tx('Add', 'Thêm', '추가'))}</button></div>`);
  }

  /* ---------------------------------------------------------------- worker roles */
  const ROLE_KEY = 'vs_build:workerRoles';
  function readRoles() {
    try { const r = JSON.parse(localStorage.getItem(ROLE_KEY)); if (Array.isArray(r) && r.length) return r; } catch (e) { /* ignore */ }
    const seeded = [...new Set((STORE.get().workers || []).map(w => w.role).filter(Boolean))];
    return seeded.length ? seeded : ['Supervisor', 'Carpenter', 'Scaffolder', 'EWP operator', 'Spotter / traffic'];
  }
  function writeRoles(list) { try { localStorage.setItem(ROLE_KEY, JSON.stringify(list)); } catch (e) { /* private mode */ } }
  function roleUsage(role) { return (STORE.get().workers || []).filter(w => w.role === role).length; }
  function workerRolesTab() {
    const roles = readRoles();
    const rows = roles.map(r => {
      const n = roleUsage(r);
      return `<div class="setting-row" style="justify-content:space-between;gap:8px"><input onchange="VS_EXTRAS.renameRole('${esc(r)}',this.value)" value="${esc(r)}">
<span class="muted" style="white-space:nowrap;font-size:12px">${n ? n + ' worker(s)' : ''}</span>
<button type="button" class="mini-btn" ${n ? `disabled title="${esc(tx('Role still in use', 'Vai trò đang được dùng', '사용 중인 직무'))}"` : ''} onclick="VS_EXTRAS.removeRole('${esc(r)}')">✕</button></div>`;
    }).join('');
    return CompanySettings.card(tx('Worker roles', 'Vai trò nhân viên', '직원 직무'),
      tx('Edit the role list offered when adding or editing a worker. Renaming here updates every worker using it; a role still in use cannot be deleted.', 'Sửa danh sách vai trò hiển thị khi thêm/sửa nhân viên. Đổi tên sẽ cập nhật mọi nhân viên đang dùng; vai trò đang dùng không thể xoá.', '작업자 추가/수정 시 표시되는 직무 목록을 편집합니다. 이름을 바꾸면 사용 중인 모든 작업자가 함께 바뀌며, 사용 중인 직무는 삭제할 수 없습니다.'), `
<div style="display:flex;flex-direction:column;gap:6px">${rows}</div>
<div class="setting-row"><input id="vsRoleInput" placeholder="${esc(tx('New role name', 'Tên vai trò mới', '새 직무 이름'))}"><button type="button" class="vs-btn vs-btn-soft" onclick="VS_EXTRAS.addRole()">+ ${esc(tx('Add role', 'Thêm vai trò', '직무 추가'))}</button></div>`);
  }
  function wireWorkerRoleSelect() {
    const orig = window.openWorkerEdit;
    if (typeof orig !== 'function') return;
    window.openWorkerEdit = function (id) {
      orig.apply(this, arguments);
      const form = document.getElementById('wForm');
      const input = form && form.querySelector('input[name="role"]');
      if (!input) return;
      const roles = readRoles();
      const cur = input.value || '';
      const legacy = cur && roles.indexOf(cur) === -1;
      const select = document.createElement('select');
      select.name = 'role';
      select.innerHTML = `<option value="" ${cur ? '' : 'selected'}>—</option>${roles.map(r => `<option value="${esc(r)}" ${cur === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}${legacy ? `<option value="${esc(cur)}" selected>${esc(cur)} · ${esc(tx('legacy', 'cũ', '이전'))}</option>` : ''}`;
      input.replaceWith(select);
    };
  }

  /* ---------------------------------------------------------------- public API + tab wiring */
  window.VS_EXTRAS = {
    setFont(key) { try { localStorage.setItem(FONT_KEY, key); } catch (e) { /* private mode */ } applyFont(key); CompanySettings.adapter().render(); },
    addOverride() {
      const keyEl = document.getElementById('vsOvKeyInput'), txtEl = document.getElementById('vsOvTextInput');
      const key = (keyEl && keyEl.value || '').trim(), val = (txtEl && txtEl.value || '').trim();
      if (!key || !val) return;
      const all = readOv(); all[lang] = all[lang] || {}; all[lang][key] = val; writeOv(all);
      toast(t('toast.saved')); CompanySettings.adapter().render();
    },
    updateOverride(key, value) {
      const all = readOv(); all[lang] = all[lang] || {};
      if (String(value || '').trim()) all[lang][key] = value; else delete all[lang][key];
      writeOv(all);
    },
    removeOverride(key) { const all = readOv(); if (all[lang]) delete all[lang][key]; writeOv(all); CompanySettings.adapter().render(); },
    addRole() {
      const el = document.getElementById('vsRoleInput'); const name = (el && el.value || '').trim();
      if (!name) return;
      const roles = readRoles();
      if (roles.includes(name)) { toast(t('rbac.denied')); return; }
      roles.push(name); writeRoles(roles);
      toast(t('toast.saved')); CompanySettings.adapter().render();
    },
    removeRole(role) {
      if (roleUsage(role)) return;
      writeRoles(readRoles().filter(r => r !== role));
      CompanySettings.adapter().render();
    },
    renameRole(oldName, newName) {
      const next = String(newName || '').trim();
      if (!next || next === oldName) { CompanySettings.adapter().render(); return; }
      const roles = readRoles();
      if (roles.includes(next)) { toast(t('rbac.denied')); CompanySettings.adapter().render(); return; }
      writeRoles(roles.map(r => (r === oldName ? next : r)));
      const st = STORE.get();
      let changed = 0;
      (st.workers || []).forEach(w => { if (w.role === oldName) { w.role = next; changed++; } });
      if (changed) { STORE.log('workers', 'role-rename', `${oldName} → ${next} (${changed})`); STORE.set(st); }
      toast(t('toast.saved'));
      render(); CompanySettings.adapter().render();
    },
  };

  function patchSettingsTabs() {
    const origTabs = window.buildSettingsTabs;
    if (typeof origTabs !== 'function' || typeof window.buildSettingsPage !== 'function') return;
    window.buildSettingsTabs = function () {
      const base = origTabs();
      const insertAfter = (id, tab) => { const i = base.findIndex(x => x.id === id); if (i === -1) base.push(tab); else base.splice(i + 1, 0, tab); };
      insertAfter('brand', { id: 'font', label: CompanySettings.t('tabFont'), render: fontTab });
      insertAfter('language', { id: 'langOverrides', label: tx('Overrides', 'Ghi đè', '재정의'), render: languageOverridesTab });
      insertAfter('permissions', { id: 'workerRoles', label: tx('Worker roles', 'Vai trò nhân viên', '직원 직무'), render: workerRolesTab });
      return base;
    };
    window.buildSettingsPage = function () {
      if (!AUTH.canWrite('settings')) return `<div class="card empty">${t('rbac.denied')}</div>`;
      return heading('settings.title', 'settings.subtitle') + CompanySettings.render(window.buildSettingsTabs());
    };
  }

  applyFont(currentFont());
  wireWorkerRoleSelect();
  patchSettingsTabs();
})();
