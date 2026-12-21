// Company Skills bootstrap — vendored skill modules + active UI wiring.
// Includes Google OAuth with explicit admin-approval gating: an OAuth session
// is NOT turned into a dashboard session unless the user's email appears in
// the local approved list. Un-approved users land in a "pending approval"
// state with a clear banner and toast; no session key is written.

import * as clockMod from './header-clock.js';
import * as toastMod from './shell-toast-modal.js';
import * as soundMod from './notify-sound-alerts.js';
import * as pickerMod from './platform-date-time-picker.js';
import * as guardMod from './platform-dirty-guard.js';
import * as printMod from './export-pdf-print.js';
import * as langMod from './header-language-switcher/index.js';
import * as googleAuthMod from './auth-google-oauth.js';

const SUPER_ADMIN_EMAIL = '';
const APPROVED_KEY = 'construction:approved_users';
const PENDING_KEY = 'construction:pending_users';
const PENDING_SESSION_KEY = 'construction:oauth_pending';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Toast stack ----------
const toastRoot = document.createElement('div');
toastRoot.id = 'app-toast-root';
toastRoot.setAttribute('aria-live', 'polite');
toastRoot.setAttribute('role', 'status');
Object.assign(toastRoot.style, {
  position: 'fixed', bottom: '20px', right: '20px', zIndex: '99999',
  display: 'flex', flexDirection: 'column', gap: '8px',
  pointerEvents: 'none', fontFamily: 'inherit',
  maxWidth: 'calc(100vw - 40px)',
});
document.body.appendChild(toastRoot);
const kindBg = { info: '#1e3a8a', ok: '#166534', warn: '#92400e', danger: '#991b1b' };

const toaster = toastMod.createToaster({
  render(list) {
    toastRoot.innerHTML = list.map((t) => {
      const bg = kindBg[t.kind] || kindBg.info;
      const cnt = t.count > 1 ? ` <small style="opacity:.7">×${t.count}</small>` : '';
      return `<div data-id="${t.id}" role="alert" style="pointer-events:auto;padding:9px 14px;border-radius:8px;background:${bg};color:#fff;font-size:13px;font-weight:600;line-height:1.4;max-width:360px;box-shadow:0 10px 28px rgba(0,0,0,.28);cursor:pointer">${esc(t.text)}${cnt}</div>`;
    }).join('');
  },
  max: 4,
});
toastRoot.addEventListener('click', (e) => {
  const el = e.target.closest('[data-id]');
  if (el) toaster.dismiss(+el.dataset.id);
});
window.notify = (msg, opts = {}) => {
  const kind = opts.kind || opts.level || 'info';
  return toaster.show(msg, kind, { duration: opts.duration, key: opts.key });
};

// ---------- Print PDF ----------
const printer = printMod.createPrinter({ canExport: () => true });
window.printReport = (opts = {}) => printer.print({
  title: opts.title || document.title,
  documentTitle: opts.documentTitle || opts.title || document.title,
});
const exportBtn = document.getElementById('exportBtn');
if (exportBtn && !document.getElementById('app-print-btn')) {
  const btn = document.createElement('button');
  btn.id = 'app-print-btn';
  btn.type = 'button';
  btn.className = exportBtn.className;
  btn.innerHTML = '⌗ Print PDF';
  btn.onclick = () => window.printReport();
  exportBtn.insertAdjacentElement('afterend', btn);
} else if (!exportBtn && !document.getElementById('app-print-float')) {
  const fb = document.createElement('button');
  fb.id = 'app-print-float';
  fb.type = 'button';
  fb.textContent = '⌗ Print PDF';
  Object.assign(fb.style, {
    position: 'fixed', bottom: '20px', left: '20px', zIndex: '9999',
    padding: '10px 16px', borderRadius: '999px',
    border: '1px solid rgba(0,0,0,.1)', background: '#fff', color: '#111',
    fontWeight: '700', fontSize: '13px',
    boxShadow: '0 8px 24px rgba(0,0,0,.18)', cursor: 'pointer',
  });
  fb.onclick = () => window.printReport();
  document.body.appendChild(fb);
}

// ---------- Language switcher ----------
const safeStorage = (() => { try { return localStorage; } catch { return null; } })();
const langSw = langMod.createLanguageSwitcher({
  storage: safeStorage,
  storageKey: 'construction:lang',
  apply: async (l) => {
    try {
      if (window.PF_I18N && typeof window.PF_I18N.setLang === 'function') await window.PF_I18N.setLang(l);
      else if (typeof window.setLanguage === 'function') window.setLanguage(l);
      else if (window.i18next && typeof window.i18next.changeLanguage === 'function') window.i18next.changeLanguage(l);
      document.documentElement.lang = l;
      document.documentElement.dir = langSw.dir(l);
    } catch (e) { console.warn('[app-skills] lang apply failed', e); }
  },
  onChange: () => { /* existing render loops will catch up */ },
});

// ---------- Date-time picker opt-in enhancement ----------
document.addEventListener('blur', (e) => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement)) return;
  if (el.dataset.appDatetime !== '1') return;
  const parsed = pickerMod.parseValue(el.value);
  if (parsed && parsed.date) el.value = pickerMod.formatValue(parsed);
}, true);

// ---------- Clock auto-wire ----------
const clockEl = document.getElementById('clock');
if (clockEl && typeof window.nowTime === 'function' && !clockEl.dataset.vClock) {
  clockEl.dataset.vClock = '1';
  const clk = clockMod.createClock({
    config: () => (window.TimeZoneSetting ? window.TimeZoneSetting.resolved()
      : { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, offsetMinutes: 0 }),
    onTick: () => { try { clockEl.textContent = window.nowTime(); } catch { /* ignore */ } },
  });
  clk.start();
  document.addEventListener('visibilitychange', () => (document.hidden ? clk.stop() : clk.start()));
}

// ---------- Approval list management ----------
function readList(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}
function writeList(key, list) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* ignore */ }
}
function getApprovedUsers() {
  const list = readList(APPROVED_KEY);
  if (!list.some((u) => u.email && u.email.toLowerCase() === SUPER_ADMIN_EMAIL)) {
    list.push({ email: SUPER_ADMIN_EMAIL, role: 'admin', approvedAt: new Date().toISOString(), seed: true });
    writeList(APPROVED_KEY, list);
  }
  return list;
}
function findApproved(email) {
  if (!email) return null;
  const target = String(email).toLowerCase();
  return getApprovedUsers().find((u) => u.email && u.email.toLowerCase() === target) || null;
}
function markPending(email, name) {
  const list = readList(PENDING_KEY);
  if (!list.some((u) => u.email && u.email.toLowerCase() === String(email).toLowerCase())) {
    list.push({ email, name, requestedAt: new Date().toISOString() });
    writeList(PENDING_KEY, list);
  }
  try { sessionStorage.setItem(PENDING_SESSION_KEY, JSON.stringify({ email, name, at: new Date().toISOString() })); } catch { /* ignore */ }
}

// Admin ops exposed on window — Super Admin uses these from console or an admin UI.
window.APP_APPROVED_USERS = () => getApprovedUsers();
window.APP_PENDING_USERS = () => readList(PENDING_KEY);
window.APP_APPROVE = (email, role = 'staff') => {
  if (!email) return false;
  const list = getApprovedUsers();
  const key = String(email).toLowerCase();
  const existing = list.find((u) => u.email && u.email.toLowerCase() === key);
  if (existing) { existing.role = role; existing.approvedAt = new Date().toISOString(); }
  else list.push({ email, role, approvedAt: new Date().toISOString() });
  writeList(APPROVED_KEY, list);
  writeList(PENDING_KEY, readList(PENDING_KEY).filter((u) => !u.email || u.email.toLowerCase() !== key));
  if (window.notify) window.notify(`Approved: ${email} as ${role}`, { kind: 'ok' });
  return true;
};
window.APP_REVOKE = (email) => {
  if (!email) return false;
  const key = String(email).toLowerCase();
  writeList(APPROVED_KEY, readList(APPROVED_KEY).filter((u) => !u.email || u.email.toLowerCase() !== key));
  if (window.notify) window.notify(`Revoked: ${email}`, { kind: 'warn' });
  return true;
};

// ---------- Google OAuth: inject styles + button i18n + pending banner ----------
(function injectGoogleLoginStyles() {
  if (document.getElementById('app-google-login-css')) return;
  const style = document.createElement('style');
  style.id = 'app-google-login-css';
  style.textContent = ".app-google-login{display:flex;align-items:center;justify-content:center;gap:9px;margin-top:12px;background:#fff!important;color:#3c4043!important;border:1px solid #dadce0!important;font-weight:600!important;width:100%!important;padding:10px 14px!important;border-radius:8px!important;cursor:pointer;transition:box-shadow .15s,background .15s;font-size:14px}.app-google-login:hover{background:#f8f9fa!important;box-shadow:0 1px 3px rgba(0,0,0,.12)}.app-google-login:disabled{opacity:.6;cursor:wait}.app-google-login svg{flex:0 0 18px;width:18px;height:18px}#app-oauth-pending-banner{position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:99998;background:#fef3c7;color:#92400e;border:1px solid #f59e0b;border-radius:12px;padding:16px 22px;font-size:14px;font-weight:600;box-shadow:0 10px 30px rgba(0,0,0,.15);max-width:calc(100vw - 40px);text-align:center}#app-oauth-pending-banner .close{position:absolute;top:6px;right:10px;cursor:pointer;background:transparent;border:0;color:inherit;font-size:18px;opacity:.6}";
  document.head.appendChild(style);
})();

function pendingLabels() {
  const lang = (document.documentElement.lang || (window.PF_I18N && window.PF_I18N.lang) || 'en').slice(0, 2);
  const headings = {
    vi: 'Tài khoản của bạn đang chờ Admin phê duyệt',
    ko: '관리자 승인 대기 중',
    en: 'Your account is pending admin approval',
  };
  const subs = {
    vi: 'Vui lòng liên hệ quản trị viên để được cấp quyền truy cập.',
    ko: '관리자에게 문의하여 접근 권한을 요청하세요.',
    en: 'Please contact an administrator for access.',
  };
  return { heading: headings[lang] || headings.en, sub: subs[lang] || subs.en };
}

function showPendingNotice(info) {
  const labels = pendingLabels();
  if (window.notify) window.notify(labels.heading, { kind: 'warn', duration: 15000, key: 'oauth-pending' });
  if (document.getElementById('app-oauth-pending-banner')) return;
  const banner = document.createElement('div');
  banner.id = 'app-oauth-pending-banner';
  banner.innerHTML = '<button type="button" class="close" aria-label="Dismiss">×</button>'
    + '<div style="font-size:15px">⏳ ' + esc(labels.heading) + '</div>'
    + '<div style="font-weight:500;opacity:.9;margin-top:4px;font-size:13px">'
    + esc(info.email) + ' — ' + esc(labels.sub) + '</div>';
  banner.querySelector('.close').onclick = () => banner.remove();
  document.body.appendChild(banner);
}

function clearPendingNotice() {
  try { sessionStorage.removeItem(PENDING_SESSION_KEY); } catch { /* ignore */ }
  const b = document.getElementById('app-oauth-pending-banner');
  if (b) b.remove();
}
window.APP_CLEAR_PENDING = clearPendingNotice;

function localizeGoogleButtons() {
  const lang = (document.documentElement.lang || (window.PF_I18N && window.PF_I18N.lang) || 'en').slice(0, 2);
  const label = { vi: 'Đăng nhập bằng Google', ko: 'Google로 로그인', ja: 'Googleでログイン', zh: '使用 Google 登录', en: 'Sign in with Google' };
  document.querySelectorAll('.app-google-login').forEach((btn) => {
    const span = btn.querySelector('span');
    if (span) span.textContent = label[lang] || label.en;
  });
}

// On page load, surface any sticky pending state from a previous attempt.
try {
  const sticky = sessionStorage.getItem(PENDING_SESSION_KEY);
  if (sticky) {
    const info = JSON.parse(sticky);
    requestAnimationFrame(() => showPendingNotice(info));
  }
} catch { /* ignore */ }

// ---------- Google OAuth: fetch config, load SDK, wire start + redirect ----------
async function initGoogleOAuth() {
  localizeGoogleButtons();
  const buttons = () => document.querySelectorAll('.app-google-login');
  let cfg = null;
  try {
    const res = await fetch('/api/public-config', { credentials: 'same-origin' });
    if (res.ok) cfg = await res.json();
  } catch { /* offline / 404 */ }
  const url = cfg && (cfg.SUPABASE_URL || cfg.supabaseUrl);
  const anonKey = cfg && (cfg.SUPABASE_ANON_KEY || cfg.supabaseAnonKey);
  if (!url || !anonKey) {
    buttons().forEach((b) => { b.disabled = true; b.title = 'Supabase config unavailable'; });
    return null;
  }
  if (!window.supabase) {
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.46.1/dist/umd/supabase.min.js';
      s.async = true; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    }).catch(() => {});
  }
  if (!window.supabase) {
    buttons().forEach((b) => { b.disabled = true; b.title = 'Supabase SDK failed to load'; });
    return null;
  }
  const client = window.supabase.createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  const g = googleAuthMod.createGoogleLogin({ auth: client.auth });
  window.APP_SKILLS.supabaseAuth = client;
  window.APP_SKILLS.googleLoginInstance = g;

  // Email/password sign-in and sign-up. Both end in handleOAuthSession(), the same membership gate the
  // Google path uses: members get a dashboard session, everyone else files an access request and is signed out.
  const authMsg = (err) => {
    const m = String((err && err.message) || err || '');
    if (/signups? not allowed|signups? disabled/i.test(m)) return 'SIGNUP_DISABLED';
    if (/invalid login/i.test(m)) return 'INVALID';
    if (/already registered|already been registered/i.test(m)) return 'EXISTS';
    if (/password/i.test(m)) return 'WEAK';
    return m || 'FAILED';
  };
  window.CompanySignin = async (email, password, say) => {
    try {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) { say(authMsg(error)); return; }
      await handleOAuthSession(data.session);
    } catch (e) { say(authMsg(e)); }
  };
  window.CompanySignup = async ({ name, id, password }, say) => {
    try {
      const { data, error } = await client.auth.signUp({ email: id, password, options: { data: { full_name: name } } });
      if (error) { say(authMsg(error)); return; }
      if (data && data.session) { await handleOAuthSession(data.session); say('PENDING'); }
      else say('CONFIRM_EMAIL');
    } catch (e) { say(authMsg(e)); }
  };

  // Override start() to use the Supabase v2 API shape: signInWithOAuth
  // expects `{ provider, options: { redirectTo } }`. The vendored skill
  // was written against the v1 shape (`{ provider, redirectTo }`) and the
  // v2 SDK silently drops the misplaced option, which falls back to the
  // default redirect and routes through the signup flow — which produces
  // "Signups not allowed for this instance" on projects that have signup
  // disabled.
  window.startGoogleLogin = async () => {
    buttons().forEach((b) => (b.disabled = true));
    try {
      const r = googleAuthMod.buildRedirectTo(location.origin, { path: '/' });
      if (!r.ok) {
        buttons().forEach((b) => (b.disabled = false));
        if (window.notify) window.notify('OAuth redirect URL invalid (origin: ' + location.origin + ')', { kind: 'danger', duration: 10000 });
        return;
      }
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: r.url },
      });
      if (error) {
        buttons().forEach((b) => (b.disabled = false));
        if (window.notify) window.notify('Google sign-in: ' + (error.message || 'failed'), { kind: 'danger', duration: 10000 });
        console.warn('[app-skills] signInWithOAuth error', error);
      }
      // On success the browser leaves this page; buttons re-enable on redirect return.
    } catch (e) {
      buttons().forEach((b) => (b.disabled = false));
      if (window.notify) window.notify('Google sign-in failed to start', { kind: 'danger' });
      console.warn('[app-skills] start failed', e);
    }
  };

  // Always run the redirect handler on any hash — recovery, error and
  // cancelled all land in location.hash before any `access_token`.
  if (location.hash && (location.hash.includes('access_token') || location.hash.includes('error') || location.hash.includes('type='))) {
    try {
      const result = g.handleRedirect(location.hash);
      const lang2 = (document.documentElement.lang || (window.PF_I18N && window.PF_I18N.lang) || 'en').slice(0, 2);

      if (result.outcome === 'recovery') {
        const msg = {
          vi: 'Liên kết đặt lại không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu quản trị viên gửi liên kết mới.',
          ko: '재설정 링크가 유효하지 않거나 만료되었습니다. 관리자에게 새 링크를 요청하세요.',
          en: 'This reset link is invalid or has expired. Ask your administrator to send a new one.',
        };
        if (window.notify) window.notify(msg[lang2] || msg.en, { kind: 'warn', duration: 20000, key: 'recovery-expired' });
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      } else if (result.outcome === 'cancelled') {
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      } else if (result.outcome === 'error') {
        const desc = String(result.errorDescription || '').toLowerCase();
        const isSignupDisabled = /signup.*not.*allowed|signups? disabled|new user.*not.*allowed/i.test(desc);
        const isOtpExpired = /otp.*expired|token.*expired|jwt.*expired|invalid.*grant/i.test(desc);
        if (isSignupDisabled) {
          const msg = {
            vi: 'Tài khoản của bạn chưa được đăng ký. Vui lòng liên hệ quản trị viên để được phê duyệt.',
            ko: '계정이 아직 등록되지 않았습니다. 관리자 승인을 요청하세요.',
            en: 'Your account is not yet registered. Please ask an administrator to approve your email.',
          };
          if (window.notify) window.notify(msg[lang2] || msg.en, { kind: 'warn', duration: 20000, key: 'signup-disabled' });
        } else if (isOtpExpired) {
          const msg = {
            vi: 'Liên kết đăng nhập đã hết hạn. Vui lòng thử lại.',
            ko: '로그인 링크가 만료되었습니다. 다시 시도하세요.',
            en: 'This sign-in link has expired. Please try again.',
          };
          if (window.notify) window.notify(msg[lang2] || msg.en, { kind: 'warn', duration: 15000, key: 'otp-expired' });
        } else {
          if (window.notify) window.notify('OAuth error: ' + (result.errorDescription || result.error || 'unknown'), { kind: 'danger', duration: 15000 });
        }
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      } else if (result.outcome === 'session') {
        const params = new URLSearchParams(location.hash.replace(/^#/, ''));
        const access_token = params.get('access_token');
        const refresh_token = params.get('refresh_token');
        if (access_token && refresh_token) {
          try {
            const { data, error } = await client.auth.setSession({ access_token, refresh_token });
            if (error) throw error;
            if (data && data.session) await handleOAuthSession(data.session);
          } catch (sessionErr) {
            console.warn('[app-skills] setSession failed', sessionErr);
            const msg = {
              vi: 'Không thể xác thực phiên đăng nhập. Vui lòng thử lại.',
              ko: '세션 확인에 실패했습니다. 다시 시도하세요.',
              en: 'Could not verify sign-in session. Please try again.',
            };
            if (window.notify) window.notify(msg[lang2] || msg.en, { kind: 'danger', duration: 15000 });
            if (location.hash) history.replaceState(null, '', location.pathname + location.search);
          }
        }
      }
    } catch (e) { console.warn('[app-skills] redirect handler failed', e); }
  }
  return client;
}

async function handleOAuthSession(session) {
  const user = (session && session.user) || {};
  const email = user.email || '';
  const meta = user.user_metadata || {};
  const name = meta.name || meta.full_name || (email ? email.split('@')[0] : 'OAuth user');

  if (!email) {
    if (window.notify) window.notify('Sign-in returned no email', { kind: 'danger' });
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    return;
  }

  // Membership lives in the database (public.members, via get_my_access()).
  // The per-browser localStorage list is only a fallback if that function is unreachable.
  let approved = null;
  try {
    const c = window.APP_SKILLS && window.APP_SKILLS.supabaseAuth;
    const r = c && c.rpc ? await c.rpc('get_my_access') : null;
    if (r && !r.error) approved = r.data && r.data.isMember ? { email, role: r.data.role || 'staff' } : null;
    else approved = findApproved(email);
  } catch { approved = findApproved(email); }
  if (!approved) {
    markPending(email, name);
    try {
      const rc = window.APP_SKILLS && window.APP_SKILLS.supabaseAuth;
      if (rc && rc.rpc) await rc.rpc('request_access', { p_name: name });
    } catch { /* request is retried at the next sign-in */ }
    try {
      const auth = window.APP_SKILLS && window.APP_SKILLS.supabaseAuth && window.APP_SKILLS.supabaseAuth.auth;
      if (auth) await auth.signOut();
    } catch { /* ignore */ }
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    showPendingNotice({ email, name });
    return;
  }

  const role = approved.role || 'staff';
  try {
    sessionStorage.setItem('vpf_session', JSON.stringify({ id: email, role, name }));
    sessionStorage.setItem('vcs_session', email);
    sessionStorage.setItem('vs_build_user', email);
    sessionStorage.setItem('vs_build_role', role);
    sessionStorage.setItem('vs_user', email);
    sessionStorage.setItem('vs_role', role);
    sessionStorage.setItem('construction:oauth_email', email);
    sessionStorage.setItem('construction:oauth_name', name);
  } catch { /* storage blocked */ }
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  location.reload();
}

// Google OAuth factory + safe create ---------- expose ----------
const googleLoginFactory = {
  module: googleAuthMod,
  create(supabaseAuth, opts = {}) {
    if (!supabaseAuth || typeof supabaseAuth.signInWithOAuth !== 'function') {
      throw new Error('googleLogin.create requires a Supabase auth client');
    }
    return googleAuthMod.createGoogleLogin({ auth: supabaseAuth, audit: opts.audit, now: opts.now });
  },
};

window.APP_SKILLS = {
  clock: clockMod, toastModal: toastMod, soundAlerts: soundMod,
  dateTimePicker: pickerMod, dirtyGuard: guardMod, printPdf: printMod,
  langSwitcher: langMod, googleAuth: googleAuthMod,
  toaster, printer, lang: langSw, googleLogin: googleLoginFactory,
};
window.dispatchEvent(new CustomEvent('app-skills-ready', { detail: window.APP_SKILLS }));

// ---------- Interactive test helper ----------
window.APP_TEST_SKILLS = async function testSkills(opts = {}) {
  const log = (...a) => console.log('%c[APP]', 'color:#087e78;font-weight:700', ...a);
  const groupLog = (name, fn) => { console.group('%c' + name, 'color:#087e78;font-weight:700'); try { fn(); } finally { console.groupEnd(); } };
  log('Running skill self-test. Watch the bottom-right corner for toasts.');

  // 1. Toast kinds
  log('1/6 toast kinds — info / ok / warn / danger');
  toaster.info('Test · info toast');
  setTimeout(() => toaster.ok('Test · success toast'), 400);
  setTimeout(() => toaster.warn('Test · warning toast'), 800);
  setTimeout(() => toaster.danger('Test · danger toast'), 1200);

  // 2. Sound alert (requires user gesture; try one)
  log('2/6 sound — attempting beep (browser may block without a prior user gesture)');
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 660; gain.gain.value = 0.08;
      osc.connect(gain).connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.18);
      setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, 400);
      log('   beep queued · PRESETS available:', Object.keys(soundMod.PRESETS || {}));
    } else { log('   AudioContext not available'); }
  } catch (e) { log('   sound blocked:', e.message); }

  // 3. Print PDF
  if (opts.skipPrint) {
    log('3/6 print — skipped (opts.skipPrint)');
  } else {
    log('3/6 print — opening print preview in 1.5s (close it to continue)');
    setTimeout(() => { try { window.printReport({ title: 'Skill test · ' + document.title }); } catch (e) { log('   print failed:', e); } }, 1500);
  }

  // 4. Language switcher state
  groupLog('4/6 language switcher', () => {
    log('current:', langSw.current, '· label:', langSw.label(langSw.current), '· locale:', langSw.locale(langSw.current), '· dir:', langSw.dir(langSw.current));
    log('available languages:', langSw.list());
    log('flag SVG preview (first 80 chars):', String(langSw.flag(langSw.current)).slice(0, 80) + '…');
  });

  // 5. Clock status
  groupLog('5/6 clock', () => {
    const nowZ = clockMod.zonedNow(Intl.DateTimeFormat().resolvedOptions().timeZone, 0);
    log('clock element present:', !!document.getElementById('clock'));
    log('zonedNow:', nowZ.toString());
    log('ymd:', clockMod.ymd(nowZ), '· hm:', clockMod.hm(nowZ), '· hms:', clockMod.hms(nowZ));
    log('timeZone:', Intl.DateTimeFormat().resolvedOptions().timeZone, '· TZ_SHORT keys:', Object.keys(clockMod.TZ_SHORT));
  });

  // 6. Date-time picker, dirty guard, OAuth state, approval lists
  groupLog('6/6 misc', () => {
    log('date picker — parseValue("2026-10-22") →', pickerMod.parseValue('2026-10-22'));
    log('date picker — formatValue({date:"2026-10-22",hh:"14",mi:"30"}) →', pickerMod.formatValue({ date: '2026-10-22', hh: '14', mi: '30' }));
    log('date picker — dueInstant("2026-10-22") →', pickerMod.dueInstant('2026-10-22'));
    log('dirty guard — createDirtyGuard available:', typeof guardMod.createDirtyGuard === 'function');
    log('OAuth — supabaseAuth ready:', !!(window.APP_SKILLS && window.APP_SKILLS.supabaseAuth));
    log('OAuth — googleLoginInstance ready:', !!(window.APP_SKILLS && window.APP_SKILLS.googleLoginInstance));
    try { log('approved users:', window.APP_APPROVED_USERS()); } catch (e) { log('approved list error:', e.message); }
    try { log('pending users:', window.APP_PENDING_USERS()); } catch (e) { log('pending list error:', e.message); }
  });

  log('Self-test complete. If toasts rendered, Google button shows on the login card, clock ticks every second, and the print window opened, every skill is live.');
  if (typeof window.notify === 'function') window.notify('Skill self-test fired — see console', { kind: 'ok', duration: 6000 });
  return { ok: true };
};

initGoogleOAuth();
