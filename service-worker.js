const prefix = 'classroom-video-static-'
const version = prefix + '__BUILD__'
const files = new Map(__FILES__)

// A waiting update only activates after all tabs using the old version close.
// No user data, arbitrary URLs or runtime responses enter this cache.
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version)
    await cache.addAll([...files].map(([url, integrity]) =>
      new Request(url, { cache: 'reload', integrity, credentials: 'omit' })
    ))
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== version) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  const path = url.pathname === '/index.html' ? '/' : url.pathname
  if (!files.has(path)) return
  event.respondWith((async () => {
    const cached = await (await caches.open(version)).match(path)
    return cached || fetch(request)
  })())
})
