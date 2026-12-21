/* D-01 setting-timezone — Settings > Time zone: a 4-zone allow-list (one per place the
   business operates, plus UTC) plus a +/-720-minute nudge, validated rather than clamped.
   Ported verbatim for the choices/validation/label logic. Scope note: the source names
   five consumers (Task ID, header clock, report dates, daily-slot reminders, deadline
   comparison) — this app only has the header clock as a real consumer (no date-segmented
   IDs, and "today" comparisons elsewhere use raw UTC, not zonedNow), so only header-clock
   is rewired; the setting still stores/validates/audits the full shape for when those
   other consumers exist. Persisted at STORE.get().tzConfig = {TZ, TZ_OFFSET_MIN}; admin
   only, same as every other settings write in this app. */
(function () {
  'use strict';
  if (typeof STORE === 'undefined' || typeof AUTH === 'undefined') return;

  const tx = (en, vi, ko) => {
    const l = (document.documentElement.lang || (typeof lang !== 'undefined' ? lang : 'en') || 'en').toLowerCase();
    return l.startsWith('vi') ? vi : l.startsWith('ko') ? ko : en;
  };
  const esc = typeof window.esc === 'function' ? window.esc
    : (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isAdmin = () => AUTH.role === 'admin';

  const TZ_CHOICES = ['Asia/Ho_Chi_Minh', 'Asia/Seoul', 'Australia/Sydney', 'UTC'];
  const TZ_SHORT = { 'Asia/Ho_Chi_Minh': 'ICT', 'Asia/Seoul': 'KST', 'Australia/Sydney': 'AEST', UTC: 'UTC' };
  const DEFAULT_TZ = 'Australia/Sydney';
  const OFFSET_LIMIT = 720;

  const resolveTimeZone = (tz) => (TZ_CHOICES.indexOf(tz) !== -1 ? tz : DEFAULT_TZ);
  function clampOffset(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, Math.round(n))) : 0;
  }
  function zoneLabel(tz, offsetMinutes) {
    const base = TZ_SHORT[resolveTimeZone(tz)] || resolveTimeZone(tz);
    const off = clampOffset(offsetMinutes);
    return off ? base + (off > 0 ? '+' : '−') + Math.abs(off) + 'm' : base;
  }
  function utcOffsetMinutes(tz, at) {
    at = at || new Date();
    try {
      const dtf = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
      });
      const parts = {};
      dtf.formatToParts(at).forEach((x) => { parts[x.type] = x.value; });
      const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, (+parts.hour) % 24, +parts.minute, +parts.second);
      return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
    } catch { return 0; }
  }
  const formatUtcOffset = (minutes) => {
    const s = minutes < 0 ? '-' : '+';
    const a = Math.abs(minutes);
    return 'UTC' + s + String(Math.floor(a / 60)).padStart(2, '0') + ':' + String(a % 60).padStart(2, '0');
  };

  function config() {
    const s = STORE.get();
    return s.tzConfig || {};
  }

  const api = {
    timeZone: () => resolveTimeZone(config().TZ),
    offsetMinutes: () => clampOffset(config().TZ_OFFSET_MIN),
    label: () => zoneLabel(api.timeZone(), api.offsetMinutes()),
    resolved: () => ({ timeZone: api.timeZone(), offsetMinutes: api.offsetMinutes() }),
    options: () => TZ_CHOICES.map((tz) => ({
      id: tz, short: TZ_SHORT[tz] || tz,
      utc: formatUtcOffset(utcOffsetMinutes(tz)),
      current: tz === api.timeZone(),
    })),
    validate(draft) {
      const errors = [];
      if (draft.timeZone !== undefined && TZ_CHOICES.indexOf(draft.timeZone) === -1) errors.push({ field: 'timeZone', code: 'unknown' });
      if (draft.offsetMinutes !== undefined) {
        const n = Number(draft.offsetMinutes);
        if (!Number.isFinite(n)) errors.push({ field: 'offsetMinutes', code: 'nan' });
        else if (Math.abs(n) > OFFSET_LIMIT) errors.push({ field: 'offsetMinutes', code: 'range' });
        else if (!Number.isInteger(n)) errors.push({ field: 'offsetMinutes', code: 'fraction' });
      }
      return { ok: errors.length === 0, errors };
    },
    apply(draft) {
      if (!isAdmin()) return { ok: false, reason: 'forbidden' };
      const v = api.validate(draft);
      if (!v.ok) return { ok: false, reason: 'invalid', errors: v.errors };
      const s = STORE.get();
      const before = Object.assign({}, s.tzConfig || {});
      const patch = {};
      if (draft.timeZone !== undefined) patch.TZ = draft.timeZone;
      if (draft.offsetMinutes !== undefined) patch.TZ_OFFSET_MIN = clampOffset(draft.offsetMinutes);
      s.tzConfig = Object.assign({}, s.tzConfig || {}, patch);
      STORE.set(s);
      STORE.log('settings', 'update', 'timezone:' + JSON.stringify(before) + '->' + JSON.stringify(patch));
      return { ok: true, resolved: api.resolved(), label: api.label() };
    },
    impact: () => ['headerClock'],
  };
  window.TimeZoneSetting = api;

  window.VS_TIMEZONE = {
    save() {
      const zoneSel = document.getElementById('tzZone');
      const offInput = document.getElementById('tzOffset');
      if (!zoneSel || !offInput) return;
      const r = api.apply({ timeZone: zoneSel.value, offsetMinutes: +offInput.value });
      if (!r.ok) { toast(tx('Invalid time zone setting.', 'Cài đặt múi giờ không hợp lệ.', '잘못된 시간대 설정입니다.')); return; }
      toast(t('toast.saved'));
      window.CompanySettings.adapter().render();
    },
  };

  function timezoneTab() {
    const VS = window.CompanySettings;
    const opts = api.options();
    return VS.card(tx('Time zone', 'Múi giờ', '시간대'), api.label(), `
<label class="field">${tx('Zone', 'Múi giờ', '시간대')}<select id="tzZone">${opts.map((o) => `<option value="${o.id}"${o.current ? ' selected' : ''}>${o.id} (${o.short}, ${o.utc})</option>`).join('')}</select></label>
<label class="field">${tx('Offset (minutes)', 'Lệch (phút)', '오프셋 (분)')}<input id="tzOffset" type="number" min="-720" max="720" step="1" value="${api.offsetMinutes()}"></label>
<p class="vs-note">${tx('Changes the header clock immediately. This app has no date-segmented IDs or zoned "today" comparisons, so nothing else shifts.', 'Thay đổi áp dụng ngay cho đồng hồ trên đầu trang. Ứng dụng này không có ID theo mốc ngày hay so sánh "hôm nay" theo múi giờ, nên không có gì khác bị ảnh hưởng.', '헤더 시계에 즉시 적용됩니다. 이 앱에는 날짜 세그먼트 ID나 시간대 기준 \'오늘\' 비교가 없어 다른 부분은 영향받지 않습니다.')}</p>
<footer class="vs-actions"><button type="button" class="vs-btn vs-btn-primary" onclick="VS_TIMEZONE.save()">${tx('Save', 'Lưu', '저장')}</button></footer>`);
  }

  function patchSettingsTabs() {
    const origTabs = window.buildSettingsTabs;
    if (typeof origTabs !== 'function' || typeof window.buildSettingsPage !== 'function') return;
    window.buildSettingsTabs = function () {
      const base = origTabs();
      const i = base.findIndex((x) => x.id === 'sync');
      const tab = { id: 'timezone', label: tx('Time zone', 'Múi giờ', '시간대'), render: timezoneTab };
      if (i === -1) base.push(tab); else base.splice(i + 1, 0, tab);
      return base;
    };
    window.buildSettingsPage = function () {
      if (!AUTH.canWrite('settings')) return `<div class="card empty">${t('rbac.denied')}</div>`;
      return heading('settings.title', 'settings.subtitle') + window.CompanySettings.render(window.buildSettingsTabs());
    };
  }
  patchSettingsTabs();
})();
