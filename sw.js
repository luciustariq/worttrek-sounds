// WortTrek service worker — offline support & automatic updates (v0.11.0).
// Every release has its own cache, so files of two versions never mix.
const VERSION = "0.11.0"
const CACHE = "worttrek-v" + VERSION

const APP_FILES = [
  "style.css?v=" + VERSION,
  "i18n.js?v=" + VERSION,
  "voice.js?v=" + VERSION,
  "app.js?v=" + VERSION,
  "practice.js?v=" + VERSION,
  "install.js?v=" + VERSION,
  "manifest.json",
  "fonts/inter-latin-wght.woff2",
  "fonts/noto-sans-myanmar-wght.woff2",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
  "icons/paper-grain.png"
]

const DATA_FILES = [
  "data/verben.json",
  "data/nomen.json",
  "data/adjektive.json",
  "data/andere.json",
  "data/kategorien.json",
  "data/spiele.json"
]

const APP_SHELL = ["index.html", ...APP_FILES]

// Helper: fetch with timeout so slow/flaky mobile networks never hang on a blank screen
function fetchWithTimeout(req, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms)
    fetch(req).then(
      res => { clearTimeout(timer); resolve(res) },
      err => { clearTimeout(timer); reject(err) }
    )
  })
}

// Some hosts (Cloudflare) answer "index.html" with a redirect to "/". Browsers refuse such a reply for opening a page,
// so it is copied into a plain one.
function plain(res) {
  return res && res.redirected ? new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers }) : res
}

// Install: precache the lightweight app shell only and activate immediately (don't block on 6 MB data JSONs)
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(APP_SHELL.map(url => new Request(url, { cache: "reload" }))))
      .then(() => caches.open(CACHE))
      .then(async cache => { const page = await cache.match("index.html"); if (page && page.redirected) await cache.put("index.html", plain(page)) })
      .then(() => copyOldData())
      .then(() => Promise.all(["data/kategorien.json", "data/spiele.json"].map(f => cacheFile(f).catch(() => {}))))   // small; an older cache may not have them
      .then(() => self.skipWaiting())
  )
})

// An update keeps the word files of the version before it, so going offline right after an update still works.
// (The page then refreshes them from the network as usual.)
async function copyOldData() {
  try {
    const cache = await caches.open(CACHE)
    const old = (await caches.keys()).filter(k => k.startsWith("worttrek-") && k !== CACHE)
    for (const url of DATA_FILES) {
      if (await cache.match(url)) continue
      for (const k of old) {
        const hit = await (await caches.open(k)).match(url)
        if (hit) { await cache.put(url, hit); break }
      }
    }
  } catch (e) {}   // never block an update because of this
}

// First visit: the page loads the word files before this worker controls it, so the page asks for them (CACHE_DATA).
async function cacheMissingData() {
  await Promise.all(DATA_FILES.map(cacheFile))
}
async function cacheFile(url) {
  const cache = await caches.open(CACHE)
  if (await cache.match(url)) return
  const res = await fetch(new Request(url, { cache: "no-cache" }))
  if (res && res.ok) await cache.put(url, res)
}

// Activate: remove older WortTrek caches, claim clients immediately
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(k => k.startsWith("worttrek-") && k !== CACHE)
        .map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting()
  if (event.data && event.data.type === "CACHE_DATA") event.waitUntil(cacheMissingData().catch(() => {}))
})

self.addEventListener("fetch", event => {
  const req = event.request
  if (req.method !== "GET") return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.includes("/voice/")) return      // sounds are kept by voice.js, never in the app cache
  if (url.searchParams.has("wt_check")) return   // "Check for updates" always asks the server and is never stored

  // Page navigations: network-first (1.8s timeout) with instant cache fallback so online users
  // always get the newest release while slow/offline mobile opens never hang on a blank screen.
  if (req.mode === "navigate") {
    event.respondWith(
      caches.open(CACHE).then(cache => {
        const net = fetch(new Request("index.html", { cache: "no-cache" }))
          .then(reply => {
            const res = plain(reply)
            if (res && res.ok) cache.put("index.html", res.clone())
            return res
          })
        return Promise.race([
          net,
          new Promise((_, rej) => setTimeout(() => rej(new Error("nav-timeout")), 1800))
        ]).catch(() => cache.match("index.html", { ignoreSearch: true }).then(cached => cached || cache.match("./", { ignoreSearch: true })).then(cached => cached || net))
      })
    )
    return
  }

  // Dictionary data: network-first (2.5s timeout, ETag-revalidated) with cache fallback so updated
  // word exports (e.g. 10,000 words) arrive automatically online and stay 100% offline-ready.
  const isData = /\/data\/[^/]+\.json$/.test(url.pathname)
  if (isData) {
    event.respondWith(
      caches.open(CACHE).then(cache =>
        cache.match(req, { ignoreSearch: true }).then(cached => {
          const net = fetch(new Request(req.url, { cache: "no-cache" }))
            .then(res => {
              if (res && res.ok) cache.put(req, res.clone())
              return res
            })
          if (!cached) return net
          return Promise.race([
            net,
            new Promise((_, rej) => setTimeout(() => rej(new Error("data-timeout")), 2500))
          ]).catch(() => cached)
        })
      )
    )
    return
  }

  // Versioned app assets (?v=0.10.0), fonts, icons: cache-first, network fallback
  const path = url.pathname.slice(url.pathname.lastIndexOf("/") + 1)
  event.respondWith(
    caches.open(CACHE).then(cache =>
      cache.match(req).then(cached => cached || fetch(req).then(res => {
        if (res && res.ok && path) cache.put(req, res.clone())
        return res
      }))
    )
  )
})
