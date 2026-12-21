/* Settings > Access requests (admin). People who create an account land in public.access_requests
   (migration 0004). An administrator approves them (becomes a member with a role) or rejects them here.
   The list/approve/reject RPCs need a real Supabase admin session (email or Google sign-in); the demo
   LOCAL_ACCOUNTS have none, so that case shows a hint instead of an error. */
(() => {
  'use strict';
  const tx = (en, vi, ko) => { const l = (document.documentElement.lang || 'en').toLowerCase(); return l.startsWith('vi') ? vi : l.startsWith('ko') ? ko : en; };
  const client = () => window.APP_SKILLS && window.APP_SKILLS.supabaseAuth;
  const ROLES = ['staff', 'manager', 'admin'];
  const roleLabel = r => ({ staff: tx('Staff', 'Nhân viên', '직원'), manager: tx('Manager', 'Quản lý', '매니저'), admin: tx('Admin', 'Quản trị', '관리자') }[r]);
  const BODY = 'vs-access-body';

  function setBody(html) { const el = document.getElementById(BODY); if (el) el.innerHTML = html; }
  const note = msg => `<p class="vs-note" role="note">${esc(msg)}</p>`;

  async function load(tries) {
    const c = client();
    if (!c || !c.rpc) {
      if ((tries || 0) < 10) { setTimeout(() => load((tries || 0) + 1), 500); return; }
      return setBody(note(tx('Not connected to the server, so there are no requests to show.', 'Chưa kết nối máy chủ nên không có yêu cầu để hiển thị.', '서버에 연결되지 않아 표시할 요청이 없습니다.')));
    }
    const { data: sess } = await c.auth.getSession();
    if (!sess || !sess.session) return setBody(note(tx('Sign in with an administrator email or Google account to review requests. Demo accounts cannot.', 'Hãy đăng nhập bằng tài khoản email hoặc Google của quản trị viên để duyệt yêu cầu. Tài khoản demo không thể.', '요청을 검토하려면 관리자 이메일 또는 Google 계정으로 로그인하세요. 데모 계정은 불가합니다.')));
    const { data, error } = await c.rpc('access_requests_list');
    if (error) {
      const denied = /permission denied|42501/i.test(error.message + (error.code || ''));
      return setBody(note(denied ? tx('Only administrators can review access requests.', 'Chỉ quản trị viên mới được duyệt yêu cầu truy cập.', '관리자만 접근 요청을 검토할 수 있습니다.') : error.message));
    }
    if (!data || !data.length) return setBody(note(tx('No pending requests.', 'Không có yêu cầu nào đang chờ.', '대기 중인 요청이 없습니다.')));
    setBody(`<div class="vs-table-wrap"><table class="vs-table"><thead><tr><th scope="col">${esc(tx('Name', 'Tên', '이름'))}</th><th scope="col">Email</th><th scope="col">${esc(tx('Requested', 'Yêu cầu lúc', '요청 시각'))}</th><th scope="col">${esc(tx('Role', 'Vai trò', '역할'))}</th><th scope="col"></th></tr></thead><tbody>${data.map(r =>
      `<tr data-id="${esc(r.id)}"><td>${esc(r.display_name)}</td><td>${esc(r.email)}</td><td>${esc(new Date(r.created_at).toLocaleString())}</td>` +
      `<td><select aria-label="${esc(tx('Role', 'Vai trò', '역할'))}">${ROLES.map(x => `<option value="${x}">${esc(roleLabel(x))}</option>`).join('')}</select></td>` +
      `<td><button type="button" class="vs-btn vs-btn-primary" onclick="VS_ACCESS.decide('${esc(r.id)}',true,this)">${esc(tx('Approve', 'Duyệt', '승인'))}</button> ` +
      `<button type="button" class="vs-btn vs-btn-soft" onclick="VS_ACCESS.decide('${esc(r.id)}',false,this)">${esc(tx('Reject', 'Từ chối', '거절'))}</button></td></tr>`).join('')}</tbody></table></div>`);
  }

  window.VS_ACCESS = {
    async decide(id, approve, btn) {
      const row = btn.closest('tr'), role = row.querySelector('select').value;
      row.querySelectorAll('button').forEach(b => { b.disabled = true; });
      const c = client();
      const { error } = approve ? await c.rpc('approve_request', { p_id: id, p_role: role }) : await c.rpc('reject_request', { p_id: id });
      if (error) { row.querySelectorAll('button').forEach(b => { b.disabled = false; }); return toast(error.message); }
      toast(approve ? tx('Approved', 'Đã duyệt', '승인됨') : tx('Rejected', 'Đã từ chối', '거절됨'));
      load();
    },
  };

  function tab() {
    setTimeout(load, 0);
    return CompanySettings.card(tx('Access requests', 'Yêu cầu truy cập', '접근 요청'),
      tx('People who created an account and are waiting for access.', 'Những người đã tạo tài khoản và đang chờ cấp quyền.', '계정을 만들고 접근 권한을 기다리는 사용자.'),
      `<div id="${BODY}">${note(tx('Loading…', 'Đang tải…', '불러오는 중…'))}</div>`);
  }

  const orig = window.buildSettingsTabs;
  if (typeof orig !== 'function') return;
  window.buildSettingsTabs = function () {
    const base = orig();
    const i = base.findIndex(x => x.id === 'permissions');
    base.splice(i === -1 ? base.length : i + 1, 0, { id: 'accessRequests', label: tx('Access requests', 'Yêu cầu truy cập', '접근 요청'), render: tab, adminOnly: true });
    return base;
  };
})();
