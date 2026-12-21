(function(){
'use strict';
const MAX=10*1024*1024;
const ACCEPT='.pdf,.png,.jpg,.jpeg,.webp,.csv,.xls,.xlsx,.doc,.docx';
const MIME={pdf:'application/pdf',csv:'text/csv',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ext=n=>(String(n).split('.').pop()||'').toLowerCase();
const allowed=f=>Object.prototype.hasOwnProperty.call(MIME,ext(f.name));
const icon=f=>{const x=ext(f.name||f.originalName);return ['png','jpg','jpeg','webp'].includes(x)?'🖼️':x==='pdf'?'📕':['xls','xlsx','csv'].includes(x)?'📊':['doc','docx'].includes(x)?'📝':'📎'};
const size=n=>{n=Number(n)||0;return n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB'};
const date=v=>{try{return new Intl.DateTimeFormat(document.documentElement.lang||'en-AU',{dateStyle:'medium'}).format(new Date(v))}catch{return '—'}};
function section(type,id,files,writable=true){
  files=Array.isArray(files)?files:[];
  return `<section class="doc-attachments" data-doc-type="${esc(type)}" data-doc-id="${esc(id)}"><div class="doc-head"><div><h3>Documents & attachments</h3><small>PDF, images, spreadsheets and Word documents · maximum 10 MB</small></div><span class="pill">${files.length} file${files.length===1?'':'s'}</span></div><div class="doc-list">${rows(files,writable)}</div>${writable?`<label class="doc-drop"><b>＋ Add documents</b><span>Choose or drop files here</span><input type="file" multiple accept="${ACCEPT}"></label>`:''}</section>`;
}
function rows(files,writable){return files.map((f,i)=>`<article class="doc-row"><span class="doc-icon">${icon(f)}</span><div><a href="${esc(f.url||f.data||'#')}" ${f.url||f.data?'target="_blank" rel="noopener"':''} download="${esc(f.name||f.originalName||'document')}">${esc(f.name||f.originalName||'Document')}</a><small>${size(f.size||f.byteSize)} · ${date(f.uploadedAt)}</small></div>${writable?`<button type="button" class="mini-btn doc-remove" data-doc-remove="${i}" aria-label="Remove ${esc(f.name||'document')}">×</button>`:''}</article>`).join('')||'<p class="doc-empty">No attachments uploaded</p>'}
function readLocal(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve({id:'DOC-'+Date.now()+'-'+Math.random().toString(16).slice(2),name:file.name,size:file.size,type:file.type||MIME[ext(file.name)],uploadedAt:new Date().toISOString(),data:r.result,storage:'local'});r.onerror=reject;r.readAsDataURL(file)})}
async function upload(type,id,file){
  if(window.AppStore?.mode()==='connected'&&window.AppStore.uploadDocument){try{return await window.AppStore.uploadDocument(type,id,file)}catch(e){console.warn('Remote document upload failed; using local fallback.',e)}}
  return readLocal(file);
}
function bind(root,files,onChange,writable=true){
  const box=root?.querySelector?.('.doc-attachments');if(!box)return;let current=Array.isArray(files)?files.slice():[];
  const list=box.querySelector('.doc-list'),badge=box.querySelector('.pill');
  const redraw=()=>{list.innerHTML=rows(current,writable);badge.textContent=`${current.length} file${current.length===1?'':'s'}`;list.querySelectorAll('[data-doc-remove]').forEach(b=>b.onclick=async()=>{const gone=current[Number(b.dataset.docRemove)];current.splice(Number(b.dataset.docRemove),1);redraw();onChange(current.slice());if(gone?.storagePath&&window.AppStore?.deleteDocument)window.AppStore.deleteDocument(gone).catch(console.warn)})};
  redraw();
  if(window.AppStore?.getDocumentUrl){current.forEach((file,index)=>{if(!file.storagePath)return;window.AppStore.getDocumentUrl(file).then(url=>{if(!url)return;current[index].url=url;redraw()}).catch(console.warn)})}
  if(!writable)return;
  const input=box.querySelector('input[type=file]'),drop=box.querySelector('.doc-drop');
  const add=async selected=>{for(const file of selected){if(file.size>MAX||!allowed(file)){alert(`${file.name}: unsupported file or larger than 10 MB.`);continue}drop.classList.add('busy');try{current.push(await upload(box.dataset.docType,box.dataset.docId,file));redraw();onChange(current.slice())}catch(e){alert(`${file.name}: upload failed. ${e.message||e}`)}finally{drop.classList.remove('busy')}}input.value=''};
  input.onchange=e=>add([...e.target.files]);['dragenter','dragover'].forEach(n=>drop.addEventListener(n,e=>{e.preventDefault();drop.classList.add('active')}));['dragleave','drop'].forEach(n=>drop.addEventListener(n,e=>{e.preventDefault();drop.classList.remove('active')}));drop.ondrop=e=>add([...e.dataTransfer.files]);
}
function persist(collection,id,files){const s=STORE.get(),row=(s[collection]||[]).find(x=>String(x.id)===String(id));if(!row)return;row.attachments=files;STORE.log(collection,'attachments',`${id}: ${files.length} file(s)`);STORE.set(s)}
function decorateEditor(fnName,collection,type,formId){const original=window[fnName];if(typeof original!=='function')return;window[fnName]=function(id){original.apply(this,arguments);const form=document.getElementById(formId);if(!form)return;const s=STORE.get(),row=id?(s[collection]||[]).find(x=>String(x.id)===String(id)):null;if(!row){form.querySelector('.btn.primary')?.insertAdjacentHTML('beforebegin','<p class="doc-save-first">Save this record first, then reopen it to attach documents.</p>');return}form.querySelector('.btn.primary')?.insertAdjacentHTML('beforebegin',section(type,row.id,row.attachments,true));bind(form,row.attachments,files=>persist(collection,row.id,files),true)}}
function install(){
  decorateEditor('openSiteEdit','sites','site','siteForm');decorateEditor('openSWMSEdit','swms','swms','swForm');decorateEditor('openEqEdit','equipment','equipment','eqForm');decorateEditor('openIncEdit','incidents','incident','incForm');decorateEditor('openSubEdit','subcontractors','contract','subForm');
  const originalOpen=window.openSite;if(typeof originalOpen==='function')window.openSite=function(id){originalOpen.apply(this,arguments);const s=STORE.get(),row=(s.sites||[]).find(x=>String(x.id)===String(id)),card=document.querySelector('#modal .modal-card');if(row&&card){card.insertAdjacentHTML('beforeend',section('site',row.id,row.attachments,AUTH.canWrite('sites')));bind(card,row.attachments,files=>persist('sites',row.id,files),AUTH.canWrite('sites'))}};
}
window.ConstructionDocuments={section,bind,allowed};install();
})();
