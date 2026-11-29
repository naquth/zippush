// Service worker Naquth. Strategi per jenis permintaan:
//   dokumen   → jaringan dulu, salinan lokal hanya saat offline
//   _next/static (nama ber-hash) → cache dulu
//   aset lain → tampilkan cache, segarkan di belakang layar
// Permintaan non-GET dan lintas-origin (GitHub, penyedia AI) tidak pernah disentuh.
const CACHE = "naquth-v3"
const PRECACHE = ["/", "/manifest.json", "/icons/icon-192.png"]

const remember = async (key, res) => {
  if (res && res.ok) (await caches.open(CACHE)).put(key, res.clone())
  return res
}

const strategies = {
  async document(req) {
    try { return await remember("/", await fetch(req)) }
    catch { return (await caches.match("/")) || Response.error() }
  },
  async immutable(req) {
    return (await caches.match(req)) || remember(req, await fetch(req))
  },
  async revalidate(req) {
    const hit = await caches.match(req)
    const fresh = fetch(req).then((r) => remember(req, r)).catch(() => hit || Response.error())
    return hit || fresh
  },
}

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE)
    await Promise.allSettled(PRECACHE.map((u) => c.add(u)))
    await self.skipWaiting()
  })())
})

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k)
    await self.clients.claim()
  })())
})

self.addEventListener("fetch", (e) => {
  const { request } = e
  const url = new URL(request.url)
  if (request.method !== "GET" || url.origin !== self.location.origin) return
  const kind = request.mode === "navigate" ? "document" : url.pathname.startsWith("/_next/static/") ? "immutable" : "revalidate"
  e.respondWith(strategies[kind](request))
})
