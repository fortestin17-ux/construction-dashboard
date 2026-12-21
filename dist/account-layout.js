(function(){
'use strict';
const q=(s,r=document)=>r.querySelector(s),qa=(s,r=document)=>[...r.querySelectorAll(s)];
const context=()=>/Construction/i.test(document.title)?'Site Operations':/Care/i.test(document.title)?'Clinical Care':/Patient Flow/i.test(document.title)?'Patient Flow':'NDIS Operations';
function decorate(){
 const card=q('#uxAccountCard');if(!card)return;
 card.classList.add('ux-account-card');
 qa('.ux-account-row',card).forEach(row=>{
  if(row.dataset.accountLayout==='ready')return;
  const select=q('select',row),button=q('button',row);if(!select||!button)return;
  let person=[...row.children].find(x=>x!==select&&x!==button);
  if(!person)return;
  if(person.tagName==='B'){const wrap=document.createElement('div');person.replaceWith(wrap);wrap.append(person);person=wrap}
  person.classList.add('ux-account-person');
  let small=q('small',person),name=q('b',person)?.textContent.trim()||person.textContent.trim(),id=small?.textContent.trim()||row.dataset.account||'';
  person.innerHTML='';
  const avatar=document.createElement('span');avatar.className='ux-account-avatar';avatar.textContent=(name.match(/[\p{L}\p{N}]/u)||['U'])[0].toUpperCase();
  const identity=document.createElement('span');identity.className='ux-account-identity';identity.innerHTML='<b></b><small></small>';q('b',identity).textContent=name;q('small',identity).textContent=id?'('+id+')':'';
  person.append(avatar,identity);
  const meta=document.createElement('div');meta.className='ux-account-meta';meta.innerHTML='<span></span><small></small>';q('span',meta).textContent=context();q('small',meta).textContent='Account permissions';
  row.insertBefore(meta,select);select.classList.add('ux-account-role');button.classList.add('ux-account-action');row.dataset.accountLayout='ready';
 });
}
let queued=false;const refresh=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;decorate()})};
new MutationObserver(refresh).observe(document.body,{childList:true,subtree:true});document.addEventListener('change',refresh,true);refresh();
})();
