/* WAR BETWEEN WORLDS — workspace update for turn, finish, Fellow Soldier, online Arcade, online Belt and forum mention alerts.
   No fetch handler or cache. Invite clicks open the authenticated inbox.
   RELEASEPUSHHARDEN1 (worker wbw-sw-20261217-2): release routing is fail-closed.
   An arcade_release payload for a cabinet this worker does not know renders a
   neutral Arcade notice (never a turn alert, never the wbw-turn tag) and its
   tap goes to that cabinet, never Home; an unparseable release payload is
   dropped. Cabinet focus matching is alias-aware (/index.html and trailing
   slash name the same document), so a tap never opens a duplicate tab. The
   worker answers wbw-ping with its version + known releases so the client can
   report a positive active-worker capability for release-push eligibility. */
'use strict';
var SW_VERSION = 'wbw-sw-20261217-2';
var GID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
/* Releases this worker can render and route. Copy is Tom's verbatim text. */
var RELEASES = {
  'groovin-glute': {
    body: 'Get your dancing shoes on generals, “Groovin’ Glute” has arrived - CLICK TO PLAY!',
    tag: 'wbw-release-groovin-glute'
  },
  'astroknight': {
    body: 'Click here to begin restoring the galaxy. Astroknight is waiting.',
    tag: 'wbw-release-astroknight'
  }
};
/* text only: showNotification renders title/body as plain text (no HTML). Clip by code point so a surrogate pair (emoji) is
   never split; the server already keeps the body within 120, so this only bites a malformed payload. */
function str(v, n, dflt) { return typeof v === 'string' && v ? Array.from(v).slice(0, n).join('') : dflt; }

self.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d && (d.type === 'wbw-ping' || d.type === 'wbw-worker-info')) {
    var info = {
      type: 'wbw-worker-info',
      version: SW_VERSION,
      releases: Object.keys(RELEASES),
      features: ['release-routing-v2', 'alias-focus', 'worker-capability']
    };
    if (e.ports && e.ports[0]) e.ports[0].postMessage(info);
    else if (e.source) e.source.postMessage(info);
  }
});

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
  if (!d || typeof d !== 'object') d = {};
  if (d.kind === 'chat') {
    if (!/^(messages|war|belt|arcade|pair)$/.test(d.route) || !GID.test(d.destination) || !GID.test(d.room)) return;
    e.waitUntil(Promise.all([self.registration.showNotification(d.route==='pair'&&d.invite===true?'TEAM WORDS INVITE':d.route==='war'&&d.whisper===true?'PRIVATE MESSAGE':'NEW MESSAGE', {
      body: str(d.body,120,'A player sent you a message.'),
      tag:'wbw-chat-'+d.room, renotify:true, icon:'icons/wbw-192.png',
      data:{kind:'chat',route:d.route,destination:d.destination,room:d.route==='war'?d.room:null}
    }), self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
      for(const c of list)c.postMessage({type:'wbw-game-mail'})
    }).catch(()=>{})]));
    return;
  }
  if (d.kind === 'arcade_release') {
    var cab = typeof d.cabinet === 'string' && SLUG.test(d.cabinet) ? d.cabinet : null;
    if (cab && RELEASES[cab]) {
      e.waitUntil(self.registration.showNotification('WAR BETWEEN WORLDS', {
        body: RELEASES[cab].body,
        tag: RELEASES[cab].tag, renotify: false, icon: 'icons/wbw-192.png',
        data: { kind: 'arcade_release', cabinet: cab }
      }));
    } else if (cab) {
      /* Unknown future release: never a turn alert. Neutral Arcade notice,
         its own tag, tap routes to the named cabinet (see click handler). */
      e.waitUntil(self.registration.showNotification('WAR BETWEEN WORLDS', {
        body: 'Something new has arrived in the Arcade.',
        tag: 'wbw-release-unknown', renotify: false, icon: 'icons/wbw-192.png',
        data: { kind: 'arcade_release', cabinet: cab, unknown: true }
      }));
    }
    /* No usable cabinet: drop silently. A release payload must never fall
       through into the turn branch below. */
    return;
  }
  if (d.kind === 'fellow_invite') {
    var inviteGame = typeof d.invite_game_id === 'string' && GID.test(d.invite_game_id)
      ? d.invite_game_id.toLowerCase() : null;
    e.waitUntil(self.registration.showNotification('WAR BETWEEN WORLDS', {
      body: str(d.body, 120, 'You have a Fellow Soldier invitation. Tap to view your invites.'),
      tag: 'wbw-fellow-invites',
      renotify: true,
      icon: 'icons/wbw-192.png',
      data: { kind: 'fellow_invite', game_id: inviteGame }
    }));
    return;
  }
  if (d.kind === 'arcade') {   // ARCADEONLINE2: chess / checkers against a Fellow Soldier
    var aid = typeof d.arcade_id === 'string' && GID.test(d.arcade_id) ? d.arcade_id.toLowerCase() : null;
    e.waitUntil(self.registration.showNotification(str(d.title, 60, 'YOUR TURN'), {
      body: str(d.body, 120, 'General, a Fellow Soldier waits for your move in the Arcade.'),
      tag: aid ? 'wbw-arcade-' + aid : 'wbw-arcade',              // one alert per game: a newer one replaces it
      renotify: true,
      icon: 'icons/wbw-192.png',
      data: { kind: 'arcade', arcade_id: aid }
    }));
    return;
  }
  if (d.kind === 'belt') {   // BELTALERT1: online Belt table (turn, 2 hours left, invite)
    var bid = typeof d.belt_id === 'string' && GID.test(d.belt_id) ? d.belt_id.toLowerCase() : null;
    var binv = d.alert === 'invite';
    e.waitUntil(self.registration.showNotification(str(d.title, 60, binv ? 'WAR BETWEEN WORLDS' : 'YOUR TURN'), {
      body: str(d.body, 120, binv ? 'General, you have an invitation to The Belt.' : 'General, it is your turn in The Belt.'),
      tag: bid ? 'wbw-belt-' + bid : 'wbw-belt',                  // one alert per table: a newer one replaces it
      renotify: true,
      icon: 'icons/wbw-192.png',
      data: { kind: 'belt', belt_id: bid, invite: binv }
    }));
    return;
  }
  if (d.kind === 'forum') {   // FORUMAT1: someone @mentioned you in the forum
    var ftid = typeof d.thread_id === 'string' && GID.test(d.thread_id) ? d.thread_id.toLowerCase() : null;
    var fpid = typeof d.post_id === 'string' && GID.test(d.post_id) ? d.post_id.toLowerCase() : null;
    e.waitUntil(self.registration.showNotification(str(d.title, 60, 'WAR BETWEEN WORLDS'), {
      body: str(d.body, 120, 'A General mentioned you in the forum. Click here to see what they had to say.'),
      tag: ftid ? 'wbw-forum-' + ftid : 'wbw-forum',              // one alert per thread: a newer one replaces it
      renotify: true,
      icon: 'icons/wbw-192.png',
      data: { kind: 'forum', thread_id: ftid, post_id: fpid }
    }));
    return;
  }
  var gid = typeof d.game_id === 'string' && GID.test(d.game_id) ? d.game_id.toLowerCase() : null;
  e.waitUntil(self.registration.showNotification(str(d.title, 60, 'YOUR TURN'), {
    body: str(d.body, 120, 'General, you are being called to battle.'), // server: "General, it is your turn in <war>."; fallback: Tom 12-05
    tag: gid ? 'wbw-turn-' + gid : 'wbw-turn',                    // one alert per war: a newer one replaces it
    renotify: true,
    icon: 'icons/wbw-192.png',
    data: { game_id: gid }
  }));
});

/* tap: focus an open WAR BETWEEN WORLDS window and tell it which war to open (no reload); with none open, open the app
   on that war's #o= link, which routes a signed-in player straight to the war. */
function acceptInviteClick(client, gameId, chat) {
  if (typeof MessageChannel !== 'function') return Promise.resolve(false);
  return new Promise(function (resolve) {
    var channel = new MessageChannel();
    var timeout = setTimeout(function () { finish(false); }, 450);
    function finish(accepted) {
      clearTimeout(timeout);
      channel.port1.close();
      resolve(accepted);
    }
    channel.port1.onmessage = function (reply) {
      if (reply.data === 'wbw-fellow-invites-accepted') finish(true);
    };
    try {
      client.postMessage(chat ? {type:'wbw-open-chat', id:gameId} : { type: 'wbw-open-fellow-invites', game_id: gameId }, [channel.port2]);
    } catch (error) {
      channel.port2.close();
      finish(false);
    }
  });
}

/* '/arcade/x/', '/arcade/x' and '/arcade/x/index.html' are the same document. */
function samePath(a, b) {
  function norm(p) { return p.replace(/\/index\.html$/, '').replace(/\/+$/, ''); }
  return norm(a) === norm(b);
}
function focusOrOpen(targetUrl) {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i], url = new URL(c.url);
      if (url.origin === targetUrl.origin && samePath(url.pathname, targetUrl.pathname) && typeof c.focus === 'function') return c.focus();
    }
    return self.clients.openWindow(targetUrl.href);
  });
}

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var data = e.notification.data || {};
  if (data.kind === 'arcade_release') {
    var rcab = typeof data.cabinet === 'string' && SLUG.test(data.cabinet) ? data.cabinet : null;
    if (!rcab) return; // unroutable release notice: close only, never Home
    e.waitUntil(focusOrOpen(new URL('arcade/' + rcab + '/', self.registration.scope)));
    return;
  }
  var chat=data.kind==='chat' && data.route==='messages';
  if(data.kind==='chat'){
    if(!GID.test(data.destination))return;
    if(data.route==='arcade')data={kind:'arcade',arcade_id:data.destination};
    else if(data.route==='belt')data={kind:'belt',belt_id:data.destination};
    else if(data.route==='pair')data={kind:'pair',game_id:data.destination};
    else data={game_id:data.destination,room:data.route==='war'&&GID.test(data.room)?data.room:null};
  }
  var invite = data.kind === 'fellow_invite';
  var arcade = data.kind === 'arcade';
  var belt = data.kind === 'belt';
  var forum = data.kind === 'forum';
  var gid = arcade ? data.arcade_id : belt ? data.belt_id : forum ? data.thread_id : data.game_id;
  var fpid = forum && typeof data.post_id === 'string' && GID.test(data.post_id) ? data.post_id : null;
  gid = typeof gid === 'string' && GID.test(gid) ? gid : null;
  var scope = self.registration.scope;
  var route = chat ? '?fellow=messages&chat='+gid : data.kind==='pair' ? '?pairchat='+gid : invite ? '?fellow=invites' + (gid ? '&game=' + gid : '')
    : arcade ? (gid ? '#arcade=' + gid : '')
    : belt ? (gid ? (data.invite ? '#beltinvite=' : '#belt=') + gid : '')
    : forum ? (gid ? '#forum=' + gid + (fpid ? '.' + fpid : '') : '')
    : (gid ? (data.room&&GID.test(data.room)?'?warroom='+data.room:'')+'#o=' + gid : '');
  var base = new URL(scope);
  var entryPath = new URL('index.html', base).pathname;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var target = new URL(c.url);
      // Nested preview and join pages have their own lifecycle. Only focus an
      // entry page for this exact registration scope.
      if (target.origin === base.origin && (target.pathname === base.pathname || target.pathname === entryPath)
          && typeof c.focus === 'function') {
        if(data.kind==='pair'){c.postMessage({type:'wbw-open-pair',id:gid});return c.focus()}
        if (invite||chat) return acceptInviteClick(c, gid, chat).then(function (accepted) {
          return accepted ? c.focus() : self.clients.openWindow(scope + route);
        });
        if (gid) c.postMessage(arcade ? { type: 'wbw-open-arcade', arcade_id: gid }
          : belt ? { type: 'wbw-open-belt', belt_id: gid, invite: data.invite === true }
          : forum ? { type: 'wbw-open-forum', thread_id: gid, post_id: fpid }
          : { type: 'wbw-open-war', game_id: gid, room:data.room||null });
        return c.focus();
      }
    }
    return self.clients.openWindow(scope + route);
  }));
});
