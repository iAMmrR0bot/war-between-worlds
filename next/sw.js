/* WAR BETWEEN WORLDS — workspace update for turn, finish and Fellow Soldier alerts.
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
  var invite = data.kind === 'fellow_invite';
  var gid = data.game_id;
  gid = typeof gid === 'string' && GID.test(gid) ? gid : null;
  var scope = self.registration.scope;
  var route = invite ? '?fellow=invites' + (gid ? '&game=' + gid : '') : (gid ? '#o=' + gid : '');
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
        if (gid) c.postMessage({ type: 'wbw-open-war', game_id: gid });
        return c.focus();
      }
    }
    return self.clients.openWindow(scope + route);
  }));
});
