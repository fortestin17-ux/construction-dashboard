/* D-01 setting-staff-master — adapted for this app's shape, not ported verbatim.
   `workers` already has retirement (openWorkerEdit's Active checkbox), so the main gap
   wasn't "deactivate instead of delete" in the UI — it was that delRec() hard-deletes a
   worker even when other records still point at them (zones.workers crew, zones.spotter,
   sites.manager by name, credentials.workerId), orphaning those links exactly like the
   skill's "renaming a code orphans everything" pitfall. The skill's empCode/login-account
   link, Task-ID initials and inline base64 signature do not apply: this app's four
   accounts (LOCAL_ACCOUNTS) are shared role logins, not one account per worker, so there
   is no per-worker account to delete-guard, no last-admin/self-delete case, and no code
   field other modules join on (they join on the auto-generated `id`, which is already
   immutable since the worker form never exposes it for editing). */
(function () {
  'use strict';
  if (typeof STORE === 'undefined' || typeof delRec === 'undefined') return;

  function references(s, workerId, workerName) {
    const refs = [];
    (s.zones || []).forEach(z => {
      if ((z.workers || []).includes(workerId)) refs.push(`zone ${z.name || z.id} (crew)`);
      if (z.spotter === workerId) refs.push(`zone ${z.name || z.id} (spotter)`);
    });
    (s.sites || []).forEach(site => {
      if (site.manager && workerName && site.manager === workerName) refs.push(`site ${site.name || site.id} (manager)`);
    });
    (s.credentials || []).forEach(c => {
      if (c.workerId === workerId) refs.push(`credential ${c.code}`);
    });
    return refs;
  }

  const originalDelRec = delRec;
  delRec = function (coll, id) {
    if (coll !== 'workers') return originalDelRec(coll, id);
    const s = STORE.get();
    const worker = (s.workers || []).find(w => w.id === id);
    if (!worker) return originalDelRec(coll, id);
    const refs = references(s, id, worker.name);
    if (refs.length === 0) return originalDelRec(coll, id);

    const shown = refs.slice(0, 3).join(', ') + (refs.length > 3 ? ', …' : '');
    if (!confirm(`${worker.name} is still referenced in ${refs.length} place(s) (${shown}).\n\nDeleting would orphan those records. Deactivate instead?`)) return;
    worker.active = false;
    STORE.log('workers', 'deactivate', id);
    STORE.set(s);
    closeModal();
    render();
    toast(t('toast.saved'));
  };

  const originalOpenWorkerEdit = window.openWorkerEdit;
  if (typeof originalOpenWorkerEdit === 'function') {
    window.openWorkerEdit = function (id) {
      originalOpenWorkerEdit.apply(this, arguments);
      const form = document.getElementById('wForm');
      if (!form || typeof form.onsubmit !== 'function') return;
      const originalSubmit = form.onsubmit;
      form.onsubmit = function (e) {
        const nameField = form.elements.name;
        const name = ((nameField && nameField.value) || '').trim().toLowerCase();
        const s = STORE.get();
        const dup = name && (s.workers || []).some(w => w.id !== id && (w.name || '').trim().toLowerCase() === name);
        if (dup) {
          e.preventDefault();
          toast('A worker with this name already exists.');
          return false;
        }
        return originalSubmit.call(form, e);
      };
    };
  }
})();
