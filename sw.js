/* WAR BETWEEN WORLDS — service worker for turn push alerts only (ship/push, PROPOSED). Two handlers: push, notificationclick.
   No fetch handler and no cache: page loads go to the network exactly as without this worker.
   Registered only when a player ticks SETTINGS > PUSH. Reads only game_id, title and body from the payload. */
'use strict';
var GID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* text only: showNotification renders title/body as plain text (no HTML). Clip by code point so a surrogate pair (emoji) is
   never split; the server already keeps the body within 120, so this only bites a malformed payload. */
function str(v, n, dflt) { return typeof v === 'string' && v ? Array.from(v).slice(0, n).join('') : dflt; }

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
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
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var gid = e.notification.data && e.notification.data.game_id;
  gid = typeof gid === 'string' && GID.test(gid) ? gid : null;
  var scope = self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(scope) === 0 && 'focus' in c) {
        if (gid) c.postMessage({ type: 'wbw-open-war', game_id: gid });
        return c.focus();
      }
    }
    return self.clients.openWindow(scope + (gid ? '#o=' + gid : ''));
  }));
});
