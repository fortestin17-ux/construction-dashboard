(function(){
  if(typeof toast!=='function')return;
  const base=toast;
  toast=function(message,...args){
    if(/rbac\.denied|access denied|permission required|read-only|không có quyền|từ chối|권한|권한이 없습니다/i.test(String(message))){
      window.CompanyUX?.deniedModal();return;
    }
    return base(message,...args);
  };
})();
