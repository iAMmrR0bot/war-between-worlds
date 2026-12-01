/* app-modules.js — built by build_deploy.py from sb.js, auth.js, merchant.js, integrity.js, online.js, in page order.
 * Each module runs in its own function (its own "use strict" prologue survives) and its own try,
 * so one failing module cannot stop the next: the isolation separate <script> tags give. */
/* ---- sb.js ---- */
try { (function () {
/* sb.js — WAR BETWEEN WORLDS · Supabase client transport (WBW-WIRE)
 * Minimal fetch-based GoTrue + PostgREST client. Public anon key only —
 * RLS is the boundary. Session in localStorage 'wbw_sb_session_v1'.
 * Failures from auth helpers resolve {ok:false,...}; rpc/select throw
 * an Error carrying .status/.code/.body so callers can map WBWxx codes.
 */
(function (global) {
  'use strict';
  var CONFIG = {
    url: 'https://qhcsnngvsdhaesrixaro.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFoY3Nubmd2c2RoYWVzcml4YXJvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwNTQ5NDksImV4cCI6MjExMTYzMDk0OX0.SWDRK_WytS0-F3b2DMfH-MCab9cUvee3uVF6QZT7zf4',
    runnerUrl: 'https://qhcsnngvsdhaesrixaro.supabase.co/functions/v1/runner'
  };
  var STORE_KEY = 'wbw_sb_session_v1';
  var listeners = [];
  function load() { try { var r = global.localStorage.getItem(STORE_KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function save(s) {
    try { if (s) global.localStorage.setItem(STORE_KEY, JSON.stringify(s)); else global.localStorage.removeItem(STORE_KEY); } catch (e) {}
    listeners.slice().forEach(function (cb) { try { cb(s); } catch (e) {} });
  }
  function session() { return load(); }
  function getUser() { var s = load(); return s ? s.user : null; }
  function setSession(j) {
    if (!j || !j.access_token) return null;
    var s = { access_token: j.access_token, refresh_token: j.refresh_token || null,
      expires_at: j.expires_at || (j.expires_in ? Math.floor(Date.now() / 1000) + j.expires_in : null),
      user: j.user || null };
    save(s); return s;
  }
  function headers(extra) {
    var s = load(); var h = { apikey: CONFIG.anonKey, 'Content-Type': 'application/json' };
    h.Authorization = 'Bearer ' + (s && s.access_token ? s.access_token : CONFIG.anonKey);
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }
  function errFrom(status, body, text) {
    var msg = (body && (body.message || body.msg || body.error_description || body.error)) || text || ('HTTP ' + status);
    var e = new Error(msg); e.status = status; e.body = body || null;
    e.code = body && (body.code || body.error) || null; return e;
  }
  async function raw(path, opts, isRetry) {
    opts = opts || {};
    var res = await fetch(CONFIG.url + path, { method: opts.method || 'GET', headers: headers(opts.headers), body: opts.body != null ? JSON.stringify(opts.body) : undefined });
    var text = await res.text(); var body = null; try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
    if (res.status === 401 && !isRetry && load() && load().refresh_token && path.indexOf('/auth/v1/') !== 0) {
      var r = await refresh(); if (r && r.ok) return raw(path, opts, true);
    }
    if (!res.ok) {
      /* Item 35: report failed requests (status + path only — never bodies,
         headers, or tokens) to the client's error hook when one is live. */
      try { if (typeof window !== 'undefined' && window.WBW_REPORT_ERROR) window.WBW_REPORT_ERROR({ kind: 'fetch', message: 'request failed: ' + res.status + ' ' + String(path).split('?')[0], stack: null }); } catch (e) {}
      throw errFrom(res.status, body, text);
    }
    return body;
  }
  async function authCall(path, body) {
    try { var j = await raw(path, { method: 'POST', body: body }, true); return { ok: true, data: j }; }
    catch (e) { return { ok: false, error: (e.body && (e.body.code || e.body.error)) || 'auth-error', message: e.message, status: e.status }; }
  }
  async function requestOtp(email, opts) {
    opts = opts || {};
    var body = { email: email, shouldCreateUser: opts.create !== false };
    if (opts.data) body.data = opts.data;
    var r = await authCall('/auth/v1/otp', body);
    return r.ok ? { ok: true } : r;
  }
  async function verifyOtp(email, token) {
    var r = await authCall('/auth/v1/verify', { email: email, token: String(token), type: 'email' });
    if (!r.ok) return r;
    var s = setSession(r.data); return { ok: true, session: s, user: s ? s.user : null };
  }
  async function signInPassword(email, password) { // test harness only — shipped UI is OTP-only
    var r = await authCall('/auth/v1/token?grant_type=password', { email: email, password: password });
    if (!r.ok) return r;
    var s = setSession(r.data); return { ok: true, session: s, user: s ? s.user : null };
  }
  async function refresh() {
    var s = load(); if (!s || !s.refresh_token) return { ok: false, error: 'no-session' };
    var r = await authCall('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh_token });
    if (!r.ok) { save(null); return r; }
    var ns = setSession(r.data); return { ok: true, session: ns, user: ns ? ns.user : null };
  }
  async function signOut() {
    try { await raw('/auth/v1/logout', { method: 'POST' }, true); } catch (e) {}
    save(null); return { ok: true };
  }
  function rpc(name, args) { return raw('/rest/v1/rpc/' + name, { method: 'POST', body: args || {} }); }
  function insert(table, row) { return raw('/rest/v1/' + table, { method: 'POST', body: row, headers: { Prefer: 'return=minimal' } }); }
  function select(path) { return raw('/rest/v1/' + path, { method: 'GET' }); }
  // Default (minimal) return: profiles uses column-level grants, and a
  // representation return demands SELECT on the returned row (403).
  function update(path, body) { return raw('/rest/v1/' + path, { method: 'PATCH', body: body }); }
  function onAuthChange(cb) { listeners.push(cb); return function () { listeners = listeners.filter(function (x) { return x !== cb; }); }; }
  global.WBW_SB = { config: CONFIG, url: CONFIG.url, anonKey: CONFIG.anonKey, session: session, getUser: getUser,
    requestOtp: requestOtp, verifyOtp: verifyOtp, signInPassword: signInPassword, refresh: refresh,
    signOut: signOut, rpc: rpc, select: select, update: update, insert: insert, onAuthChange: onAuthChange, _setSession: setSession };
})(typeof window !== 'undefined' ? window : globalThis);

}).call(this); } catch (e) { setTimeout(function () { throw e; }); }
/* ---- auth.js ---- */
try { (function () {
/*
 * auth.js — WAR BETWEEN WORLDS · THE FRONT DOOR (standalone module)
 *
 * The login-first account gate (FLOW.md, "Accounts, RECORD, Tournaments",
 * Tom 2026-11-29): account + email activation up front, NO guest path —
 * the record is claimed from the first game. Email is the identity anchor;
 * "Remember this device" keeps the session on the phone; the account
 * display name set here is the name every game uses (FLOW.md name
 * resolution: profile display name, else the general's name).
 *
 * Self-contained: no external assets, no backend, no emoji in the chrome.
 * Exposes window.WBW_AUTH with a single mount() entry point, in the same
 * shape as arcade.js / merchant.js. ALL auth truth lives behind a host
 * auth adapter (contract in auth-notes.md); this file ships a
 * localStorage-backed DEMO adapter implementing the same contract, so the
 * whole flow is playable today and Firebase Auth (BACKEND.md) drops in by
 * replacing the adapter only. The demo adapter is a STUB, not security:
 * it says so on screen wherever it matters.
 *
 * Storage discipline is PERSISTENCE.md's: every record carries a schema
 * version, migrations are transform-only and idempotent, and corrupt
 * state is copied to a timestamped backup key — never wiped.
 */
(function (global) {
  'use strict';

  var VERSION = '1.0.0';

  /* ------------------------------------------------------------------ *
   * Constants
   * ------------------------------------------------------------------ */
  var SCHEMA = 1;                          // demo-adapter record schema
  var DEFAULT_STORE_KEY = 'wbw_auth_v1';   // demo adapter's own record
  var DEFAULT_BUNDLE_KEY = 'wbw_cache_v1'; // the client's device cache
  var RESEND_COOLDOWN_MS = 45 * 1000;      // activation/reset resend gate
  var CODE_TTL_MS = 15 * 60 * 1000;        // a code lives 15 minutes
  var MIN_PASSWORD = 8;
  var MAX_NAME = 24;

  /* ------------------------------------------------------------------ *
   * Storage — same adapter contract as arcade.js / merchant.js:
   *   Storage-like: { getItem(key) -> string|null, setItem(key, string) }
   *   Simple:       { get(key) -> string|null,     set(key, string) }
   * ------------------------------------------------------------------ */
  function memoryStore() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; }
    };
  }

  function defaultStore() {
    try {
      var ls = global.localStorage;
      if (!ls) return memoryStore();
      var probe = '__wbwauth_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return ls;
    } catch (e) {
      return memoryStore();
    }
  }

  function normaliseStore(adapter) {
    if (!adapter) return defaultStore();
    if (typeof adapter.getItem === 'function' && typeof adapter.setItem === 'function') return adapter;
    if (typeof adapter.get === 'function' && typeof adapter.set === 'function') {
      return {
        getItem: function (k) { var v = adapter.get(k); return v == null ? null : String(v); },
        setItem: function (k, v) { adapter.set(k, String(v)); },
        removeItem: function (k) { if (typeof adapter.remove === 'function') adapter.remove(k); }
      };
    }
    return defaultStore();
  }

  /* ------------------------------------------------------------------ *
   * Small utilities
   * ------------------------------------------------------------------ */
  function fnv1a(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16);
  }

  /* DEMO ONLY. This is an obfuscation scramble so the stub never stores a
   * plaintext password in localStorage; it is NOT a password hash and
   * protects nothing. The real adapter is Firebase Auth (BACKEND.md),
   * which never lets a password touch this code's storage at all. */
  function demoPwDigest(email, pw) {
    return 'demo$' + fnv1a(email + '::' + pw) + '$' + fnv1a(pw + '::' + email + '::wbw');
  }

  function uidFor(email) { return 'u_' + fnv1a(email); }

  function normaliseEmail(email) { return String(email == null ? '' : email).trim().toLowerCase(); }

  function validateEmail(email) {
    var e = normaliseEmail(email);
    if (!e) return 'Enter your email address.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return "That email doesn't look complete — it needs an @ and a domain.";
    return null;
  }

  function validatePassword(pw) {
    if (!pw) return 'Enter a password.';
    if (String(pw).length < MIN_PASSWORD) return 'Passwords need at least ' + MIN_PASSWORD + ' characters.';
    return null;
  }

  function validateDisplayName(name) {
    var n = String(name == null ? '' : name).trim();
    if (!n) return 'Enter a name, or skip and fight under your general\u2019s name.';
    if (n.length < 2) return 'Names need at least 2 characters.';
    if (n.length > MAX_NAME) return 'Names top out at ' + MAX_NAME + ' characters.';
    return null;
  }

  function makeCode(rng) {
    var n = Math.floor(rng() * 1000000);
    var s = String(n);
    while (s.length < 6) s = '0' + s;
    return s;
  }

  function publicUser(rec) {
    if (!rec) return null;
    return { uid: rec.uid, email: rec.email, displayName: rec.displayName || '', activated: !!rec.activated };
  }

  function errResult(error, extra) {
    var r = { ok: false, error: error };
    if (extra) for (var k in extra) r[k] = extra[k];
    return r;
  }

  /* ------------------------------------------------------------------ *
   * The device-cache bundle (wbw_cache_v1) — session DISPLAY copy only.
   *
   * The client's bundle (client.js syncBundle) carries the player's own
   * state for recovery. Auth adds one field, `auth`, holding only what a
   * screen may show: { schema, email, displayName, signedInAt }. NEVER a
   * token, never a session secret — the bundle is a display copy, the
   * same rule GOLD.md sets for cached gold. Other fields are preserved
   * untouched; a corrupt bundle is backed up first (PERSISTENCE.md),
   * never silently wiped.
   * ------------------------------------------------------------------ */
  function syncBundleAuth(store, bundleKey, displayOrNull) {
    try {
      var raw = store.getItem(bundleKey);
      var bundle = null;
      if (raw != null) {
        try {
          bundle = JSON.parse(raw);
          if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) bundle = null;
        } catch (e) { bundle = null; }
        if (bundle === null) {
          try { store.setItem(bundleKey + '__backup.' + Date.now(), raw); } catch (e2) {}
          bundle = {};
        }
      } else {
        bundle = {};
      }
      if (typeof bundle.schema !== 'number') bundle.schema = 2; // client's LS_SCHEMA
      bundle.auth = displayOrNull;
      bundle.updatedAt = Date.now();
      store.setItem(bundleKey, JSON.stringify(bundle));
    } catch (e) { /* the bundle is a copy; failing to write it loses nothing */ }
  }

  /* ================================================================== *
   * THE DEMO ADAPTER
   *
   * localStorage-backed, schema-versioned, implementing the full host
   * adapter contract (auth-notes.md). Accounts, pending codes and a
   * remembered session live in ONE record under `storeKey`:
   *
   *   { schema: 1,
   *     accounts: { [emailLower]: { uid, email, pwDigest, displayName,
   *                                 activated, createdAt } },
   *     pending:  { [emailLower]: { code, kind, sentAt, expiresAt } },
   *     session:  { email, remember: true, issuedAt } | null }
   *
   * A session created with remember=false is kept in this instance's
   * memory ONLY — a fresh adapter over the same store (a new visit)
   * cannot restore it. That is the honest local model of
   * session-vs-local persistence (BACKEND.md: Firebase Auth persistence
   * modes make the same distinction server-side).
   * ================================================================== */
  function createDemoAdapter(options) {
    options = options || {};
    var store = normaliseStore(options.storage);
    var storeKey = options.storageKey || DEFAULT_STORE_KEY;
    var bundleKey = options.bundleKey || DEFAULT_BUNDLE_KEY;
    var rng = typeof options.rng === 'function' ? options.rng : Math.random;
    var now = typeof options.now === 'function' ? options.now : function () { return Date.now(); };
    var cooldownMs = typeof options.resendCooldownMs === 'number' ? options.resendCooldownMs : RESEND_COOLDOWN_MS;
    var codeTtlMs = typeof options.codeTtlMs === 'number' ? options.codeTtlMs : CODE_TTL_MS;
    var memSession = null; // remember=false sessions live here, and only here

    function emptyRecord() { return { schema: SCHEMA, accounts: {}, pending: {}, session: null }; }

    function migrate(rec) {
      // Transform-only, idempotent (PERSISTENCE.md §2). v1 is current;
      // future versions add a step here and bump SCHEMA.
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null;
      if (typeof rec.schema !== 'number') return null;
      if (rec.schema > SCHEMA) return null; // written by a newer build — not ours to mangle
      if (!rec.accounts || typeof rec.accounts !== 'object') rec.accounts = {};
      if (!rec.pending || typeof rec.pending !== 'object') rec.pending = {};
      if (!('session' in rec)) rec.session = null;
      rec.schema = SCHEMA;
      return rec;
    }

    function load() {
      var raw = null;
      try { raw = store.getItem(storeKey); } catch (e) { return emptyRecord(); }
      if (raw == null) return emptyRecord();
      var rec = null;
      try { rec = migrate(JSON.parse(raw)); } catch (e) { rec = null; }
      if (rec === null) {
        // Corrupt or foreign state: back the raw bytes up under a
        // timestamped key, leave the original in place until the next
        // successful save, and start from a clean signed-out record.
        try { store.setItem(storeKey + '__backup.' + now(), raw); } catch (e) {}
        return emptyRecord();
      }
      return rec;
    }

    function save(rec) {
      rec.schema = SCHEMA;
      try { store.setItem(storeKey, JSON.stringify(rec)); } catch (e) {}
    }

    function bundleSync(rec) {
      var sess = memSession || rec.session;
      if (sess && rec.accounts[sess.email]) {
        var u = publicUser(rec.accounts[sess.email]);
        syncBundleAuth(store, bundleKey, { schema: 1, email: u.email, displayName: u.displayName, signedInAt: sess.issuedAt || now() });
      } else {
        syncBundleAuth(store, bundleKey, null);
      }
    }

    function issueCode(rec, email, kind) {
      var pending = rec.pending[email];
      var t = now();
      if (pending && pending.kind === kind && t - pending.sentAt < cooldownMs) {
        return errResult('cooldown', { retryAfterMs: cooldownMs - (t - pending.sentAt) });
      }
      var code = makeCode(rng);
      rec.pending[email] = { code: code, kind: kind, sentAt: t, expiresAt: t + codeTtlMs };
      save(rec);
      // demoCode is returned ONLY by this stub, so the UI can show the
      // player their code on screen (there is no mail server). A real
      // adapter never returns it — see auth-notes.md.
      return { ok: true, demoCode: code };
    }

    function checkCode(rec, email, kind, code) {
      var pending = rec.pending[email];
      if (!pending || pending.kind !== kind) return errResult('no-code');
      if (now() > pending.expiresAt) { delete rec.pending[email]; save(rec); return errResult('code-expired'); }
      if (String(code).trim() !== pending.code) return errResult('bad-code');
      delete rec.pending[email];
      return { ok: true };
    }

    function startSession(rec, email, remember) {
      var sess = { email: email, remember: !!remember, issuedAt: now() };
      if (remember) { rec.session = sess; memSession = null; }
      else { memSession = sess; rec.session = null; }
      save(rec);
      bundleSync(rec);
      return publicUser(rec.accounts[email]);
    }

    function sessionUser(rec) {
      var sess = memSession || rec.session;
      if (!sess) return null;
      var acct = rec.accounts[sess.email];
      if (!acct || !acct.activated) return null;
      return publicUser(acct);
    }

    var adapter = {
      demo: true,

      createAccount: function (email, pw, opts) {
        email = normaliseEmail(email);
        var eErr = validateEmail(email); if (eErr) return Promise.resolve(errResult('invalid-email', { message: eErr }));
        var pErr = validatePassword(pw); if (pErr) return Promise.resolve(errResult('weak-password', { message: pErr }));
        var rec = load();
        var existing = rec.accounts[email];
        if (existing) {
          if (existing.activated) return Promise.resolve(errResult('email-taken'));
          // #34: the UI answers email-taken-unactivated by sending the
          // activation code, and activating starts a session — so this is
          // a sign-in door and must verify the password like signIn does.
          if (existing.pwDigest !== demoPwDigest(email, String(pw))) return Promise.resolve(errResult('bad-password'));
          return Promise.resolve(errResult('email-taken-unactivated'));
        }
        rec.accounts[email] = {
          uid: uidFor(email), email: email, pwDigest: demoPwDigest(email, String(pw)),
          displayName: '', activated: false, createdAt: now()
        };
        save(rec);
        var sent = issueCode(rec, email, 'activation');
        if (!sent.ok) return Promise.resolve(sent);
        return Promise.resolve({ ok: true, demoCode: sent.demoCode, user: publicUser(rec.accounts[email]) });
      },

      sendActivation: function (email) {
        email = normaliseEmail(email);
        var rec = load();
        if (!rec.accounts[email]) return Promise.resolve(errResult('no-account'));
        if (rec.accounts[email].activated) return Promise.resolve(errResult('already-activated'));
        return Promise.resolve(issueCode(rec, email, 'activation'));
      },

      verifyActivation: function (email, code, opts) {
        email = normaliseEmail(email);
        var rec = load();
        var acct = rec.accounts[email];
        if (!acct) return Promise.resolve(errResult('no-account'));
        if (acct.activated) return Promise.resolve(errResult('already-activated'));
        var chk = checkCode(rec, email, 'activation', code);
        if (!chk.ok) { save(rec); return Promise.resolve(chk); }
        acct.activated = true;
        save(rec);
        var user = startSession(rec, email, opts && opts.remember);
        return Promise.resolve({ ok: true, user: user });
      },

      signIn: function (email, pw, opts) {
        email = normaliseEmail(email);
        var rec = load();
        var acct = rec.accounts[email];
        if (!acct) return Promise.resolve(errResult('no-account'));
        if (acct.pwDigest !== demoPwDigest(email, String(pw == null ? '' : pw))) return Promise.resolve(errResult('bad-password'));
        if (!acct.activated) return Promise.resolve(errResult('not-activated', { user: publicUser(acct) }));
        var user = startSession(rec, email, opts && opts.remember);
        return Promise.resolve({ ok: true, user: user });
      },

      sendReset: function (email) {
        email = normaliseEmail(email);
        var rec = load();
        if (!rec.accounts[email]) return Promise.resolve(errResult('no-account'));
        return Promise.resolve(issueCode(rec, email, 'reset'));
      },

      verifyReset: function (email, code, newPw) {
        email = normaliseEmail(email);
        var pErr = validatePassword(newPw); if (pErr) return Promise.resolve(errResult('weak-password', { message: pErr }));
        var rec = load();
        var acct = rec.accounts[email];
        if (!acct) return Promise.resolve(errResult('no-account'));
        var chk = checkCode(rec, email, 'reset', code);
        if (!chk.ok) { save(rec); return Promise.resolve(chk); }
        acct.pwDigest = demoPwDigest(email, String(newPw));
        save(rec);
        // A password change signs the account out everywhere local:
        // the next move is a fresh sign-in with the new password.
        if (memSession && memSession.email === email) memSession = null;
        if (rec.session && rec.session.email === email) { rec.session = null; save(rec); }
        bundleSync(rec);
        return Promise.resolve({ ok: true });
      },

      setDisplayName: function (name) {
        var rec = load();
        var sess = memSession || rec.session;
        if (!sess) return Promise.resolve(errResult('no-session'));
        var acct = rec.accounts[sess.email];
        if (!acct) return Promise.resolve(errResult('no-session'));
        var nErr = validateDisplayName(name); if (nErr) return Promise.resolve(errResult('bad-name', { message: nErr }));
        acct.displayName = String(name).trim();
        save(rec);
        bundleSync(rec);
        return Promise.resolve({ ok: true, user: publicUser(acct) });
      },

      restoreSession: function () {
        var rec = load();
        return Promise.resolve(sessionUser(rec) ? { ok: true, user: sessionUser(rec) } : null);
      },

      signOut: function () {
        var rec = load();
        memSession = null;
        rec.session = null;
        save(rec);
        bundleSync(rec);
        return Promise.resolve({ ok: true });
      }
    };
    return adapter;
  }

  /* ================================================================== *
   * THE SCREENS
   *
   * No flavor lines under headers (Tom's copy rule, 2026-11-29: invented
   * taglines/winks are not authorized — headers stand alone; every label,
   * button and error stays dead clear and straight-faced. Portrait phone, one viewport, no page
   * scroll — the card is the whole world until you're signed in.
   * ================================================================== */
  var CSS_TEXT = [
    '.wbwa{max-width:430px;margin:0 auto;box-sizing:border-box;',
    'font-family:var(--font-body,\'Alegreya\',Georgia,serif);color:var(--cream,#efe6cc);',
    '-webkit-tap-highlight-color:transparent}',
    '.wbwa *{box-sizing:border-box}',
    '.wbwa-card{background:linear-gradient(180deg,var(--ink-navy2,#0e1226),var(--ink-navy,#0a0d1d));',
    'border:2px solid var(--bronze,#8a6d2f);border-radius:12px;padding:22px 20px 20px;',
    'box-shadow:0 6px 24px rgba(0,0,0,.55)}',
    '.wbwa-game{font-family:var(--font-display,\'Cinzel Decorative\',serif);font-weight:700;',
    'text-align:center;font-size:21px;letter-spacing:1px;color:var(--gold-hi,#f0c75e);',
    'text-shadow:0 1px 0 #ffe9a3,0 2px 0 #7a5c14,0 3px 0 #3d2d08,0 5px 6px #000;margin:0 0 2px}',
    '.wbwa-title{font-family:var(--font-head,\'Cinzel\',serif);font-weight:700;text-align:center;',
    'font-size:15px;letter-spacing:3px;color:var(--parchment,#e9dcba);margin:6px 0 4px}',
    '.wbwa-flavor{text-align:center;font-style:italic;font-size:13.5px;color:var(--cream-dim,#b3a888);margin:0 0 16px}',
    '.wbwa-demo{border:1px dashed var(--bronze-hi,#c9a44a);border-radius:8px;padding:8px 10px;',
    'font-size:12.5px;text-align:center;color:var(--gold-hi,#f0c75e);margin:0 0 14px;',
    'font-family:var(--font-head,\'Cinzel\',serif);letter-spacing:.4px}',
    '.wbwa-demo b{color:#fff3c4}',
    '.wbwa-tabs{display:flex;gap:8px;margin:0 0 16px}',
    '.wbwa-tab{flex:1;min-height:44px;border-radius:8px;border:2px solid var(--bronze-dk,#5d4a1e);',
    'background:linear-gradient(180deg,#2b2110,#1d1608);color:var(--cream-dim,#b3a888);',
    'font-family:var(--font-head,\'Cinzel\',serif);font-weight:600;font-size:12.5px;letter-spacing:1.5px;cursor:pointer}',
    '.wbwa-tab.on{border-color:var(--gold,#d4af37);color:#ffe9a3;background:linear-gradient(180deg,#54431a,#33270c)}',
    '.wbwa-label{display:block;font-family:var(--font-head,\'Cinzel\',serif);font-size:11px;',
    'letter-spacing:2px;color:var(--cream-dim,#b3a888);margin:14px 0 6px}',
    '.wbwa-input{width:100%;min-height:50px;border-radius:8px;border:2px solid var(--bronze-dk,#5d4a1e);',
    'background:#0d0f1f;color:var(--cream,#efe6cc);padding:10px 12px;font-size:16px;',
    'font-family:var(--font-body,\'Alegreya\',Georgia,serif)}',
    '.wbwa-input:focus{outline:none;border-color:var(--gold,#d4af37)}',
    '.wbwa-code{text-align:center;font-size:26px;letter-spacing:10px;font-family:var(--font-head,\'Cinzel\',serif);font-weight:700}',
    '.wbwa-code.bad{border-color:#b0413e;animation:wbwa-shake .3s}',
    '@keyframes wbwa-shake{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}',
    '.wbwa-remember{display:flex;align-items:flex-start;gap:10px;margin:16px 0 4px;cursor:pointer}',
    '.wbwa-remember input{width:22px;height:22px;margin:1px 0 0;accent-color:var(--gold,#d4af37);flex:none}',
    '.wbwa-remember .wbwa-rt{font-family:var(--font-head,\'Cinzel\',serif);font-size:12.5px;letter-spacing:1.2px;color:var(--parchment,#e9dcba)}',
    '.wbwa-remember .wbwa-rs{display:block;font-size:12.5px;color:var(--cream-dim,#b3a888);margin-top:2px}',
    '.wbwa-primary{width:100%;min-height:52px;margin-top:18px;border-radius:9px;cursor:pointer;',
    'border:2px solid var(--bronze,#8a6d2f);background:linear-gradient(180deg,#54431a,#33270c);',
    'color:#ffe9a3;font-family:var(--font-head,\'Cinzel\',serif);font-weight:700;font-size:14.5px;letter-spacing:2px}',
    '.wbwa-primary:disabled{opacity:.45;cursor:default}',
    '.wbwa-ghost{width:100%;min-height:48px;margin-top:10px;border-radius:9px;cursor:pointer;',
    'border:2px solid var(--bronze-dk,#5d4a1e);background:linear-gradient(180deg,#2b2110,#1d1608);',
    'color:var(--cream,#efe6cc);font-family:var(--font-head,\'Cinzel\',serif);font-weight:600;font-size:13px;letter-spacing:1.5px}',
    '.wbwa-ghost:disabled{opacity:.45;cursor:default}',
    '.wbwa-link{display:block;margin:14px auto 0;background:none;border:none;cursor:pointer;',
    'color:var(--gold-hi,#f0c75e);font-size:14px;font-family:var(--font-body,\'Alegreya\',Georgia,serif);',
    'text-decoration:underline;text-underline-offset:3px;padding:6px}',
    '.wbwa-error{display:none;border:1px solid #b0413e;background:rgba(176,65,62,.14);border-radius:8px;',
    'padding:9px 11px;font-size:14px;color:#f0b3ae;margin:14px 0 0}',
    '.wbwa-error.show{display:block}',
    '.wbwa-notice{display:none;border:1px solid var(--bronze,#8a6d2f);background:rgba(212,175,55,.1);',
    'border-radius:8px;padding:9px 11px;font-size:14px;color:var(--parchment,#e9dcba);margin:14px 0 0}',
    '.wbwa-notice.show{display:block}',
    '.wbwa-body{font-size:15px;line-height:1.45;margin:0 0 4px}',
    '.wbwa-body b{color:var(--parchment,#e9dcba)}',
    '.wbwa-who{text-align:center;margin:8px 0 2px}',
    '.wbwa-who .wbwa-name{font-family:var(--font-head,\'Cinzel\',serif);font-weight:700;font-size:19px;',
    'letter-spacing:1px;color:var(--gold-hi,#f0c75e)}',
    '.wbwa-who .wbwa-mail{font-size:13.5px;color:var(--cream-dim,#b3a888)}'
  ].join('');

  var styleInjected = false;
  function injectStyle(doc) {
    if (styleInjected) return;
    styleInjected = true;
    var st = doc.createElement('style');
    st.textContent = CSS_TEXT;
    (doc.head || doc.body || doc.documentElement).appendChild(st);
  }

  /* Error codes -> plain language. Dead clear, no jokes (TONE.md:
   * errors are load-bearing chrome). */
  var ERROR_TEXT = {
    'no-account': 'No account uses that email yet. Create one first.',
    'bad-password': "That password doesn't match this account.",
    'email-taken': 'That email already has an account. Sign in instead.',
    'bad-code': "That code doesn't match. Check the email and try again.",
    'no-code': 'No live code for that email. Send a fresh one.',
    'code-expired': 'That code has expired. Send a fresh one.',
    'cooldown': 'A code was just sent. Wait for the timer before resending.',
    'already-activated': 'That account is already activated. Sign in.',
    'no-session': 'You are signed out. Sign in again.',
    'send-failed': 'We could not send the code — email delivery is not fully set up yet. Try again later.',
    'adapter': 'Something failed on our side of the gate. Try again.'
  };
  function errorText(res) {
    if (res && res.message) return res.message;
    return ERROR_TEXT[res && res.error] || ERROR_TEXT.adapter;
  }

  function mount(container, options) {
    options = options || {};
    var doc = (container && container.ownerDocument) || global.document;
    if (!doc) throw new Error('WBW_AUTH.mount: no document available');
    injectStyle(doc);

    var adapter = options.adapter || createDemoAdapter({
      storage: options.storage, storageKey: options.storageKey,
      bundleKey: options.bundleKey, rng: options.rng, now: options.now,
      resendCooldownMs: options.resendCooldownMs, codeTtlMs: options.codeTtlMs
    });
    var nowFn = typeof options.now === 'function' ? options.now : function () { return Date.now(); };
    var destroyed = false;
    var timer = null;

    var state = {
      screen: 'boot',        // boot | auth | activate | name | signedin | reset-email | reset-code
      mode: 'signin',        // auth screen: signin | create
      user: null,
      email: '',             // carried between screens
      remember: true,
      nameMode: 'setup',     // name screen: setup (first run) | edit
      lastDemoCode: null,    // demo adapter only — shown as a DEV hint
      resendAt: 0,           // ms epoch when resend unlocks
      notice: null,
      busy: false
    };

    function emit(name, detail) {
      if (typeof options.onEvent === 'function') {
        try { options.onEvent(name, detail || {}); } catch (e) {}
      }
    }

    /* ----- tiny DOM helpers (createElement/textContent only, so the
     * module runs against a plain DOM stub headlessly) ----- */
    function el(tag, cls, text) {
      var n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    }
    function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
    function stopTimer() { if (timer !== null) { global.clearInterval(timer); timer = null; } }

    var root = el('div', 'wbwa');
    container.appendChild(root);

    function errorBox(parent) {
      var box = el('div', 'wbwa-error');
      box.setAttribute('role', 'alert');
      parent.appendChild(box);
      return {
        show: function (msg) { box.textContent = msg; box.classList.add('show'); },
        hide: function () { box.textContent = ''; box.classList.remove('show'); }
      };
    }
    function noticeBox(parent) {
      var box = el('div', 'wbwa-notice');
      parent.appendChild(box);
      if (state.notice) { box.textContent = state.notice; box.classList.add('show'); }
      return box;
    }
    function header(parent, title, flavor) {
      parent.appendChild(el('div', 'wbwa-game', 'WAR BETWEEN WORLDS'));
      parent.appendChild(el('div', 'wbwa-title', title));
      if (flavor) parent.appendChild(el('p', 'wbwa-flavor', flavor));
    }
    function demoPlaque(parent, code) {
      if (!adapter.demo) return;
      var p = el('div', 'wbwa-demo');
      var line = 'DEMO BUILD — accounts live on this device only.';
      if (code) line += ' Your code is ';
      p.textContent = line;
      if (code) { var b = el('b', null, code); p.appendChild(b); }
      parent.appendChild(p);
    }
    function field(parent, label, input) {
      parent.appendChild(el('label', 'wbwa-label', label));
      parent.appendChild(input);
      return input;
    }
    function textInput(type, autocomplete, value) {
      var i = el('input', 'wbwa-input');
      i.type = type;
      if (autocomplete) i.setAttribute('autocomplete', autocomplete);
      if (value) i.value = value;
      return i;
    }

    /* ---------------- screen: sign in / create ---------------- */
    function renderAuth() {
      stopTimer();
      state.screen = 'auth';
      clear(root);
      var card = el('div', 'wbwa-card');
      root.appendChild(card);
      header(card, state.mode === 'create' ? 'CREATE ACCOUNT' : 'SIGN IN');
      demoPlaque(card, null);

      var tabs = el('div', 'wbwa-tabs');
      var tabIn = el('button', 'wbwa-tab' + (state.mode === 'signin' ? ' on' : ''), 'SIGN IN');
      var tabNew = el('button', 'wbwa-tab' + (state.mode === 'create' ? ' on' : ''), 'CREATE ACCOUNT');
      tabIn.addEventListener('click', function () { state.mode = 'signin'; state.notice = null; renderAuth(); });
      tabNew.addEventListener('click', function () { state.mode = 'create'; state.notice = null; renderAuth(); });
      tabs.appendChild(tabIn); tabs.appendChild(tabNew);
      card.appendChild(tabs);

      var notice = noticeBox(card);
      var emailIn = field(card, 'EMAIL', textInput('email', 'email', state.email));
      var pwIn = field(card, 'PASSWORD', textInput('password', state.mode === 'create' ? 'new-password' : 'current-password', ''));

      var rem = el('label', 'wbwa-remember');
      var remBox = el('input');
      remBox.type = 'checkbox';
      remBox.checked = state.remember;
      remBox.addEventListener('change', function () { state.remember = !!remBox.checked; });
      var remText = el('span');
      remText.appendChild(el('span', 'wbwa-rt', 'REMEMBER THIS DEVICE'));
      remText.appendChild(el('span', 'wbwa-rs', 'Stay signed in on this phone. Leave it off on a shared device.'));
      rem.appendChild(remBox); rem.appendChild(remText);
      card.appendChild(rem);

      var errs = errorBox(card);
      var btn = el('button', 'wbwa-primary', state.mode === 'create' ? 'CREATE ACCOUNT' : 'SIGN IN');
      card.appendChild(btn);

      var forgot = el('button', 'wbwa-link', 'Forgot password?');
      forgot.addEventListener('click', function () {
        state.email = emailIn.value.trim();
        state.notice = null;
        renderResetEmail();
      });
      card.appendChild(forgot);

      btn.addEventListener('click', function () {
        if (state.busy) return;
        errs.hide();
        var email = emailIn.value;
        state.email = email.trim();
        var eErr = validateEmail(email);
        if (eErr) { errs.show(eErr); return; }
        var pErr = validatePassword(pwIn.value);
        if (pErr) { errs.show(pErr); return; }
        state.busy = true; btn.disabled = true;
        var call = state.mode === 'create'
          ? adapter.createAccount(email, pwIn.value, { remember: state.remember })
          : adapter.signIn(email, pwIn.value, { remember: state.remember });
        Promise.resolve(call).then(function (res) {
          state.busy = false; btn.disabled = false;
          if (!res || !res.ok) {
            var code = res && res.error;
            if (code === 'not-activated' || code === 'email-taken-unactivated') {
              state.lastDemoCode = null;
              state.notice = 'This account still needs its activation code.';
              emit('needs-activation', { email: state.email });
              return Promise.resolve(adapter.sendActivation(state.email)).then(function (sent) {
                if (sent && sent.demoCode) state.lastDemoCode = sent.demoCode;
                if (sent && !sent.ok && sent.error === 'cooldown') state.resendAt = nowFn() + (sent.retryAfterMs || 0);
                renderActivate();
              });
            }
            if (code === 'email-taken') { state.mode = 'signin'; }
            errs.show(errorText(res));
            if (code === 'email-taken') renderAuthWithError(errs, res);
            return;
          }
          if (state.mode === 'create') {
            if (res.demoCode) state.lastDemoCode = res.demoCode;
            state.notice = null;
            emit('account-created', { email: state.email });
            renderActivate();
          } else {
            state.user = res.user;
            emit('signed-in', { user: res.user });
            afterSignedIn();
          }
        }).catch(function () { state.busy = false; btn.disabled = false; errs.show(ERROR_TEXT.adapter); });
      });
    }
    // email-taken flips the tab to SIGN IN; re-render but keep the error visible
    function renderAuthWithError(prevErrs, res) {
      var msg = errorText(res);
      renderAuth();
      var box = root.querySelector('.wbwa-error');
      if (box) { box.textContent = msg; box.classList.add('show'); }
    }

    /* ---------------- screen: email activation ---------------- */
    function renderActivate() {
      stopTimer();
      state.screen = 'activate';
      clear(root);
      var card = el('div', 'wbwa-card');
      root.appendChild(card);
      header(card, 'CHECK YOUR EMAIL');
      noticeBox(card);
      var body = el('p', 'wbwa-body');
      body.textContent = 'We sent a 6-digit code to ';
      body.appendChild(el('b', null, state.email));
      body.appendChild(doc.createTextNode('. It expires in 15 minutes.'));
      card.appendChild(body);
      demoPlaque(card, state.lastDemoCode);

      var codeIn = field(card, 'ACTIVATION CODE', textInput('numeric', 'one-time-code', ''));
      codeIn.classList.add('wbwa-code');
      codeIn.setAttribute('inputmode', 'numeric');
      codeIn.setAttribute('maxlength', '6');
      var errs = errorBox(card);
      var btn = el('button', 'wbwa-primary', 'ACTIVATE');
      card.appendChild(btn);
      var resend = el('button', 'wbwa-ghost', 'RESEND CODE');
      card.appendChild(resend);
      var back = el('button', 'wbwa-link', 'Back to sign in');
      back.addEventListener('click', function () { state.notice = null; renderAuth(); });
      card.appendChild(back);

      wireResend(resend, function () { return adapter.sendActivation(state.email); });

      btn.addEventListener('click', function () {
        if (state.busy) return;
        errs.hide(); codeIn.classList.remove('bad');
        var code = codeIn.value.trim();
        if (!/^\d{6}$/.test(code)) { errs.show('Enter the 6-digit code from the email.'); codeIn.classList.add('bad'); return; }
        state.busy = true; btn.disabled = true;
        Promise.resolve(adapter.verifyActivation(state.email, code, { remember: state.remember })).then(function (res) {
          state.busy = false; btn.disabled = false;
          if (!res || !res.ok) { errs.show(errorText(res)); codeIn.classList.add('bad'); codeIn.value = ''; return; }
          state.user = res.user;
          state.lastDemoCode = null;
          emit('activated', { user: res.user });
          emit('signed-in', { user: res.user });
          afterSignedIn();
        }).catch(function () { state.busy = false; btn.disabled = false; errs.show(ERROR_TEXT.adapter); });
      });
    }

    /* ---------------- shared resend wiring (cooldown) ---------------- */
    function wireResend(btn, sendFn) {
      function paint() {
        var left = state.resendAt - nowFn();
        if (left > 0) {
          btn.disabled = true;
          btn.textContent = 'RESEND IN ' + Math.ceil(left / 1000) + 's';
        } else {
          btn.disabled = false;
          btn.textContent = 'RESEND CODE';
        }
      }
      paint();
      stopTimer();
      timer = global.setInterval(function () { if (!destroyed) paint(); }, 500);
      btn.addEventListener('click', function () {
        if (state.busy || state.resendAt > nowFn()) return;
        state.busy = true;
        Promise.resolve(sendFn()).then(function (res) {
          state.busy = false;
          if (res && !res.ok && res.error === 'cooldown') {
            state.resendAt = nowFn() + (res.retryAfterMs || 0);
            paint();
            return;
          }
          if (!res || !res.ok) {
            var box = root.querySelector('.wbwa-error');
            if (box) { box.textContent = errorText(res); box.classList.add('show'); }
            return;
          }
          if (res.demoCode) state.lastDemoCode = res.demoCode;
          state.resendAt = nowFn() + RESEND_COOLDOWN_MS;
          // Re-render so the fresh demo hint + restarted countdown show;
          // the new screen's wireResend paints from state.resendAt.
          if (state.screen === 'activate') renderActivate(); else renderResetCode();
        }).catch(function () { state.busy = false; });
      });
    }

    /* ---------------- after sign-in routing ---------------- */
    function afterSignedIn() {
      if (state.user && !state.user.displayName) { state.nameMode = 'setup'; renderName(); }
      else renderSignedIn();
    }

    /* ---------------- screen: display name ---------------- */
    function renderName() {
      stopTimer();
      state.screen = 'name';
      clear(root);
      var card = el('div', 'wbwa-card');
      root.appendChild(card);
      header(card, 'DISPLAY NAME');
      var nameIn = field(card, 'YOUR NAME IN THE LEDGER', textInput('text', 'nickname', state.user ? state.user.displayName : ''));
      var errs = errorBox(card);
      var btn = el('button', 'wbwa-primary', 'SAVE NAME');
      card.appendChild(btn);
      if (state.nameMode === 'setup') {
        var skip = el('button', 'wbwa-ghost', 'SKIP FOR NOW');
        skip.addEventListener('click', function () {
          state.notice = null;
          emit('display-name-skipped', { user: state.user });
          renderSignedIn();
        });
        card.appendChild(skip);
        var note = el('p', 'wbwa-flavor', 'Skip, and you fight under your general\u2019s name until you set one.');
        note.style.marginTop = '12px';
        card.appendChild(note);
      } else {
        var cancel = el('button', 'wbwa-ghost', 'CANCEL');
        cancel.addEventListener('click', function () { renderSignedIn(); });
        card.appendChild(cancel);
      }
      btn.addEventListener('click', function () {
        if (state.busy) return;
        errs.hide();
        var nErr = validateDisplayName(nameIn.value);
        if (nErr) { errs.show(nErr); return; }
        if (typeof adapter.setDisplayName !== 'function') { errs.show(ERROR_TEXT.adapter); return; }
        state.busy = true; btn.disabled = true;
        Promise.resolve(adapter.setDisplayName(nameIn.value)).then(function (res) {
          state.busy = false; btn.disabled = false;
          if (!res || !res.ok) { errs.show(errorText(res)); return; }
          state.user = res.user;
          state.notice = null;
          emit('display-name', { user: res.user });
          renderSignedIn();
        }).catch(function () { state.busy = false; btn.disabled = false; errs.show(ERROR_TEXT.adapter); });
      });
    }

    /* ---------------- screen: signed in ---------------- */
    function renderSignedIn() {
      stopTimer();
      state.screen = 'signedin';
      clear(root);
      var card = el('div', 'wbwa-card');
      root.appendChild(card);
      header(card, 'SIGNED IN', null);
      demoPlaque(card, null);
      var who = el('div', 'wbwa-who');
      who.appendChild(el('div', 'wbwa-name', (state.user && state.user.displayName) || 'Unnamed General'));
      who.appendChild(el('div', 'wbwa-mail', state.user ? state.user.email : ''));
      card.appendChild(who);
      if (state.user && !state.user.displayName) {
        var note = el('p', 'wbwa-flavor', 'No display name yet — in battle you answer to your general\u2019s name.');
        note.style.marginTop = '10px';
        card.appendChild(note);
      }
      var cont = el('button', 'wbwa-primary', 'CONTINUE');
      cont.addEventListener('click', function () { emit('continue', { user: state.user }); });
      card.appendChild(cont);
      var rename = el('button', 'wbwa-ghost', state.user && state.user.displayName ? 'CHANGE NAME' : 'SET YOUR NAME');
      rename.addEventListener('click', function () { state.nameMode = 'edit'; renderName(); });
      card.appendChild(rename);
      var out = el('button', 'wbwa-link', 'Sign out');
      out.addEventListener('click', function () {
        Promise.resolve(adapter.signOut()).then(function () {
          state.user = null;
          state.notice = null;
          emit('signed-out', {});
          renderAuth();
        });
      });
      card.appendChild(out);
    }

    /* ---------------- screens: forgot password ---------------- */
    function renderResetEmail() {
      stopTimer();
      state.screen = 'reset-email';
      clear(root);
      var card = el('div', 'wbwa-card');
      root.appendChild(card);
      header(card, 'FORGOT PASSWORD', 'It happens to generals. It is, statistically, the most human thing you will do today.');
      demoPlaque(card, null);
      var emailIn = field(card, 'EMAIL', textInput('email', 'email', state.email));
      var errs = errorBox(card);
      var btn = el('button', 'wbwa-primary', 'SEND RESET CODE');
      card.appendChild(btn);
      var back = el('button', 'wbwa-link', 'Back to sign in');
      back.addEventListener('click', function () { renderAuth(); });
      card.appendChild(back);
      btn.addEventListener('click', function () {
        if (state.busy) return;
        errs.hide();
        var eErr = validateEmail(emailIn.value);
        if (eErr) { errs.show(eErr); return; }
        state.email = emailIn.value.trim();
        state.busy = true; btn.disabled = true;
        Promise.resolve(adapter.sendReset(state.email)).then(function (res) {
          state.busy = false; btn.disabled = false;
          if (!res || !res.ok) {
            if (res && res.error === 'cooldown') { state.resendAt = nowFn() + (res.retryAfterMs || 0); renderResetCode(); return; }
            errs.show(errorText(res)); return;
          }
          if (res.demoCode) state.lastDemoCode = res.demoCode;
          state.resendAt = nowFn() + RESEND_COOLDOWN_MS;
          renderResetCode();
        }).catch(function () { state.busy = false; btn.disabled = false; errs.show(ERROR_TEXT.adapter); });
      });
    }

    function renderResetCode() {
      stopTimer();
      state.screen = 'reset-code';
      clear(root);
      var card = el('div', 'wbwa-card');
      root.appendChild(card);
      header(card, 'SET A NEW PASSWORD', null);
      var body = el('p', 'wbwa-body');
      body.textContent = 'We sent a 6-digit code to ';
      body.appendChild(el('b', null, state.email));
      body.appendChild(doc.createTextNode('.'));
      card.appendChild(body);
      demoPlaque(card, state.lastDemoCode);
      var codeIn = field(card, 'RESET CODE', textInput('numeric', 'one-time-code', ''));
      codeIn.classList.add('wbwa-code');
      codeIn.setAttribute('inputmode', 'numeric');
      codeIn.setAttribute('maxlength', '6');
      var pwIn = field(card, 'NEW PASSWORD', textInput('password', 'new-password', ''));
      var errs = errorBox(card);
      var btn = el('button', 'wbwa-primary', 'SET PASSWORD');
      card.appendChild(btn);
      var resend = el('button', 'wbwa-ghost', 'RESEND CODE');
      card.appendChild(resend);
      var back = el('button', 'wbwa-link', 'Back to sign in');
      back.addEventListener('click', function () { state.lastDemoCode = null; renderAuth(); });
      card.appendChild(back);
      wireResend(resend, function () { return adapter.sendReset(state.email); });
      btn.addEventListener('click', function () {
        if (state.busy) return;
        errs.hide(); codeIn.classList.remove('bad');
        var code = codeIn.value.trim();
        if (!/^\d{6}$/.test(code)) { errs.show('Enter the 6-digit code from the email.'); codeIn.classList.add('bad'); return; }
        var pErr = validatePassword(pwIn.value);
        if (pErr) { errs.show(pErr); return; }
        state.busy = true; btn.disabled = true;
        Promise.resolve(adapter.verifyReset(state.email, code, pwIn.value)).then(function (res) {
          state.busy = false; btn.disabled = false;
          if (!res || !res.ok) { errs.show(errorText(res)); if (res && (res.error === 'bad-code' || res.error === 'code-expired')) codeIn.classList.add('bad'); return; }
          state.lastDemoCode = null;
          state.mode = 'signin';
          state.notice = 'Password changed. Sign in with the new one.';
          emit('reset-done', { email: state.email });
          renderAuth();
        }).catch(function () { state.busy = false; btn.disabled = false; errs.show(ERROR_TEXT.adapter); });
      });
    }

    /* ---------------- boot: restore, then route ---------------- */
    function refresh() {
      if (destroyed) return;
      Promise.resolve(adapter.restoreSession()).then(function (res) {
        if (destroyed) return;
        if (res && res.user) {
          state.user = res.user;
          if (state.screen === 'boot' || state.screen === 'auth') afterSignedIn();
          else if (state.screen === 'signedin') renderSignedIn();
        } else if (state.screen === 'boot') {
          renderAuth();
        }
      }).catch(function () { if (!destroyed && state.screen === 'boot') renderAuth(); });
    }
    refresh();

    var instance = {
      el: root,
      version: VERSION,
      getUser: function () { return state.user; },
      getScreen: function () { return state.screen; },
      refresh: refresh,
      signOut: function () {
        return Promise.resolve(adapter.signOut()).then(function () {
          state.user = null; state.notice = null;
          emit('signed-out', {});
          if (!destroyed) renderAuth();
        });
      },
      destroy: function () {
        destroyed = true;
        stopTimer();
        if (root.parentNode) root.parentNode.removeChild(root);
      }
    };
    return instance;
  }

  /* ================================================================== *
   * THE SUPABASE ADAPTER (WBW-WIRE) — passwordless OTP mapping over
   * WBW_SB (sb.js). Password fields the UI collects are accepted and
   * IGNORED: Supabase email OTP is the only credential. Expected
   * failures RESOLVE {ok:false,error} — never reject (auth-notes.md).
   * ================================================================== */
  function createSupabaseAdapter() {
    function sb() { return global.WBW_SB; }
    function fail(error, message) { var r = { ok: false, error: error }; if (message) r.message = message; return Promise.resolve(r); }
    function mapOtpErr(r, kind) {
      var m = String((r && r.message) || '');
      if ((r && r.status === 500) || /sending.*email|magic link email/i.test(m)) return errResult('send-failed', { message: 'We could not send the code — email delivery is not fully set up yet. Try again later.' });
      if (/signups not allowed|user not found|not allowed/i.test(m)) return errResult('no-account');
      if (/expired/i.test(m)) return errResult('code-expired');
      if (/invalid|token/i.test(m)) return errResult(kind === 'verify' ? 'bad-code' : 'adapter', { message: m });
      if (r && r.status === 429) return errResult('cooldown', { retryAfterMs: 45000 });
      return errResult('adapter', { message: m || undefined });
    }
    function fetchProfile(uid, email) {
      return sb().select('profiles?select=id,username,display_name&id=eq.' + encodeURIComponent(uid)).then(function (rows) {
        var p = rows && rows[0];
        return { uid: uid, email: email || '', displayName: (p && p.display_name) || '', activated: true, username: (p && p.username) || '' };
      }).catch(function () { return { uid: uid, email: email || '', displayName: '', activated: true }; });
    }
    function userFromSession() {
      var s = sb().session(); if (!s || !s.user) return Promise.resolve(null);
      return fetchProfile(s.user.id, s.user.email).then(function (u) { return { ok: true, user: u }; });
    }
    return {
      demo: false, supabase: true,
      createAccount: function (email, pw, opts) {
        email = normaliseEmail(email);
        var data = {}; if (opts && opts.username) data.username = opts.username; if (opts && opts.displayName) data.display_name = opts.displayName;
        return sb().requestOtp(email, { create: true, data: data }).then(function (r) {
          if (!r.ok) return mapOtpErr(r);
          return { ok: true, user: { uid: '', email: email, displayName: '', activated: false } };
        }).catch(function (e) { return errResult('adapter', { message: String(e && e.message || e) }); });
      },
      sendActivation: function (email) {
        return sb().requestOtp(normaliseEmail(email), { create: false }).then(function (r) { return r.ok ? { ok: true } : mapOtpErr(r); }).catch(function () { return errResult('adapter'); });
      },
      verifyActivation: function (email, code) {
        return sb().verifyOtp(normaliseEmail(email), code).then(function (r) {
          if (!r.ok) return mapOtpErr(r, 'verify');
          return userFromSession();
        }).catch(function () { return errResult('adapter'); });
      },
      signIn: function (email) {
        email = normaliseEmail(email);
        return sb().requestOtp(email, { create: false }).then(function (r) {
          if (!r.ok) return mapOtpErr(r);
          // Passwordless: a code is on its way; the module routes to the code screen on not-activated.
          return errResult('not-activated', { user: { uid: '', email: email, displayName: '', activated: false } });
        }).catch(function () { return errResult('adapter'); });
      },
      sendReset: function (email) {
        return sb().requestOtp(normaliseEmail(email), { create: false }).then(function (r) { return r.ok ? { ok: true } : mapOtpErr(r); }).catch(function () { return errResult('adapter'); });
      },
      verifyReset: function (email, code, newPassword) { // newPassword accepted and ignored — OTP is the credential
        return sb().verifyOtp(normaliseEmail(email), code).then(function (r) {
          if (!r.ok) return mapOtpErr(r, 'verify');
          return sb().signOut().then(function () { return { ok: true }; });
        }).catch(function () { return errResult('adapter'); });
      },
      setDisplayName: function (name) {
        var s = sb().session(); if (!s || !s.user) return fail('no-session');
        var n = String(name == null ? '' : name).trim();
        var nErr = validateDisplayName(n); if (nErr) return fail('bad-name', nErr);
        var uid = s.user.id, email = s.user.email;
        return sb().update('profiles?id=eq.' + encodeURIComponent(uid), { display_name: n }).then(function () {
          return sb().rpc('claim_username', { p_username: n }).catch(function () { return null; }); // best-effort only
        }).then(function () { return fetchProfile(uid, email).then(function (u) { return { ok: true, user: u }; }); })
          .catch(function (e) { return errResult('adapter', { message: String(e && e.message || e) }); });
      },
      getVacation: function () { // Addendum C: profiles.vacation, owner-writable (migration 0013)
        var s = sb().session(); if (!s || !s.user) return fail('no-session');
        return sb().select('profiles?select=vacation&id=eq.' + encodeURIComponent(s.user.id)).then(function (rows) {
          return { ok: true, vacation: !!(rows && rows[0] && rows[0].vacation) };
        }).catch(function (e) { return errResult('adapter', { message: String(e && e.message || e) }); });
      },
      setVacation: function (on) {
        var s = sb().session(); if (!s || !s.user) return fail('no-session');
        return sb().update('profiles?id=eq.' + encodeURIComponent(s.user.id), { vacation: !!on }).then(function () {
          return { ok: true, vacation: !!on };
        }).catch(function (e) { return errResult('adapter', { message: String(e && e.message || e) }); });
      },
      restoreSession: function () {
        var s = sb().session(); if (!s) return Promise.resolve(null);
        var expired = s.expires_at && (s.expires_at * 1000 < Date.now() + 30000);
        var ready = expired ? sb().refresh().then(function (r) { return r.ok ? true : false; }) : Promise.resolve(true);
        return ready.then(function (ok) { return ok ? userFromSession() : null; }).catch(function () { return null; });
      },
      signOut: function () { return sb().signOut().then(function () { return { ok: true }; }).catch(function () { return { ok: true }; }); }
    };
  }

  var api = {
    version: VERSION,
    mount: mount,
    createDemoAdapter: createDemoAdapter,
    createSupabaseAdapter: createSupabaseAdapter,
    RESEND_COOLDOWN_MS: RESEND_COOLDOWN_MS,
    CODE_TTL_MS: CODE_TTL_MS,
    _validateEmail: validateEmail,
    _validatePassword: validatePassword,
    _validateDisplayName: validateDisplayName,
    _normaliseEmail: normaliseEmail
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.WBW_AUTH = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

}).call(this); } catch (e) { setTimeout(function () { throw e; }); }
/* ---- merchant.js ---- */
try { (function () {
/*
 * merchant.js — WAR BETWEEN WORLDS · THE MUSTY MERCHANT + THE MUSTY MARKET
 * (standalone module)
 *
 * The shop and the joke market, in one self-contained file, built to the
 * same pattern as arcade.js: no external assets, no backend, no emoji in
 * the chrome. Exposes window.WBW_MERCHANT with a single mount() entry.
 *
 * Sources of truth (this module implements, never re-decides):
 *   MERCHANT.md  — the man, his voice (§3), the shop surface, haggling (§4.1),
 *                  the GRIMY THEME (§6), tiers & FRESH GOODS (§7).
 *   GOLD.md §1.5 — the catalog and prices (slots, colors, backgrounds,
 *                  sound packs, music packs, regalia).
 *   GOLD.md §8   — THE MUSTY MARKET: listings, spreads, caps, bonds, the
 *                  lock-until-sell rule. Screen title: INVEST IN YOUR FUTURE.
 *   SIZING.md §1 — the haggle curve, implemented EXACTLY:
 *                  p(z) = clip(0.30 + 0.12z, 0.05, 0.65); win = 15% discount
 *                  (discount floored), lose = +8% price rise (rise ceiled);
 *                  population EV −1.09%.
 *   FLOW.md      — HOW GOLD WORKS explainer text; the Merchant tile lives
 *                  LOW on the modes screen (host's job, see merchant-notes.md).
 *
 * The module NEVER keeps its own gold truth. A host wallet adapter owns
 * the balance, ownership and equips; a host quotes table owns market
 * prices. With neither, the module runs in a clearly-labeled DEMO MODE
 * (stub wallet, chalkboard quotes) so the stall can be walked through.
 *
 * Tone (Tom, 2026-11-29): goofy but smart — Fallout-vendor satire at the
 * counter, deadpan financial-news parody on the ticker. The jokes never
 * touch the numbers: every price, cap and split renders plainly.
 */
(function (global) {
  'use strict';

  var VERSION = '1.0.0';
  var DEFAULT_STORAGE_KEY = 'wbw.merchant.v1';
  var DEMO_STARTER_GRANT = 500; // GOLD.md §1.2

  /* ------------------------------------------------------------------ *
   * Catalog — GOLD.md §1.5, verbatim prices. kind: 'slot' | 'color' |
   * 'background' | 'sound' | 'music' | 'regalia'. equipSlot is the key
   * the loadout is stored under (one equipped per key).
   * ------------------------------------------------------------------ */
  var TIERS = {
    Common:    { min: 150,  max: 450,  tag: 'STAINED TAG' },
    Rare:      { min: 600,  max: 1200, tag: 'WAX-RED TAG' },
    Legendary: { min: 2000, max: 3500, tag: 'GOLD-LEAF TAG' }
  };

  var CATALOG = [
    /* §1.5.1 slot clothing & accessories (general-specific) */
    { id: 'mild-cadet',       name: 'Mild Cadet',                                  general: 'Spice Cadet',  kind: 'slot', slot: 'HAT',       tier: 'Common',    price: 250,  joke: 'Helmet now holds exactly one (1) bell pepper' },
    { id: 'sunday-best',      name: 'Sunday Best (Still Dripping)',                general: 'Mr Ick',       kind: 'slot', slot: 'ACCESSORY', tier: 'Common',    price: 300,  joke: 'Bow tie, questionable sheen' },
    { id: 'off-duty-biosis',  name: 'Off-Duty Biosis',                             general: 'General Biosis', kind: 'slot', slot: 'TOP',     tier: 'Common',    price: 350,  joke: 'Tank top, still saluting' },
    { id: 'bow-tie-suspended', name: 'Bow Tie, Suspended Within',                  general: 'Gloop',        kind: 'slot', slot: 'ACCESSORY', tier: 'Common',    price: 350,  joke: 'It floats. Everything floats' },
    { id: 'desert-formal',    name: 'Desert Formal',                               general: 'Camel Hand',   kind: 'slot', slot: 'HAT',       tier: 'Common',    price: 400,  joke: 'Fez and monocle on the hand' },
    { id: 'duchess-disguise', name: 'The Duchess Disguise',                        general: 'Lord Lipstick', kind: 'slot', slot: 'HAT',      tier: 'Common',    price: 400,  joke: 'Hat, veil, teacup raised' },
    { id: 'humble-peasant',   name: 'Humble Peasant Disguise (Nobody Is Fooled)',  general: 'GluteNunray',  kind: 'slot', slot: 'TOP',       tier: 'Common',    price: 450,  joke: 'Burlap over unmistakable viceroy robes' },
    { id: 'last-call-tommy',  name: 'Last Call Tommy',                             general: 'Gin Tommy',    kind: 'slot', slot: 'TOP',       tier: 'Common',    price: 450,  joke: 'Sleeves rolled, tie loosened, glass high' },
    { id: 'bigger-bowl',      name: 'Bigger Bowl Energy',                          general: 'Bob the Fish', kind: 'slot', slot: 'BOTTOM',    tier: 'Rare',      price: 700,  joke: 'An ornate bowl with columns' },
    { id: 'great-escape',     name: 'The Great Escape',                            general: 'ConX',         kind: 'slot', slot: 'TOP',       tier: 'Rare',      price: 800,  joke: 'Stripes, obviously' },
    { id: 'scuba-bob',        name: 'Scuba Bob',                                   general: 'Bob the Fish', kind: 'slot', slot: 'HAT',       tier: 'Rare',      price: 900,  joke: 'Tiny mask and snorkel. He has seen things' },
    { id: 'tiny-crown',       name: 'A Tiny Crown, Also Floating',                 general: 'Gloop',        kind: 'slot', slot: 'HAT',       tier: 'Rare',      price: 900,  joke: 'Do not ask about the crown either' },
    { id: 'twice-medals',     name: 'Twice The Medals',                            general: 'General Biosis', kind: 'slot', slot: 'ACCESSORY', tier: 'Rare',    price: 1000, joke: 'Medals awarded to the medals, twice' },
    { id: 'hazmat-couture',   name: 'Hazmat Couture',                              general: 'Mr Ick',       kind: 'slot', slot: 'TOP',       tier: 'Rare',      price: 1000, joke: 'Full suit, sash, plunger scepter' },
    { id: 'rainy-day-robes',  name: "Viceroy's Rainy-Day Robes",                   general: 'GluteNunray',  kind: 'slot', slot: 'TOP',       tier: 'Rare',      price: 1200, joke: 'The same robes, but the gold trim has gold trim' },
    { id: 'ball-chain',       name: 'Ball & Chain, Polished',                      general: 'ConX',         kind: 'slot', slot: 'ACCESSORY', tier: 'Legendary', price: 2000, joke: 'Buffed to a mirror shine; he checks his teeth in it' },
    { id: 'other-glove',      name: 'The Other Glove',                             general: 'Camel Hand',   kind: 'slot', slot: 'ACCESSORY', tier: 'Legendary', price: 2200, joke: 'A second, smaller hand, riding the first' },
    { id: 'second-teacup',    name: 'A Second, Larger Teacup',                     general: 'Lord Lipstick', kind: 'slot', slot: 'ACCESSORY', tier: 'Legendary', price: 2500, joke: 'The first teacup is inside it' },
    { id: 'ghost-pepper',     name: 'Ghost Pepper Protocol',                       general: 'Spice Cadet',  kind: 'slot', slot: 'HAT',       tier: 'Legendary', price: 2500, joke: 'Faint smoke wisp rising from the helmet at all times' },
    { id: 'victory-tux',      name: 'The Victory Tux',                             general: 'Gin Tommy',    kind: 'slot', slot: 'TOP',       tier: 'Legendary', price: 3000, joke: 'Tuxedo, crooked bow tie, worn like a threat' },
    /* §1.5.2 piece colors (account-wide) */
    { id: 'color-steel-silver', name: 'Steel Silver',  hex: '#9AA5B1', kind: 'color', tier: 'Common',    price: 300,  joke: 'The color of a sword that has seen paperwork' },
    { id: 'color-leather-brown', name: 'Leather Brown', hex: '#7A4A21', kind: 'color', tier: 'Common',   price: 350,  joke: 'Smells faintly of saddle. It is paint' },
    { id: 'color-bone-white', name: 'Bone White',      hex: '#EDE6D6', kind: 'color', tier: 'Rare',      price: 800,  joke: 'Harvested from only the most cooperative bones' },
    { id: 'color-deep-navy', name: 'Deep Navy',        hex: '#232B6B', kind: 'color', tier: 'Rare',      price: 800,  joke: 'Dark enough to hold a grudge in' },
    { id: 'color-plum-wine', name: 'Plum Wine',        hex: '#7A1F3D', kind: 'color', tier: 'Rare',      price: 900,  joke: 'Aged in a barrel that was previously a plum' },
    { id: 'color-magenta',   name: 'Magenta',          hex: '#E545A0', kind: 'color', tier: 'Legendary', price: 2000, joke: 'Visible from two worlds away. Three, on a clear night' },
    { id: 'color-onyx',      name: 'Onyx',             hex: '#17171C', kind: 'color', tier: 'Legendary', price: 2000, joke: 'Black, but with a lawyer' },
    { id: 'color-old-gold',  name: 'Old Gold',         hex: '#C9A227', kind: 'color', tier: 'Legendary', price: 2500, joke: 'Not new gold. Old gold. It has stories and a smell' },
    /* §1.5.3 profile backgrounds (account-wide, one equipped) */
    { id: 'bg-mud-season',      name: 'Mud Season',                                kind: 'background', tier: 'Common',    price: 250,  joke: 'A damp field, a distant army, weather happening' },
    { id: 'bg-council-chamber', name: 'The Council Chamber (Borrowed)',            kind: 'background', tier: 'Common',    price: 400,  joke: 'The clean war-room, nicer than you deserve' },
    { id: 'bg-flooded-basement', name: 'The Flooded Basement',                     kind: 'background', tier: 'Rare',      price: 800,  joke: "His corner, behind your general. It smells correct" },
    { id: 'bg-dragon-flyover',  name: 'Dragon Flyover',                            kind: 'background', tier: 'Rare',      price: 1100, joke: 'Old Kingdoms sky, wings mid-frame, nobody looking up' },
    { id: 'bg-queens-tunnel',   name: "The Queen's Own Tunnel",                    kind: 'background', tier: 'Legendary', price: 2400, joke: 'Colony depths, gloam-lit, hail her quietly' },
    { id: 'bg-victory-painted', name: 'Victory, Painted From Memory (Exaggerated)', kind: 'background', tier: 'Legendary', price: 3200, joke: 'You are taller in it. Everyone is taller in it. The dragon is also you' },
    /* §1.5.4 sound packs */
    { id: 'snd-pebbles',     name: 'Pebbles In A Bucket',        kind: 'sound', pack: 'Dice',      tier: 'Common',    price: 300,  joke: 'His bucket. It has range' },
    { id: 'snd-horns',       name: 'Standard Issue Horns',       kind: 'sound', pack: 'Character', tier: 'Common',    price: 400,  joke: 'The regulation sting set, slightly flat' },
    { id: 'snd-bone-yard',   name: 'Bone Yard Clatter',          kind: 'sound', pack: 'Dice',      tier: 'Rare',      price: 800,  joke: 'Carved-bone rolls; pairs with the Bone Dice skin' },
    { id: 'snd-glass-brass', name: 'Glass & Brass',              kind: 'sound', pack: 'Character', tier: 'Rare',      price: 900,  joke: 'Per general. Gin Tommy: martini-glass chime under brass' },
    { id: 'snd-bronze-bells', name: 'Bronze Bells Of The Deep',  kind: 'sound', pack: 'Dice',      tier: 'Legendary', price: 2200, joke: 'Cast-bronze tolls; every roll a small ceremony' },
    { id: 'snd-full-choir',  name: 'The Full Choir Of Himself', kind: 'sound', pack: 'Character', tier: 'Legendary', price: 2400, joke: 'Per general. Biosis: every sting sung by Biosis, in harmony, twice' },
    /* §1.5.5 music packs */
    { id: 'mus-tavern',    name: 'Goofy Tavern',          kind: 'music', ctx: 'MENU',   tier: 'Common',    price: 350,  joke: 'Tavern loop, 100 BPM. Someone is always almost falling off a stool' },
    { id: 'mus-galaxy',    name: 'Galaxy Ambient',        kind: 'music', ctx: 'MENU',   tier: 'Common',    price: 450,  joke: 'Galaxy loop, 70 BPM. The stars hum in a key nobody picked' },
    { id: 'mus-council',   name: 'War Council',           kind: 'music', ctx: 'MENU',   tier: 'Rare',      price: 800,  joke: 'War-room loop, 85 BPM. Decisions sound better at this tempo' },
    { id: 'mus-herald',    name: 'The Herald Set',        kind: 'music', ctx: 'BATTLE', tier: 'Rare',      price: 900,  joke: 'Victory, defeat and tournament fanfares. Personal audio only' },
    { id: 'mus-tension',   name: 'Battle Tension',        kind: 'music', ctx: 'BATTLE', tier: 'Rare',      price: 1000, joke: 'Battle loop, 110 BPM. Your heartbeat has been consulted' },
    { id: 'mus-reprise',   name: "The Champion's Reprise", kind: 'music', ctx: 'BATTLE', tier: 'Legendary', price: 2400, joke: 'Personal anthem loop + coronation fanfare. The window piece of music packs' },
    /* §1.5.6 regalia */
    { id: 'reg-laurel',    name: 'Bronze Laurel',          kind: 'regalia', sub: 'Frame',    tier: 'Common',    price: 300,  joke: 'Avatar frame, laurel in aged bronze' },
    { id: 'reg-rivets',    name: 'Parchment & Rivets',     kind: 'regalia', sub: 'Frame',    tier: 'Common',    price: 300,  joke: 'Avatar frame, ledger-page corners' },
    { id: 'reg-bone-dice', name: 'Bone Dice',              kind: 'regalia', sub: 'Dice skin', tier: 'Rare',     price: 600,  joke: 'Your dice render as carved bone in the dice overlay' },
    { id: 'reg-bronze-dice', name: 'Bronze Dice',          kind: 'regalia', sub: 'Dice skin', tier: 'Rare',     price: 900,  joke: 'Your dice render as cast bronze, heavy thunk' },
    { id: 'reg-gold-leaf', name: "Champion's Gold Leaf",   kind: 'regalia', sub: 'Frame',    tier: 'Legendary', price: 2500, joke: 'Avatar frame in full gold leaf — the flex slot' }
  ];

  var CATEGORIES = [
    { id: 'HAT',        label: 'HATS' },
    { id: 'TOP',        label: 'TOPS' },
    { id: 'BOTTOM',     label: 'BOTTOMS' },
    { id: 'ACCESSORY',  label: 'ACCESSORIES' },
    { id: 'background', label: 'BACKGROUNDS' },
    { id: 'color',      label: 'COLORS' },
    { id: 'sound',      label: 'SOUND PACKS' },
    { id: 'music',      label: 'MUSIC PACKS' },
    { id: 'regalia',    label: 'REGALIA' }
  ];

  function catalogItem(id) {
    for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].id === id) return CATALOG[i];
    return null;
  }

  function equipSlotOf(item) {
    if (!item) return null;
    if (item.kind === 'slot') return item.slot;
    if (item.kind === 'background') return 'BACKGROUND';
    if (item.kind === 'color') return 'COLOR';
    if (item.kind === 'sound') return item.pack === 'Dice' ? 'SOUND_DICE' : 'SOUND_CHAR';
    if (item.kind === 'music') return item.ctx === 'MENU' ? 'MUSIC_MENU' : 'MUSIC_BATTLE';
    if (item.kind === 'regalia') return item.sub === 'Frame' ? 'FRAME' : 'DICE_SKIN';
    return null;
  }

  function itemsForCategory(catId) {
    return CATALOG.filter(function (it) {
      if (catId === 'HAT' || catId === 'TOP' || catId === 'BOTTOM' || catId === 'ACCESSORY') {
        return it.kind === 'slot' && it.slot === catId;
      }
      return it.kind === catId;
    });
  }

  /* ------------------------------------------------------------------ *
   * THE MUSTY MARKET — GOLD.md §8.1 listings. spread is the FULL spread;
   * ask = mid × (1 + s/2), bid = mid × (1 − s/2). Bonds carry daily to
   * the spendable balance. Bond spreads are not published in §8.1; the
   * stall uses 1.0% and merchant-notes.md flags it as assumed.
   * ------------------------------------------------------------------ */
  var LISTINGS = [
    { id: 'AAPL', name: 'Apples',                    kind: 'equity', anchor: 100, drift: -0.0002, vol: 0.015, spread: 0.020, kappa: 0.020, flavor: 'Fruit. The original handheld device' },
    { id: 'BTC',  name: 'Blockchainmail',            kind: 'equity', anchor: 250, drift: -0.0008, vol: 0.060, spread: 0.045, kappa: 0.015, flavor: 'Mail, but on a chain. The chain is the product' },
    { id: 'NVDA', name: 'Potato Chips',              kind: 'equity', anchor: 180, drift: -0.0005, vol: 0.035, spread: 0.030, kappa: 0.020, flavor: 'Chips. Not those chips. The edible kind. Probably' },
    { id: 'DRGN', name: 'Dragon Freight',            kind: 'equity', anchor: 60,  drift: -0.0006, vol: 0.045, spread: 0.035, kappa: 0.020, flavor: 'Old Kingdoms logistics. Cargo arrives singed or not at all' },
    { id: 'ANTQ', name: 'Colony Sugar',              kind: 'equity', anchor: 40,  drift: -0.0003, vol: 0.025, spread: 0.025, kappa: 0.020, flavor: 'Underground Colony. The Queen takes her cut first' },
    { id: 'SHLD', name: 'Shield & Sword Holdings',   kind: 'equity', anchor: 80,  drift: -0.0002, vol: 0.020, spread: 0.020, kappa: 0.020, flavor: 'Earth. Both sides of every war, diversified' },
    { id: 'WORM', name: 'Meridian Wormhole Transit', kind: 'equity', anchor: 120, drift: -0.0006, vol: 0.050, spread: 0.035, kappa: 0.020, flavor: 'Outer Reaches. Arrival times are a courtesy, not a promise' },
    { id: 'RKB',  name: 'Royal Kingdom Bond',        kind: 'bond',   anchor: 100, drift: 0,       vol: 0.004, spread: 0.010, kappa: 0.020, carry: 0.0040, flavor: 'The safe one. Pays 0.40% a day for the crime of patience' },
    { id: 'CDB',  name: 'Colony Deep Bond',          kind: 'bond',   anchor: 100, drift: -0.0003, vol: 0.012, spread: 0.010, kappa: 0.020, carry: 0.0060, flavor: 'The damp one. Pays 0.60% a day. Do not lick the certificate' }
  ];

  var CAPS = { PER_EQUITY: 1500, BONDS_SUBTOTAL: 2500, TOTAL: 5000, MIN_TRADE: 25 };

  function listingById(id) {
    for (var i = 0; i < LISTINGS.length; i++) if (LISTINGS[i].id === id) return LISTINGS[i];
    return null;
  }

  function quoteFromMid(listing, mid) {
    var half = listing.spread / 2;
    return { mid: mid, bid: mid * (1 - half), ask: mid * (1 + half) };
  }

  /* ------------------------------------------------------------------ *
   * Haggling — SIZING.md §1, EXACT. z is the Luck Ledger standing
   * (L / σ_L, trailing window), supplied by the host. Rounding is in
   * the house's favor: the discount is floored, the rise is ceiled.
   * ------------------------------------------------------------------ */
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function haggleChance(z) {
    if (typeof z !== 'number' || !isFinite(z)) z = 0;
    return clamp(0.30 + 0.12 * z, 0.05, 0.65);
  }
  function haggleWinPrice(price) { return price - Math.floor(price * 0.15); }
  function haggleLosePrice(price) { return price + Math.ceil(price * 0.08); }

  /* ------------------------------------------------------------------ *
   * Days. All "until tomorrow" state is keyed by a day string, so it
   * expires by construction when the day rolls over.
   * ------------------------------------------------------------------ */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function defaultDayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function dayIndex(dayKey) {
    var parts = String(dayKey).split('-');
    var ms = Date.UTC(+parts[0], (+parts[1] || 1) - 1, +parts[2] || 1);
    return Math.floor(ms / 86400000);
  }

  /* ------------------------------------------------------------------ *
   * Seeded RNG (mulberry32) + a normal draw — used ONLY for the demo
   * chalkboard quotes and haggle rolls in tests. The real tape is
   * server-side (GOLD.md §8.1); the real haggle is server-resolved
   * (MERCHANT.md §4.1). Nothing here predicts anything that matters.
   * ------------------------------------------------------------------ */
  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normalFrom(rng) {
    var u = 0, v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  /* Demo chalkboard: the §8.1 mean-reverting walk, seeded by the day,
   * run from a fixed epoch so "today" and "yesterday" are both honest
   * chalk. Clearly labeled wherever it is shown. */
  var DEMO_EPOCH_DAY = '2026-11-29';
  function demoMidFor(listing, dayKey) {
    var steps = dayIndex(dayKey) - dayIndex(DEMO_EPOCH_DAY);
    if (steps < 0) steps = 0;
    if (steps > 1460) steps = 1460;
    var rng = mulberry32(hashString('wbwm-demo-' + listing.id));
    var lnP = Math.log(listing.anchor);
    var lnA = Math.log(listing.anchor);
    for (var i = 0; i < steps; i++) {
      lnP = lnP + listing.drift + listing.kappa * (lnA - lnP) + listing.vol * normalFrom(rng);
    }
    return Math.exp(lnP);
  }
  function demoQuotes(dayKey) {
    var out = {};
    LISTINGS.forEach(function (l) {
      var mid = demoMidFor(l, dayKey);
      var prevDay = dayIndex(dayKey) - 1;
      var prevKey = DEMO_EPOCH_DAY;
      if (prevDay >= dayIndex(DEMO_EPOCH_DAY)) {
        var d = new Date(prevDay * 86400000);
        prevKey = d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
      }
      var prev = demoMidFor(l, prevKey);
      var q = quoteFromMid(l, mid);
      q.change = prev > 0 ? (mid - prev) / prev : 0;
      q.demo = true;
      out[l.id] = q;
    });
    return out;
  }

  /* ------------------------------------------------------------------ *
   * FRESH GOODS — MERCHANT.md §7: 3 slots, one always a Legendary (the
   * window piece), catalog prices, rotation is presentation only.
   * Deterministic by day so every visitor sees the same shelf.
   * ------------------------------------------------------------------ */
  function pickFreshGoods(dayKey) {
    var idx = dayIndex(dayKey);
    var legendaries = CATALOG.filter(function (i) { return i.tier === 'Legendary'; });
    var others = CATALOG.filter(function (i) { return i.tier !== 'Legendary'; });
    var rng = mulberry32(hashString('wbwm-fresh-' + dayKey));
    var windowPiece = legendaries[Math.abs(idx) % legendaries.length];
    var picks = [];
    var guard = 0;
    while (picks.length < 2 && guard < 200) {
      guard++;
      var cand = others[Math.floor(rng() * others.length)];
      if (picks.indexOf(cand) === -1) picks.push(cand);
    }
    return [windowPiece].concat(picks);
  }

  /* ------------------------------------------------------------------ *
   * Market math — positions are FACTS (ticker, shares, cost basis),
   * never values (PERSISTENCE.md). Values are derived from the day's
   * bid wherever they are shown or capped.
   * ------------------------------------------------------------------ */
  function positionValue(pos, quote) {
    if (!pos || !quote) return 0;
    return pos.shares * quote.bid;
  }
  function exposureTotals(positions, quotes) {
    var perEquity = {}, bonds = 0, total = 0;
    LISTINGS.forEach(function (l) {
      var pos = positions ? positions[l.id] : null;
      var v = pos && quotes ? positionValue(pos, quotes[l.id]) : 0;
      if (l.kind === 'equity') perEquity[l.id] = v; else bonds += v;
      total += v;
    });
    return { perEquity: perEquity, bonds: bonds, total: total };
  }
  /* Returns null when the trade is legal, else a plain-language reason.
   * addValue = the position's post-trade market value for that ticker. */
  function capCheck(listing, positions, quotes, postTradeValue) {
    var totals = exposureTotals(positions, quotes);
    if (listing.kind === 'equity' && postTradeValue > CAPS.PER_EQUITY + 1e-9) {
      return 'The stall caps one equity at ' + CAPS.PER_EQUITY + ' gold. Even he has limits.';
    }
    if (listing.kind === 'bond') {
      var cur = positions && positions[listing.id] ? positionValue(positions[listing.id], quotes[listing.id]) : 0;
      if (totals.bonds - cur + postTradeValue > CAPS.BONDS_SUBTOTAL + 1e-9) {
        return 'Bond holdings cap at ' + CAPS.BONDS_SUBTOTAL + ' gold across both bonds.';
      }
    }
    var curTotal = positions && positions[listing.id] ? positionValue(positions[listing.id], quotes[listing.id]) : 0;
    if (totals.total - curTotal + postTradeValue > CAPS.TOTAL + 1e-9) {
      return 'Total market exposure caps at ' + CAPS.TOTAL + ' gold. The stall is not a bank.';
    }
    return null;
  }
  /* Daily carry owed for a bond position held `days` days, valued at bid. */
  function bondCarryFor(pos, quote, carryRate, days) {
    if (!pos || !quote || !(days > 0)) return 0;
    return Math.floor(positionValue(pos, quote) * carryRate * days);
  }

  /* ------------------------------------------------------------------ *
   * Voice — MERCHANT.md §3 verbatim where a line exists; extensions
   * stay in his register: cheerful salesmanship wrapped around grim
   * economics, a man who would sell you your own hat back.
   * ------------------------------------------------------------------ */
  var LINES = {
    greet: [
      'Well, well. A general. Come in, come in — mind the puddle. The puddle minds you.',
      "Everything's fresh. Nothing's fresh. Both are true, depending on the light.",
      'Every item on this stall has been inspected. By me. Just now. With these eyes. Passed.'
    ],
    fresh: 'New stock just in! Fell off a world. I caught it in the bucket.',
    sale: 'Sold! It chose you, honestly. I just hold the rag.',
    afford: "Short on gold? Tragic. Window-shopping is free. The window is also for sale.",
    haggleDenial: 'Haggle? General, I sleep in a bucket. The price is the price. The price is also in a bucket.',
    haggleCave: '…Fine. FINE. Take it before your luck changes. Tell no one. The bucket saw nothing.',
    haggleInsult: 'Bold. The price just went up. Confidence is a taxable good, General, and you are rich in it.',
    marketGreet: 'Welcome to the market, General. Numbers go up, numbers go down. The bucket abides.',
    marketBuy: 'Shares! Paper ownership of imaginary enterprises. My favorite denomination of real.',
    marketSell: 'Sold. The gold is real; the shares were a story we agreed to believe. Beautiful system.',
    marketBond: 'Bonds, General. Your gold sits in the vault and drips. Slowly. Into a smaller bucket.',
    locked: "Invested gold is locked in, General. It lives here now. It sends postcards at the day's bid."
  };

  /* The ticker — GOLD.md §8.4 + TONE.md §2.4: generated AFTER the move,
   * FROM the move. Format per the voice guide: headline, em dash, the
   * move, full stop. No hedging words — real financial news hedges;
   * this ticker *knows*. Its confidence exceeds its information, the
   * explanation is always about the fiction, and it predicts nothing. */
  function tickerLine(listing, change) {
    var pct = (change >= 0 ? '+' : '') + (change * 100).toFixed(1) + '%';
    var tail = ' — ' + listing.id + ' ' + pct + '.';
    var mag = Math.abs(change);
    if (listing.kind === 'bond') {
      if (mag < 0.003) {
        return listing.id === 'RKB'
          ? 'Royal Kingdom Bond yields 0.40% again today. The finance minister calls it "the exciting one"' + tail
          : 'Colony Deep Bond pays its 0.60% and asks no questions. The damp is considered a feature' + tail;
      }
      return listing.name + ' moved, a swing bond veterans are calling "basically weather." The coupon did not attend the press conference' + tail;
    }
    if (change > 0.04) return listing.name + ' rallies on confidence, momentum, and a chart drawn with great conviction' + tail;
    if (change > 0.01) return 'Strategists upgrade ' + listing.name + ' to "up," citing the fact that it went up' + tail;
    if (change > -0.01) return 'The market takes the day to stare at ' + listing.name + '. The listing stares back' + tail;
    if (change > -0.04) return listing.name + ' slips. Experts blame gravity, sentiment, and a rumor nobody will repeat on the record' + tail;
    return listing.name + ' plunges. The Merchant marks the occasion by quietly repricing the bucket' + tail;
  }
  var TICKER_FILLER = [
    'MARKETS CLOSE: the closing bell was rung, heard, and is now for sale at the stall.',
    'ECONOMY: economists confirm the economy is still where they left it. Further checks scheduled.',
    'ADVISORY: past performance is just performance that has passed. The Merchant accepts no refunds on time.'
  ];

  /* ------------------------------------------------------------------ *
   * Storage — same adapter contract as arcade.js: Storage-like
   * {getItem,setItem} or simple {get,set}; the host can point the key
   * inside its versioned localStorage bundle. Corrupt state loads as
   * safe defaults, never a crash (PERSISTENCE.md).
   * ------------------------------------------------------------------ */
  function memoryStore() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; }
    };
  }
  function defaultStore() {
    try {
      var ls = global.localStorage;
      if (!ls) return memoryStore();
      var probe = '__wbwm_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return ls;
    } catch (e) { return memoryStore(); }
  }
  function normaliseStore(adapter) {
    if (!adapter) return defaultStore();
    if (typeof adapter.getItem === 'function' && typeof adapter.setItem === 'function') return adapter;
    if (typeof adapter.get === 'function' && typeof adapter.set === 'function') {
      return {
        getItem: function (k) { var v = adapter.get(k); return v == null ? null : String(v); },
        setItem: function (k, v) { adapter.set(k, String(v)); },
        removeItem: function (k) { if (typeof adapter.remove === 'function') adapter.remove(k); }
      };
    }
    return defaultStore();
  }

  function blankState() {
    return {
      schema: 1,
      haggle: {},          // itemId -> { day, result: 'win'|'lose', price }
      positions: {},       // ticker -> { shares, costBasis }
      explainerSeen: false,
      lastCarryDay: null,
      freshSeenDay: null,
      demo: { balance: DEMO_STARTER_GRANT, owned: {}, equipped: {} } // demo mode only
    };
  }
  function loadState(store, key) {
    var s = blankState();
    try {
      var raw = store.getItem(key);
      if (!raw) return s;
      var p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return s;
      if (p.haggle && typeof p.haggle === 'object') s.haggle = p.haggle;
      if (p.positions && typeof p.positions === 'object') s.positions = p.positions;
      if (p.explainerSeen === true) s.explainerSeen = true;
      if (typeof p.lastCarryDay === 'string') s.lastCarryDay = p.lastCarryDay;
      if (typeof p.freshSeenDay === 'string') s.freshSeenDay = p.freshSeenDay;
      if (p.demo && typeof p.demo === 'object') {
        if (typeof p.demo.balance === 'number' && p.demo.balance >= 0) s.demo.balance = Math.floor(p.demo.balance);
        if (p.demo.owned && typeof p.demo.owned === 'object') s.demo.owned = p.demo.owned;
        if (p.demo.equipped && typeof p.demo.equipped === 'object') s.demo.equipped = p.demo.equipped;
      }
    } catch (e) { /* corrupt = defaults, never a crash */ }
    return s;
  }
  function saveState(store, key, s) {
    try { store.setItem(key, JSON.stringify(s)); } catch (e) {}
  }

  /* ------------------------------------------------------------------ *
   * Presentation — MERCHANT.md §6 GRIMY THEME: the ART-BIBLE family
   * gone damp. Same bronze frame geometry and chiseled type; his are
   * verdigris-tarnished, his parchment tide-lined, his light candlelit.
   * Grime is a border treatment, never a legibility tax.
   * ------------------------------------------------------------------ */
  var CSS_TEXT = [
    '.wbwm-root{box-sizing:border-box;width:100%;max-width:430px;margin:0 auto;position:relative;',
    'background:radial-gradient(120% 90% at 50% 0%,#1a2438 0%,var(--ink-navy,#0D1524) 55%,#12202B 100%);',
    'color:var(--cream,#E4D5B0);border:2px solid #6FA287;border-radius:10px;overflow:hidden;',
    'font-family:var(--font-body,\'Alegreya\',Georgia,serif);-webkit-tap-highlight-color:transparent}',
    '.wbwm-root *{box-sizing:border-box}',
    '.wbwm-root:focus{outline:2px solid #E8A33D;outline-offset:-2px}',
    /* header: the man, the bubble, the wallet */
    '.wbwm-head{display:flex;gap:10px;padding:12px 12px 10px;align-items:flex-start;',
    'border-bottom:1px solid #6E5636;background:linear-gradient(180deg,rgba(232,163,61,0.08),rgba(0,0,0,0) 70%)}',
    '.wbwm-bust{flex:0 0 76px;width:76px;height:76px;border-radius:8px;overflow:hidden;',
    'border:2px solid #6FA287;background:#5C6B3C;box-shadow:inset 0 0 0 2px #12202B}',
    '.wbwm-bust img{display:block;width:100%;height:100%;object-fit:cover}',
    '.wbwm-bust-plaque{display:flex;align-items:center;justify-content:center;width:100%;height:100%;',
    'text-align:center;padding:6px;font-family:var(--font-head,\'Cinzel\',serif);font-size:10px;',
    'letter-spacing:1px;color:#E4D5B0;line-height:1.5}',
    '.wbwm-headmain{flex:1 1 auto;min-width:0}',
    '.wbwm-bubble{position:relative;background:#C9B184;color:#2B2620;border:1px solid #6E5636;',
    'border-radius:8px;padding:8px 10px;font-style:italic;font-size:13.5px;line-height:1.4;',
    'box-shadow:inset 0 0 18px rgba(110,86,54,0.35)}',
    '.wbwm-bubble:before{content:"";position:absolute;left:-7px;top:20px;width:12px;height:12px;',
    'background:#C9B184;border-left:1px solid #6E5636;border-bottom:1px solid #6E5636;transform:rotate(45deg)}',
    '.wbwm-wallet{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}',
    '.wbwm-plaque{font-family:var(--font-head,\'Cinzel\',serif);font-size:11px;letter-spacing:1px;',
    'color:#E8A33D;background:#12202B;border:1px solid #6FA287;border-radius:6px;padding:5px 8px;',
    'font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.wbwm-plaque b{color:#E4D5B0;font-weight:700}',
    '.wbwm-demo{display:block;margin-top:6px;font-size:11px;letter-spacing:1px;color:#4FBFA8;',
    'font-family:var(--font-head,\'Cinzel\',serif)}',
    /* nav tabs */
    '.wbwm-nav{display:flex;border-bottom:2px solid #6E5636}',
    '.wbwm-tab{flex:1 1 0;padding:10px 4px;background:#12202B;color:#9DB38A;border:0;cursor:pointer;',
    'font-family:var(--font-head,\'Cinzel\',serif);font-size:11.5px;font-weight:700;letter-spacing:1px}',
    '.wbwm-tab[aria-selected="true"]{background:#241d12;color:#E8A33D;box-shadow:inset 0 -3px 0 #E8A33D}',
    '.wbwm-tab:active{color:#E8A33D}',
    '.wbwm-view{padding:12px}',
    '.wbwm-view[hidden]{display:none}',
    '.wbwm-h{font-family:var(--font-display,\'Cinzel Decorative\',\'Cinzel\',serif);font-size:19px;',
    'letter-spacing:2px;color:#E8A33D;margin:0 0 4px;text-align:center}',
    '.wbwm-sub{font-style:italic;color:#b3a888;font-size:12.5px;text-align:center;margin:0 0 10px;line-height:1.4}',
    /* FRESH GOODS shelf */
    '.wbwm-shelf{border:1px solid #6FA287;border-radius:8px;padding:9px;margin-bottom:12px;',
    'background:linear-gradient(180deg,rgba(92,107,60,0.25),rgba(18,32,43,0.4))}',
    '.wbwm-shelf-h{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}',
    '.wbwm-shelf-t{font-family:var(--font-head,\'Cinzel\',serif);font-size:13px;font-weight:700;letter-spacing:2px;color:#9DB38A}',
    '.wbwm-shelf-n{font-size:11px;font-style:italic;color:#b3a888}',
    '.wbwm-shelf-row{display:flex;gap:8px}',
    '.wbwm-shelf .wbwm-card{flex:1 1 0;min-width:0}',
    '.wbwm-shelf .wbwm-tag{white-space:normal;max-width:100%;box-sizing:border-box}', /* #24: "2,400 GOLD" overflowed a 3-up shelf card at 360/390 — it wraps inside the card instead */
    /* category chips — the one horizontal scroller in the shop */
    '.wbwm-chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0 10px;scrollbar-width:none}',
    /* #24: the row runs off-screen on phones — fade its right edge as the scroll cue; the end padding lets the last chip clear the fade */
    '.wbwm-chips{padding-right:28px;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent)}',
    '.wbwm-chip{flex:0 0 auto;font-family:var(--font-head,\'Cinzel\',serif);font-size:11px;font-weight:700;',
    'letter-spacing:1px;padding:7px 10px;border-radius:999px;border:1px solid #6FA287;cursor:pointer;',
    'background:#12202B;color:#9DB38A}',
    '.wbwm-chip[aria-selected="true"]{background:#4F5D33;color:#E4D5B0;border-color:#E8A33D}',
    /* the ledger — internal scroller, the screen frame never scrolls */
    '.wbwm-ledger{max-height:44vh;overflow-y:auto;display:flex;flex-direction:column;gap:8px;',
    'padding:8px;border:1px solid #6E5636;border-radius:8px;',
    'background:linear-gradient(180deg,rgba(201,177,132,0.10),rgba(201,177,132,0.04))}',
    '.wbwm-card{border:1.5px solid #6FA287;border-radius:8px;padding:9px;background:#1c1710;position:relative}',
    '.wbwm-card.owned{border-color:#C9A227;box-shadow:inset 0 0 0 1px rgba(201,162,39,0.5)}',
    '.wbwm-card-name{font-family:var(--font-head,\'Cinzel\',serif);font-size:13.5px;font-weight:700;',
    'letter-spacing:0.5px;color:#E4D5B0;line-height:1.3}',
    '.wbwm-card-meta{font-size:11.5px;color:#9DB38A;letter-spacing:0.5px;margin-top:1px}',
    '.wbwm-card-joke{font-size:12.5px;font-style:italic;color:#b3a888;line-height:1.35;margin-top:3px}',
    '.wbwm-card-row{display:flex;align-items:center;gap:6px;margin-top:8px;flex-wrap:wrap}',
    '.wbwm-tag{font-family:var(--font-head,\'Cinzel\',serif);font-size:12px;font-weight:700;letter-spacing:1px;',
    'padding:5px 8px;border-radius:4px;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.wbwm-tag-common{background:#C9B184;color:#2B2620}',
    '.wbwm-tag-rare{background:#9E2B25;color:#E4D5B0}',
    '.wbwm-tag-legendary{background:#C9A227;color:#2B2620}',
    '.wbwm-price-note{font-size:11px;font-style:italic;color:#4FBFA8}',
    '.wbwm-price-note.bad{color:#e08a7a}',
    '.wbwm-btn{font-family:var(--font-head,\'Cinzel\',serif);font-size:11.5px;font-weight:700;letter-spacing:1px;',
    'background:#241d12;color:#E8A33D;border:1.5px solid #6FA287;border-radius:6px;padding:8px 11px;cursor:pointer}',
    '.wbwm-btn:active{border-color:#E8A33D;background:#2e2413}',
    '.wbwm-btn[disabled]{opacity:0.45;cursor:default}',
    '.wbwm-btn-wax{background:#4F5D33;color:#E4D5B0}', /* #24: #E4D5B0 on #5C6B3C was 3.99:1; on #4F5D33 it is 4.9:1 */
    '.wbwm-btn-seal{background:#12202B;color:#4FBFA8;border-color:#4FBFA8}',
    '.wbwm-fresh{display:inline-block;font-family:var(--font-head,\'Cinzel\',serif);font-size:10px;font-weight:700;',
    'letter-spacing:2px;color:#dce8c8;background:#5C6B3C;border:1px solid #9DB38A;border-radius:3px;',
    'padding:2px 6px;transform:rotate(-4deg);margin-left:6px;vertical-align:2px}',
    '.wbwm-swatch{display:inline-block;width:13px;height:13px;border-radius:3px;border:1px solid #E4D5B0;',
    'vertical-align:-2px;margin-right:6px}',
    '.wbwm-luck{font-size:12px;font-style:italic;color:#b3a888;text-align:center;margin:0 0 8px;line-height:1.4}',
    '.wbwm-luck b{color:#4FBFA8;font-style:normal}',
    /* market */
    '.wbwm-tape{border:1px solid #6E5636;border-radius:6px;background:#C9B184;color:#2B2620;',
    'padding:7px 9px;font-size:12px;line-height:1.45;margin-bottom:10px}',
    '.wbwm-tape b{font-family:var(--font-head,\'Cinzel\',serif);font-size:10.5px;letter-spacing:1.5px;',
    'display:block;margin-bottom:2px}',
    '.wbwm-mrow{border:1.5px solid #6FA287;border-radius:8px;padding:9px;background:#1c1710}',
    '.wbwm-mrow-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}',
    '.wbwm-tick{font-family:var(--font-head,\'Cinzel\',serif);font-size:15px;font-weight:700;letter-spacing:1px;color:#E4D5B0}',
    '.wbwm-mname{font-size:12px;font-style:italic;color:#9DB38A}',
    '.wbwm-quote{font-family:var(--font-head,\'Cinzel\',serif);font-size:12px;color:#E4D5B0;',
    'font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right}',
    '.wbwm-chg{font-size:11.5px;font-variant-numeric:tabular-nums}',
    '.wbwm-chg.up{color:#4FBFA8}.wbwm-chg.down{color:#e08a7a}',
    '.wbwm-mflavor{font-size:12px;font-style:italic;color:#b3a888;line-height:1.35;margin-top:2px}',
    '.wbwm-pos{font-size:12px;color:#E4D5B0;margin-top:5px;font-variant-numeric:tabular-nums;line-height:1.4}',
    '.wbwm-pos .dim{color:#9DB38A}',
    '.wbwm-trade{display:flex;gap:6px;margin-top:8px;align-items:stretch}',
    '.wbwm-amt{flex:1 1 auto;min-width:0;background:#12202B;color:#E4D5B0;border:1px solid #6FA287;',
    'border-radius:6px;padding:8px;font-family:var(--font-head,\'Cinzel\',serif);font-size:13px;',
    'font-variant-numeric:tabular-nums}',
    '.wbwm-quick{display:flex;gap:6px;margin-top:6px}',
    '.wbwm-btn-q{flex:1 1 0;min-width:0;padding:7px 1px;font-size:10.5px;letter-spacing:0;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '@media (max-width:460px){.wbwm-quick{display:grid;grid-template-columns:1fr 1fr}}',
    /* DESKTOP (v2.0.2 Item 13): the stall stops living in the phone column */
    '@media (min-width:1024px){',
    '.wbwm-root{max-width:min(1200px,94vw)}',
    '.wbwm-tab{font-size:13px;padding:13px 6px;letter-spacing:1.5px}',
    '.wbwm-view{padding:16px 20px}',
    '.wbwm-shelf-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}',
    '.wbwm-chips{flex-wrap:wrap;overflow:visible;padding-right:0;-webkit-mask-image:none;mask-image:none}',
    '.wbwm-ledger{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-content:start;gap:10px}',
    '}',
    '.wbwm-caps{font-size:11px;color:#9DB38A;line-height:1.5;margin-top:10px;text-align:center}',
    '.wbwm-msg{font-size:12.5px;font-style:italic;color:#4FBFA8;text-align:center;min-height:16px;margin:8px 0 0;line-height:1.4}',
    '.wbwm-msg.bad{color:#e08a7a}',
    /* explainer */
    '.wbwm-explain{font-size:14.5px;line-height:1.55;color:#E4D5B0}',
    '.wbwm-explain p{margin:0 0 10px}',
    '.wbwm-explain b{color:#E8A33D;font-family:var(--font-head,\'Cinzel\',serif);font-size:13px;letter-spacing:1px}',
    '.wbwm-big-btn{display:block;width:100%;margin-top:10px;font-family:var(--font-head,\'Cinzel\',serif);',
    'font-size:14px;font-weight:700;letter-spacing:2px;background:#5C6B3C;color:#E4D5B0;',
    'border:2px solid #E8A33D;border-radius:8px;padding:13px;cursor:pointer;text-align:center}',
    '.wbwm-big-btn:active{background:#6d7f47}',
    '.wbwm-ghost-btn{display:block;width:100%;margin-top:8px;font-family:var(--font-head,\'Cinzel\',serif);',
    'font-size:12px;font-weight:700;letter-spacing:1.5px;background:transparent;color:#9DB38A;',
    'border:1px solid #6FA287;border-radius:8px;padding:10px;cursor:pointer;text-align:center}'
  ].join('');

  function el(doc, tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }
  function fmt(n) { // gold is always a whole number, plainly rendered
    n = Math.round(n);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* ------------------------------------------------------------------ *
   * Mount — builds the stall inside a host container.
   *
   * WBW_MERCHANT.mount(container, options?) -> instance
   *   options.wallet      host wallet adapter (below). Absent = DEMO MODE.
   *   options.storage     storage adapter (arcade.js contract).
   *   options.storageKey  payload key (default 'wbw.merchant.v1').
   *   options.quotes      host quote table: { TICKER: {bid, ask} } or
   *                       { TICKER: midNumber } or { TICKER: {mid, change} },
   *                       or a function(dayKey) returning any of those.
   *                       Absent = demo chalkboard quotes (labeled).
   *   options.getLuckZ    function() -> the player's Luck Ledger z, or
   *   options.luckZ       a fixed number. Default 0 (base odds).
   *   options.dayKey      function() -> 'YYYY-MM-DD'. Default: local date.
   *   options.rng         function() -> [0,1) for haggle rolls (tests).
   *   options.portraitUrl the Merchant's portrait (host supplies the art).
   *   options.onEvent     function(name, detail) — analytics/navigation
   *                       hooks ('buy', 'haggle', 'trade', 'open-market'…).
   *
   * Wallet adapter contract (host owns the truth):
   *   getBalance() -> int            spendable bank gold
   *   spend(amount, reason, detail) -> bool  false = refused (insufficient);
   *                                  detail carries {itemId} or {ticker} so
   *                                  the host can record WHAT moved
   *   credit(amount, reason, detail) market sells, bond carry
   *   owns(itemId) -> bool           optional; else module-local record
   *   equip(itemId)                  optional; else module-local record
   *   equippedId(equipSlot) -> id|null  optional; pairs with equip
   *
   * Instance: el, open(view), getState(), buyItem(id), haggle(itemId),
   * marketBuy(ticker, gold), marketSell(ticker, gold|'all'), refresh(),
   * destroy().
   * ------------------------------------------------------------------ */
  function mount(container, options) {
    if (!container || typeof document === 'undefined') {
      throw new Error('WBW_MERCHANT.mount requires a DOM container element.');
    }
    options = options || {};
    var doc = document;
    var store = normaliseStore(options.storage);
    var storageKey = options.storageKey || DEFAULT_STORAGE_KEY;
    var state = loadState(store, storageKey);
    var rng = typeof options.rng === 'function' ? options.rng : Math.random;
    var demoMode = !options.wallet;
    var destroyed = false;

    function dayKey() {
      return typeof options.dayKey === 'function' ? options.dayKey() : defaultDayKey();
    }
    function luckZ() {
      if (typeof options.getLuckZ === 'function') {
        var z = options.getLuckZ();
        return (typeof z === 'number' && isFinite(z)) ? z : 0;
      }
      return (typeof options.luckZ === 'number' && isFinite(options.luckZ)) ? options.luckZ : 0;
    }
    function emit(name, detail) {
      if (typeof options.onEvent === 'function') {
        try { options.onEvent(name, detail || {}); } catch (e) {}
      }
    }
    function save() { saveState(store, storageKey, state); }

    /* ----- wallet facade: host adapter, or the demo stub ----- */
    var wallet = {
      getBalance: function () {
        if (!demoMode) return Math.floor(options.wallet.getBalance());
        return state.demo.balance;
      },
      spend: function (amount, reason, detail) {
        amount = Math.floor(amount);
        if (!(amount > 0)) return false;
        if (!demoMode) return options.wallet.spend(amount, reason, detail) === true;
        if (state.demo.balance < amount) return false;
        state.demo.balance -= amount; save();
        return true;
      },
      credit: function (amount, reason, detail) {
        amount = Math.floor(amount);
        if (!(amount > 0)) return;
        if (!demoMode) { options.wallet.credit(amount, reason, detail); return; }
        state.demo.balance += amount; save();
      },
      owns: function (id) {
        if (!demoMode && typeof options.wallet.owns === 'function') return !!options.wallet.owns(id);
        return !!state.demo.owned[id];
      },
      equip: function (id) {
        if (!demoMode && typeof options.wallet.equip === 'function') { options.wallet.equip(id); return; }
        var slot = equipSlotOf(catalogItem(id));
        if (slot) { state.demo.equipped[slot] = id; save(); }
      },
      equippedId: function (slot) {
        if (!demoMode && typeof options.wallet.equippedId === 'function') return options.wallet.equippedId(slot);
        return state.demo.equipped[slot] || null;
      },
      markOwned: function (id) {
        // In host mode the host's spend() already recorded the purchase;
        // the local record is only the fallback when owns() is absent.
        if (!demoMode && typeof options.wallet.owns === 'function') return;
        state.demo.owned[id] = true; save();
      }
    };

    /* ----- quotes facade: host tape, or the demo chalkboard ----- */
    function getQuotes() {
      var today = dayKey();
      if (options.quotes) {
        var raw = typeof options.quotes === 'function' ? options.quotes(today) : options.quotes;
        var out = {};
        LISTINGS.forEach(function (l) {
          var r = raw ? raw[l.id] : null;
          if (r == null) { out[l.id] = quoteFromMid(l, l.anchor); return; }
          if (typeof r === 'number') { var q1 = quoteFromMid(l, r); q1.change = 0; out[l.id] = q1; return; }
          if (typeof r.mid === 'number') {
            var q2 = quoteFromMid(l, r.mid);
            q2.change = typeof r.change === 'number' ? r.change : 0;
            out[l.id] = q2; return;
          }
          out[l.id] = {
            mid: (typeof r.bid === 'number' && typeof r.ask === 'number') ? (r.bid + r.ask) / 2 : l.anchor,
            bid: typeof r.bid === 'number' ? r.bid : l.anchor,
            ask: typeof r.ask === 'number' ? r.ask : l.anchor,
            change: typeof r.change === 'number' ? r.change : 0
          };
        });
        return out;
      }
      return demoQuotes(today);
    }

    /* ----- bond carry: credited daily to SPENDABLE (GOLD.md §8.1).
     * Catch-up values held days at today's bid — an approximation of
     * the server's per-day pass, documented in merchant-notes.md. */
    function accrueCarry(quotes) {
      var today = dayKey();
      if (!state.lastCarryDay) { state.lastCarryDay = today; save(); return 0; }
      var days = dayIndex(today) - dayIndex(state.lastCarryDay);
      if (days <= 0) return 0;
      var owed = 0;
      LISTINGS.forEach(function (l) {
        if (l.kind !== 'bond') return;
        owed += bondCarryFor(state.positions[l.id], quotes[l.id], l.carry, days);
      });
      state.lastCarryDay = today;
      if (owed > 0) wallet.credit(owed, 'bond-carry', { days: days });
      save();
      if (owed > 0) emit('bond-carry', { amount: owed, days: days });
      return owed;
    }

    /* ----- haggle state: personal price overrides, keyed by day ----- */
    function haggleRecord(itemId) {
      var rec = state.haggle[itemId];
      if (!rec || rec.day !== dayKey()) return null;
      return rec;
    }
    /* v2.0.8 (Tom 2026-11-30): the haggle LOCK is one attempt per PLAYER per
       day — across the whole stall, not per item (this supersedes the built
       per-item-per-day lock). The per-item records above still hold the
       personal price a won/lost attempt set for that item today. */
    function haggleAttemptUsedToday() {
      var today = dayKey();
      for (var id in state.haggle) {
        if (state.haggle[id] && state.haggle[id].day === today) return true;
      }
      return false;
    }
    function priceFor(item) {
      var rec = haggleRecord(item.id);
      return rec ? rec.price : item.price;
    }

    /* ----- trading (pure logic over the facades; the UI calls these) -- */
    function doBuyItem(itemId) {
      var item = catalogItem(itemId);
      if (!item) return { ok: false, msg: 'No such ware on the stall.' };
      if (wallet.owns(itemId)) return { ok: false, msg: 'Already yours, General. He does not sell a thing twice.' };
      var price = priceFor(item);
      if (wallet.getBalance() < price) { say(LINES.afford); return { ok: false, msg: LINES.afford }; }
      if (!wallet.spend(price, 'buy-cosmetic', { itemId: itemId })) { say(LINES.afford); return { ok: false, msg: LINES.afford }; }
      wallet.markOwned(itemId);
      wallet.equip(itemId);
      say(LINES.sale);
      emit('buy', { itemId: itemId, price: price });
      return { ok: true, price: price };
    }

    function doHaggle(itemId) {
      var item = catalogItem(itemId);
      if (!item) return { ok: false, msg: 'No such ware on the stall.' };
      if (wallet.owns(itemId)) return { ok: false, msg: 'You own it, General. Haggle with your mirror.' };
      if (haggleAttemptUsedToday()) {
        say(LINES.haggleDenial);
        return { ok: false, msg: 'One haggle attempt per day, General. The bucket has ruled.' };
      }
      var z = luckZ();
      var p = haggleChance(z);
      var win = rng() < p;
      var price = win ? haggleWinPrice(item.price) : haggleLosePrice(item.price);
      state.haggle[itemId] = { day: dayKey(), result: win ? 'win' : 'lose', price: price };
      save();
      say(win ? LINES.haggleCave : LINES.haggleInsult);
      emit('haggle', { itemId: itemId, win: win, price: price, chance: p, z: z });
      return { ok: true, win: win, price: price, chance: p };
    }

    function doMarketBuy(ticker, goldAmount) {
      var l = listingById(ticker);
      if (!l) return { ok: false, msg: 'No such listing on the board.' };
      var amount = Math.floor(goldAmount);
      if (!(amount >= CAPS.MIN_TRADE)) return { ok: false, msg: 'Minimum trade is ' + CAPS.MIN_TRADE + ' gold. The stall does not make change for less.' };
      if (wallet.getBalance() < amount) { say(LINES.afford); return { ok: false, msg: LINES.afford }; }
      var quotes = getQuotes();
      var q = quotes[ticker];
      var shares = amount / q.ask;
      var cur = state.positions[ticker];
      var postShares = (cur ? cur.shares : 0) + shares;
      var postValue = postShares * q.bid;
      var capErr = capCheck(l, state.positions, quotes, postValue);
      if (capErr) return { ok: false, msg: capErr };
      if (!wallet.spend(amount, 'market-buy', { ticker: ticker })) { say(LINES.afford); return { ok: false, msg: LINES.afford }; }
      state.positions[ticker] = {
        shares: Math.round(postShares * 10000) / 10000,
        costBasis: (cur ? cur.costBasis : 0) + amount
      };
      save();
      say(l.kind === 'bond' ? LINES.marketBond : LINES.marketBuy);
      emit('market-buy', { ticker: ticker, amount: amount, shares: shares });
      return { ok: true, shares: shares, amount: amount };
    }

    function doMarketSell(ticker, goldAmount) {
      var l = listingById(ticker);
      if (!l) return { ok: false, msg: 'No such listing on the board.' };
      var pos = state.positions[ticker];
      if (!pos || !(pos.shares > 0)) return { ok: false, msg: 'You hold none. The stall buys back only what exists.' };
      var quotes = getQuotes();
      var q = quotes[ticker];
      var sellAll = (goldAmount === 'all');
      var sharesToSell;
      if (sellAll) {
        sharesToSell = pos.shares;
      } else {
        var amount = Math.floor(goldAmount);
        if (!(amount >= CAPS.MIN_TRADE) && amount < Math.floor(pos.shares * q.bid)) {
          return { ok: false, msg: 'Minimum trade is ' + CAPS.MIN_TRADE + ' gold — unless you sell the whole position.' };
        }
        sharesToSell = Math.min(pos.shares, amount / q.bid);
      }
      var proceeds = Math.floor(sharesToSell * q.bid);
      if (proceeds <= 0) return { ok: false, msg: 'That position is worth less than a gold piece at the bid. It stays in the vault.' };
      var remaining = pos.shares - sharesToSell;
      if (remaining <= 0.00005) {
        delete state.positions[ticker];
      } else {
        var frac = remaining / pos.shares;
        state.positions[ticker] = {
          shares: Math.round(remaining * 10000) / 10000,
          costBasis: Math.round(pos.costBasis * frac)
        };
      }
      wallet.credit(proceeds, 'market-sell', { ticker: ticker });
      save();
      say(LINES.marketSell);
      emit('market-sell', { ticker: ticker, proceeds: proceeds, shares: sharesToSell });
      return { ok: true, proceeds: proceeds, shares: sharesToSell };
    }

    /* ============================ DOM ============================ */
    var root = el(doc, 'div', 'wbwm-root');
    root.setAttribute('tabindex', '0');
    var style = el(doc, 'style');
    style.textContent = CSS_TEXT;
    root.appendChild(style);

    /* header */
    var head = el(doc, 'div', 'wbwm-head');
    var bust = el(doc, 'div', 'wbwm-bust');
    if (options.portraitUrl) {
      var img = el(doc, 'img');
      img.setAttribute('src', options.portraitUrl);
      img.setAttribute('alt', 'The Musty Merchant');
      bust.appendChild(img);
    } else {
      bust.appendChild(el(doc, 'div', 'wbwm-bust-plaque', 'THE MUSTY MERCHANT'));
    }
    head.appendChild(bust);
    var headMain = el(doc, 'div', 'wbwm-headmain');
    var bubble = el(doc, 'div', 'wbwm-bubble', '');
    headMain.appendChild(bubble);
    var walletRow = el(doc, 'div', 'wbwm-wallet');
    var spendPlaque = el(doc, 'span', 'wbwm-plaque', '');
    var lockedPlaque = el(doc, 'span', 'wbwm-plaque', '');
    walletRow.appendChild(spendPlaque);
    walletRow.appendChild(lockedPlaque);
    headMain.appendChild(walletRow);
    /* v2.0.9 item 16 (Tom): the "DEMO MODE — STUB WALLET · CHALKBOARD QUOTES" line was
       player-visible scaffolding — removed from the UI entirely. Demo mode remains an
       internal wallet fallback; it is never labelled on screen. */
    head.appendChild(headMain);
    root.appendChild(head);

    function say(line) { bubble.textContent = line; }
    function greet() {
      var lines = LINES.greet;
      say(lines[Math.floor(rng() * lines.length) % lines.length]);
    }

    /* nav */
    var nav = el(doc, 'div', 'wbwm-nav');
    var tabs = {};
    [['shop', 'THE STALL'], ['market', 'THE MUSTY MARKET'], ['explain', 'HOW GOLD WORKS']].forEach(function (def) {
      var b = el(doc, 'button', 'wbwm-tab', def[1]);
      b.setAttribute('type', 'button');
      b.setAttribute('aria-selected', 'false');
      b.addEventListener('click', function () { openView(def[0]); });
      tabs[def[0]] = b;
      nav.appendChild(b);
    });
    root.appendChild(nav);

    /* ---------- SHOP view ---------- */
    var shopView = el(doc, 'div', 'wbwm-view');
    var shelf = el(doc, 'div', 'wbwm-shelf');
    var shelfHead = el(doc, 'div', 'wbwm-shelf-h');
    shelfHead.appendChild(el(doc, 'span', 'wbwm-shelf-t', 'FRESH GOODS'));
    shelfHead.appendChild(el(doc, 'span', 'wbwm-shelf-n', 'rotated daily · catalog prices · the stamp is a lie'));
    shelf.appendChild(shelfHead);
    var shelfRow = el(doc, 'div', 'wbwm-shelf-row');
    shelf.appendChild(shelfRow);
    shopView.appendChild(shelf);
    var luckLine = el(doc, 'p', 'wbwm-luck', '');
    shopView.appendChild(luckLine);
    var chips = el(doc, 'div', 'wbwm-chips');
    var chipBtns = {};
    CATEGORIES.forEach(function (c) {
      var b = el(doc, 'button', 'wbwm-chip', c.label);
      b.setAttribute('type', 'button');
      b.setAttribute('aria-selected', 'false');
      b.addEventListener('click', function () { setCategory(c.id); });
      chipBtns[c.id] = b;
      chips.appendChild(b);
    });
    shopView.appendChild(chips);
    var ledger = el(doc, 'div', 'wbwm-ledger');
    shopView.appendChild(ledger);
    var shopMsg = el(doc, 'p', 'wbwm-msg', '');
    shopView.appendChild(shopMsg);
    root.appendChild(shopView);

    var activeCategory = 'HAT';

    function tierTagClass(tier) {
      return tier === 'Legendary' ? 'wbwm-tag wbwm-tag-legendary'
        : tier === 'Rare' ? 'wbwm-tag wbwm-tag-rare' : 'wbwm-tag wbwm-tag-common';
    }

    function buildCard(item, opts) {
      opts = opts || {};
      var card = el(doc, 'div', 'wbwm-card');
      var owned = wallet.owns(item.id);
      if (owned) card.className += ' owned';
      var nameLine = el(doc, 'div', 'wbwm-card-name');
      if (item.kind === 'color') {
        var sw = el(doc, 'span', 'wbwm-swatch');
        sw.setAttribute('style', 'background:' + item.hex);
        nameLine.appendChild(sw);
      }
      nameLine.appendChild(doc.createTextNode(item.name));
      if (opts.fresh) nameLine.appendChild(el(doc, 'span', 'wbwm-fresh', 'FRESH'));
      card.appendChild(nameLine);
      var meta = item.kind === 'slot' ? (item.general + ' · ' + item.slot)
        : item.kind === 'color' ? 'Piece color · any general'
        : item.kind === 'background' ? 'Portrait background'
        : item.kind === 'sound' ? (item.pack + ' sound pack')
        : item.kind === 'music' ? ('Music pack · ' + item.ctx)
        : ('Regalia · ' + item.sub);
      card.appendChild(el(doc, 'div', 'wbwm-card-meta', meta + ' · ' + item.tier));
      card.appendChild(el(doc, 'div', 'wbwm-card-joke', item.joke));
      var row = el(doc, 'div', 'wbwm-card-row');
      var price = priceFor(item);
      var rec = haggleRecord(item.id);
      var tag = el(doc, 'span', tierTagClass(item.tier), fmt(price) + ' GOLD');
      row.appendChild(tag);
      if (rec && !owned) {
        row.appendChild(el(doc, 'span', 'wbwm-price-note' + (rec.result === 'lose' ? ' bad' : ''),
          rec.result === 'win' ? 'haggled −15% · yours until tomorrow' : 'haggled +8% · your price, until tomorrow'));
      }
      if (owned) {
        var slot = equipSlotOf(item);
        var isEquipped = slot && wallet.equippedId(slot) === item.id;
        var eqBtn = el(doc, 'button', 'wbwm-btn wbwm-btn-seal', isEquipped ? 'EQUIPPED' : 'EQUIP');
        eqBtn.setAttribute('type', 'button');
        if (isEquipped) eqBtn.setAttribute('disabled', 'disabled');
        eqBtn.addEventListener('click', function () {
          wallet.equip(item.id);
          emit('equip', { itemId: item.id });
          renderAll();
        });
        row.appendChild(eqBtn);
      } else {
        var buyBtn = el(doc, 'button', 'wbwm-btn wbwm-btn-wax', 'BUY');
        buyBtn.setAttribute('type', 'button');
        buyBtn.addEventListener('click', function () {
          var r = doBuyItem(item.id);
          shopMsg.textContent = r.ok ? ('Bought for ' + fmt(r.price) + ' gold. It chose you.') : r.msg;
          shopMsg.className = 'wbwm-msg' + (r.ok ? '' : ' bad');
          renderAll();
        });
        row.appendChild(buyBtn);
        var hagBtn = el(doc, 'button', 'wbwm-btn', rec ? 'HAGGLED' : 'HAGGLE');
        hagBtn.setAttribute('type', 'button');
        if (rec) hagBtn.setAttribute('disabled', 'disabled');
        hagBtn.addEventListener('click', function () {
          var r = doHaggle(item.id);
          shopMsg.textContent = r.ok
            ? (r.win ? 'He caved. ' + fmt(r.price) + ' gold, yours until tomorrow.' : 'The price rose to ' + fmt(r.price) + ' gold. For you. Until tomorrow.')
            : r.msg;
          shopMsg.className = 'wbwm-msg' + (r.ok && r.win ? '' : ' bad');
          renderAll();
        });
        row.appendChild(hagBtn);
      }
      card.appendChild(row);
      return card;
    }

    function renderShop() {
      clear(shelfRow);
      pickFreshGoods(dayKey()).forEach(function (item) {
        shelfRow.appendChild(buildCard(item, { fresh: true }));
      });
      var z = luckZ();
      var pct = Math.round(haggleChance(z) * 100);
      clear(luckLine);
      luckLine.appendChild(doc.createTextNode('Your dice have been… noted. Today he caves at '));
      var b = el(doc, 'b', null, pct + '%');
      luckLine.appendChild(b);
      luckLine.appendChild(doc.createTextNode(' on a haggle — one attempt per item, per day. Winning buys 15% off until tomorrow; losing costs you 8%.'));
      CATEGORIES.forEach(function (c) {
        chipBtns[c.id].setAttribute('aria-selected', c.id === activeCategory ? 'true' : 'false');
      });
      clear(ledger);
      itemsForCategory(activeCategory).forEach(function (item) {
        ledger.appendChild(buildCard(item));
      });
    }
    function setCategory(id) { activeCategory = id; renderShop(); }

    /* ---------- MARKET view ---------- */
    var marketView = el(doc, 'div', 'wbwm-view');
    marketView.appendChild(el(doc, 'h2', 'wbwm-h', 'INVEST IN YOUR FUTURE'));
    marketView.appendChild(el(doc, 'p', 'wbwm-sub', 'THE MUSTY MARKET · one quote a day · invested gold is locked in until you sell'));
    var tape = el(doc, 'div', 'wbwm-tape');
    marketView.appendChild(tape);
    var mLedger = el(doc, 'div', 'wbwm-ledger');
    marketView.appendChild(mLedger);
    var marketMsg = el(doc, 'p', 'wbwm-msg', '');
    marketView.appendChild(marketMsg);
    marketView.appendChild(el(doc, 'p', 'wbwm-caps',
      'Caps, enforced at the counter: ' + CAPS.PER_EQUITY + ' per equity · ' + CAPS.BONDS_SUBTOTAL +
      ' across bonds · ' + CAPS.TOTAL + ' total exposure · minimum trade ' + CAPS.MIN_TRADE +
      '. Bonds pay their carry daily into your spendable gold. The ticker explains everything and predicts nothing.'));
    root.appendChild(marketView);

    function renderMarket() {
      var quotes = getQuotes();
      clear(tape);
      tape.appendChild(el(doc, 'b', null, 'THE TAPE — TODAY AT THE STALL')); // item 16: the DEMO CHALKBOARD variant was scaffolding text — one player-facing label in every mode
      var lines = [];
      LISTINGS.forEach(function (l) {
        var q = quotes[l.id];
        if (q && typeof q.change === 'number') lines.push(tickerLine(l, q.change));
      });
      lines.push(TICKER_FILLER[dayIndex(dayKey()) % TICKER_FILLER.length]);
      tape.appendChild(doc.createTextNode(lines.join('  ·  ')));
      clear(mLedger);
      LISTINGS.forEach(function (l) {
        var q = quotes[l.id];
        var row = el(doc, 'div', 'wbwm-mrow');
        var top = el(doc, 'div', 'wbwm-mrow-top');
        var left = el(doc, 'div');
        left.appendChild(el(doc, 'span', 'wbwm-tick', l.id));
        left.appendChild(el(doc, 'div', 'wbwm-mname', l.name + (l.kind === 'bond' ? ' · pays ' + (l.carry * 100).toFixed(2) + '%/day' : '')));
        top.appendChild(left);
        var right = el(doc, 'div', 'wbwm-quote');
        right.appendChild(doc.createTextNode('BID ' + q.bid.toFixed(1) + ' · ASK ' + q.ask.toFixed(1)));
        var chg = el(doc, 'div', 'wbwm-chg ' + (q.change >= 0 ? 'up' : 'down'),
          (q.change >= 0 ? '+' : '') + (q.change * 100).toFixed(1) + '% today');
        right.appendChild(chg);
        top.appendChild(right);
        row.appendChild(top);
        row.appendChild(el(doc, 'div', 'wbwm-mflavor', l.flavor));
        var pos = state.positions[l.id];
        if (pos && pos.shares > 0) {
          var val = positionValue(pos, q);
          var pnl = Math.round(val - pos.costBasis);
          var posLine = el(doc, 'div', 'wbwm-pos');
          posLine.appendChild(doc.createTextNode('You hold ' + (Math.round(pos.shares * 100) / 100) + ' · worth ' + fmt(val) + ' at the bid · in for ' + fmt(pos.costBasis)));
          posLine.appendChild(el(doc, 'span', 'dim', ' · ' + (pnl >= 0 ? '+' : '') + fmt(pnl) + ' · LOCKED IN'));
          row.appendChild(posLine);
        }
        var trade = el(doc, 'div', 'wbwm-trade');
        var amt = el(doc, 'input', 'wbwm-amt');
        amt.setAttribute('type', 'number');
        amt.setAttribute('min', String(CAPS.MIN_TRADE));
        amt.setAttribute('placeholder', 'GOLD');
        trade.appendChild(amt);
        var buyB = el(doc, 'button', 'wbwm-btn wbwm-btn-wax', 'BUY');
        buyB.setAttribute('type', 'button');
        buyB.addEventListener('click', function () {
          var r = doMarketBuy(l.id, parseFloat(amt.value));
          marketMsg.textContent = r.ok ? ('Bought ' + fmt(r.amount) + ' gold of ' + l.id + '. Locked in until you sell.') : r.msg;
          marketMsg.className = 'wbwm-msg' + (r.ok ? '' : ' bad');
          renderAll();
        });
        trade.appendChild(buyB);
        var sellB = el(doc, 'button', 'wbwm-btn', 'SELL');
        sellB.setAttribute('type', 'button');
        sellB.addEventListener('click', function () {
          var v = amt.value;
          var r = doMarketSell(l.id, v === '' || v == null ? 'all' : parseFloat(v));
          marketMsg.textContent = r.ok ? ('Sold for ' + fmt(r.proceeds) + ' gold, back in your spendable purse.') : r.msg;
          marketMsg.className = 'wbwm-msg' + (r.ok ? '' : ' bad');
          renderAll();
        });
        trade.appendChild(sellB);
        if (pos && pos.shares > 0) {
          var allB = el(doc, 'button', 'wbwm-btn wbwm-btn-seal', 'SELL ALL');
          allB.setAttribute('type', 'button');
          allB.addEventListener('click', function () {
            var r = doMarketSell(l.id, 'all');
            marketMsg.textContent = r.ok ? ('Fully out of ' + l.id + ' for ' + fmt(r.proceeds) + ' gold.') : r.msg;
            marketMsg.className = 'wbwm-msg' + (r.ok ? '' : ' bad');
            renderAll();
          });
          trade.appendChild(allB);
        }
        row.appendChild(trade);
        /* QUICK-BUY (v2.0.2 Item 14, Tom 18:23): 25/50/75/100% of the LIVE spendable balance, floored to whole gold, spent
           through the existing marketBuy path (gold-amount based; shares are fractional, shares = amount / ask). BUY side only. */
        var quick = el(doc, 'div', 'wbwm-quick');
        var liveBal = wallet.getBalance();
        [25, 50, 75, 100].forEach(function (pct) {
          var g = Math.floor(liveBal * pct / 100);
          var qb = el(doc, 'button', 'wbwm-btn wbwm-btn-q', pct + '% · ' + fmt(g));
          qb.setAttribute('type', 'button');
          qb.setAttribute('data-pct', String(pct));
          if (!(g >= CAPS.MIN_TRADE)) qb.setAttribute('disabled', 'disabled');
          qb.addEventListener('click', function () {
            var gold = Math.floor(wallet.getBalance() * pct / 100); // the balance AT TAP TIME
            var r = instance.marketBuy(l.id, gold);
            marketMsg.textContent = r.ok ? ('Bought ' + fmt(r.amount) + ' gold of ' + l.id + '. Locked in until you sell.') : r.msg;
            marketMsg.className = 'wbwm-msg' + (r.ok ? '' : ' bad');
          });
          quick.appendChild(qb);
        });
        row.appendChild(quick);
        mLedger.appendChild(row);
      });
    }

    /* ---------- EXPLAINER view (FLOW.md, HOW GOLD WORKS) ---------- */
    var explainView = el(doc, 'div', 'wbwm-view');
    explainView.appendChild(el(doc, 'h2', 'wbwm-h', 'HOW GOLD WORKS'));
    var exBody = el(doc, 'div', 'wbwm-explain');
    [
      ['EARN IT BY PLAYING. ', 'Gold. You earn it by playing — finishing wars, scoring eliminations, holding continents, winning.'],
      ['IT LIVES ON YOUR EMAIL. ', 'It lives on your email account, not on this device. Lose the phone, keep the gold.'],
      ['SPEND IT AT THE MERCHANT. ', 'Spend it at the Merchant on clothes, colors, backgrounds, sounds and music for your general.'],
      ['FEELING CONFIDENT? ', 'Every game offers THE POT: a fresh 1,000 allowance, one bet on yourself before turn one, winners split the pot. Watching a fog-off war instead? THE EXCHANGE prices every general live — bet bank gold on the field, and whatever the market does not pay out crowns the winner as the Champion\u2019s Purse.'],
      ['THAT\u2019S GOLD. ', 'The Merchant is downstairs. The market is through the damp door. Mind the puddle.']
    ].forEach(function (pair) {
      var p = el(doc, 'p');
      p.appendChild(el(doc, 'b', null, pair[0]));
      p.appendChild(doc.createTextNode(pair[1]));
      exBody.appendChild(p);
    });
    explainView.appendChild(exBody);
    var toMarketBtn = el(doc, 'button', 'wbwm-big-btn', 'TO THE MARKET — INVEST IN YOUR FUTURE');
    toMarketBtn.setAttribute('type', 'button');
    toMarketBtn.addEventListener('click', function () {
      state.explainerSeen = true; save();
      openView('market');
    });
    explainView.appendChild(toMarketBtn);
    var gotItBtn = el(doc, 'button', 'wbwm-ghost-btn', 'GOT IT — BACK TO THE STALL');
    gotItBtn.setAttribute('type', 'button');
    gotItBtn.addEventListener('click', function () {
      state.explainerSeen = true; save();
      openView('shop');
    });
    explainView.appendChild(gotItBtn);
    root.appendChild(explainView);

    /* ---------- view switching / rendering ---------- */
    var views = { shop: shopView, market: marketView, explain: explainView };
    var currentView = 'shop';
    function openView(name) {
      if (!views[name]) return;
      currentView = name;
      Object.keys(views).forEach(function (k) { views[k].hidden = k !== name; });
      Object.keys(tabs).forEach(function (k) {
        tabs[k].setAttribute('aria-selected', k === name ? 'true' : 'false');
      });
      if (name === 'market') say(LINES.marketGreet);
      renderAll();
      emit('open-view', { view: name });
    }
    function renderWallet(quotes) {
      quotes = quotes || getQuotes();
      var totals = exposureTotals(state.positions, quotes);
      clear(spendPlaque);
      spendPlaque.appendChild(doc.createTextNode('SPENDABLE '));
      spendPlaque.appendChild(el(doc, 'b', null, fmt(wallet.getBalance())));
      clear(lockedPlaque);
      lockedPlaque.appendChild(doc.createTextNode('LOCKED IN '));
      lockedPlaque.appendChild(el(doc, 'b', null, fmt(totals.total)));
    }
    function renderAll() {
      if (destroyed) return;
      var quotes = getQuotes();
      renderWallet(quotes);
      if (currentView === 'shop') renderShop();
      else if (currentView === 'market') renderMarket();
    }

    container.appendChild(root);
    accrueCarry(getQuotes());
    if (state.freshSeenDay !== dayKey()) {
      // rotation day: the fresh-stock line takes the bubble (MERCHANT §3.10)
      state.freshSeenDay = dayKey(); save();
      say(LINES.fresh);
    } else {
      greet();
    }
    openView('shop');
    renderAll();

    var instance = {
      el: root,
      version: VERSION,
      open: function (view) { openView(view); },
      refresh: function () { renderAll(); },
      buyItem: function (id) { var r = doBuyItem(id); renderAll(); return r; },
      haggle: function (id) { var r = doHaggle(id); renderAll(); return r; },
      marketBuy: function (ticker, gold) { var r = doMarketBuy(ticker, gold); renderAll(); return r; },
      marketSell: function (ticker, gold) { var r = doMarketSell(ticker, gold); renderAll(); return r; },
      getState: function () {
        var quotes = getQuotes();
        return {
          demoMode: demoMode,
          balance: wallet.getBalance(),
          positions: JSON.parse(JSON.stringify(state.positions)),
          exposure: exposureTotals(state.positions, quotes),
          haggle: JSON.parse(JSON.stringify(state.haggle)),
          explainerSeen: state.explainerSeen,
          view: currentView
        };
      },
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        container.innerHTML = '';
      }
    };
    return instance;
  }

  var api = {
    version: VERSION,
    mount: mount,
    CATALOG: CATALOG,
    LISTINGS: LISTINGS,
    CAPS: CAPS,
    LINES: LINES,
    catalogItem: catalogItem,
    listingById: listingById,
    itemsForCategory: itemsForCategory,
    equipSlotOf: equipSlotOf,
    haggleChance: haggleChance,
    haggleWinPrice: haggleWinPrice,
    haggleLosePrice: haggleLosePrice,
    pickFreshGoods: pickFreshGoods,
    quoteFromMid: quoteFromMid,
    demoQuotes: demoQuotes,
    exposureTotals: exposureTotals,
    positionValue: positionValue,
    capCheck: capCheck,
    bondCarryFor: bondCarryFor,
    tickerLine: tickerLine,
    _loadState: loadState,
    _normaliseStore: normaliseStore,
    DEFAULT_STORAGE_KEY: DEFAULT_STORAGE_KEY
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.WBW_MERCHANT = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

}).call(this); } catch (e) { setTimeout(function () { throw e; }); }
/* ---- integrity.js ---- */
try { (function () {
"use strict";
/*
 * War Between Worlds — resume-time integrity validation.
 * v2.0.8 INTEGRATED COPY (from the integrity lane's standalone prototype):
 * wired into client.js resumeWar() + importPayload(). Two schema amendments
 * over the prototype, both for v2.0.8 settings the prototype predates:
 * fog gains the fifth value "total", and seatBonus joins the schema —
 * without them the validator would "correct" legitimate v2.0.8 saves.
 *
 * Purpose: a resumed or link-imported game must never silently run on settings
 * or state the game itself would never produce. Three layers:
 *
 *   1. validateSettings(savedSettings)
 *        Schema-checks a settings object. Missing keys are FILLED from the
 *        schema defaults, wrong-typed / out-of-range values are CORRECTED to
 *        the nearest sane value — every change is returned in `repairs[]`,
 *        named in plain language. Nothing is changed silently: if the output
 *        settings differ from the input anywhere, a repair names that key.
 *        A non-object settings value is a REFUSAL, not a repair.
 *
 *   2. checkInvariants(state)
 *        Structural truths a real game state always satisfies (card and
 *        territory conservation, sane reserves/units, alive players hold
 *        land, the current player is alive, settings already clean).
 *        A violation is a REFUSAL with a plain-language reason. Game state
 *        is never patched — settings may be repaired, state may not be
 *        invented.
 *
 *   3. validateResume(save, opts)
 *        The composition that runs at the resume door. Applies the Fix 12
 *        provenance fill first (saves with no `settingsGen` marker predate
 *        the marker; in such saves `cardCapture`/`reserveCapture` could be
 *        switched off by an unfilled form without the player ever choosing
 *        it, so those two keys are treated as missing and restored), then
 *        schema validation, then invariants over the repaired state.
 *        Saves WITH the marker keep their deliberate settings untouched.
 *
 * Pure logic only: no DOM, no browser APIs, no engine dependency. Runs in
 * Node (CommonJS) and in the browser (window.LOB_INTEGRITY). Inputs are
 * never mutated.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.LOB_INTEGRITY = api;
  }
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function () {

  var NEUTRAL_ID = "neutral";
  var WILD = "W";

  /* ---------------- settings schema ----------------
   * Every key the game reads out of the settings object: the engine's
   * DEFAULT_SETTINGS keys, plus the client-layer keys stored in the same
   * object (history, turnTimer), plus teamplay (read by the engine, set by
   * no UI — it can only arrive inside a save or link payload).
   * Ranges are the engine-safe ranges; where the settings form clamps
   * tighter (e.g. handLimit 3–10), the schema range contains the form range.
   * `def` for engine keys is the engine's own DEFAULT_SETTINGS value; for
   * client-layer keys it is the value the reading code already assumes when
   * the key is absent (history: shown, turnTimer: 0/off, teamplay: solo). */
  var SETTINGS_SCHEMA = {
    incomeDivisor:  { type: "int",  def: 3,    min: 1, max: 10,    label: "Income divisor" },
    incomeMin:      { type: "int",  def: 5,    min: 0, max: 25,    label: "Minimum income" },
    cardValues:     { type: "cardValues", def: [5],                label: "Card set values" },
    handLimit:      { type: "intOrNull", def: 5, min: 1, max: 10, label: "Hand limit" },
    elimBonus:      { type: "int",  def: 10,   min: 0, max: 40,    label: "Elimination bonus" },
    cardCapture:    { type: "bool", def: true,                     label: "Card capture when a player is eliminated" },
    reserveCapture: { type: "bool", def: true,                     label: "Reserve capture when a player is eliminated" },
    fortifyCount:   { type: "int",  def: 3,    min: 0, max: 10,    label: "Fortifies per turn" },
    fortifyType:    { type: "enum", def: "bordered", values: ["bordered"], label: "Fortify rule" },
    backToAttack:   { type: "bool", def: true,                     label: "Back-to-attack" },
    seatBonus:      { type: "int",  def: 3,    min: 0, max: 10,    label: "Seat compensation (first-turn bonus)" },
    fog:            { type: "enum", def: "medium", values: ["none", "light", "medium", "heavy", "total"], label: "Fog of war" },
    deckSuits:      { type: "int",  def: 3,    min: 1, max: 6,     label: "Card suits in the deck" },
    deckPerSuit:    { type: "int",  def: 14,   min: 1, max: 30,    label: "Cards per suit" },
    wilds:          { type: "int",  def: 2,    min: 0, max: 10,    label: "Wild cards in the deck" },
    maxReserves:    { type: "intOrNull", def: 15, min: 0, max: 99, label: "Reserve cap" },
    history:        { type: "bool", def: true,                     label: "Battle history visible" },
    turnTimer:      { type: "int",  def: 0,    min: 0, max: 86400, label: "Turn timer (seconds)" },
    teamplay:       { type: "bool", def: false,                    label: "Team play" },
    // #29/#30 rules revision (engine.js RULES_REV). OPTIONAL: absent means rev 1,
    // the rules every pre-revision save was played under, so an absent key is
    // left absent (no fill, no repair); a malformed value is clamped/restored.
    rulesRev:       { type: "int",  def: 1,    min: 1, max: 99,    label: "Rules revision", optional: true }
  };

  // Keys the Fix 12 provenance fill may restore in pre-marker saves.
  var LEGACY_FILL_KEYS = ["cardCapture", "reserveCapture"];
  var LEGACY_FILL_REASON =
    "This war was saved by an older build, which could switch this rule off without " +
    "the player choosing it. Restored to the standard rule (on). The save was not changed in any other way by this step.";

  function cloneVal(v) {
    if (Array.isArray(v)) return v.slice();
    if (v && typeof v === "object") {
      var o = {};
      for (var k in v) o[k] = v[k];
      return o;
    }
    return v;
  }

  // Short human rendering of a value for repair/refusal messages.
  function describe(v) {
    if (v === undefined) return "missing";
    if (v === null) return "blank (null)";
    if (typeof v === "boolean") return v ? "on" : "off";
    if (typeof v === "number") return isFinite(v) ? String(v) : "not a number";
    if (typeof v === "string") return v.length ? '"' + v + '"' : "empty text";
    if (Array.isArray(v)) return "a list of " + v.length;
    return "a " + typeof v;
  }

  function defOf(spec) { return cloneVal(spec.def); }

  // Validate one present value against its spec.
  // Returns { value, changed, note } — note explains a correction, or null.
  function checkValue(key, spec, v) {
    var i, n;
    switch (spec.type) {
      case "bool":
        if (typeof v === "boolean") return { value: v, changed: false, note: null };
        return { value: spec.def, changed: true,
          note: "was saved as " + describe(v) + "; restored to the standard value (" + describe(spec.def) + ")" };
      case "int":
      case "intOrNull":
        if (v === null && spec.type === "intOrNull") return { value: null, changed: false, note: null };
        if (typeof v === "string" && v.trim() !== "" && isFinite(Number(v))) {
          n = Number(v);
          if (Math.floor(n) === n && n >= spec.min && n <= spec.max) {
            return { value: n, changed: true, note: "was saved as text; read as the number " + n };
          }
          v = n; // fall through to the numeric range handling with the parsed value
        }
        if (typeof v === "number" && isFinite(v) && Math.floor(v) === v) {
          if (v < spec.min || v > spec.max) {
            var clamped = Math.max(spec.min, Math.min(spec.max, v));
            return { value: clamped, changed: true,
              note: "was saved as " + v + ", outside the allowed range " + spec.min + "–" + spec.max +
                    "; set to " + clamped };
          }
          return { value: v, changed: false, note: null };
        }
        return { value: defOf(spec), changed: true,
          note: "was saved as " + describe(v) + "; restored to the standard value (" + describe(spec.def) + ")" };
      case "enum":
        if (typeof v === "string" && spec.values.indexOf(v) >= 0) return { value: v, changed: false, note: null };
        return { value: spec.def, changed: true,
          note: "was saved as " + describe(v) + ", which is not one of the known choices (" +
                spec.values.join(", ") + "); restored to the standard choice (" + spec.def + ")" };
      case "cardValues": {
        if (Array.isArray(v)) {
          var kept = [];
          var dropped = 0;
          for (i = 0; i < v.length; i++) {
            var e = v[i];
            if (typeof e === "string" && e.trim() !== "" && isFinite(Number(e))) e = Number(e);
            if (typeof e === "number" && isFinite(e) && Math.floor(e) === e && e >= 1 && e <= 999) kept.push(e);
            else dropped++;
          }
          if (kept.length > 0) {
            if (dropped > 0 || kept.length !== v.length) {
              return { value: kept, changed: true,
                note: dropped + " unusable entr" + (dropped === 1 ? "y was" : "ies were") +
                      " removed; the remaining values were kept" };
            }
            return { value: kept, changed: false, note: null };
          }
        }
        return { value: defOf(spec), changed: true,
          note: "was saved as " + describe(v) + ", with no usable values; restored to the standard ladder (5)" };
      }
    }
    return { value: defOf(spec), changed: true, note: "could not be read; restored to the standard value" };
  }

  /* validateSettings(savedSettings, opts?)
   * opts.forceAbsent: { key: reasonString } — treat these keys as missing
   * (used by the Fix 12 provenance fill) and report the repair with the
   * given reason instead of the generic "missing" wording.
   * Returns { ok, settings, repairs[], refusals[], notices[] }.
   * repairs[] entries: { key, kind: "filled"|"corrected"|"legacy", from, to, reason }.
   * notices[] names unknown keys that were kept exactly as saved. */
  function validateSettings(saved, opts) {
    opts = opts || {};
    var forceAbsent = opts.forceAbsent || {};
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
      return {
        ok: false, settings: null, repairs: [],
        refusals: [{ key: "(settings)", reason:
          "The saved game's settings could not be read at all (they were saved as " +
          describe(saved) + "). There is no safe way to guess the rules this war was " +
          "being played under, so it cannot be resumed." }],
        notices: []
      };
    }
    var out = {};
    var repairs = [];
    var notices = [];
    var key, spec, has, v, r;
    for (key in SETTINGS_SCHEMA) {
      spec = SETTINGS_SCHEMA[key];
      has = Object.prototype.hasOwnProperty.call(saved, key) && saved[key] !== undefined;
      if (forceAbsent[key] && (!has || saved[key] === false)) {
        out[key] = defOf(spec);
        repairs.push({ key: key, kind: "legacy",
          from: has ? saved[key] : undefined, to: cloneVal(spec.def),
          reason: spec.label + ": " + LEGACY_FILL_REASON });
        continue;
      }
      if (!has && spec.optional) continue; // absent is meaningful (see the spec) — keep it absent
      if (!has) {
        out[key] = defOf(spec);
        repairs.push({ key: key, kind: "filled", from: undefined, to: cloneVal(spec.def),
          reason: spec.label + " was missing from the saved game; restored to the standard value (" +
                  describe(spec.def) + ")." });
        continue;
      }
      v = saved[key];
      r = checkValue(key, spec, v);
      out[key] = r.value;
      if (r.changed) {
        repairs.push({ key: key, kind: "corrected", from: cloneVal(v), to: cloneVal(r.value),
          reason: spec.label + " " + r.note + "." });
      }
    }
    // Unknown keys are kept exactly as saved (a newer build may own them) —
    // but keeping them is named, never silent.
    for (key in saved) {
      if (!Object.prototype.hasOwnProperty.call(SETTINGS_SCHEMA, key)) {
        out[key] = saved[key];
        notices.push({ key: key, reason:
          "The saved game carries a setting this build does not recognise (\"" + key +
          "\"). It was kept exactly as saved." });
      }
    }
    return { ok: true, settings: out, repairs: repairs, refusals: [], notices: notices };
  }

  /* ---------------- state invariants ---------------- */

  function gameOver(state) {
    return !!state.winner || state.winnerTeam !== undefined;
  }

  /* checkInvariants(state) — state.settings must already be schema-clean
   * (validateResume guarantees this; standalone callers get the settings
   * problem reported as invariant I-11 instead of a crash).
   * Returns { ok, violations: [{ invariant, reason }] }. */
  function checkInvariants(state) {
    var violations = [];
    function bad(invariant, reason) { violations.push({ invariant: invariant, reason: reason }); }

    if (!state || typeof state !== "object") {
      bad("state-readable", "The saved game itself could not be read.");
      return { ok: false, violations: violations };
    }
    var settings = state.settings || {};
    var players = Array.isArray(state.players) ? state.players : [];
    var map = state.map || {};
    var mapTerrs = Array.isArray(map.territories) ? map.territories : [];
    var i, j, p, id;

    // I-11 settings-valid: the settings in this state are already clean
    // (validating them again would change nothing).
    var vs = validateSettings(settings);
    if (!vs.ok) {
      bad("settings-valid", "The saved settings could not be read, so the rules of this war cannot be confirmed.");
    } else {
      var corrected = vs.repairs.filter(function (r) { return r.kind === "corrected"; });
      if (corrected.length) {
        bad("settings-valid", "The saved settings contain values the game would never use: " +
          corrected.map(function (r) { return r.reason; }).join(" "));
      }
    }
    var clean = vs.ok ? vs.settings : settings;

    // Card faces the deck can contain, from the (clean) settings.
    var faces = {};
    for (i = 0; i < (clean.deckSuits || 0); i++) faces[String.fromCharCode(65 + i)] = true;
    faces[WILD] = true;

    // I-1 card-conservation + I-2 card-faces-valid.
    var expectedCards = (clean.deckSuits || 0) * (clean.deckPerSuit || 0) + (clean.wilds || 0);
    var actualCards = 0;
    var badFace = null;
    function countCards(list, where) {
      if (!Array.isArray(list)) { bad("card-conservation", where + " is not a list of cards in the save."); return; }
      for (var k = 0; k < list.length; k++) {
        actualCards++;
        if (!faces[list[k]] && !badFace) badFace = { card: list[k], where: where };
      }
    }
    for (i = 0; i < players.length; i++) {
      countCards(players[i].cards, (players[i].name || players[i].id || "A player") + "'s hand");
    }
    countCards(state.deck, "The deck");
    countCards(state.discard, "The discard pile");
    if (actualCards !== expectedCards) {
      var diff = actualCards - expectedCards;
      bad("card-conservation",
        "The cards do not add up: this game was created with " + expectedCards +
        " cards, but the save holds " + actualCards + " across hands, deck and discard pile — " +
        (diff < 0 ? (-diff) + " card" + (diff === -1 ? " is" : "s are") + " missing."
                  : diff + " extra card" + (diff === 1 ? " appears" : "s appear") + "."));
    }
    if (badFace) {
      bad("card-faces-valid",
        "A card reading " + describe(badFace.card) + " appears in " + badFace.where +
        ", but this game's deck contains only " +
        Object.keys(faces).sort().join(", ") + ".");
    }

    // I-3 territory-conservation + I-4 territory-owners-valid + I-6 units-sane.
    var terr = (state.terr && typeof state.terr === "object") ? state.terr : {};
    var mapIds = {};
    for (i = 0; i < mapTerrs.length; i++) mapIds[mapTerrs[i].id] = true;
    var playerIds = {};
    for (i = 0; i < players.length; i++) playerIds[players[i].id] = true;
    var missing = [], extra = [];
    for (id in mapIds) if (!Object.prototype.hasOwnProperty.call(terr, id)) missing.push(id);
    for (id in terr) if (!mapIds[id]) extra.push(id);
    if (missing.length || extra.length) {
      var parts = [];
      if (missing.length) parts.push(missing.length + " of the board's territories are missing from the save (e.g. " + missing.slice(0, 3).join(", ") + ")");
      if (extra.length) parts.push(extra.length + " territor" + (extra.length === 1 ? "y in the save is" : "ies in the save are") + " not on the board (e.g. " + extra.slice(0, 3).join(", ") + ")");
      bad("territory-conservation", "The board does not add up: " + parts.join("; ") + ".");
    }
    var ownedCount = {};
    for (id in terr) {
      var cell = terr[id];
      if (!cell || typeof cell !== "object" || (cell.owner !== NEUTRAL_ID && !playerIds[cell.owner])) {
        bad("territory-owners-valid",
          "Territory \"" + id + "\" is recorded as owned by " +
          describe(cell && cell.owner) + ", who is not a player in this game.");
        break;
      }
      ownedCount[cell.owner] = (ownedCount[cell.owner] || 0) + 1;
      if (!(typeof cell.units === "number" && isFinite(cell.units) &&
            Math.floor(cell.units) === cell.units && cell.units >= 1)) {
        bad("units-sane",
          "Territory \"" + id + "\" holds " + describe(cell.units) +
          " units; a held territory always holds a whole number of units, at least 1.");
        break;
      }
    }

    // I-5 reserves-sane: finite whole numbers, never negative; and when a
    // cap applies, no more than the engine can legitimately produce — the
    // capped capture fills to the cap, and each elimination bonus (added
    // after the cap check, engine checkElimination) can add up to
    // elimBonus more before the reserves convert at the player's next turn.
    var cap = clean.maxReserves;
    var maxProducible = null;
    if (cap !== null && cap !== undefined) {
      maxProducible = cap + (clean.elimBonus || 0) * Math.max(0, players.length - 1);
    }
    for (i = 0; i < players.length; i++) {
      p = players[i];
      var r = p.reserves;
      if (!(typeof r === "number" && isFinite(r) && Math.floor(r) === r && r >= 0)) {
        bad("reserves-sane",
          (p.name || p.id) + "'s reserves read as " + describe(r) +
          "; reserves are always a whole number, never negative.");
        break;
      }
      if (maxProducible !== null && r > maxProducible) {
        bad("reserves-sane",
          (p.name || p.id) + " holds " + r + " reserves, but with a reserve cap of " + cap +
          " and an elimination bonus of " + (clean.elimBonus || 0) + ", the most this game can " +
          "produce is " + maxProducible + ".");
        break;
      }
    }

    // I-7 alive-players-hold-land / I-8 dead-players-hold-no-land.
    for (i = 0; i < players.length; i++) {
      p = players[i];
      var n = ownedCount[p.id] || 0;
      if (p.alive && n === 0) {
        bad("alive-players-hold-land",
          (p.name || p.id) + " is marked as still in the war but holds no territory. " +
          "A player with no territory has been eliminated; the save disagrees with itself.");
        break;
      }
      if (!p.alive && n > 0) {
        bad("dead-players-hold-no-land",
          (p.name || p.id) + " is marked as eliminated but still holds " + n +
          " territor" + (n === 1 ? "y" : "ies") + ".");
        break;
      }
    }

    // I-9 current-player-valid (a finished game may rest anywhere).
    if (!gameOver(state)) {
      var cur = players[state.turnIdx];
      if (!cur) {
        bad("current-player-valid", "The save does not point at any player whose turn it is.");
      } else if (!cur.alive) {
        bad("current-player-valid",
          "The save says it is " + (cur.name || cur.id) + "'s turn, but that player has been eliminated.");
      }
    }

    // I-10 turn-counters-sane. toPlace / tradesUsed are read raw by the
    // engine, so they must be present whole numbers; fortifiesUsed is
    // defaulted by the engine's own clone step, so it is only checked
    // when present.
    function counterBad(field, val) {
      return !(typeof val === "number" && isFinite(val) && Math.floor(val) === val && val >= 0);
    }
    if (counterBad("toPlace", state.toPlace)) {
      bad("turn-counters-sane", "The units waiting to be placed read as " + describe(state.toPlace) + ", not a whole number of 0 or more.");
    }
    if (counterBad("tradesUsed", state.tradesUsed)) {
      bad("turn-counters-sane", "The card-trade counter reads as " + describe(state.tradesUsed) + ", not a whole number of 0 or more.");
    }
    if (state.fortifiesUsed !== undefined && counterBad("fortifiesUsed", state.fortifiesUsed)) {
      bad("turn-counters-sane", "The fortify counter reads as " + describe(state.fortifiesUsed) + ", not a whole number of 0 or more.");
    }
    if (["place", "attack", "fortify"].indexOf(state.phase) < 0) {
      bad("turn-counters-sane", "The save's turn phase reads as " + describe(state.phase) + ", which is not a phase of a turn.");
    }

    return { ok: violations.length === 0, violations: violations };
  }

  /* ---------------- the composed resume door ---------------- */

  function findSettingsGen(save, state) {
    if (save && typeof save.settingsGen === "number") return save.settingsGen;
    if (state && state.settings && typeof state.settings.settingsGen === "number") return state.settings.settingsGen;
    if (state && typeof state.settingsGen === "number") return state.settingsGen;
    return null;
  }

  /* validateResume(save) — save is the lob_active_v1 record (or a link
   * payload) carrying `.state`; a bare state object is also accepted.
   * Returns {
   *   ok, stage: "settings"|"invariants"|null,
   *   state,            // repaired state (settings swapped in) when ok;
   *                     // the input state, untouched, when refused
   *   settings,         // the repaired settings (null when refused at settings)
   *   repairs[], refusals[], violations[], notices[],
   *   legacySave        // true when the Fix 12 provenance fill was applied
   * }
   * The input is never mutated. Game state is never patched: on an
   * invariant violation the save is REFUSED, whole. */
  function validateResume(save) {
    var state = null;
    if (save && typeof save === "object") {
      if (save.state && typeof save.state === "object") state = save.state;
      else if (Array.isArray(save.players) && save.terr) state = save;
    }
    if (!state) {
      return { ok: false, stage: "settings", state: null, settings: null,
        repairs: [], notices: [], legacySave: false,
        refusals: [{ key: "(save)", reason: "The saved war could not be read at all." }],
        violations: [] };
    }

    // Layer 1 — Fix 12 provenance fill: pre-marker saves may carry
    // cardCapture / reserveCapture switched off without the player ever
    // choosing it (the unfilled-form path). Treat those keys as missing.
    var gen = findSettingsGen(save, state);
    var legacySave = gen === null;
    var forceAbsent = {};
    if (legacySave) {
      for (var i = 0; i < LEGACY_FILL_KEYS.length; i++) forceAbsent[LEGACY_FILL_KEYS[i]] = true;
    }

    // Layer 2 — schema validation / repair of the settings.
    var vs = validateSettings(state.settings, { forceAbsent: forceAbsent });
    if (!vs.ok) {
      return { ok: false, stage: "settings", state: state, settings: null,
        repairs: vs.repairs, notices: vs.notices, legacySave: legacySave,
        refusals: vs.refusals, violations: [] };
    }

    // Layer 3 — invariants over the repaired state (a shallow copy with
    // the repaired settings swapped in; nothing else is touched).
    var repaired = {};
    for (var k in state) repaired[k] = state[k];
    repaired.settings = vs.settings;
    var inv = checkInvariants(repaired);
    if (!inv.ok) {
      return { ok: false, stage: "invariants", state: state, settings: vs.settings,
        repairs: vs.repairs, notices: vs.notices, legacySave: legacySave,
        refusals: [], violations: inv.violations };
    }

    return { ok: true, stage: null, state: repaired, settings: vs.settings,
      repairs: vs.repairs, notices: vs.notices, legacySave: legacySave,
      refusals: [], violations: [] };
  }

  return {
    SETTINGS_SCHEMA: SETTINGS_SCHEMA,
    LEGACY_FILL_KEYS: LEGACY_FILL_KEYS,
    validateSettings: validateSettings,
    checkInvariants: checkInvariants,
    validateResume: validateResume
  };
});

}).call(this); } catch (e) { setTimeout(function () { throw e; }); }
/* ---- online.js ---- */
try { (function () {
/* online.js — WAR BETWEEN WORLDS · ONLINE MODE (WBW-WIRE)
 * Supabase-backed lobby / invite / join / player search / server-driven
 * games. Local modes never touch this file's state. Server is the only
 * authority in an online game: actions go through apply_move, the board
 * renders the caller's own game_views row, and nothing is persisted or
 * recorded locally (client.js seams gate persist/record/bots on
 * sessionActive()).
 */
(function (global) {
  'use strict';
  var SB = function () { return global.WBW_SB; };
  var ONLINE_SESSION = null; // {gameId, myPid, version}
  var pollTimer = null, lobbyTimer = null, authGateInst = null;
  var pendingInvite = null; // {gameId, token}
  var currentRoom = null;   // {game, seats}
  var LEVELS = ['SQUIRE', 'KNIGHT', 'GENERAL', 'WARLORD'];
  var FOGS = ['none', 'light', 'medium', 'heavy', 'total'];

  /* Addendum C — the dropped-helmet marker. LOCKED look (reference:
   * assets/dropped-helmet-marker.webp): gold great helm, dark cross visor,
   * red plume, mid-tumble with gold motion swooshes. Simplified inline SVG —
   * dome + cross + plume + tilt + motion ticks survive at ~20px; height 1em
   * so it sits at the name's font height. No-ops when missStreak is absent
   * (local games carry no streak data and render exactly as before). */
  var HELMET_SVG = '<svg class="helmet-marker" viewBox="0 0 24 24" width="1em" height="1em" style="vertical-align:-0.12em" role="img" aria-label="dropped their helmet"><g stroke="#f3c969" stroke-width="1.6" stroke-linecap="round" fill="none"><path d="M19.2 3.2q1.7 2.6 1.2 5.4"/><path d="M21.6 5.4q1.5 2.4 1 5"/></g><g transform="rotate(16 11 13)"><path d="M10.9 6.6C10.3 3.8 11.8 2 14.6 1.6c-.3 1.4-1.1 2.4-2.1 3 .9.1 2-.2 2.9-.8-.2 1.6-1.2 2.8-2.7 3.3l-1.5.4z" fill="#d8402f" stroke="#2b1503" stroke-width=".7"/><path d="M4.6 13.2C4.6 8.9 7.7 6.2 11.4 6.2c3.7 0 6.8 2.7 6.8 7l-.6.8H5.2z" fill="#d9a441" stroke="#2b1503" stroke-width=".9"/><path d="M11.4 6.2c-2 .3-3.6 1.5-4.5 3.4-.7 1.4-.9 2.8-.8 4.4h5.3z" fill="#f0cd7e" opacity=".85"/><path d="M4.8 13.6h13.2l-.7 6.1c-.1.8-.7 1.3-1.5 1.3H7c-.8 0-1.4-.5-1.5-1.3z" fill="#c9973f" stroke="#2b1503" stroke-width=".9"/><path d="M10.5 14.8h1.9v5h-1.9zM8.2 16.2h6.5v1.8H8.2z" fill="#2b1503"/></g></svg>';
  function helmetFor(p) { return (p && typeof p.missStreak === 'number' && p.missStreak >= 1) ? ' <span class="helmet-wrap" title="dropped their helmet">' + HELMET_SVG + '</span>' : ''; }
  function bootedTag(p) { return (p && p.booted) ? ' <span class="online-sub" title="dropped their helmet">OUT — dropped their helmet</span>' : ''; }
  global.WBW_HELMET = { svg: HELMET_SVG, forPlayer: helmetFor, bootedTag: bootedTag };

  /* src#9: profile numbers (QUICKPLAY is self-reported by the player) are coerced before they reach innerHTML. */
  function n0(v) { var x = Number(v); return isFinite(x) ? x : 0; }
  function escS(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(id) { return document.getElementById(id); }
  function toastS(m) { try { toast(m); } catch (e) { console.log('[online]', m); } }
  function sessionActive() { return !!ONLINE_SESSION; }

  /* ---- live profile usernames (Tom's rule, 2026-11-30) ----
     Wherever the online build names a player, a HUMAN is their profile
     USERNAME, fetched from profiles at render/apply time — never the seat's
     baked display_name, so a username change shows on the next render.
     Bots keep their general names. Fetched fresh on every call; nothing is
     persisted. Direct select first; the public-profile RPC is the fallback
     for any id the select cannot see. */
  /* public #31 5f: a profile created without a chosen username carries the generated handle
     'player-<hex>'. That is an id, not a name: the profile's display name speaks for it, then the
     seat's own display name, then the general — never the raw handle. */
  var AUTO_HANDLE = /^player-[0-9a-f]{6,}$/i;
  function realName(v) { return (typeof v === 'string' && v.trim() && !AUTO_HANDLE.test(v.trim())) ? v.trim() : null; }
  function profileName(r) { return r ? (realName(r.username) || realName(r.display_name)) : null; }
  function seatLabel(s, nameMap) {
    return (s && s.profile_id && nameMap && nameMap[s.profile_id]) || realName(s && s.display_name) || (s && s.general_id) || 'General';
  }
  function fetchUsernames(ids) {
    var want = (ids || []).filter(Boolean).filter(function (v, i, a) { return a.indexOf(v) === i; });
    if (!want.length || !SB()) return Promise.resolve({});
    function fillMissing(map) {
      var missing = want.filter(function (id) { return !map[id]; });
      if (!missing.length) return map;
      return Promise.all(missing.map(function (id) {
        return SB().rpc('get_public_profile', { p_id: id }).then(function (p) {
          var nm = profileName(p); if (nm) map[id] = nm;
        }).catch(function () {});
      })).then(function () { return map; });
    }
    var q = 'profiles?select=id,username,display_name&id=in.(' + want.join(',') + ')';
    return SB().select(q).then(function (rows) {
      var map = {};
      (rows || []).forEach(function (r) { var nm = profileName(r); if (nm) map[r.id] = nm; });
      return fillMissing(map);
    }).catch(function () { return fillMissing({}); });
  }
  function humanNameMap(seats) {
    return fetchUsernames((seats || []).filter(function (s) { return s.profile_id && !s.is_bot; }).map(function (s) { return s.profile_id; }));
  }
  /* Patch the adopted view's player labels: human seats -> live username. */
  function patchNames(nameMap, seats) {
    if (!S) return;
    nameMap = nameMap || {};
    (seats || []).forEach(function (s) {
      if (!s.profile_id || s.is_bot) return;
      var pl = (S.players || []).find(function (p) { return p.id === s.engine_player_id; });
      if (!pl) return;
      // the live name when it has landed; until then never leave a raw 'player-<hex>' handle showing (#31 5f)
      var nm = nameMap[s.profile_id] || (realName(pl.name) ? null : seatLabel(s, null));
      if (nm) pl.name = nm;
    });
  }
  function myUid() { var u = SB() && SB().getUser(); return u ? u.id : null; }
  function generals() { try { return COMMANDERS.map(function (c, i) { return { idx: i, name: c.name, color: c.color }; }); } catch (e) { return []; } }
  function generalIdx(name) { var g = generals(); for (var i = 0; i < g.length; i++) if (g[i].name === name) return i; return 0; }

  /* ---------------- entry / auth gate ---------------- */
  function enter() {
    if (!SB() || !SB().session()) { mountAuthGate(); return; }
    showOnline();
  }
  function mountAuthGate() {
    hideAllScreens();
    var gate = el('auth-gate'); if (!gate) { toastS('Sign-in could not load.'); return; }
    gate.classList.remove('hidden'); gate.innerHTML = '';
    if (authGateInst) { try { authGateInst.destroy(); } catch (e) {} authGateInst = null; }
    authGateInst = global.WBW_AUTH.mount(gate, {
      adapter: global.WBW_AUTH.createSupabaseAdapter(),
      onEvent: function (name, detail) {
        /* Item 40 (src#8): ONE auth state. A sign-out inside the online auth
           card must also tear down the online layer's own session state —
           leaveSession nulls ONLINE_SESSION and stops the lobby poll. (The
           adapter's signOut already cleared the stored Supabase session via
           sb.js; what leaked was everything the online layer kept.) */
        if (name === 'signed-out') { leaveSession(); }
        if (name === 'continue' && detail.user) {
          gate.classList.add('hidden'); gate.innerHTML = '';
          if (authGateInst) { try { authGateInst.destroy(); } catch (e) {} authGateInst = null; }
          if (pendingInvite) { showScreen('screen-online'); openRoom(pendingInvite.gameId); }
          else showOnline();
        }
      }
    });
  }
  function showOnline() { showScreen('screen-online'); refreshLobby(); }

  /* ---------------- lobby ---------------- */
  function setBody(html) { var b = el('online-body'); if (b) b.innerHTML = html; }
  /* Addendum A — multi-game registry cache: disposable, display-only.
   * Paints the list instantly from last-known metadata; the server list is
   * authoritative and replaces it wholesale on arrival. */
  /* src#8: the cache is per online account ('wbw_online_registry_v1:<uid>'); a cache written by a
     different account (or the old un-keyed one) is never painted. */
  var REG_KEY = 'wbw_online_registry_v1';
  function regKey() { var u = myUid(); return u ? REG_KEY + ':' + u : null; }
  function regRead() { var k = regKey(); if (!k) return {}; try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } }
  function regWrite(games) {
    var reg = {};
    games.forEach(function (x) { reg[x.game.id] = { name: x.game.name, status: x.game.status, group: x.group, turn_number: x.game.turn_number || null, updatedAt: Date.now() }; });
    var k = regKey(); if (!k) return;
    try { localStorage.setItem(k, JSON.stringify(reg)); } catch (e) {}
  }
  function groupOf(x) {
    var g = x.game;
    if (g.status === 'lobby') return 'LOBBY';
    if (g.status === 'finished' || g.status === 'abandoned') return 'FINISHED';
    if (g.status === 'active') return (g.current_seat != null && g.current_seat === x.seat.seat_index) ? 'YOUR TURN' : 'WAITING';
    return 'WAITING';
  }
  function clockText(g) { // Addendum B: countdowns only on active games, from turn_deadline
    if (g.status !== 'active' || !g.turn_deadline) return '';
    var ms = new Date(g.turn_deadline).getTime() - Date.now(); if (!(ms > 0)) return ' · clock expired — the table will move';
    var h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
    return ' · ' + h + 'h ' + String(m).padStart(2, '0') + 'm on the clock';
  }
  function refreshLobby() {
    var uid = myUid(); if (!uid) { mountAuthGate(); return; }
    stopLobbyPoll();
    var cached = regRead(); var cachedList = Object.keys(cached).map(function (id) { return { seat: {}, game: { id: id, name: cached[id].name, status: cached[id].status, turn_number: cached[id].turn_number }, group: cached[id].group, cached: true }; });
    if (cachedList.length) renderLobby(cachedList); // instant paint; replaced below
    var cols = 'seat_index,engine_player_id,general_id,color,display_name,is_bot,game_id,games(id,name,status,map_id,map_version,current_seat,turn_number,version,host_id,created_at,turn_deadline)';
    SB().select('seats?select=' + encodeURIComponent(cols) + '&profile_id=eq.' + encodeURIComponent(uid) + '&order=game_id.desc').then(function (rows) {
      var games = (rows || []).map(function (r) { return { seat: r, game: r.games }; }).filter(function (x) { return x.game; });
      games.forEach(function (x) { x.group = groupOf(x); });
      var order = { 'YOUR TURN': 0, 'WAITING': 1, 'LOBBY': 2, 'FINISHED': 3 };
      games.sort(function (a, b) { return (order[a.group] - order[b.group]) || String(b.game.created_at || '').localeCompare(String(a.game.created_at || '')); });
      regWrite(games);
      /* the "you are" label is the viewer's LIVE profile username (rule above),
         fetched at render time — never the seat's baked display_name. */
      fetchUsernames([uid]).then(function (nm) { renderLobby(games, nm[uid] || null); });
    }).catch(function (e) { if (!cachedList.length) setBody('<p>Could not load your games: ' + escS(e.message) + '</p>'); });
  }
  function renderLobby(games, myName) {
    var gs = generals();
    var lastGroup = null;
    var rows = games.map(function (x) {
      var g = x.game;
      var head = x.group !== lastGroup ? '<h4 class="online-h">' + escS(x.group || '') + '</h4>' : ''; lastGroup = x.group;
      var info = g.status === 'lobby' ? 'WAITING FOR PLAYERS' // Addendum B: no countdown in the lobby — the clock has not started
        : g.status === 'active' ? ('Turn ' + (g.turn_number || 1) + ' · seat ' + ((g.current_seat || 0) + 1) + ' to move' + clockText(g)) : g.status;
      return head + '<div class="online-row"><div class="grow"><b>' + escS(g.name) + '</b><div class="online-sub">' + escS(info) + (x.seat.general_id ? ' · you are ' + escS(myName || x.seat.general_id || '') : '') + '</div></div>' +
        '<button class="ghost-btn" data-open-game="' + escS(g.id) + '" data-status="' + escS(g.status) + '">' + (g.status === 'active' ? 'ENTER GAME' : g.status === 'lobby' ? 'LOBBY ROOM' : 'VIEW') + '</button></div>';
    }).join('');
    setBody(
      '<h3 class="online-h">MY GAMES</h3>' + (rows || '<p class="online-sub">No online games yet. Create one below, or open an invite link.</p>') +
      '<label class="online-l"><input type="checkbox" id="on-vacation"> VACATION MODE — while this is on, a missed turn passes quietly and never drops your helmet.</label>' +
      '<h3 class="online-h">CREATE A WAR</h3>' +
      '<label class="online-l">NAME <input id="on-name" type="text" placeholder="Untitled War"></label>' +
      '<label class="online-l">YOUR GENERAL <select id="on-general">' + gs.map(function (g) { return '<option value="' + escS(g.name) + '">' + escS(g.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="online-l">SEATS (2-10) <input id="on-seats" type="number" min="2" max="10" value="4"></label>' +
      '<label class="online-l">FOG <select id="on-fog">' + FOGS.map(function (f) { return '<option value="' + f + '"' + (f === 'medium' ? ' selected' : '') + '>' + f.toUpperCase() + '</option>'; }).join('') + '</select></label>' +
      '<label class="online-l">TURN HOURS <input id="on-hours" type="number" min="1" value="24"></label>' +
      '<p class="online-sub">Map: Colossal Crusade (crusade v3) — the only online map in v1.</p>' +
      '<button class="ghost-btn" id="on-create">CREATE LOBBY</button>' +
      '<h3 class="online-h">JOIN BY INVITE LINK</h3>' +
      '<textarea id="on-paste" placeholder="Paste an invite link (#o=...&invite=...)"></textarea>' +
      '<button class="ghost-btn" id="on-join-paste">OPEN INVITE</button>' +
      '<h3 class="online-h">FIND A GENERAL</h3>' +
      '<div class="online-row"><input id="on-search" type="text" placeholder="Search by name or username"><button class="ghost-btn" id="on-search-btn">SEARCH</button></div>' +
      '<div id="online-search-results"></div><div id="online-profile-panel"></div>'
    );
    var vac = el('on-vacation');
    if (vac && global.WBW_AUTH) {
      var ad = global.WBW_AUTH.createSupabaseAdapter();
      ad.getVacation().then(function (r) { if (r && r.ok) vac.checked = !!r.vacation; });
      vac.addEventListener('change', function () {
        ad.setVacation(vac.checked).then(function (r) {
          if (r && r.ok) toastS(vac.checked ? 'Vacation mode is ON.' : 'Vacation mode is OFF.');
          else { vac.checked = !vac.checked; toastS('Vacation mode could not be saved. Try again.'); }
        });
      });
    }
    var c = el('on-create'); if (c) c.addEventListener('click', createLobby);
    var j = el('on-join-paste'); if (j) j.addEventListener('click', function () { parseLink(el('on-paste').value); });
    var s = el('on-search-btn'); if (s) s.addEventListener('click', doSearch);
    document.querySelectorAll('[data-open-game]').forEach(function (b) { b.addEventListener('click', function () {
      if (b.dataset.status === 'active') openGame(b.dataset.openGame); else openRoom(b.dataset.openGame);
    }); });
  }
  function myDisplayName(fallback) {
    try { if (typeof PROFILE !== 'undefined' && PROFILE.displayName) return PROFILE.displayName; } catch (e) {}
    return fallback || '';
  }
  function createLobby() {
    var name = el('on-name').value.trim(), gen = el('on-general').value;
    var seats = Math.max(2, Math.min(10, parseInt(el('on-seats').value, 10) || 4));
    var fog = el('on-fog').value, hours = parseInt(el('on-hours').value, 10) || 24;
    var g = generals()[generalIdx(gen)] || {};
    SB().rpc('create_lobby', { p_name: name || 'Untitled War', p_map_id: 'crusade', p_map_version: 3,
      p_settings: { fog: fog }, p_seat_count: seats, p_general_id: gen, p_color: g.color || '#888888',
      p_display_name: myDisplayName(''), p_turn_hours: hours }).then(function (gid) {
      toastS('Lobby created.'); openRoom(typeof gid === 'string' ? gid : gid);
    }).catch(function (e) { toastS('Could not create the lobby: ' + e.message); });
  }

  /* ---------------- lobby room ---------------- */
  function stopLobbyPoll() { if (lobbyTimer) { clearInterval(lobbyTimer); lobbyTimer = null; } }
  function fetchGameAndSeats(gid) {
    var gcols = 'id,name,status,map_id,map_version,settings,current_seat,turn_number,version,host_id,turn_hours,created_at,winner_player_id,turn_deadline';
    return Promise.all([
      SB().select('games?select=' + encodeURIComponent(gcols) + '&id=eq.' + encodeURIComponent(gid)),
      SB().select('seats?select=*&game_id=eq.' + encodeURIComponent(gid) + '&order=seat_index.asc')
    ]).then(function (r) { return { game: (r[0] || [])[0] || null, seats: r[1] || [] }; });
  }
  var ROOM_NAMES = {}; // profile_id -> live username for the open room (refreshed every room poll; never persisted)
  function openRoom(gid) {
    stopLobbyPoll();
    fetchGameAndSeats(gid).then(function (data) {
      /* public #31 3a/3c: a guest who is not seated yet cannot read the game (RLS), so the room
         never rendered and the invite fell back to MY GAMES with no way to join. Holding this war's
         invite, the guest gets the seat-claim panel first; claiming seats them, then the room opens. */
      if (!data.game && pendingInvite && pendingInvite.gameId === gid && pendingInvite.token) { renderInviteJoin(pendingInvite); return; }
      if (!data.game) { toastS('That game could not be found.'); refreshLobby(); return; }
      currentRoom = data;
      humanNameMap(data.seats).then(function (nm) { ROOM_NAMES = nm; renderRoom(); });
      lobbyTimer = setInterval(function () {
        fetchGameAndSeats(gid).then(function (d2) {
          if (!d2.game) return;
          var changed = d2.game.status !== currentRoom.game.status || d2.seats.length !== currentRoom.seats.length ||
            d2.seats.some(function (s, i) { return !currentRoom.seats[i] || s.profile_id !== currentRoom.seats[i].profile_id || s.is_bot !== currentRoom.seats[i].is_bot; });
          currentRoom = d2;
          /* usernames are read live: a change re-renders the room on this poll */
          humanNameMap(d2.seats).then(function (nm) {
            var nameChanged = JSON.stringify(nm) !== JSON.stringify(ROOM_NAMES);
            ROOM_NAMES = nm;
            if (changed || nameChanged) renderRoom();
          });
        }).catch(function () {});
      }, 4000);
    }).catch(function (e) { toastS('Could not open the lobby room: ' + e.message); });
  }
  function renderRoom() {
    showScreen('screen-online');
    var data = currentRoom, g = data.game, uid = myUid(), isHost = g.host_id === uid;
    var seated = data.seats.some(function (s) { return s.profile_id === uid; });
    var runnerUrl = SB().config.runnerUrl;
    var seatRows = data.seats.map(function (s) {
      var who = s.is_bot ? ('BOT · ' + escS(s.general_id || '') + ' (' + escS(s.bot_level || 'KNIGHT') + ')')
        : s.profile_id ? escS(seatLabel(s, ROOM_NAMES)) : 'OPEN SEAT';
      var clear = (isHost && g.status === 'lobby' && s.seat_index !== 0 && !s.profile_id) ? ' <button class="ghost-btn" data-clear-seat="' + s.seat_index + '">CLEAR</button>' : '';
      return '<div class="online-row"><span class="dot" style="background:' + (/^#[0-9A-Fa-f]{6}$/.test(s.color || '') ? s.color : '#666') + '"></span><div class="grow"><b>Seat ' + (s.seat_index + 1) + ' · ' + escS(s.general_id || '—') + '</b><div class="online-sub">' + who + '</div></div>' + clear + '</div>';
    }).join('');
    var gs = generals();
    var hostControls = '';
    if (isHost && g.status === 'lobby') {
      hostControls = '<h3 class="online-h">ADD A BOT</h3>' +
        '<label class="online-l">GENERAL <select id="on-bot-general">' + gs.map(function (x) { return '<option value="' + escS(x.name) + '">' + escS(x.name) + '</option>'; }).join('') + '</select></label>' +
        '<label class="online-l">LEVEL <select id="on-bot-level">' + LEVELS.map(function (l) { return '<option>' + l + '</option>'; }).join('') + '</select></label>' +
        '<button class="ghost-btn" id="on-add-bot">ADD BOT</button>' +
        '<h3 class="online-h">INVITE</h3><div id="on-invite-box"><button class="ghost-btn" id="on-invite">CREATE INVITE LINK</button></div>' +
        '<h3 class="online-h">START</h3><div id="on-start-box">' +
        (runnerUrl ? '<button class="ghost-btn" id="on-start">START GAME</button>' : '<p class="online-sub">Game runner not deployed yet — the game will start when the runner is live.</p>') + '</div>';
    }
    var joinControls = '';
    if (!seated && g.status === 'lobby') {
      joinControls = '<h3 class="online-h">TAKE A SEAT</h3>' +
        '<label class="online-l">YOUR GENERAL <select id="on-join-general">' + gs.map(function (x) { return '<option value="' + escS(x.name) + '">' + escS(x.name) + '</option>'; }).join('') + '</select></label>' +
        '<button class="ghost-btn" id="on-join-seat">JOIN THIS WAR</button>';
    }
    var enterBtn = g.status === 'active' ? '<button class="ghost-btn" id="on-enter">ENTER GAME</button>' : '';
    var leaveBtn = (seated && !isHost && g.status === 'lobby') ? '<button class="ghost-btn" id="on-leave">LEAVE LOBBY</button>' : '';
    setBody('<button class="ghost-btn" id="on-back">← MY GAMES</button>' +
      '<h3 class="online-h">' + escS(g.name) + '</h3><p class="online-sub">Status: ' + escS(g.status) + ' · Map: crusade v3 · Fog: ' + escS((g.settings && g.settings.fog) || 'medium') + (g.status === 'lobby' ? ' · WAITING FOR PLAYERS — the ' + (g.turn_hours || 24) + 'h clock starts when the game starts' : ' · Turn clock: ' + (g.turn_hours || 24) + 'h' + clockText(g)) + '</p>' +
      seatRows + hostControls + joinControls +
      '<div class="online-row">' + enterBtn + leaveBtn + '</div><div id="online-profile-panel"></div>');
    el('on-back').addEventListener('click', function () { stopLobbyPoll(); refreshLobby(); });
    document.querySelectorAll('[data-clear-seat]').forEach(function (b) { b.addEventListener('click', function () {
      SB().rpc('lobby_clear_seat', { p_game_id: g.id, p_seat_index: parseInt(b.dataset.clearSeat, 10) }).then(function () { openRoom(g.id); }).catch(function (e) { toastS(e.message); });
    }); });
    var ab = el('on-add-bot'); if (ab) ab.addEventListener('click', function () {
      var gen = el('on-bot-general').value, gg = generals()[generalIdx(gen)] || {};
      SB().rpc('lobby_add_bot', { p_game_id: g.id, p_bot_level: el('on-bot-level').value, p_general_id: gen, p_color: gg.color || '#888888', p_display_name: gen })
        .then(function () { openRoom(g.id); }).catch(function (e) { toastS('Could not add the bot: ' + e.message); });
    });
    var iv = el('on-invite'); if (iv) iv.addEventListener('click', function () {
      SB().rpc('create_invite', { p_game_id: g.id }).then(function (token) {
        var link = location.origin + location.pathname + '#o=' + g.id + '&invite=' + token;
        el('on-invite-box').innerHTML = '<textarea readonly id="on-invite-link">' + escS(link) + '</textarea><p class="online-sub">Send this link to a friend. It claims a seat in this lobby.</p>';
      }).catch(function (e) { toastS('Could not create an invite: ' + e.message); });
    });
    var st = el('on-start'); if (st) st.addEventListener('click', function () {
      /* Item 37 (src#4): the runner authorizes per action per game — start
         requires the HOST's user JWT. There is deliberately no anon-key
         fallback any more: the anon key is not a user and the runner refuses
         it, so a missing session is a plain sign-in problem, said out loud
         (Item 28's no-silent-failure rule), never a doomed request. */
      var sess = SB() && SB().session();
      if (!sess || !sess.access_token) { toastS('You are not signed in — sign in again to start this game.'); return; }
      var hdrs = { 'Content-Type': 'application/json', apikey: SB().anonKey, Authorization: 'Bearer ' + sess.access_token };
      fetch(runnerUrl, { method: 'POST', headers: hdrs, body: JSON.stringify({ action: 'start', game_id: g.id }) })
        .then(function (r) { if (!r.ok) throw new Error('runner ' + r.status); toastS('Start sent to the runner.'); })
        .catch(function (e) { toastS('The runner did not start the game: ' + e.message); });
    });
    var jn = el('on-join-seat'); if (jn) jn.addEventListener('click', function () {
      if (!pendingInvite || pendingInvite.gameId !== g.id) { toastS('Open this war through its invite link to claim a seat.'); return; }
      claimInvite(pendingInvite, el('on-join-general').value);
    });
    var en = el('on-enter'); if (en) en.addEventListener('click', function () { stopLobbyPoll(); openGame(g.id); });
    var lv = el('on-leave'); if (lv) lv.addEventListener('click', function () {
      SB().rpc('lobby_leave', { p_game_id: g.id }).then(function () { stopLobbyPoll(); refreshLobby(); }).catch(function (e) { toastS(e.message); });
    });
  }
  function renderInviteJoin(inv) {
    showScreen('screen-online');
    var gs = generals();
    setBody('<button class="ghost-btn" id="on-back">← MY GAMES</button>' +
      '<h3 class="online-h">TAKE A SEAT</h3>' +
      '<label class="online-l">YOUR GENERAL <select id="on-join-general">' + gs.map(function (x) { return '<option value="' + escS(x.name) + '">' + escS(x.name) + '</option>'; }).join('') + '</select></label>' +
      '<button class="ghost-btn" id="on-join-seat">JOIN THIS WAR</button><div id="online-profile-panel"></div>');
    el('on-back').addEventListener('click', function () { stopLobbyPoll(); refreshLobby(); });
    el('on-join-seat').addEventListener('click', function () { claimInvite(inv, el('on-join-general').value); });
  }
  function claimInvite(inv, generalName) {
    var gg = generals()[generalIdx(generalName)] || {};
    SB().rpc('claim_invite', { p_token: inv.token, p_general_id: generalName, p_color: gg.color || '#888888', p_display_name: myDisplayName('') })
      .then(function () { toastS('Seat claimed. Welcome to the war.'); pendingInvite = null; openRoom(inv.gameId); })
      .catch(function (e) { toastS('Could not claim that invite: ' + e.message); });
  }

  /* ---------------- hash routing / paste ---------------- */
  function parseHash() {
    var h = location.hash || ''; if (h.indexOf('#o=') !== 0) return null;
    var q = {}; h.slice(3).split('&').forEach(function (kv) { var p = kv.split('='); q[decodeURIComponent(p[0])] = decodeURIComponent(p.slice(1).join('=') || ''); });
    // '#o=<gameId>&invite=<token>' — gameId is the first segment's value before '&'
    var gid = (h.slice(3).split('&')[0] || '').split('='); var gameId = gid.length > 1 ? gid.slice(1).join('=') : gid[0];
    return { gameId: decodeURIComponent(gameId || ''), token: q.invite || null };
  }
  function parseLink(text) {
    var m = String(text || '').match(/#o=([0-9a-fA-F-]{36})(?:&invite=([A-Za-z0-9_-]+))?/);
    if (!m) { toastS('That does not look like an online invite link.'); return; }
    routeInvite({ gameId: m[1], token: m[2] || null });
  }
  function routeInvite(inv) {
    if (!inv.gameId) return;
    if (inv.token) pendingInvite = inv;
    if (!SB() || !SB().session()) { mountAuthGate(); return; }
    // Already seated (or host) → straight to the room; otherwise the room renders the join control.
    // (Not showOnline(): its MY GAMES list resolves later and painted over the room — #31 3a.)
    showScreen('screen-online');
    openRoom(inv.gameId);
  }
  function routeFromHash() { var inv = parseHash(); if (inv && inv.gameId) { routeInvite(inv); return true; } return false; }

  /* ---------------- player search + public profiles ---------------- */
  function doSearch() {
    var q = el('on-search').value.trim();
    SB().rpc('search_profiles', { p_query: q, p_limit: 20 }).then(function (rows) {
      var box = el('online-search-results');
      box.innerHTML = (rows || []).map(function (r) {
        return '<div class="online-row"><div class="grow"><b>' + escS(r.display_name || r.username) + '</b><div class="online-sub">@' + escS(r.username) + ' · ' + n0(r.wins) + 'W / ' + n0(r.losses) + 'L online' + (r.rating != null ? ' · rating ' + Math.round(n0(r.rating)) : '') + '</div></div><button class="ghost-btn" data-profile="' + escS(r.id) + '">PROFILE</button></div>';
      }).join('') || '<p class="online-sub">No generals matched.</p>';
      box.querySelectorAll('[data-profile]').forEach(function (b) { b.addEventListener('click', function () { showProfile(b.dataset.profile); }); });
    }).catch(function (e) { toastS('Search failed: ' + e.message); });
  }
  function block(title, o, note) {
    if (!o) return '';
    return '<div class="online-block"><h4>' + title + '</h4><div class="online-sub">' + (note || '') + '</div>' +
      '<div>Games ' + (o.games != null ? n0(o.games) : (n0(o.wins) + n0(o.losses))) + ' · Wins ' + n0(o.wins) + ' · Losses ' + n0(o.losses) +
      (o.eliminations != null ? ' · Eliminations ' + n0(o.eliminations) : '') + '</div></div>';
  }
  function showProfile(id) {
    SB().rpc('get_public_profile', { p_id: id }).then(function (p) {
      var panel = el('online-profile-panel'); if (!panel || !p) return;
      var troph = (p.trophies || []).map(function (t) { return '<div class="online-sub">🏆 ' + escS(t.tournament_name) + ' — ' + escS(String(t.won_at || '').slice(0, 10)) + '</div>'; }).join('');
      panel.innerHTML = '<div class="online-block"><h4>' + escS(p.display_name || p.username) + ' <span class="online-sub">@' + escS(p.username) + '</span></h4>' +
        (p.default_general ? '<div class="online-sub">General: ' + escS(p.default_general) + '</div>' : '') +
        block('ONLINE', p.online, 'Server record — verified.') + block('QUICKPLAY', p.quickplay, 'Self-reported — unverified.') + block('TOTAL', p.total, '') +
        (p.rating ? '<div>Rating: ' + Math.round(n0(p.rating.rating)) + ' (RD ' + Math.round(n0(p.rating.rd)) + (p.rating.provisional ? ', provisional' : '') + ')</div>' : '') +
        (p.nemesis_vs_me ? '<div>Nemesis vs you: ' + n0(p.nemesis_vs_me.games) + ' games · ' + n0(p.nemesis_vs_me.wins) + 'W / ' + n0(p.nemesis_vs_me.losses) + 'L · elims ' + n0(p.nemesis_vs_me.eliminations_for) + ' for / ' + n0(p.nemesis_vs_me.eliminations_against) + ' against</div>' : '') +
        troph + '</div>';
    }).catch(function (e) { toastS('Could not load that profile: ' + e.message); });
  }

  /* ---------------- in-game session ---------------- */
  function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
  function fetchView(gid) {
    var uid = myUid();
    return SB().select('game_views?select=*&game_id=eq.' + encodeURIComponent(gid) + '&profile_id=eq.' + encodeURIComponent(uid)).then(function (rows) { return (rows || [])[0] || null; });
  }
  /* The server view is fog-shaped: it omits the deck, the discard pile and
     the other players' hands entirely. The client's render path
     (ENGINE.viewFor -> cloneState) assumes the full local state shape and
     slices those fields — adopting the raw view threw on every refresh
     and, inside openGame's chain, stopped the live watch from starting.
     Fill the absent fields with empty defaults; no information is
     invented (an enemy hand stays faceless, and the client never reads
     a deck count from state). */
  function normalizeView(view) {
    if (!Array.isArray(view.deck)) view.deck = [];
    if (!Array.isArray(view.discard)) view.discard = [];
    (view.players || []).forEach(function (p) { if (!Array.isArray(p.cards)) p.cards = []; });
    return view;
  }
  function applyView(viewRow, seats, nameMap) {
    var view = normalizeView(typeof viewRow.view === 'string' ? JSON.parse(viewRow.view) : viewRow.view);
    /* WBW-GOLIVE (assembly fix, rebased onto v2.0.11): the boards/resetview base
       made MAP mutable per selected board (Warfare/Reaches), so the v209
       assumption "MAP is always crusade" no longer holds. Online games are
       crusade-only in v1: rehydrate from the cached crusade bundle (populated
       at boot in dev and deploy alike), point the board globals at it, and
       adopt CUR_MAP_ID via the base's own mapIdOf invariant (the §6 fix).
       LOCAL_GAME = false: an online war is not a local war — no local record,
       no replay, no games-store entry (the server owns its state). */
    var cmap = (typeof MAP_CACHE !== 'undefined' && MAP_CACHE['crusade']) || MAP;
    S = view; S.map = cmap; // rehydrate the crusade bundle; the stored view carries no map
    MAP = cmap; try { CUR_MAP_ID = (typeof mapIdOf === 'function') ? mapIdOf(cmap) : 'crusade'; } catch (e) {}
    try { LOCAL_GAME = false; } catch (e) {}
    MODE = 'online';
    PLAYER_META = {};
    (seats || []).forEach(function (s) {
      PLAYER_META[s.engine_player_id] = { commanderIdx: generalIdx(s.general_id), isBot: !!s.is_bot };
    });
    var mine = (seats || []).find(function (s) { return s.profile_id === myUid(); });
    if (mine) { PROFILE_PID = mine.engine_player_id; ONLINE_SESSION.myPid = mine.engine_player_id; }
    if (nameMap) ONLINE_SESSION.names = nameMap;
    patchNames(nameMap, seats); // human labels = live names (a raw handle is replaced even before they land)
    ONLINE_SESSION.version = viewRow.version;
    try { GAME_NAME = ONLINE_SESSION.name || GAME_NAME; } catch (e) {}
    RESULT_RECORDED = true; // the server books the result — local record stays OFF in online games
  }
  /* Apply a view NOW with the last-known live usernames, then refresh the
     names from profiles in the background and patch them in when they land.
     State application must never wait on the names fetch — a slow profiles
     call can delay a label, never a move (watch-live rule). */
  function applyViewLive(viewRow, seats) {
    applyView(viewRow, seats, (ONLINE_SESSION && ONLINE_SESSION.names) || null);
    humanNameMap(seats).then(function (nm) {
      if (!ONLINE_SESSION) return;
      var changed = JSON.stringify(nm) !== JSON.stringify(ONLINE_SESSION.names || {});
      ONLINE_SESSION.names = nm;
      if (changed) { patchNames(nm, seats); try { refresh(); } catch (e) {} }
    }).catch(function () {});
    return Promise.resolve();
  }
  function openGame(gid) {
    stopPoll(); stopLobbyPoll();
    Promise.all([fetchGameAndSeats(gid), fetchView(gid)]).then(function (r) {
      var data = r[0], viewRow = r[1];
      if (!data.game) { toastS('That game could not be found.'); return; }
      if (data.game.status === 'lobby') { currentRoom = data; renderRoom(); return; }
      if (!viewRow) { toastS('Your board is not ready yet — the runner prepares it when the game starts.'); currentRoom = data; renderRoom(); return; }
      ONLINE_SESSION = { gameId: gid, myPid: null, version: viewRow.version, name: data.game.name, lastGameVersion: data.game.version };
      applyViewLive(viewRow, data.seats).then(function () {
        try { GAME_ID++; BOT_RUNNING = false; } catch (e) {}
        buildBoardStatic();
        enterBoard();
        try { if (S && ONLINE_SESSION.myPid && curId(S) !== ONLINE_SESSION.myPid) hideTurnCard(); } catch (e) {}
        startPoll(gid);
      });
    }).catch(function (e) { toastS('Could not open the game: ' + e.message); });
  }
  /* LIVE UPDATES (Tom's rule, 2026-11-30: an open online game is watched
     live — never refreshed by hand). Every 4 s while the board is open this
     poll compares the game's state version; a new version is pulled through
     the SAME redacted per-player view (game_views) as entry and applied in
     place: applyView swaps state only, refresh() re-renders — the camera
     (viewBox) is the player's and is not touched. If the turn arrived, the
     YOUR TURN card fires. The same tick refreshes human player labels from
     profiles, so a username change lands live too. */
  function startPoll(gid) {
    stopPoll();
    var applying = false; // one update chain at a time — ticks never stack
    pollTimer = setInterval(function () {
      if (!ONLINE_SESSION || ONLINE_SESSION.gameId !== gid) { stopPoll(); return; }
      var gs = document.getElementById('game-screen');
      if (gs && gs.classList.contains('hidden')) return; // the watch runs while the game screen is open
      if (applying) return;
      fetchGameAndSeats(gid).then(function (data) {
        if (!data.game || !ONLINE_SESSION) return;
        var wasMine = S && curId(S) === ONLINE_SESSION.myPid;
        if (data.game.winner_player_id && S && !S.winner) {
          applying = true;
          fetchView(gid).then(function (vr) {
            if (vr) { applyViewLive(vr, data.seats).then(function () { applying = false; refresh(); showVictory(); }); }
            else applying = false;
          }).catch(function () { applying = false; });
          stopPoll(); return;
        }
        /* public #31 5c: games.version bumps when a move is APPLIED, the view only when it is
           FINALIZED. Keyed on games.version, a tick that landed in between grabbed the pre-finalize
           view, recorded the new version and never refetched — the turn pass and YOUR TURN were lost.
           The watch now keys on the VIEW: while the applied view is behind games.version it refetches
           every tick, and it applies any view newer than the one on the board. */
        if (data.game.version > (ONLINE_SESSION.version || 0) || data.game.version !== ONLINE_SESSION.lastGameVersion) {
          applying = true;
          fetchView(gid).then(function (vr) {
            if (!vr || !ONLINE_SESSION) { applying = false; return; }
            if (vr.version <= (ONLINE_SESSION.version || 0)) { // not finalized yet — the next tick asks again
              if (vr.version >= data.game.version) ONLINE_SESSION.lastGameVersion = data.game.version;
              applying = false; return;
            }
            applyViewLive(vr, data.seats).then(function () {
              if (vr.version >= data.game.version) ONLINE_SESSION.lastGameVersion = data.game.version;
              applying = false;
              refresh();
              if (!wasMine && S && curId(S) === ONLINE_SESSION.myPid && !S.winner) showTurnCard(ONLINE_SESSION.myPid);
            });
          }).catch(function () { applying = false; });
        } else {
          /* no move landed — still keep human labels live (username changes) */
          humanNameMap(data.seats).then(function (nm) {
            if (!ONLINE_SESSION) return;
            if (JSON.stringify(nm) !== JSON.stringify(ONLINE_SESSION.names || {})) {
              ONLINE_SESSION.names = nm; patchNames(nm, data.seats); refresh();
            }
          }).catch(function () {});
        }
      }).catch(function () {});
    }, 4000);
  }
  function leaveSession() { ONLINE_SESSION = null; stopPoll(); }

  /* ---------------- action seam (client.js doAction) ---------------- */
  /* public #31 5e: a move sent while the previous one was still settling went out on the
     pre-settle board (its base version and turn), and the server refused it — the first END TURN
     after attacking came back "not_your_turn". Moves now go out ONE AT A TIME: each waits for the
     previous move's view to settle, then is re-checked against the settled board's turn before it is sent
     (the server stays the judge of everything else).
     sendAction returns a promise of { ok } that resolves once THIS move's view is on the board
     (5d: online blitz awaits each round through it). */
  var moveQueue = Promise.resolve();
  function sendAction(action) {
    var run = moveQueue.then(function () { return sendNow(action); });
    moveQueue = run.catch(function () {});
    return run;
  }
  function sendNow(action) {
    if (!ONLINE_SESSION) return Promise.resolve({ ok: false });
    if (!S || curId(S) !== ONLINE_SESSION.myPid) {
      var cur = S ? dispName(S, curId(S)) : 'another general';
      toastS('Not your turn — waiting on ' + cur); return Promise.resolve({ ok: false });
    }
    var gid = ONLINE_SESSION.gameId, baseVersion = ONLINE_SESSION.version, prev = curId(S);
    return SB().rpc('apply_move', { p_game_id: gid, p_action: action, p_base_version: baseVersion }).then(function (res) {
      var target = (res && res.version) || (baseVersion + 1);
      var tries = 0;
      return new Promise(function (resolve) {
        (function pollView() {
          tries++;
          if (!ONLINE_SESSION || ONLINE_SESSION.gameId !== gid) { resolve({ ok: false }); return; }
          Promise.all([fetchView(gid), fetchGameAndSeats(gid)]).then(function (r) {
            var vr = r[0];
            if (vr && vr.version >= target) {
              ONLINE_SESSION.lastGameVersion = r[1].game ? r[1].game.version : ONLINE_SESSION.lastGameVersion;
              applyViewLive(vr, r[1].seats).then(function () { afterAction(prev); resolve({ ok: true }); }); // same post-action UI path doAction uses — persist/record stay gated by the seams
            } else if (tries < 15) setTimeout(pollView, 700);
            else { toastS('Move sent — waiting for the runner to settle the board.'); resolve({ ok: false, pending: true }); }
          }).catch(function () { if (tries < 15) setTimeout(pollView, 700); else resolve({ ok: false, pending: true }); });
        })();
      });
    }).catch(function (e) {
      if (e.code === 'WBW01' || /stale/i.test(e.message || '')) {
        toastS('The board moved under you — resyncing.');
        return Promise.all([fetchView(gid), fetchGameAndSeats(gid)]).then(function (r) {
          if (r[0]) return applyViewLive(r[0], r[1].seats).then(function () { refresh(); return { ok: false }; });
          return { ok: false };
        }).catch(function () { return { ok: false }; });
      }
      toastS('Move refused: ' + e.message);
      return { ok: false };
    });
  }
  function handleAction(action) {
    if (!ONLINE_SESSION) return false;
    sendAction(action);
    return true;
  }

  global.WBW_ONLINE = { enter: enter, showOnline: showOnline, refreshLobby: refreshLobby, openRoom: openRoom,
    openGame: openGame, routeFromHash: routeFromHash, handleAction: handleAction, sendAction: sendAction, sessionActive: sessionActive,
    leaveSession: leaveSession, _session: function () { return ONLINE_SESSION; } };
  global.WBW_ONLINE_ACTIVE = sessionActive;
})(typeof window !== 'undefined' ? window : globalThis);

}).call(this); } catch (e) { setTimeout(function () { throw e; }); }
