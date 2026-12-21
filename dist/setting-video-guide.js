/* D-01 setting-video-guide — Settings > Video user guide. Reduced scope, not verbatim:
   the skill's second source (a 200 MB Storage upload) needs a Supabase Storage bucket,
   and this app's supabaseClient.js is an explicit "NOT yet mounted" draft (no backend to
   upload to) — same gap as data-pending-queue/data-realtime-sync. Ported the URL source
   in full: the YouTube/Vimeo/Loom provider parser (-> a privacy-preserving nocookie/player
   embed), the https-only guard against a dead mixed-content frame, and admin-only
   set/remove with an audit entry. Stored at STORE.get().videoGuideUrl; surfaced as an
   embed at the top of the existing onboarding guide modal (openDashboardGuide, app.js)
   rather than replacing that modal, since the glossary it shows is a separate, already-
   built feature (see skillstodo.md PARTIAL notes) that this isn't meant to duplicate.
   Revisit the upload path once Construction gets a Supabase Storage bucket like NDIS. */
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

  const PROVIDERS = [
    { id: 'youtube', re: /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/i,
      embed: (id) => `https://www.youtube-nocookie.com/embed/${id}` },
    { id: 'vimeo', re: /^(?:https?:\/\/)?(?:www\.)?vimeo\.com\/(?:video\/)?(\d{6,})/i,
      embed: (id) => `https://player.vimeo.com/video/${id}` },
    { id: 'loom', re: /^(?:https?:\/\/)?(?:www\.)?loom\.com\/share\/([\w-]{8,})/i,
      embed: (id) => `https://www.loom.com/embed/${id}` },
  ];

  function parseVideoUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return { ok: false, reason: 'empty' };
    let parsed;
    try { parsed = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch { return { ok: false, reason: 'malformed' }; }
    if (parsed.protocol !== 'https:') return { ok: false, reason: 'insecure' };
    for (const p of PROVIDERS) {
      const m = p.re.exec(raw);
      if (m) return { ok: true, provider: p.id, videoId: m[1], url: parsed.href, embedUrl: p.embed(m[1]) };
    }
    return { ok: true, provider: 'link', url: parsed.href, embedUrl: null };
  }

  const api = {
    parseUrl: parseVideoUrl,
    source() {
      const url = String(STORE.get().videoGuideUrl || '').trim();
      if (!url) return { kind: 'none' };
      return Object.assign({ kind: 'url' }, parseVideoUrl(url));
    },
    has: () => api.source().kind !== 'none',
    view() {
      const s = api.source();
      if (s.kind !== 'url') return { kind: 'none', embeddable: false };
      return { kind: 'url', provider: s.provider, url: s.url, src: s.embedUrl, embeddable: !!s.embedUrl };
    },
    setUrl(url) {
      if (!isAdmin()) return { ok: false, reason: 'forbidden' };
      const trimmed = String(url || '').trim();
      if (trimmed) {
        const p = parseVideoUrl(trimmed);
        if (!p.ok) return { ok: false, reason: p.reason };
      }
      const s = STORE.get();
      const before = s.videoGuideUrl || '';
      s.videoGuideUrl = trimmed;
      STORE.set(s);
      STORE.log('settings', 'update', 'video-guide:' + (trimmed ? trimmed.slice(0, 60) : 'cleared'));
      return { ok: true, url: trimmed };
    },
    removeUrl() { return api.setUrl(''); },
  };
  window.VideoGuide = api;

  window.VS_VIDEO_GUIDE = {
    save() {
      const input = document.getElementById('vgUrlInput');
      if (!input) return;
      const r = api.setUrl(input.value);
      if (!r.ok) { toast(tx('That link is not a valid https video URL.', 'Liên kết video không hợp lệ (phải là https).', '유효한 https 동영상 URL이 아닙니다.')); return; }
      toast(t('toast.saved'));
      window.CompanySettings.adapter().render();
    },
    clear() {
      api.removeUrl();
      toast(t('toast.saved'));
      window.CompanySettings.adapter().render();
    },
  };

  function videoGuideTab() {
    const VS = window.CompanySettings;
    const v = api.view();
    const preview = v.embeddable
      ? `<div style="aspect-ratio:16/9;max-width:420px"><iframe src="${esc(v.src)}" style="width:100%;height:100%;border:0" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
      : (v.kind === 'url' ? `<a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${esc(tx('Open link', 'Mở liên kết', '링크 열기'))}</a>` : `<p class="muted">${esc(tx('No guide set.', 'Chưa có hướng dẫn.', '설정된 가이드가 없습니다.'))}</p>`);
    return VS.card(tx('Video guide', 'Video hướng dẫn', '동영상 가이드'), '', `
${preview}
<label class="field" style="margin-top:10px">${tx('YouTube / Vimeo / Loom URL', 'URL YouTube / Vimeo / Loom', 'YouTube / Vimeo / Loom URL')}<input id="vgUrlInput" type="text" placeholder="https://..." value="${esc(STORE.get().videoGuideUrl || '')}"></label>
<p class="vs-note">${esc(tx('File upload is not available yet — this app has no Supabase Storage bucket to upload to.', 'Chưa hỗ trợ tải lên tệp — ứng dụng này chưa có Supabase Storage.', '아직 파일 업로드는 지원되지 않습니다 — 이 앱에는 업로드할 Supabase Storage 버킷이 없습니다.'))}</p>
<footer class="vs-actions"><button type="button" class="vs-btn vs-btn-primary" onclick="VS_VIDEO_GUIDE.save()">${esc(tx('Save', 'Lưu', '저장'))}</button><button type="button" class="vs-btn vs-btn-ghost" onclick="VS_VIDEO_GUIDE.clear()">${esc(tx('Clear', 'Xoá', '지우기'))}</button></footer>`);
  }

  function patchSettingsTabs() {
    const origTabs = window.buildSettingsTabs;
    if (typeof origTabs !== 'function' || typeof window.buildSettingsPage !== 'function') return;
    window.buildSettingsTabs = function () {
      const base = origTabs();
      const i = base.findIndex((x) => x.id === 'backup');
      const tab = { id: 'videoGuide', label: tx('Video guide', 'Video hướng dẫn', '동영상 가이드'), render: videoGuideTab };
      if (i === -1) base.push(tab); else base.splice(i + 1, 0, tab);
      return base;
    };
    window.buildSettingsPage = function () {
      if (!AUTH.canWrite('settings')) return `<div class="card empty">${t('rbac.denied')}</div>`;
      return heading('settings.title', 'settings.subtitle') + window.CompanySettings.render(window.buildSettingsTabs());
    };
  }
  patchSettingsTabs();

  /* ---- surface the embed in the existing onboarding guide, if one is set ---- */
  if (typeof openDashboardGuide === 'function') {
    const originalGuide = openDashboardGuide;
    openDashboardGuide = function () {
      originalGuide();
      const v = api.view();
      if (v.kind !== 'url') return;
      const card = modal.querySelector('.modal-card');
      if (!card || card.querySelector('#vgEmbedWrap')) return;
      const wrap = document.createElement('div');
      wrap.id = 'vgEmbedWrap';
      wrap.style.margin = '10px 0';
      wrap.innerHTML = v.embeddable
        ? `<div style="aspect-ratio:16/9;max-width:520px"><iframe src="${esc(v.src)}" style="width:100%;height:100%;border:0" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
        : `<a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${esc(tx('Watch the video guide', 'Xem video hướng dẫn', '동영상 가이드 보기'))}</a>`;
      const head = card.querySelector('.modal-head');
      if (head && head.parentElement) head.insertAdjacentElement('afterend', wrap);
      else card.insertBefore(wrap, card.firstChild);
    };
    // app.js binds helpCenterBtn.onclick via its own setTimeout(fn,0) to the pre-wrap
    // reference; queue ours after it (same FIFO slot) so the wrapped version wins.
    if (typeof helpCenterBtn !== 'undefined') setTimeout(() => { helpCenterBtn.onclick = openDashboardGuide; }, 0);
  }
})();
