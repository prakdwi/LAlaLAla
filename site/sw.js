// The studio used to be served from the site root with a service worker at this address.
// This replacement does one thing: it removes itself (and its caches) from any browser that
// still has the old worker, so the root shows the landing page again. The studio's own
// worker now lives at /music/sw.js with scope /music/.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) await caches.delete(key)
      await self.registration.unregister()
      for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url)
    })(),
  )
})
