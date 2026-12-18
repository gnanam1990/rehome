self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate' && new URL(e.request.url).pathname === '/')
    e.respondWith(
      fetch(e.request).catch(
        () =>
          new Response(
            '<meta name="viewport" content="width=device-width"><title>Rehome</title><h1>Rehome</h1><p>You’re offline. Reconnect to see current listings and pickup times.</p><a href="/">Try again</a>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
          ),
      ),
    )
})
