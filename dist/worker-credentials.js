(()=>{
  'use strict';
  const original=window.openWorkerEdit;if(typeof original!=='function')return;
  const tx=(en,vi,ko)=>{const l=(document.documentElement.lang||'en').toLowerCase();return l.startsWith('vi')?vi:l.startsWith('ko')?ko:en};
  const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function editor(worker){
    const s=STORE.get(),catalogue=window.AU_BUILD?.CREDENTIALS||[],existing=(s.credentials||[]).filter(c=>c.workerId===worker.id);
    return `<section class="worker-credential-panel"><div class="worker-credential-head"><div><h3>${tx('Worker credentials','Chứng chỉ nhân viên','직원 자격증')}</h3><small>${tx('View, add or update this worker’s licences without leaving the worker record.','Xem, thêm hoặc cập nhật giấy phép của nhân viên ngay trong hồ sơ này.','직원 기록 안에서 자격증을 조회, 추가 또는 수정합니다.')}</small></div><span class="pill">${existing.length}</span></div><div class="worker-credential-list">${catalogue.map((c,i)=>{const row=existing.find(x=>x.code===c.code),permanent=c.validity_years===null;return `<article class="worker-credential-row"><label class="worker-credential-check"><input type="checkbox" name="wc_enabled_${i}" ${row?'checked':''}><span><b>${e(c.code)}</b><small>${e(c.name)}</small></span></label><label><span>${e(t('workers.issued'))}</span><input type="date" name="wc_issued_${i}" value="${e(row?.issued||'')}"></label><label><span>${e(t('workers.expires'))}</span><input type="date" name="wc_expires_${i}" value="${e(row?.expires||'')}" ${permanent?'disabled':''}></label></article>`}).join('')}</div><button type="button" class="btn soft wide" data-save-worker-credentials>${tx('Save credentials','Lưu chứng chỉ','자격증 저장')}</button></section>`;
  }
  function save(form,worker,notify){
    const state=STORE.get(),catalogue=window.AU_BUILD?.CREDENTIALS||[],all=state.credentials||(state.credentials=[]),keep=[];
    catalogue.forEach((c,i)=>{if(!form.elements[`wc_enabled_${i}`]?.checked)return;let row=all.find(x=>x.workerId===worker.id&&x.code===c.code);if(!row){row={id:'CR-'+(Date.now()+i),workerId:worker.id,code:c.code};all.push(row)}row.issued=form.elements[`wc_issued_${i}`]?.value||null;row.expires=c.validity_years===null?null:(form.elements[`wc_expires_${i}`]?.value||null);keep.push(c.code)});
    state.credentials=all.filter(x=>x.workerId!==worker.id||keep.includes(x.code));STORE.set(state);if(notify)toast(tx('Credentials saved','Đã lưu chứng chỉ','자격증 저장됨'));
  }
  window.openWorkerEdit=function(id){
    original.apply(this,arguments);const form=document.getElementById('wForm');if(!form)return;form.classList.add('worker-edit-modal');const worker=id?STORE.get().workers.find(x=>String(x.id)===String(id)):null;
    if(!worker){form.querySelector('.btn.primary')?.insertAdjacentHTML('beforebegin',`<p class="worker-credential-first">${tx('Save the worker first, then reopen this record to add credentials.','Lưu nhân viên trước, sau đó mở lại hồ sơ để thêm chứng chỉ.','직원을 먼저 저장한 뒤 다시 열어 자격증을 추가하세요.')}</p>`);return}
    const anchor=form.querySelector('.btn.danger')||form.querySelector('.btn.primary');anchor.insertAdjacentHTML('beforebegin',editor(worker));form.querySelector('[data-save-worker-credentials]').onclick=()=>save(form,worker,true);form.addEventListener('submit',()=>save(form,worker,false),{capture:true});
  };
})();
