/*
 * arcade-chat.js — WAR BETWEEN WORLDS · Arcade · chat between the two generals of an online Arcade game.
 * ARCADECHAT1 (Tom 2026-12-14 "Add a chat online words with generals", "Any thing that has online chess checkers etc should
 * have a chat", "No bots on those"): one chat, shared by Words with Generals, chess and checkers; online games only, never
 * against a bot. Lines go through the PROPOSED RPCs arcade_chat_send / arcade_chat_list (0006_arcade_chat.sql): the two
 * players only, 200 characters, rate-limited, open while the game runs and for 24 hours after. Polled while the game is on
 * screen (4 s with the chat open, 12 s closed); no alerts. Every on-screen string is functional and PROPOSED.
 * Use: var c = WBW_ARCADE_CHAT.create({ host, title, btnClass }); put c.button where it belongs; c.setGame(id or null);
 * c.hide(); c.destroy(). host is the positioned element the panel covers; title() gives the other general's name.
 * BLOCK1 (Tom 2026-12-14 "Build block and report"): a ⋯ button in the chat header opens BLOCK OR REPORT for the other general
 * (arcade_report / arcade_block / arcade_unblock, 0008). Shown only when arcade_chat_list answers `blocked`, i.e. once 0008 is live.
 * CHATX1 (Tom 2026-12-14 "there should only be an x mid arcade game and that takes you back to the game from chat"): the chat
 * has no CLOSE button of its own. While a chat is open, the Arcade's X (the Home Arcade's X or the war drawer's X) closes the
 * chat and leaves you in the game; with no chat open the X closes the Arcade as before. BACK still shows on BLOCK OR REPORT.
 * CHATX2: the same goes for the X on the plain overlay a game falls back to when the Arcade can't open over Home.
 */
(function (global) {
  'use strict';
  var STR = {
    chat: 'CHAT', close: 'CLOSE', send: 'SEND', ph: 'Message',                 /* PROPOSED */
    none: 'No messages yet. Say hello.', shut: 'This chat is closed.',        /* PROPOSED */
    wait: 'Loading.',                                                          /* PROPOSED */
    errs: { ab_rate: 'Too fast. Wait a moment and send again.', ab_chat_closed: 'This chat is closed.', /* PROPOSED */
      ab_chat_long: 'Keep it under 200 characters.', ab_not_found: 'That game is gone.' },
    netErr: 'Could not send. Check your connection and try again.',           /* PROPOSED */
    /* BLOCK1, all PROPOSED */
    more: '\u22ef', moreL: 'Block or report', back: 'BACK', sheetH: 'BLOCK OR REPORT',
    repH: 'Report', why: 'What happened?',
    reasons: [['chat', 'Abusive chat'], ['cheating', 'Cheating'], ['name', 'Offensive name'], ['other', 'Something else']],
    notePh: 'Details (optional)', alsoBlock: 'Also block', sendRep: 'SEND REPORT', repSent: 'Report sent. A commissioner will look at it.',
    blkH: 'Block', blkD: 'They can\'t match with you, chat with you or send you requests. A game in play keeps going.',
    blk: 'BLOCK', blkArm: 'TAP AGAIN TO BLOCK', blkDone: 'Blocked.', blkOn: 'You blocked this general.', unblk: 'UNBLOCK', unblkDone: 'Unblocked.',
    sErrs: { ab_rate: 'Limit reached. Try again tomorrow.', ab_not_found: 'That game is gone.', ab_note_long: 'Keep details under 300 characters.' }
  };
  var SEEN_KEY = 'wbw_arcade_chat_seen', MAX = 200;
  var CSS = [
    '.wac-badge{display:inline-block;min-width:18px;height:18px;line-height:18px;margin-left:5px;padding:0 5px;border-radius:9px;background:#b8432f;color:#fff;',
    'font-size:11px;font-family:var(--font-body,"Alegreya",Georgia,serif);font-weight:700;letter-spacing:0;text-align:center;vertical-align:1px;text-decoration:none}',
    '.wac-panel{position:absolute;inset:0;z-index:10;display:flex;flex-direction:column;background:var(--ink-navy,#0a0d1d);color:var(--cream,#efe6cc);',
    'font-family:var(--font-body,"Alegreya",Georgia,serif);touch-action:pan-x pan-y}',
    '.wac-panel[hidden]{display:none}',
    '.wac-panel *{box-sizing:border-box}',
    '.wac-panel [hidden]{display:none!important}',
    '.wac-head{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:7px 8px;border-bottom:1px solid var(--bronze-dk,#5d4a1e)}',
    '.wac-t{flex:1 1 auto;min-width:0;font-family:var(--font-head,"Cinzel",serif);font-size:14px;letter-spacing:1px;color:var(--gold-hi,#f0c75e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.wac-x{font-family:var(--font-head,"Cinzel",serif);font-size:12px;font-weight:700;letter-spacing:1px;background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);',
    'border:1px solid var(--bronze,#8a6d2f);border-radius:6px;padding:0 10px;min-height:36px;cursor:pointer}',
    '.wac-list{flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:6px;padding:10px;-webkit-overflow-scrolling:touch}',
    '.wac-b{max-width:80%;padding:7px 11px;border-radius:12px;font-size:15px;line-height:1.3;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text}',
    '.wac-b.them{align-self:flex-start;background:#1b2140;border:1px solid #2a3260;border-bottom-left-radius:3px}',
    '.wac-b.me{align-self:flex-end;background:var(--bronze-dk,#5d4a1e);color:var(--parchment,#e9dcba);border-bottom-right-radius:3px}',
    '.wac-chip{flex:0 0 auto;min-height:36px;padding:0 12px;border-radius:18px;border:1px solid var(--bronze,#8a6d2f);background:var(--wood,#241708);color:var(--cream,#efe6cc);font-family:inherit;font-size:14px;cursor:pointer}',
    '.wac-chip[disabled]{opacity:.4}',
    '.wac-form{flex:0 0 auto;display:flex;gap:8px;padding:8px 10px 4px}',
    '.wac-form input{flex:1 1 auto;min-width:0;min-height:44px;border-radius:8px;border:2px solid var(--bronze,#8a6d2f);background:#0d1122;color:var(--cream,#efe6cc);',
    'font-size:16px;padding:0 10px;font-family:inherit;user-select:text;-webkit-user-select:text}',
    '.wac-send{flex:0 0 auto;min-height:44px;padding:0 16px;font-family:var(--font-head,"Cinzel",serif);font-size:12.5px;font-weight:700;letter-spacing:.5px;',
    'background:var(--bronze-dk,#5d4a1e);color:var(--parchment,#e9dcba);border:2px solid var(--gold,#d4af37);border-radius:8px;cursor:pointer}',
    '.wac-send[disabled]{opacity:.4;cursor:default}',
    '.wac-note{min-height:20px;margin:2px 10px 8px;font-size:12.5px;font-style:italic;color:var(--cream-dim,#b3a888);text-align:center}',
    '.wac-note.bad{color:#e88a7a;font-style:normal}',
    '.wac-more{font-size:18px;line-height:1;padding:0 12px}',
    '.wac-sheet{flex:1 1 auto;min-height:0;overflow-y:auto;padding:10px 12px 14px;-webkit-overflow-scrolling:touch}',
    '.wac-sheet[hidden]{display:none}',
    '.wac-sh{margin:6px 0 6px;font-family:var(--font-head,"Cinzel",serif);font-size:13px;letter-spacing:1px;color:var(--gold-hi,#f0c75e)}',
    '.wac-sp{margin:0 0 8px;font-size:14px;line-height:1.35;color:var(--cream-dim,#b3a888)}',
    '.wac-rs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px}',
    '.wac-chip[aria-pressed="true"]{background:var(--bronze-dk,#5d4a1e);border-color:var(--gold,#d4af37);color:var(--parchment,#e9dcba)}',
    '.wac-sheet input[type=text]{width:100%;min-height:44px;border-radius:8px;border:2px solid var(--bronze,#8a6d2f);background:#0d1122;color:var(--cream,#efe6cc);',
    'font-size:16px;padding:0 10px;font-family:inherit;user-select:text;-webkit-user-select:text}',
    '.wac-ck{display:flex;align-items:center;gap:8px;min-height:40px;margin:6px 0 4px;font-size:15px}',
    '.wac-ck input{width:20px;height:20px;accent-color:var(--gold,#d4af37)}',
    '.wac-sheet .wac-send{width:100%;margin-top:4px}',
    '.wac-danger{background:#5a1d16;border-color:#b8432f;color:#f3d6cf}',
    '.wac-hr{height:1px;margin:14px 0 8px;background:var(--bronze-dk,#5d4a1e);border:0}'
  ].join('');

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function seenAll() { try { var v = JSON.parse(global.localStorage.getItem(SEEN_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  function seenOf(id) { return +seenAll()[id] || 0; }
  function seenSet(id, n) {
    var all = seenAll(); if ((+all[id] || 0) >= n) return; all[id] = n;
    var ks = Object.keys(all); if (ks.length > 60) ks.slice(0, ks.length - 60).forEach(function (k) { delete all[k]; });
    try { global.localStorage.setItem(SEEN_KEY, JSON.stringify(all)); } catch (e) { }
  }
  function code(e) { return (/ab_[a-z_]+/.exec(String((e && e.message) || '')) || [])[0]; }
  function defaultRpc(n, a) {
    var s = null; try { s = global.WBW_SB; if (!(s && s.rpc && s.session && s.session())) s = null; } catch (e) { s = null; }
    if (!s) return Promise.reject(new Error('signed out'));
    try { return Promise.resolve(s.rpc(n, a || {})); } catch (e) { return Promise.reject(e); }
  }

  /* CHATX1: open chats; one capture listener turns the Arcade's X into "back to the game" while a chat is open */
  var OPEN = [];
  function arcadeX(t) {
    if (!t || !t.closest) return null;
    var x = t.closest('#drawer-close'); if (x) return x;
    x = t.closest('button[aria-label="Close"]'); if (x && x.parentNode && x.parentNode.parentNode && x.parentNode.parentNode.classList && x.parentNode.parentNode.classList.contains('ah-ov')) return x;   // CHATX2: the Arcade over Home, or the plain fallback overlay
    return null;
  }
  function xTap(e) {
    var x = arcadeX(e.target); if (!x) return;
    var box = x.id === 'drawer-close' ? document.getElementById('drawer') : x.parentNode.parentNode;
    var c = null;
    for (var i = OPEN.length - 1; i >= 0; i--) { if (OPEN[i].isOpen() && box && box.contains(OPEN[i].panel)) { c = OPEN[i]; break; } }
    if (!c) return;
    e.preventDefault(); e.stopImmediatePropagation(); c.hide();
  }
  if (typeof document !== 'undefined') document.addEventListener('click', xTap, true);

  function create(o) {
    o = o || {};
    var rpc = o.rpc || defaultRpc;
    var mailOwner=null, game = null, open = false, msgs = [], last = 0, ok = true, loaded = false, err = '', sending = false, loading = false, dead = false, tick = 0;
    /* BLOCK1: blocked = null until the server says it knows blocks; sheet state */
    var blocked = null, sheetOn = false, reason = '', armed = false, busy = false, sMsg = '', sBad = false;

    var button = el('button', o.btnClass || 'wac-btn', STR.chat); button.type = 'button'; button.hidden = true;
    button.setAttribute('data-wac', 'chat'); button.addEventListener('click', function () { show(); });

    var panel = el('div', 'wac-panel'); panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('data-wac', 'panel');
    var style = el('style'); style.textContent = CSS+'.wac-panel .wac-head button{min-height:44px;min-width:44px;color:var(--gold-hi,#ffdc94);background:transparent;border:0;letter-spacing:0;padding:0 6px;font-size:14px}.wac-head .wac-t{text-align:center}.wac-head .wac-more svg{display:block;margin:auto}'; panel.appendChild(style);
    var head = el('div', 'wac-head'), title = el('div', 'wac-t'); head.appendChild(title);
    var mb = el('button', 'wac-x wac-more', STR.more); mb.type = 'button'; mb.hidden = true; mb.setAttribute('aria-label', STR.moreL); mb.setAttribute('data-wac', 'more');
    mb.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 2 21 6v5q0 7-9 11-9-4-9-11V6Z"/><path d="M12 7v6m0 2v2"/></svg>';
    mb.title=STR.moreL;mb.addEventListener('click', function () { sheet(true); }); head.appendChild(mb);
    var xb = el('button', 'wac-x', STR.back); xb.type = 'button'; xb.textContent='‹ Back';xb.setAttribute('aria-label','Back to game'); xb.setAttribute('data-wac', 'back'); xb.addEventListener('click', function () { if(sheetOn)sheet(false);else hide(); }); head.prepend(xb);
    panel.appendChild(head);
    /* BLOCK1: BLOCK OR REPORT sheet (takes the place of the chat while open) */
    var sh = el('div', 'wac-sheet'); sh.hidden = true; sh.setAttribute('data-wac', 'sheet'); panel.appendChild(sh);
    var rsH = el('p', 'wac-sh'), rsP = el('p', 'wac-sp', STR.why), rsRow = el('div', 'wac-rs'), rsNote = el('input'), rsCk = el('label', 'wac-ck'), rsBox = el('input'), rsTxt = el('span');
    rsNote.type = 'text'; rsNote.maxLength = 300; rsNote.placeholder = STR.notePh; rsNote.autocomplete = 'off'; rsNote.setAttribute('aria-label', STR.notePh);
    rsBox.type = 'checkbox'; rsCk.appendChild(rsBox); rsCk.appendChild(rsTxt);
    var rsSend = el('button', 'wac-send', STR.sendRep); rsSend.type = 'button'; rsSend.setAttribute('data-wac', 'report');
    STR.reasons.forEach(function (r) {
      var b = el('button', 'wac-chip', r[1]); b.type = 'button'; b.setAttribute('data-r', r[0]); b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { reason = r[0]; sMsg = ''; paintSheet(); }); rsRow.appendChild(b);
    });
    rsSend.addEventListener('click', function () { report(); });
    var bkH = el('p', 'wac-sh', STR.blkH), bkP = el('p', 'wac-sp'), bkBtn = el('button', 'wac-send wac-danger'); bkBtn.type = 'button'; bkBtn.setAttribute('data-wac', 'block');
    bkBtn.addEventListener('click', function () { blockTap(); });
    var sNote = el('p', 'wac-note'); sNote.setAttribute('role', 'status');
    [rsH, rsP, rsRow, rsNote, rsCk, rsSend, el('hr', 'wac-hr'), bkH, bkP, bkBtn, sNote].forEach(function (x) { sh.appendChild(x); });
    var list = el('div', 'wac-list'); list.setAttribute('aria-live', 'polite'); panel.appendChild(list);
    var form = el('form', 'wac-form'), inp = el('input'), sb = el('button', 'wac-send', STR.send);
    inp.type = 'text'; inp.maxLength = MAX; inp.placeholder = STR.ph; inp.autocomplete = 'off';
    inp.setAttribute('enterkeyhint', 'send'); inp.setAttribute('aria-label', STR.ph);
    sb.type = 'submit'; form.appendChild(inp); form.appendChild(sb);
    form.addEventListener('submit', function (e) { e.preventDefault(); send(inp.value); });
    panel.appendChild(form);
    var note = el('p', 'wac-note'); note.setAttribute('role', 'status'); panel.appendChild(note);
    /* keys typed into the chat stay in the chat (the boards treat Enter / Escape as game keys) */
    panel.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); if (sheetOn) sheet(false); else hide(); } });
    if (o.host) o.host.appendChild(panel);
    /* the button carries the badge's style too, since it can sit outside the panel */
    var bstyle = el('style'); bstyle.textContent = '.wac-badge{display:inline-block;min-width:18px;height:18px;line-height:18px;margin-left:5px;padding:0 5px;border-radius:9px;background:#b8432f;color:#fff;font-size:11px;font-weight:700;letter-spacing:0;text-align:center;vertical-align:1px;text-decoration:none}';

    function who() { var w = ''; try { w = o.title ? String(o.title() || '') : ''; } catch (e) { } return w; }
    function paintSheet() {
      mb.hidden = !(game && blocked !== null) || sheetOn;
      [list, form, note].forEach(function (x) { x.hidden = sheetOn; });
      sh.hidden = !sheetOn; xb.setAttribute('aria-label',sheetOn?'Back to chat':'Back to game');
      if (!sheetOn) return;
      var w = who();
      title.textContent = STR.sheetH;
      rsH.textContent = STR.repH + (w ? ' ' + w : '');
      Array.prototype.forEach.call(rsRow.children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-r') === reason ? 'true' : 'false'); b.disabled = busy; });
      rsTxt.textContent = STR.alsoBlock + (w ? ' ' + w : '');
      rsCk.hidden = !!blocked; rsNote.disabled = busy; rsBox.disabled = busy;
      rsSend.disabled = busy || !reason;
      bkP.textContent = blocked ? STR.blkOn : STR.blkD;
      bkBtn.textContent = blocked ? STR.unblk : (armed ? STR.blkArm : STR.blk);
      bkBtn.classList.toggle('wac-danger', !blocked); bkBtn.disabled = busy;
      sNote.textContent = sMsg; sNote.classList.toggle('bad', sBad);
    }
    function sheet(on) {
      if (on && !(game && blocked !== null)) return;
      sheetOn = !!on; armed = false; sMsg = ''; sBad = false;
      if (!on) { reason = ''; rsNote.value = ''; rsBox.checked = false; }
      paintSheet(); if (!on) paint();
    }
    function sFail(e) { var k = code(e); sMsg = (k && STR.sErrs[k]) || STR.netErr; sBad = true; }
    function report() {
      if (!game || busy || !reason) return;
      var id = game, nt = rsNote.value.replace(/\s+/g, ' ').trim(), andBlock = !blocked && rsBox.checked;
      if (nt.length > 300) { sMsg = STR.sErrs.ab_note_long; sBad = true; paintSheet(); return; }
      busy = true; sMsg = ''; sBad = false; paintSheet();
      rpc('arcade_report', { p_game: id, p_reason: reason, p_note: nt || null, p_block: andBlock }).then(function (r) {
        busy = false; if (game !== id) return;
        if (r && r.blocked) { blocked = true; ok = false; }
        reason = ''; rsNote.value = ''; rsBox.checked = false; sMsg = STR.repSent; sBad = false; paintSheet();
      }, function (e) { busy = false; if (game !== id) return; sFail(e); paintSheet(); });
    }
    function blockTap() {
      if (!game || busy) return;
      if (!blocked && !armed) { armed = true; sMsg = ''; paintSheet(); return; }
      var id = game, un = !!blocked; busy = true; armed = false; sMsg = ''; sBad = false; paintSheet();
      rpc(un ? 'arcade_unblock' : 'arcade_block', { p_game: id }).then(function () {
        busy = false; if (game !== id) return;
        blocked = !un; if (blocked) ok = false; sMsg = un ? STR.unblkDone : STR.blkDone; paintSheet(); load();
      }, function (e) { busy = false; if (game !== id) return; sFail(e); paintSheet(); });
    }
    function unread() { if (!game) return 0; var s = seenOf(game), n = 0; msgs.forEach(function (m) { if (!m.mine && !m.removed && m.id > s) n++; }); return n; }
    function paintBtn() {
      button.hidden = !game; if (!game) return;
      button.textContent = STR.chat;
      var u = unread(); if (u) { button.appendChild(bstyle); button.appendChild(el('span', 'wac-badge', u > 9 ? '9+' : String(u))); }
      button.setAttribute('aria-label', STR.chat + (u ? ' (' + u + ')' : ''));
    }
    function paint() {
      if (!open) return;
      paintSheet(); if (sheetOn) return;
      if(last&&panel.isConnected&&panel.getClientRects().length)global.WBW_GAME_MAIL?.read('arcade',game,game,last,mailOwner);
      var w = who();
      title.textContent = STR.chat + (w ? ' · ' + w : '');
      list.textContent = '';
      if (!msgs.length) list.appendChild(el('p', 'wac-note', loaded ? (ok ? STR.none : STR.shut) : STR.wait));
      msgs.forEach(function (m) {
        var line = el('div', 'wac-b ' + (m.mine ? 'me' : 'them'), m.body);
        if(m.mine && !m.removed && global.WBW_RECALL) line.insertAdjacentHTML('beforeend', global.WBW_RECALL.mark(m.id,m.at));
        list.appendChild(line);
      });
      if(global.WBW_RECALL) global.WBW_RECALL.bind(list, async key=>{
        const id=game, m=msgs.find(x=>String(x.id)===key&&x.mine);
        if(!m||m.removed||dead)return false;
        const result=await global.WBW_RECALL.remote('arcade',id,key);
        if(result&&!dead&&game===id){m.body='Message deleted';m.removed=true;paint();}
        return result;
      });
      list.scrollTop = list.scrollHeight;
      var can = ok && !sending;
      inp.disabled = !ok; sb.disabled = !can;
      note.textContent = err || (!ok && msgs.length ? STR.shut : '');
      note.classList.toggle('bad', !!err);
    }
    function load() {
      if (!game || loading || dead) return Promise.resolve();
      var id = game; loading = true;
      return rpc('arcade_chat_list', { p_game: id, p_after: last }).then(function (r) {
        loading = false; if (game !== id || dead) return;
        r = r && typeof r === 'object' ? r : {};
        const before=last, wasOpen=ok, wasBlocked=blocked, ready=loaded;
        const changed=global.WBW_RECALL?.sync(msgs,r.removed);
        (Array.isArray(r.messages) ? r.messages : []).forEach(function (x) {
          var mid = x ? Number(x.id) : 0;
          if (mid > last) { msgs.push({ id: mid, at:x.at, removed:!!x.removed, mine: !!x.mine, body: String(x.body == null ? '' : x.body).slice(0, MAX) }); last = mid; }
        });
        if (msgs.length > 200) msgs = msgs.slice(-200);
        ok = r.open !== false; loaded = true;
        if (typeof r.blocked === 'boolean') blocked = r.blocked;   /* BLOCK1: only once 0008 is live */
        if (open && last && !document.hidden && !sheetOn && panel.getClientRects().length){
          seenSet(id, last);global.WBW_GAME_MAIL?.read('arcade',id,id,last,mailOwner);
        }
        if(!ready||changed||before!==last||wasOpen!==ok||blocked!==wasBlocked||(!sending&&sb.disabled&&ok)||err){paint(); paintBtn();}
      }, function (e) {
        loading = false; if (game !== id) return;
        var k = code(e); if (k === 'ab_chat_closed' || k === 'ab_not_found') { ok = false; loaded = true; }
        paint();
      });
    }
    function send(text) {
      text = String(text || '').replace(/\s+/g, ' ').trim();
      if (!text || sending || !game || !ok) return;
      if (text.length > MAX) { err = STR.errs.ab_chat_long; paint(); return; }
      var id = game; sending = true; err = ''; paint();
      rpc('arcade_chat_send', { p_game: id, p_body: text }).then(function () {
        sending = false; if (game !== id) return;
        if (inp.value.replace(/\s+/g, ' ').trim() === text) inp.value = '';
        return load();
      }, function (e) {
        sending = false; if (game !== id) return;
        var k = code(e); if (k === 'ab_chat_closed' || k === 'ab_not_found') ok = false;
        err = (k && STR.errs[k]) || STR.netErr; paint();
      });
    }
    var self = null;
    function show() { if (!game || dead) return; if (self && OPEN.indexOf(self) < 0) OPEN.push(self); open = true; err = ''; panel.hidden = false; if (last) seenSet(game, last); paint(); paintBtn(); load(); }
    function hide() { var k = OPEN.indexOf(self); if (k >= 0) OPEN.splice(k, 1); open = false; panel.hidden = true; if (sheetOn) { sheetOn = false; reason = ''; rsNote.value = ''; rsBox.checked = false; paintSheet(); } try { if (document.activeElement === inp) inp.blur(); } catch (e) { } paintBtn(); }
    function setGame(id) {
      id = typeof id === 'string' && id ? id : null;
      if (id === game) { paintBtn(); return; }
      hide(); game = id; mailOwner=global.WBW_SB?.getUser?.()?.id; msgs = []; last = 0; ok = true; loaded = false; err = ''; sending = false; inp.value = ''; blocked = null; busy = false;
      paintBtn(); if (game) {
        if(global.WBW_GAME_MAIL?.take('arcade',game)) show();
        else load();
      }
    }
    /* look for new lines only while the game is on screen: every 4 s open, every 12 s closed, never once the chat has closed */
    var timer = setInterval(function () {
      if (dead) return;
      if (!game || !panel.isConnected) return;
      if (!open && button.offsetParent === null) return;
      try { if (document.hidden) return; } catch (e) { }
      if (!open && (++tick % 3 || (loaded && !ok))) return;
      load();
    }, 4000);
    function destroy() { hide(); dead = true; clearInterval(timer); if (panel.parentNode) panel.parentNode.removeChild(panel); if (button.parentNode) button.parentNode.removeChild(button); }

    self = { button: button, panel: panel, setGame: setGame, show: show, hide: hide, destroy: destroy,
      isOpen: function () { return open; }, game: function () { return game; }, unread: unread };
    return self;
  }

  global.WBW_ARCADE_CHAT = { create: create, STR: STR };
})(typeof window !== 'undefined' ? window : this);
