const CACHE = 'yesh-shem-v6'
const APP_SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg']

self.addEventListener('install', (e) => {
  // no-cache: revalidate with the server so install never seeds a stale shell
  // from GitHub Pages' 10-minute HTTP cache on index.html.
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(APP_SHELL.map((u) => new Request(u, { cache: 'no-cache' }))))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET') return
  // Data and config always go to the network first so updates appear without a deploy dance.
  if (/\/(names|name-about|name-meta|firebase-config)\.json$/.test(url.pathname)) {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(() => caches.match(e.request)))
    return
  }
  // Never cache Firestore / auth traffic.
  if (/googleapis|firebase|gstatic/.test(url.host)) return
  // Navigations (index.html): network first so a new deploy reaches installed
  // copies; fall back to the cached shell only when offline.
  if (e.request.mode === 'navigate') {
    // cache: 'no-cache' forces revalidation past GitHub Pages' max-age=600 on
    // HTML; without it this "network" fetch can return a stale cached shell.
    e.respondWith(
      fetch(e.request, { cache: 'no-cache' }).then((res) => {
        // Only the app itself is the offline shell (not privacy.html etc.).
        if (/\/(index\.html)?$/.test(url.pathname)) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('./index.html', copy))
        }
        return res
      }).catch(() => caches.match('./index.html'))
    )
    return
  }
  // Hashed assets are immutable: cache first.
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      const copy = res.clone()
      caches.open(CACHE).then((c) => c.put(e.request, copy))
      return res
    }))
  )
})
