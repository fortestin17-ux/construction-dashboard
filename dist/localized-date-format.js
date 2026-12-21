(()=>{
  const pickLocale=()=>{const raw=(document.documentElement.lang||'en-AU').toLowerCase();if(raw.startsWith('vi'))return'vi-VN';if(raw.startsWith('ko'))return'ko-KR';return'en-AU'};
  const parseIso=raw=>{if(raw instanceof Date)return raw;if(raw==null||raw==='')return null;const s=String(raw);const m=/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);if(!m)return null;const [,y,mo,d,hh,mm,ss]=m;return new Date(Date.UTC(+y,+mo-1,+d,hh?+hh:12,mm?+mm:0,ss?+ss:0))};
  const dateOnly={year:'numeric',month:'2-digit',day:'2-digit',timeZone:'UTC'};
  const safeFormat=(date,opts)=>{try{return new Intl.DateTimeFormat(pickLocale(),opts).format(date)}catch(e){return date.toISOString().slice(0,10)}};
  window.fmtDate=value=>{const d=parseIso(value);return d?safeFormat(d,dateOnly):(value==null?'':String(value))};
  window.fmtMonth=value=>{const d=parseIso(value);return d?safeFormat(d,{year:'numeric',month:'long',timeZone:'UTC'}):(value==null?'':String(value))};
})();
