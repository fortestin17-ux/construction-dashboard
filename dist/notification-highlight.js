(()=>{
  if(window.vnHighlight)return;
  const STYLE_ID='vn-highlight-style',ACTIVE='vn-flash';
  if(!document.getElementById(STYLE_ID)){
    const s=document.createElement('style');s.id=STYLE_ID;
    s.textContent='@keyframes vn-flash{0%,10%{outline:4px solid rgba(245,158,11,1);box-shadow:0 0 0 0 rgba(245,158,11,.9),0 0 24px 6px rgba(245,158,11,.55);background-color:rgba(254,240,138,.85)}50%{outline-color:rgba(245,158,11,.9);box-shadow:0 0 0 14px rgba(245,158,11,.22),0 0 40px 10px rgba(245,158,11,.5);background-color:rgba(254,240,138,.55)}75%{outline-color:rgba(245,158,11,.7);box-shadow:0 0 0 6px rgba(245,158,11,.18),0 0 20px 4px rgba(245,158,11,.3);background-color:rgba(254,240,138,.3)}100%{outline-color:transparent;box-shadow:0 0 0 0 transparent;background-color:transparent}}@keyframes vn-cell-flash{0%,50%{background-color:rgba(254,240,138,.82);color:#422006}100%{background-color:transparent}}.vn-flash{animation:vn-flash 4s ease-out 1!important;border-radius:12px;position:relative;z-index:20}.vn-flash>td{animation:vn-cell-flash 4s ease-out 1!important;border-top:2px solid #f59e0b!important;border-bottom:2px solid #f59e0b!important}.vn-flash>td:first-child{border-left:2px solid #f59e0b!important}.vn-flash>td:last-child{border-right:2px solid #f59e0b!important}@media(prefers-reduced-motion:reduce){.vn-flash{animation-duration:.01ms!important;outline:4px solid #f59e0b!important}.vn-flash>td{animation-duration:.01ms!important}}';
    document.head.appendChild(s);
  }
  const findEl=raw=>{
    if(raw==null||raw==='')return null;const id=String(raw),q=window.CSS&&CSS.escape?CSS.escape(id):id.replace(/[^a-zA-Z0-9_-]/g,'\\\\$&');
    for(const sel of [`[data-highlight-id="${q}"]`,`[data-id="${q}"]`,`[data-pid="${q}"]`,`[data-rid="${q}"]`,`[data-review-id="${q}"]`,`[data-worker-id="${q}"]`,`[data-cred-id="${q}"]`,`[data-code="${q}"]`,`[data-nid="${q}"]`,`[data-patient-id="${q}"]`,`#${q}`,`#row-${q}`]){try{const el=document.querySelector(sel);if(el&&el.getClientRects().length)return el}catch(e){}}
    return null;
  };
  window.vnHighlight=(entityId,opts={})=>new Promise(resolve=>{
    const timeout=opts.timeout||6000,started=Date.now();let timer,observer;
    const finish=el=>{clearTimeout(timer);observer?.disconnect();if(!el)return resolve(null);requestAnimationFrame(()=>requestAnimationFrame(()=>{try{el.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'})}catch(e){el.scrollIntoView()}el.classList.remove(ACTIVE);void el.offsetWidth;el.classList.add(ACTIVE);setTimeout(()=>el.classList.remove(ACTIVE),4200);resolve(el)}))};
    const seek=()=>{const el=findEl(entityId);if(el)return finish(el);if(Date.now()-started>=timeout)return finish(null);timer=setTimeout(seek,120)};
    observer=new MutationObserver(seek);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden']});timer=setTimeout(seek,opts.delay??80);
  });
})();
