/* D-01 setting-admin-notice — ported verbatim in spirit: one 280-char admin broadcast
   stored as a single setting (no table, no fan-out), shown red and first in the
   notification panel, expiry hides it rather than deleting it, and the audit entry keeps
   only the first 60 characters. Adapted to this app's storage (STORE/localStorage instead
   of a settings-sync call) and to its existing notification bell (allNotif/openNotif/
   updateNotif from app.js + notification-focus.js), rather than replacing them. */
(function () {
  'use strict';
  if (typeof STORE === 'undefined' || typeof AUTH === 'undefined') return;

  const MAX_LENGTH = 280;
  const EXPIRE_CHOICES = [0, 1, 3, 6, 12, 24, 48, 72, 168];
  const isAdmin = () => AUTH.role === 'admin';

  function storedNotice() {
    const n = STORE.get().adminNotice;
    return (n && typeof n === 'object' && n.text) ? n : null;
  }
  function activeNotice() {
    const n = storedNotice();
    if (!n) return null;
    if (n.expiresAt && Date.now() >= Date.parse(n.expiresAt)) return null;
    return n;
  }
  function isRead(n) {
    if (!n) return true;
    return (STORE.get().readNotif || []).includes('an:' + n.setAt);
  }
  function markRead(n) {
    if (!n || isRead(n)) return;
    const s = STORE.get();
    s.readNotif = (s.readNotif || []).concat('an:' + n.setAt);
    STORE.set(s);
  }

  function validate(text) {
    const body = String(text ?? '').trim();
    if (!body) return { ok: false, reason: 'empty' };
    if (body.length > MAX_LENGTH) return { ok: false, reason: 'long', length: body.length, max: MAX_LENGTH };
    return { ok: true, text: body };
  }

  function publish(text, { expireHours = 0 } = {}) {
    if (!isAdmin()) return { ok: false, reason: 'forbidden' };
    const v = validate(text);
    if (!v.ok) return v;
    const hours = EXPIRE_CHOICES.includes(Number(expireHours)) ? Number(expireHours) : 0;
    const at = Date.now();
    const notice = {
      text: v.text, setBy: AUTH.user || '', setAt: new Date(at).toISOString(),
      expiresAt: hours > 0 ? new Date(at + hours * 3600000).toISOString() : null,
    };
    const s = STORE.get();
    s.adminNotice = notice;
    s.readNotif = (s.readNotif || []).filter(id => !id.startsWith('an:'));
    STORE.set(s);
    STORE.log('settings', 'update', 'admin-notice:' + v.text.slice(0, 60));
    return { ok: true, notice };
  }

  function clear() {
    if (!isAdmin()) return { ok: false, reason: 'forbidden' };
    const s = STORE.get();
    s.adminNotice = null;
    STORE.set(s);
    STORE.log('settings', 'update', 'admin-notice:cleared');
    return { ok: true };
  }

  window.AdminNotice = {
    stored: storedNotice, active: activeNotice, isExpired: () => { const n = storedNotice(); return !!(n && n.expiresAt && Date.now() >= Date.parse(n.expiresAt)); },
    validate, publish, clear, choices: () => EXPIRE_CHOICES.slice(), maxLength: MAX_LENGTH,
    remaining: text => MAX_LENGTH - String(text ?? '').trim().length,
  };

  /* ---- wire into the existing bell: +1 unread badge, red banner first in the panel ---- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  if (typeof updateNotif === 'function') {
    const originalUpdateNotif = updateNotif;
    updateNotif = function () {
      originalUpdateNotif();
      const n = activeNotice();
      if (n && !isRead(n)) {
        notificationBadge.textContent = (parseInt(notificationBadge.textContent, 10) || 0) + 1;
        notificationBadge.classList.remove('hidden');
      }
    };
  }

  if (typeof openNotif === 'function') {
    const originalOpenNotif = openNotif;
    openNotif = function () {
      originalOpenNotif();
      const n = activeNotice();
      if (!n) return;
      const card = modal.querySelector('.modal-card');
      const list = card && card.querySelector('div[style*="display:grid"]');
      if (!list) return;
      const row = document.createElement('div');
      row.className = 'notif-row sev-red' + (isRead(n) ? '' : ' unread');
      row.innerHTML = `<div style="flex:1"><b>📣 ${esc(n.text)}</b><div class="muted" style="font-size:12px">${n.setBy ? esc(n.setBy) + ' · ' : ''}${esc(new Date(n.setAt).toLocaleString())}</div></div>${isAdmin() ? '<button class="btn soft" id="anClearBtn">Clear</button>' : ''}`;
      list.insertBefore(row, list.firstChild);
      markRead(n);
      const clearBtn = document.getElementById('anClearBtn');
      if (clearBtn) clearBtn.onclick = () => { clear(); closeModal(); openNotif(); updateNotif(); };
    };
    // notificationBtn.onclick was bound to the pre-wrap openNotif reference at app.js load
    // time (a property-assignment snapshot, not a live lookup of the `openNotif` identifier),
    // so clicking the bell would otherwise keep calling the unwrapped original forever.
    if (typeof notificationBtn !== 'undefined') notificationBtn.onclick = openNotif;
  }

  /* ---- admin-only publish/edit modal, launched next to the other top-action buttons ---- */
  function openEditor() {
    const existing = storedNotice();
    modal.innerHTML = `<div class="modal-card"><div class="modal-head"><h2>Admin notice</h2><button class="btn ghost" onclick="closeModal()">×</button></div>
      <form id="anForm">
        <label class="field">Message (280 chars)<textarea name="text" rows="3" maxlength="${MAX_LENGTH}">${esc(existing ? existing.text : '')}</textarea></label>
        <label class="field">Expires after<select name="expireHours">${EXPIRE_CHOICES.map(h => `<option value="${h}">${h === 0 ? 'Until cleared' : h + 'h'}</option>`).join('')}</select></label>
        ${existing ? `<p class="muted" style="font-size:12px">Last set by ${esc(existing.setBy || '—')} · ${esc(new Date(existing.setAt).toLocaleString())}${existing.expiresAt ? ' · expires ' + esc(new Date(existing.expiresAt).toLocaleString()) : ''}</p>` : ''}
        <div style="display:flex;gap:8px;margin-top:8px">${existing ? '<button type="button" class="btn danger" id="anClearForm">Clear notice</button>' : ''}<button class="btn primary wide">Publish</button></div>
      </form></div>`;
    modal.classList.remove('hidden');
    const form = document.getElementById('anForm');
    form.onsubmit = e => {
      e.preventDefault();
      const f = new FormData(form);
      const r = publish(f.get('text'), { expireHours: +f.get('expireHours') });
      if (!r.ok) { toast(r.reason === 'empty' ? 'Notice cannot be empty.' : `Notice must be ${MAX_LENGTH} characters or fewer.`); return; }
      closeModal(); toast(t('toast.saved')); updateNotif();
    };
    const clearBtn = document.getElementById('anClearForm');
    if (clearBtn) clearBtn.onclick = () => { clear(); closeModal(); toast(t('toast.saved')); updateNotif(); };
  }
  window.openAdminNotice = openEditor;

  function mountButton() {
    if (!isAdmin() || document.getElementById('adminNoticeBtn')) return;
    const target = document.querySelector('.top-actions') || document.querySelector('.topbar .actions:last-child') || document.querySelector('.topbar');
    if (!target) return;
    const btn = document.createElement('button');
    btn.id = 'adminNoticeBtn'; btn.className = 'ops-tool-btn'; btn.type = 'button'; btn.title = 'Admin notice';
    btn.innerHTML = '📣 <span>Notice</span>';
    btn.onclick = openEditor;
    const anchor = target.querySelector('#helpBtn,#helpCenterBtn,#notificationBtn,#themeBtn,#logoutBtn');
    if (anchor && anchor.parentElement === target) target.insertBefore(btn, anchor); else target.appendChild(btn);
  }

  if (typeof boot === 'function') {
    const originalBoot = boot;
    boot = function () { originalBoot(); mountButton(); };
  }
  mountButton();
})();
