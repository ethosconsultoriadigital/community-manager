/*
 * Service worker de Community Manager Automático.
 * SOLO notificaciones push y clic en la notificación. No guarda páginas en caché
 * ni intercepta peticiones (no hay listener de "fetch").
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function safeLink(link) {
  try {
    const url = new URL(link || '/notificaciones', self.location.origin);
    // Solo enlaces de la propia plataforma.
    if (url.origin !== self.location.origin) return new URL('/notificaciones', self.location.origin).href;
    return url.href;
  } catch (e) {
    return new URL('/notificaciones', self.location.origin).href;
  }
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Community Manager Automático';
  const options = {
    body: data.body || '',
    icon: '/icon.png',
    badge: '/icon.png',
    lang: 'es',
    data: { link: safeLink(data.link) },
  };
  if (data.tag) {
    options.tag = String(data.tag);
    options.renotify = data.renotify !== false;
  }
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      // Si la plataforma está abierta, que la campanita se actualice ya.
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((list) => list.forEach((c) => c.postMessage({ type: 'cm-push' })))
        .catch(() => undefined),
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = safeLink(event.notification.data && event.notification.data.link);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).origin === self.location.origin);
      if (open) {
        return open.focus().then((client) => {
          const c = client || open;
          c.postMessage({ type: 'cm-navigate', link: target });
          return c;
        });
      }
      return self.clients.openWindow(target);
    }),
  );
});
