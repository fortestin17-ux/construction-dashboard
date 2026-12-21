(function(){
  const language=()=>{const value=(document.documentElement.lang||'en').toLowerCase();return value.startsWith('ko')?'ko':value.startsWith('vi')?'vi':'en'};
  const copy=(value)=>value&&typeof value==='object'?(value[language()]||value.en):value;
  const preview=(term)=>String(copy(term.help)||'').split(/\n\s*\n/)[0].replace(/^[^\n]+\n?/,'').trim();
  const mark=()=>document.querySelectorAll('.beginner-term').forEach(button=>{
    const term=window.BEGINNER_GLOSSARY&&window.BEGINNER_GLOSSARY.terms[+button.dataset.beginner];
    if(!term||!term.metric)return;
    button.classList.add('beginner-metric');
    button.dataset.metricPreview=preview(term);
    button.setAttribute('aria-label',`${button.textContent}: ${preview(term)}`);
  });
  mark();
  new MutationObserver(mark).observe(document.body,{childList:true,subtree:true});
})();
