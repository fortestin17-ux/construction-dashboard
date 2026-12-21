(()=>{
  'use strict';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function notifications(){
    const s=STORE.get(),m=deriveDashboardMetrics(s),read=s.readNotif||[],out=[];
    m.zoneAlerts.forEach(({z,g})=>out.push({id:'z:'+z.id,targetId:z.id,route:'sites',title:t('notif.zoneNotReady'),msg:z.name+' · '+t('sites.'+g.status),severity:'amber'}));
    m.credentialAlerts.forEach(c=>{const w=s.workers.find(x=>x.id===c.workerId);out.push({id:'c:'+c.id,targetId:c.workerId,route:'workers',title:t('notif.credExp'),msg:(w?w.name:c.workerId)+' · '+c.code+' · '+c.expires,severity:'red'})});
    m.swmsAlerts.forEach(x=>out.push({id:'s:'+x.id,targetId:x.id,route:'swms',title:t('notif.swmsExp'),msg:x.id+' · '+x.category+' · '+x.expires,severity:'amber'}));
    m.equipmentAlerts.forEach(x=>out.push({id:'e:'+x.id,targetId:x.id,route:'equipment',title:t('notif.equipOverdue'),msg:x.type+' '+x.serial,severity:'red'}));
    m.incidentAlerts.forEach(x=>out.push({id:'i:'+x.id,targetId:x.id,route:'compliance',title:t('notif.incidentOpen'),msg:x.id+' · '+(x.summary||'').slice(0,60),severity:'red'}));
    return out.map(n=>({...n,read:read.includes(n.id)}));
  }
  function decorate(){
    const s=STORE.get(),rows=[...document.querySelectorAll('#content tbody tr')];
    if(current==='workers')rows.forEach((el,i)=>s.workers[i]&&el.setAttribute('data-highlight-id',s.workers[i].id));
    if(current==='swms')rows.forEach((el,i)=>s.swms[i]&&el.setAttribute('data-highlight-id',s.swms[i].id));
    if(current==='equipment')rows.forEach((el,i)=>s.equipment[i]&&el.setAttribute('data-highlight-id',s.equipment[i].id));
    if(current==='compliance')rows.forEach((el,i)=>s.incidents[i]&&el.setAttribute('data-highlight-id',s.incidents[i].id));
    if(current==='sites')document.querySelectorAll('#content .site-card').forEach((card,i)=>{const site=s.sites[i];if(!site)return;card.setAttribute('data-highlight-id',site.id);card.querySelectorAll('.zone-row').forEach((row,j)=>{const zone=s.zones.filter(z=>z.siteId===site.id)[j];if(zone)row.setAttribute('data-highlight-id',zone.id)})});
  }
  function expandAncestors(targetId){
    if(targetId==null||targetId==='')return;
    const q=window.CSS&&CSS.escape?CSS.escape(String(targetId)):String(targetId).replace(/[^a-zA-Z0-9_-]/g,'\\$&');
    const el=document.querySelector(`[data-highlight-id="${q}"]`);
    if(!el)return;
    let p=el.parentElement;
    while(p){if(p.tagName==='DETAILS'&&!p.open)p.open=true;p=p.parentElement}
  }
  window.navigateConstructionNotification=(route,targetId)=>{
    closeModal();current=route;location.hash=route;render();
    const run=()=>{decorate();expandAncestors(targetId);
      const obs=new MutationObserver(()=>expandAncestors(targetId));
      obs.observe(document.getElementById('content')||document.body,{childList:true,subtree:true});
      setTimeout(()=>obs.disconnect(),5000);
      window.vnHighlight?.(targetId,{timeout:5000}).then(found=>{
        if(found)return;
        const q=window.CSS&&CSS.escape?CSS.escape(String(targetId)):String(targetId).replace(/[^a-zA-Z0-9_-]/g,'\\$&');
        const el=document.querySelector(`[data-highlight-id="${q}"]`);
        if(el){const card=el.closest('.site-card');if(card){try{card.scrollIntoView({behavior:'smooth',block:'center'})}catch(e){}card.classList.remove('vn-flash');void card.offsetWidth;card.classList.add('vn-flash');setTimeout(()=>card.classList.remove('vn-flash'),4000)}}
      });
    };
    requestAnimationFrame(()=>requestAnimationFrame(run));
  };
  window.allNotif=notifications;
  window.openNotif=()=>{const list=notifications();modal.innerHTML=`<div class="modal-card" style="width:min(560px,100%)"><div class="modal-head"><h2>${t('notif.title')} <small class="muted">(${list.filter(x=>!x.read).length}/${list.length})</small></h2><button class="btn ghost" onclick="closeModal()">×</button></div><p><button class="btn soft" onclick="markNotifRead()">${t('notif.markAll')}</button></p><div style="display:grid;gap:8px">${list.map(n=>`<div class="notif-row sev-${n.severity} ${n.read?'':'unread'}"><div style="flex:1"><b>${esc(n.title)}</b><div class="muted" style="font-size:12px">${esc(n.msg)}</div></div><button class="btn soft" data-notification-id="${esc(n.id)}" onclick="navigateConstructionNotification('${esc(n.route)}','${esc(n.targetId)}')">${esc(t('nav.'+n.route))} →</button></div>`).join('')||`<div class="empty">${t('notif.none')}</div>`}</div></div>`;modal.classList.remove('hidden')};
  notificationBtn.onclick=window.openNotif;
  new MutationObserver(decorate).observe(document.getElementById('content'),{childList:true,subtree:true});decorate();
})();
