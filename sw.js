// RoadMate service worker (new app, built from scratch Dec 2026).
// Network-first for the app's own files, with an offline fallback.
// Live data (Supabase, map tiles, routing, CDNs) is never cached here.
// The preview site and the live app share an origin, so each uses its
// own cache prefix and never touches the other's caches.
const PREFIX = self.registration.scope.includes("/roadmate-preview/") ? "rm2-preview-" : "rm2-";
const CACHE = PREFIX + "3.12-p";
const SHELL = ["./", "./index.html", "./app.css", "./app.js", "./strings.js", "./fonts/geist-latin.woff2",
  "./manifest.json", "./icon.svg", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./favicon.png",
  "./terms.html", "./privacy.html", "./legal.css"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(SHELL.map(async (path) => {
      const url = new URL(path, self.registration.scope).href;
      const response = await fetch(url, { cache: "no-store", credentials: "same-origin" });
      if (response && response.ok) await cache.put(url, response.clone());
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k.startsWith(PREFIX) && k !== CACHE && k !== PREFIX + "declined")
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  const isApp = url.pathname.endsWith("/") || url.pathname.endsWith("/index.html");
  e.respondWith((async () => {
    try {
      const response = await fetch(e.request, { cache: "no-store" });
      if (response && response.ok) {
        const cache = await caches.open(CACHE);
        // only the app itself ("/" or index.html) is saved under index.html, so the app offline never opens as the Terms page
        const key = isApp ? new URL("./index.html", self.registration.scope).href : url.origin + url.pathname;
        cache.put(key, response.clone()).catch(() => {});
      }
      return response;
    } catch (err) {
      const cache = await caches.open(CACHE);
      const hit = isApp
        ? await cache.match(new URL("./index.html", self.registration.scope).href)
        : await cache.match(url.origin + url.pathname);
      if (hit) return hit;
      throw err;
    }
  })());
});

// Push notifications (Phase 2 alert shifts). Payload carries help type,
// offer and approximate distance only — never exact coordinates. The
// redesign scope (/roadmate/) keeps its own subscription and ignored
// cache, isolated from the live app.
function safeNotificationUrl(raw) {
  try {
    const scope = new URL(self.registration.scope);
    const url = new URL(String(raw || "./?view=offers"), scope);
    if (url.origin !== scope.origin) return new URL("./?view=offers", scope).href;
    if (!url.pathname.startsWith(scope.pathname)) return new URL("./?view=offers", scope).href;
    return url.href;
  } catch (_) {
    return new URL("./?view=offers", self.registration.scope).href;
  }
}

self.addEventListener("push", (e) => {
  let data = { title: "RoadMate", body: "Someone near you needs help.", url: "./?view=offers" };
  try {
    const raw = e.data.json();
    // Hybrid declarative payload: nested notification is the iOS
    // rendering; classic fields alongside it are ours. Merge nested
    // first so top-level requestId/kind/url win.
    const nested = raw && raw.notification ? raw.notification : {};
    data = { ...data, ...nested, ...raw };
    if (nested.data) {
      data.requestId = data.requestId || nested.data.requestId || null;
      data.kind = data.kind || nested.data.kind || null;
      if (!raw.url && nested.data.url) data.url = nested.data.url;
    }
    delete data.notification; delete data.web_push; delete data.mutable;
  } catch (_) {}
  data.title = String(data.title || "RoadMate").slice(0, 80);
  data.body = String(data.body || "Someone near you needs help.").slice(0, 240);
  data.url = safeNotificationUrl(data.url);
  const pingClients = clients.matchAll({ type: "window", includeUncontrolled: true })
    .then((list) => list.forEach((c) => c.postMessage({
      type: "push-offer", requestId: data.requestId || null, kind: data.kind || null
    }))).catch(() => {});
  e.waitUntil(Promise.all([pingClients, self.registration.showNotification(data.title, {
    body: data.body,
    icon: "icon-192.png",
    badge: "icon-192.png",
    tag: data.kind === "call" && data.requestId
      ? "roadmate-call-" + data.requestId
      : data.requestId ? "roadmate-request-" + data.requestId : "roadmate-alert",
    renotify: true,
    // Never silent, whatever the payload says: closed-app alerts must
    // arrive with sound + vibration. On iOS the sound is Apple's
    // default notification sound only (custom sounds need a native
    // app); requireInteraction is honoured on Android/desktop and
    // ignored by iOS.
    silent: false,
    requireInteraction: true,
    vibrate: [250, 100, 250, 100, 400],
    actions: data.kind === "call" ? [] : data.requestId ? [
      { action: "accept", title: "Accept" },
      { action: "ignore", title: "Ignore" }
    ] : [],
    data: { url: safeNotificationUrl(data.url), requestId: data.requestId || null, kind: data.kind || null }
  })]));
});

self.addEventListener("notificationclick", (e) => {
  try { if (self.navigator && self.navigator.clearAppBadge) self.navigator.clearAppBadge().catch(() => {}); } catch (err) {}
  e.notification.close();
  // The service worker has no signed-in session, so it never accepts by
  // itself: it hands the action + request id to the app, which runs the
  // secure accept_help_request RPC with the driver's auth.
  const action = e.action === "accept" || e.action === "ignore" ? e.action : null;
  const requestId = e.notification.data.requestId || null;
  let path = e.notification.data.url || "./?view=offers";
  if (action && requestId) {
    path = "./?view=offers&action=" + action + "&request=" + encodeURIComponent(requestId);
  } else if (requestId && e.notification.data.kind !== "call") {
    path = "./?view=offers&request=" + encodeURIComponent(requestId);
  }
  const target = safeNotificationUrl(path);
  if (action === "ignore") {
    // One-tap silent ignore: do not open the app. Remember the ignored
    // id on-device so it never re-pops; nothing is sent to the server.
    e.waitUntil((async () => {
      try {
        const cache = await caches.open(PREFIX + "declined");
        const prev = await cache.match("declined");
        const list = prev ? await prev.json().catch(() => []) : [];
        if (requestId && !list.includes(requestId)) list.push(requestId);
        await cache.put("declined", new Response(JSON.stringify(list.slice(-200)),
          { headers: { "Content-Type": "application/json" } }));
      } catch (_) {}
      const list = await clients.matchAll({ type: "window", includeUncontrolled: true });
      list.forEach((c) => c.postMessage({ type: "notification-action", action, requestId }));
    })());
    return;
  }
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.registration.scope) && "focus" in client) {
          client.postMessage({ type: "notification-action", action, requestId });
          return client.focus();
        }
      }
      return clients.openWindow(target);
    })
  );
});

self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      list.forEach((client) => client.postMessage({ type: "push-resubscribe" }));
    })
  );
});
