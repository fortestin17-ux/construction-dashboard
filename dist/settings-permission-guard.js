(function () {
  'use strict';

  function isSettingsView() {
    try {
      return typeof current !== 'undefined' && current === 'settings';
    } catch (_) {
      return false;
    }
  }

  function enforceSettingsOnly() {
    if (isSettingsView()) {
      window.CompanyUX?.refresh?.();
      return;
    }
    document.getElementById('uxRoleCard')?.remove();
    document.getElementById('uxAccountCard')?.remove();
  }

  let frame = 0;
  function scheduleGuard() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(enforceSettingsOnly);
  }

  new MutationObserver(scheduleGuard).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class']
  });
  document.addEventListener('click', scheduleGuard);
  window.addEventListener('hashchange', scheduleGuard);
  scheduleGuard();
})();
