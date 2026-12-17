/* WAR BETWEEN WORLDS — workspace update for turn, finish, Fellow Soldier, online Arcade, online Belt and forum mention alerts.
   No fetch handler or cache. Invite clicks open the authenticated inbox. */
'use strict';
var GID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* text only: showNotification renders title/body as plain text (no HTML). Clip by code point so a surrogate pair (emoji) is
   never split; the server already keeps the body within 120, so this only bites a malformed payload. */
function str(v, n, dflt) { return typeof v === 'string' && v ? Array.from(v).slice(0, n).join('') : dflt; }

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
  if (!d || typeof d !== 'object') d = {};
  if (d.kind === 'arcade_release' && d.cabinet === 'groovin-glute') {
    e.waitUntil(self.registration.showNotification('WAR BETWEEN WORLDS', {
      body: 'Get your dancing shoes on generals, “Groovin’ Glute” has arrived - CLICK TO PLAY!',
      tag: 'wbw-release-groovin-glute', renotify: false, icon: 'icons/wbw-192.png',
      data: { kind: 'arcade_release', cabinet: 'groovin-glute' }
    }));
    return;
  }
  if (d.kind === 'arcade_release' && d.cabinet === 'astroknight') {
    e.waitUntil(self.registration.showNotification('WAR BETWEEN WORLDS', {
      body: 'Click here to begin restoring the galaxy. Astroknight is waiting.',
      tag: 'wbw-release-astroknight', renotify: false, icon: 'icons/wbw-192.png',
      data: { kind: 'arcade_release', cabinet: 'astroknight' }
    }));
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
function acceptInviteClick(client, gameId) {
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
      client.postMessage({ type: 'wbw-open-fellow-invites', game_id: gameId }, [channel.port2]);
    } catch (error) {
      channel.port2.close();
      finish(false);
    }
  });
}

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var data = e.notification.data || {};
  if (data.kind === 'arcade_release' && data.cabinet === 'groovin-glute') {
    var cabinetUrl = new URL('arcade/groovin-glute/', self.registration.scope);
    e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i], url = new URL(c.url);
        if (url.origin === cabinetUrl.origin && url.pathname === cabinetUrl.pathname && typeof c.focus === 'function') return c.focus();
      }
      return self.clients.openWindow(cabinetUrl.href);
    }));
    return;
  }
  if (data.kind === 'arcade_release' && data.cabinet === 'astroknight') {
    var astroUrl = new URL('arcade/astroknight/', self.registration.scope);
    e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var j = 0; j < list.length; j++) {
        var w = list[j], wurl = new URL(w.url);
        if (wurl.origin === astroUrl.origin && wurl.pathname === astroUrl.pathname && typeof w.focus === 'function') return w.focus();
      }
      return self.clients.openWindow(astroUrl.href);
    }));
    return;
  }
  var invite = data.kind === 'fellow_invite';
  var arcade = data.kind === 'arcade';
  var belt = data.kind === 'belt';
  var forum = data.kind === 'forum';
  var gid = arcade ? data.arcade_id : belt ? data.belt_id : forum ? data.thread_id : data.game_id;
  var fpid = forum && typeof data.post_id === 'string' && GID.test(data.post_id) ? data.post_id : null;
  gid = typeof gid === 'string' && GID.test(gid) ? gid : null;
  var scope = self.registration.scope;
  var route = invite ? '?fellow=invites' + (gid ? '&game=' + gid : '')
    : arcade ? (gid ? '#arcade=' + gid : '')
    : belt ? (gid ? (data.invite ? '#beltinvite=' : '#belt=') + gid : '')
    : forum ? (gid ? '#forum=' + gid + (fpid ? '.' + fpid : '') : '')
    : (gid ? '#o=' + gid : '');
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
        if (invite) return acceptInviteClick(c, gid).then(function (accepted) {
          return accepted ? c.focus() : self.clients.openWindow(scope + route);
        });
        if (gid) c.postMessage(arcade ? { type: 'wbw-open-arcade', arcade_id: gid }
          : belt ? { type: 'wbw-open-belt', belt_id: gid, invite: data.invite === true }
          : forum ? { type: 'wbw-open-forum', thread_id: gid, post_id: fpid }
          : { type: 'wbw-open-war', game_id: gid });
        return c.focus();
      }
    }
    return self.clients.openWindow(scope + route);
  }));
});
