// Company Construction — Supabase client wrapper (pilot, draft, NOT yet mounted)
//
// Design goals (per Team Leader 2026-10-20):
//   1. Production NEVER breaks if URL/key are missing or Supabase is down.
//      In that case the wrapper transparently falls back to localStorage,
//      which is exactly what the dashboard already does today.
//   2. Addresses the root cause of the care-signal v1.2-0 revert
//      (client-side uninitialized dependency failures): the Supabase SDK
//      is loaded LAZILY from CDN only after the config fetch succeeds, and
//      every path through this file is wrapped in try/catch so the dashboard
//      boots even if the <script> load itself fails.
//   3. Config comes from a Pages Function (/api/public-config) that reads
//      the SUPABASE_URL / SUPABASE_ANON_KEY secrets server-side and returns
//      a JSON blob to the browser. Secrets are never baked into the committed
//      HTML/JS -- same convention already used for ai-accounts.
//
// Not mounted yet: this file is loaded by index.html only AFTER the Team
// Leader applies the migration + sets the Pages secrets. Until then,
// window.AppStore stays undefined and the existing STORE in app.js
// keeps running untouched.
//
// Public API (returned by AppStore.ready()):
//   mode()              -> 'connected' | 'fallback' | 'migrating' | 'booting'
//   isReady()           -> boolean
//   get()               -> state snapshot (sync, from local cache)
//   set(state)          -> persist; dual-writes to local cache + Supabase in
//                          'connected'/'migrating' modes
//   log(cat,action,msg) -> append to local audit buffer + fire-and-forget
//                          insert to audit table in connected mode
//   on(evt, fn)         -> 'mode-changed', 'sync-error'
//   migrateFromLocal()  -> one-shot upload of current localStorage snapshot
//                          to Supabase (admin only); writes a success marker
//                          so it won't repeat. Called by the Settings UI.
//
// Mode semantics:
//   booting    -> initial state before init resolves
//   fallback   -> no URL/key, or SDK failed to load, or /api/public-config
//                 returned 404/500. localStorage is the only source of truth.
//   connected  -> auth session alive, Supabase is the source of truth. local
//                 cache is kept warm for offline reads.
//   migrating  -> intermediate: writes go to BOTH stores while admin runs the
//                 one-shot migration. Reads come from Supabase. Set via
//                 Settings UI; cleared after migrateFromLocal() completes.

(function(){
  'use strict';

  var LOCAL_KEY     = 'vs_build';           // same key the current STORE uses
  var MIGRATED_KEY  = 'vs_build:migratedToSupabase';
  var MIGRATING_KEY = 'vs_build:migratingDualWrite';
  var CONFIG_URL    = '/api/public-config';
  var SDK_URL       = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.46.1/dist/umd/supabase.min.js';

  var listeners = { 'mode-changed': [], 'sync-error': [] };
  var mode = 'booting';
  var sb = null;        // Supabase client once connected
  var cache = null;     // in-memory copy of state

  function emit(evt, payload){
    (listeners[evt]||[]).forEach(function(fn){ try{ fn(payload); }catch(e){} });
  }
  function setMode(next){
    if(mode === next) return;
    mode = next;
    emit('mode-changed', next);
  }

  function readLocal(){
    try{
      var raw = localStorage.getItem(LOCAL_KEY);
      return raw ? JSON.parse(raw) : null;
    }catch(e){ return null; }
  }
  function writeLocal(state){
    try{ localStorage.setItem(LOCAL_KEY, JSON.stringify(state)); return true; }
    catch(e){ return false; }
  }

  function fetchConfig(){
    return fetch(CONFIG_URL, { credentials:'same-origin' })
      .then(function(r){ return r.ok ? r.json() : null; })
      .catch(function(){ return null; });
  }
  function loadSdk(){
    if(window.supabase) return Promise.resolve(window.supabase);
    return new Promise(function(resolve, reject){
      var s = document.createElement('script');
      s.src = SDK_URL;
      s.async = true;
      s.onload = function(){ resolve(window.supabase); };
      s.onerror = function(){ reject(new Error('Supabase SDK load failed')); };
      document.head.appendChild(s);
    });
  }
  function ensureAnonymousSession(client){
    return client.auth.getSession().then(function(result){
      if(result.error) throw result.error;
      if(result.data && result.data.session) return result.data.session;
      return client.auth.signInAnonymously().then(function(anonymous){
        if(anonymous.error) throw anonymous.error;
        return anonymous.data && anonymous.data.session;
      });
    });
  }

  // Shape adapter: current STORE serialises everything under one JSON blob
  // for localStorage. For Supabase we want normalized rows, BUT during the
  // pilot we keep the one-blob approach for simplicity: a single `app_state`
  // row per workspace is overwritten on each set(). The real normalization
  // (one row per worker/credential/etc) is deferred to a follow-up migration
  // so the pilot can go live without rewriting the app's render functions.
  // All tables live in the `construction` schema (not `public`) so this
  // dashboard can share a Supabase project with other apps without stepping
  // on their namespaces. The schema MUST be added to Supabase's "Exposed
  // schemas" list (Settings > API) or PostgREST will return 404 here.
  function schemaFrom(table){ return sb.from(table); }  // public.<table>
  function fetchRemoteState(){
    if(!sb) return Promise.resolve(null);
    return schemaFrom('app_state').select('data').eq('workspace','construction').maybeSingle()
      .then(function(r){
        if(r.error) throw r.error;
        return r.data ? r.data.data : null;
      });
  }
  function pushRemoteState(state){
    if(!sb) return Promise.resolve();
    return schemaFrom('app_state').upsert({ workspace:'construction', data: state, updated_at: new Date().toISOString() }, { onConflict:'workspace' })
      .then(function(r){ if(r.error) throw r.error; });
  }

  function safeSegment(value){ return String(value || 'unknown').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 100); }
  function uploadDocument(entityType, entityId, file){
    if(!sb || mode !== 'connected') return Promise.reject(new Error('Supabase Storage is not connected'));
    var path = ['construction', safeSegment(entityType), safeSegment(entityId), Date.now() + '-' + safeSegment(file.name)].join('/');
    return sb.storage.from('construction-documents').upload(path, file, { contentType:file.type, upsert:false }).then(function(result){
      if(result.error) throw result.error;
      return schemaFrom('document_attachments').insert({ entity_type:entityType, entity_id:String(entityId), storage_path:path, original_name:file.name, mime_type:file.type, byte_size:file.size }).select().single();
    }).then(function(result){
      if(result.error) throw result.error;
      return sb.storage.from('construction-documents').createSignedUrl(path, 3600).then(function(signed){
        if(signed.error) throw signed.error;
        return { id:result.data.id, name:file.name, size:file.size, type:file.type, uploadedAt:result.data.uploaded_at, storagePath:path, url:signed.data.signedUrl, storage:'supabase' };
      });
    });
  }
  function deleteDocument(file){
    if(!sb || mode !== 'connected' || !file || !file.storagePath) return Promise.resolve();
    return schemaFrom('document_attachments').update({deleted_at:new Date().toISOString()}).eq('storage_path',file.storagePath).then(function(meta){
      if(meta.error) throw meta.error;
      return sb.storage.from('construction-documents').remove([file.storagePath]);
    }).then(function(result){ if(result && result.error) throw result.error; });
  }
  function getDocumentUrl(file){
    if(!sb || mode !== 'connected' || !file || !file.storagePath) return Promise.resolve(file && (file.url || file.data));
    return sb.storage.from('construction-documents').createSignedUrl(file.storagePath, 3600).then(function(result){
      if(result.error) throw result.error;
      return result.data.signedUrl;
    });
  }

  var api = {
    mode: function(){ return mode; },
    isReady: function(){ return mode !== 'booting'; },
    on: function(evt, fn){ if(listeners[evt]) listeners[evt].push(fn); },
    get: function(){ return cache || readLocal() || {}; },
    set: function(next){
      cache = next;
      writeLocal(next);
      if(mode === 'connected' || mode === 'migrating'){
        pushRemoteState(next).catch(function(err){ emit('sync-error', err); });
      }
    },
    uploadDocument: uploadDocument,
    deleteDocument: deleteDocument,
    getDocumentUrl: getDocumentUrl,
    log: function(cat, action, msg){
      // Local buffer stays as-is -- the existing STORE.log in app.js already
      // handles this. In connected mode we additionally fire an audit insert.
      if(mode === 'connected' && sb){
        schemaFrom('audit_log').insert({
          workspace:'construction', category:cat, action:action, message:msg,
          at: new Date().toISOString()
        }).then(function(r){ if(r && r.error) emit('sync-error', r.error); });
      }
    },
    migrateFromLocal: function(){
      if(mode !== 'migrating') return Promise.reject(new Error('Not in migrating mode'));
      var snap = readLocal();
      if(!snap) return Promise.resolve({ migrated:0 });
      return pushRemoteState(snap).then(function(){
        try{ localStorage.setItem(MIGRATED_KEY, new Date().toISOString()); }catch(e){}
        try{ localStorage.removeItem(MIGRATING_KEY); }catch(e){}
        setMode('connected');
        return { migrated:1 };
      });
    }
  };

  function init(){
    cache = readLocal();
    // honour an explicit dual-write flag set by the Settings UI
    var migrating = false;
    try{ migrating = !!localStorage.getItem(MIGRATING_KEY); }catch(e){}

    fetchConfig().then(function(cfg){
      // Accept both the uppercase convention (SUPABASE_URL/_ANON_KEY) and
      // the camelCase convention (supabaseUrl/supabaseAnonKey) because the
      // deployed /api/public-config function may follow either depending
      // on which Pages Function definition won the last deploy.
      var url = cfg && (cfg.SUPABASE_URL || cfg.supabaseUrl);
      var anonKey = cfg && (cfg.SUPABASE_ANON_KEY || cfg.supabaseAnonKey);
      if(!url || !anonKey){ setMode('fallback'); return; }
      return loadSdk().then(function(sdk){
        sb = sdk.createClient(url, anonKey, {
          auth:{ persistSession:true, autoRefreshToken:true }
        });
        return ensureAnonymousSession(sb).then(function(){
          setMode(migrating ? 'migrating' : 'connected');
          // Warm the local cache from remote on connect so the UI has fresh data.
          if(!migrating) return fetchRemoteState().then(function(remote){
            if(remote){ cache = remote; writeLocal(remote); }
          });
        });
      }).catch(function(err){
        emit('sync-error', err);
        setMode('fallback');
      });
    }).catch(function(){ setMode('fallback'); });
  }

  // Expose
  window.AppStore = api;
  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
