// ===== VERSION GUARD =====
// index.html, app.js and style.css must come from the same release. If an old index.html (or a stale
// cache) is paired with this app.js, the page would be half-built. Detect it, clear the caches and reload
// once; if the stale file is still served (e.g. index.html was not replaced on the server), say so.
const APP_VERSION = "0.11.1"
const REQUIRED_IDS = ["hf-stack", "browse-btn", "page-browse", "page-recent", "page-saved", "detail-settings-btn", "settings-panel", "home-cat", "cat-levels", "style-seg", "page-practice", "page-play", "voice-box", "browse-tools", "detail-search-btn"]
function versionMismatch() {
  const m = document.querySelector('meta[name="wt-version"]')
  return !m || m.content !== APP_VERSION || typeof window.wtT !== "function" || !window.wtVoice || REQUIRED_IDS.some(id => !document.getElementById(id))
}
function recoverFromMismatch() {
  let tried = false
  try { tried = sessionStorage.getItem("wt_recover") === APP_VERSION } catch (e) {}
  const msg = () => {
    const b = document.createElement("div")
    b.setAttribute("role", "alert")
    b.style.cssText = "position:fixed;left:12px;right:12px;top:12px;z-index:99999;padding:14px 16px;border-radius:14px;background:#fff;color:#111;font:15px/1.45 -apple-system,Inter,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.4)"
    b.innerHTML = "<b>WortTrek " + APP_VERSION + " could not start.</b><br>The page (index.html) is from an older version than app.js. Replace <code>index.html</code> on the server with the " + APP_VERSION + " one, then reload. If it still shows this, clear this site's data in Settings → Safari → Advanced → Website Data."
    document.body.appendChild(b)
  }
  if (tried) return msg()
  try { sessionStorage.setItem("wt_recover", APP_VERSION) } catch (e) {}
  const regs = navigator.serviceWorker && navigator.serviceWorker.getRegistrations ? navigator.serviceWorker.getRegistrations() : Promise.resolve([])
  regs.then(rs => Promise.all(rs.map(r => r.unregister())))
    .then(() => window.caches ? caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("worttrek-")).map(k => caches.delete(k)))) : null)
    .catch(() => {})
    // refresh the browser's own HTTP cache copy of the page too (Safari may keep a stale index.html "fresh" for a while)
    .then(() => Promise.all([location.pathname, "index.html"].map(u => fetch(u, { cache: "reload" }).catch(() => {}))))
    .then(() => {
      const u = new URL(location.href)
      u.searchParams.set("wt", String(Date.now()))
      location.replace(u.toString())
    })
}

// Start when the dictionary data is ready (works whether data loads before or after this script)
;(function (initApp) {
  if (versionMismatch()) { window.wtVersionMismatch = true; return recoverFromMismatch() }
  if (window.dictionaryReady) initApp()
  else document.addEventListener("dictionary-ready", initApp, { once: true })
})(() => {
const t = window.wtT, num = window.wtNum        // interface texts and numbers in the chosen language (i18n.js)

// ===== DATA: tolerate entries that differ from the usual shape =====
// Every entry gets an id (from the German word if missing, made unique), list fields become arrays,
// and anything that is not an entry is dropped, so rendering never meets undefined.
;(function normalizeDictionary() {
  const strs = v => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []).filter(x => typeof x === "string" && x.trim())
  const seen = new Set()
  const out = []
  for (const raw of window.dictionary || []) {
    if (!raw || typeof raw !== "object" || typeof raw.german !== "string" || !raw.german.trim()) continue
    const w = raw
    w.german = w.german.trim()
    let id = typeof w.id === "string" && w.id ? w.id : w.german.toLowerCase().replace(/\s+/g, "-")
    if (seen.has(id)) { let n = 2; while (seen.has(id + "-" + n)) n++; id = id + "-" + n }
    seen.add(id); w.id = id
    const m = strs(w.meanings); w.meanings = m.length ? m : null
    const e = strs(w.english);  w.english = e.length ? e : null
    if (w.aliases !== undefined) w.aliases = strs(w.aliases)
    if (!Array.isArray(w.examples)) w.examples = null
    else { w.examples = w.examples.filter(x => x && typeof x.de === "string").map(x => ({ de: x.de, mm: typeof x.mm === "string" ? x.mm : "" })); if (!w.examples.length) w.examples = null }
    if (typeof w.article !== "string" || !/^(der|die|das)$/.test(w.article)) w.article = ""
    if (w.noArticle && w.article) { w.gender = w.article; w.article = "" }   // 0.9.4: Deutschland, not "das Deutschland"
    if (typeof w.cefr !== "string") w.cefr = ""
    out.push(w)
  }
  window.dictionary = out
  const banner = document.getElementById("data-banner")
  const problems = window.dictionaryProblems || []
  if (banner && (!out.length || problems.length)) {
    banner.hidden = false
    banner.textContent = !out.length
      ? "No words found. Put verben.json, nomen.json, adjektive.json and andere.json into the data/ folder." + (problems.length ? " (" + problems.join("; ") + ")" : "")
      : "Some data files could not be read: " + problems.join("; ")
  }
})()

// ===== ICONS =====
// One inline line-icon set for the whole UI (Lucide-style paths, ISC licence, see icons/LICENSE-Lucide.txt).
// Same stroke width (2), round caps, currentColor; no emoji, no CDN.
const ICON_PATHS = {"target": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><circle cx=\"12\" cy=\"12\" r=\"6\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/>", "tag": "<path d=\"M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.200a2 2 0 0 0 .6 1.400l8.700 8.700a2.400 2.400 0 0 0 3.400 0l6.600-6.600a2.400 2.400 0 0 0 0-3.400z\"/><circle cx=\"7.5\" cy=\"7.5\" r=\"1\"/>", "volume-off": "<path d=\"M11 5 6 9H3a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h3l5 4z\"/><path d=\"m22 9-6 6\"/><path d=\"m16 9 6 6\"/>", "eye": "<path d=\"M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>", "eye-off": "<path d=\"M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"m3 3 18 18\"/>", "book": "<path d=\"M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20\"/><path d=\"M8 7h6\"/><path d=\"M8 11h6\"/>", "shuffle": "<path d=\"M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22\"/><path d=\"m18 2 4 4-4 4\"/><path d=\"M2 6h1.9c1.5 0 2.9.9 3.6 2.2\"/><path d=\"M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8\"/><path d=\"m18 14 4 4-4 4\"/>", "sparkles": "<path d=\"M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z\"/><path d=\"M20 3v4\"/><path d=\"M22 5h-4\"/><path d=\"M4 17v2\"/><path d=\"M5 18H3\"/>", "clock": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><polyline points=\"12 6 12 12 16 14\"/>", "heart": "<path d=\"M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z\"/>", "volume": "<path d=\"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z\"/><path d=\"M16 9a5 5 0 0 1 0 6\"/><path d=\"M19.364 18.364a9 9 0 0 0 0-12.728\"/>", "share": "<path d=\"M12 2v13\"/><path d=\"m16 6-4-4-4 4\"/><path d=\"M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8\"/>", "settings": "<path d=\"M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>", "mail": "<rect width=\"20\" height=\"16\" x=\"2\" y=\"4\" rx=\"2\"/><path d=\"m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7\"/>", "flag": "<path d=\"M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z\"/><line x1=\"4\" x2=\"4\" y1=\"22\" y2=\"15\"/>", "search": "<circle cx=\"11\" cy=\"11\" r=\"8\"/><path d=\"m21 21-4.3-4.3\"/>", "lightbulb": "<path d=\"M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5\"/><path d=\"M9 18h6\"/><path d=\"M10 22h4\"/>", "star": "<path d=\"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z\"/>", "back": "<path d=\"m12 19-7-7 7-7\"/><path d=\"M19 12H5\"/>", "x": "<path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/>", "check": "<path d=\"M20 6 9 17l-5-5\"/>", "chevron-down": "<path d=\"m6 9 6 6 6-6\"/>", "chevron-right": "<path d=\"m9 18 6-6-6-6\"/>", "copy": "<rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/>", "gap": "<path d=\"M5 4h1a3 3 0 0 1 3 3 3 3 0 0 1 3-3h1\"/><path d=\"M13 20h-1a3 3 0 0 1-3-3 3 3 0 0 1-3 3H5\"/><path d=\"M5 16H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h1\"/><path d=\"M13 8h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-7\"/><path d=\"M9 7v10\"/>", "order": "<path d=\"M10 12h11\"/><path d=\"M10 18h11\"/><path d=\"M10 6h11\"/><path d=\"M4 10h2\"/><path d=\"M4 6h1v4\"/><path d=\"M6 18H4c0-1 2-2 2-3s-1-1.5-2-1\"/>", "repeat": "<path d=\"m17 2 4 4-4 4\"/><path d=\"M3 11v-1a4 4 0 0 1 4-4h14\"/><path d=\"m7 22-4-4 4-4\"/><path d=\"M21 13v1a4 4 0 0 1-4 4H3\"/>", "bell": "<path d=\"M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9\"/><path d=\"M10.3 21a1.94 1.94 0 0 0 3.4 0\"/>", "bell-off": "<path d=\"M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5\"/><path d=\"M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7\"/><path d=\"M10.3 21a1.94 1.94 0 0 0 3.4 0\"/><path d=\"m2 2 20 20\"/>", "chevron-left": "<path d=\"m15 18-6-6 6-6\"/>", "puzzle": "<path d=\"M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z\"/>"}
function icon(name, size = 18, cls = "", fill = false) {
  return '<svg class="ico ico-' + name + (cls ? " " + cls : "") + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="' + (fill ? "currentColor" : "none") + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICON_PATHS[name] || "") + '</svg>'
}

// Word count & dataset trust signals shown on Home & Settings → About
const wordCountEl = document.getElementById("word-count")
const countText = dictionary.length >= 10000 ? "10,000+" : dictionary.length.toLocaleString("en")
if (wordCountEl) wordCountEl.textContent = countText
const datasetDateText = () => {
  const ts = Number(window.dictionaryUpdatedAt)
  if (!ts || !isFinite(ts) || ts <= 0) return ""
  try {
    return new Date(ts).toLocaleDateString(window.wtLang() === "de" ? "de-DE" : "en-US", { month: "short", day: "numeric", year: "numeric" })
  } catch { return "" }
}
const aboutUpdatedEl = document.getElementById("about-updated")
const datasetUpdatedEl = document.getElementById("dataset-updated")
function renderDatasetDate() {
  const d = datasetDateText()
  if (aboutUpdatedEl && datasetUpdatedEl && d) { datasetUpdatedEl.textContent = d; aboutUpdatedEl.hidden = false }
}
renderDatasetDate()

// id → word (O(1) lookups for chips, routes and links)
const byId = new Map(dictionary.map(w => [w.id, w]))

// ===== TOAST =====
const toastEl = document.getElementById("toast")
let toastTimer = null
function showToast(msg, ms = 2600) {
  if (!toastEl) return
  toastEl.textContent = msg
  toastEl.classList.add("show")
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms)
}

// 0.7.5: motion preference. Animations are skipped when the phone asks for reduced motion.
const reduceMotionMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null
function reduceMotion() { return !!(reduceMotionMQ && reduceMotionMQ.matches) }

// ===== ELEMENTS =====
const input       = document.getElementById("search-input")
const clearBtn    = document.getElementById("clear-btn")
const results     = document.getElementById("search-results")
const resultCount = document.getElementById("result-count")
const pageHome    = document.getElementById("page-home")
const home        = document.getElementById("page-home")
const detail      = document.getElementById("page-detail")
const detailCard  = document.getElementById("detail-card")
const backBtn     = document.getElementById("back-btn")
const topbarTitle = document.getElementById("topbar-title")
const settingsBtn = document.getElementById("settings-btn")
const panel       = document.getElementById("settings-panel")
const overlay     = document.getElementById("overlay")
const hfStack     = document.getElementById("hf-stack")
const detailSettingsBtn = document.getElementById("detail-settings-btn")
const wotdCard    = document.getElementById("wotd-card")
const randomBtn   = document.getElementById("random-btn")

// ===== STORAGE =====
const MAX_HISTORY = 200

// 0.9.7: anything damaged in the stored lists is skipped, so it can never stop the app from starting
function readList(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "[]")
    return Array.isArray(v) ? v.filter(w => w && typeof w === "object" && typeof w.id === "string" && w.id && typeof w.german === "string") : []
  } catch { return [] }
}
function getHistory()    { return readList("wt_history") }
function getFavourites() { return readList("wt_favourites") }

function addToHistory(word) {
  let h = getHistory().filter(w => w.id !== word.id)
  h.unshift({ id: word.id, german: word.german, article: word.article || "", meanings: word.meanings })
  if (h.length > MAX_HISTORY) h = h.slice(0, MAX_HISTORY)
  localStorage.setItem("wt_history", JSON.stringify(h))
}

function toggleFavourite(word) {
  let favs = getFavourites()
  const exists = favs.find(w => w.id === word.id)
  if (exists) favs = favs.filter(w => w.id !== word.id)
  else favs.unshift({ id: word.id, german: word.german, article: word.article || "", meanings: word.meanings })
  localStorage.setItem("wt_favourites", JSON.stringify(favs))
  return !exists
}

function isFavourite(wordId) {
  return !!getFavourites().find(w => w.id === wordId)
}

// The old stats / day-streak block was removed in 0.7.2 — drop its saved data once
localStorage.removeItem("wt_stats")

// ===== HOME: RECENT / SAVED BOXES =====
// Two collapsible boxes: tap the title row to open, tap again to close (collapsed = title row only).
// Each shows at most HOME_LIMIT words; "See all" opens the full list page (#/recent, #/saved).
// Saved words have no limit; Recent keeps the last MAX_HISTORY words.
const HOME_LIMIT = 5
const BOX_KEY = "wt_home_boxes"
const BOX_DEFAULT = { saved: true }   // 0.10.0: Practice took the place of Recent; Recent lives under the search box
// 0.7.4: reset the stored open/closed state once on upgrade (0.7.3 saved Saved = closed by default),
// then respect whatever the user chooses afterwards.
if (localStorage.getItem("wt_boxes_reset") !== "0.10.0") {
  localStorage.removeItem(BOX_KEY)
  localStorage.setItem("wt_boxes_reset", "0.10.0")
}
localStorage.removeItem("wt_hf_collapsed")   // preference from ≤ 0.7.1

function getBoxState() {
  try { return Object.assign({}, BOX_DEFAULT, JSON.parse(localStorage.getItem(BOX_KEY) || "{}")) } catch { return Object.assign({}, BOX_DEFAULT) }
}
function applyBoxState() {
  const st = getBoxState()
  ;["saved"].forEach(key => {
    const open = !!st[key]
    const box = document.getElementById("hf-" + key)
    box.classList.toggle("open", open)
    document.getElementById("hf-" + key + "-toggle").setAttribute("aria-expanded", open ? "true" : "false")
    const body = document.getElementById("hf-" + key + "-body")
    // 0.7.5: the body stays in the layout (no [hidden]) so it can open and close with a smooth height animation
    body.hidden = false
    body.classList.toggle("collapsed", !open)
    body.setAttribute("aria-hidden", open ? "false" : "true")
    if ("inert" in body) body.inert = !open
  })
}
function toggleBox(key) {
  const st = getBoxState()
  const open = !st[key]
  st[key] = open
  localStorage.setItem(BOX_KEY, JSON.stringify(st))
  applyBoxState()
}
// Stored items keep a copy of the word; the article shown always follows the current data (0.9.4)
function listFor(key) {
  return (key === "recent" ? getHistory() : getFavourites()).map(w => {
    const live = byId.get(w.id)
    return live ? Object.assign({}, w, { german: live.german, article: live.article || "" }) : w
  })
}

function chipHtml(w) {
  const art = w.article ? escHtml(w.article) : ""
  return `<button type="button" class="hf-chip" data-id="${escHtml(w.id)}">
      ${art ? `<span class="hf-article article-${art}" lang="de">${art}</span>` : ""}
      <span class="hf-word" lang="de">${escHtml(w.german)}</span>
    </button>`
}

function renderHomeBoxes() {
  renderPracticeBox()
  ;["saved"].forEach(key => {
    const list = listFor(key)
    document.getElementById("hf-" + key + "-count").textContent = list.length ? String(list.length) : ""
    document.getElementById("hf-" + key + "-seeall").hidden = list.length === 0
    document.getElementById("hf-" + key + "-content").innerHTML = list.length
      ? list.slice(0, HOME_LIMIT).map(chipHtml).join("")
      : `<div class="hf-empty">${t("noSavedHome")}</div>`
  })
  fitHome()
}

// 0.9.7: the home screen adapts to the space that is really there (not to a fixed screen height). The words wrap onto
// several rows as long as they fit; when space is short the boxes get tighter, and only on very small screens the words
// go into one sliding row. "fit-0" is the normal look, higher steps are tighter.
// 0.9.8: logo and name never take part in this. Their size is chosen once from the screen (data-brand) and then stays,
// so the logo no longer changes when the browser hides its bar or a box fills up.
const homeInner = document.getElementById("home-inner")
const FIT_STEPS = 3
let fitTimer = null, brandWidth = 0
function sizeBrand() {
  const w = window.innerWidth, h = window.innerHeight
  if (!h || w === brandWidth) return                // only at the start and when the phone is turned
  brandWidth = w
  homeInner.dataset.brand = h >= 740 ? "l" : h >= 665 ? "m" : h >= 610 ? "s" : "xs"
}
sizeBrand()
function fitHome() {
  clearTimeout(fitTimer)
  if (!homeInner.clientHeight) return
  if (pageHome.classList.contains("search-focused")) return      // done when search mode ends
  const brand = document.getElementById("home-brand")
  const chips = ["saved"].map(k => document.getElementById("hf-" + k + "-content"))
  const before = homeInner.dataset.fit
  homeInner.classList.add("measuring")
  for (let step = 0; step <= FIT_STEPS; step++) {
    homeInner.dataset.fit = String(step)
    const last = document.getElementById("home-cat")
    const lastEl = last.offsetHeight ? last : hfStack
    // height of everything with both boxes closed, plus the taller of the two word lists
    const closed = chips.reduce((sum, c) => sum + c.parentElement.offsetHeight, 0)
    const words = Math.max(...chips.map(c => {
      const f = c.firstElementChild, l = c.lastElementChild
      return f ? l.offsetTop + l.offsetHeight - f.offsetTop + 21 : 0
    }))
    const need = lastEl.offsetTop + lastEl.offsetHeight - brand.offsetTop - closed + words
    const room = homeInner.clientHeight - parseFloat(getComputedStyle(homeInner).paddingBottom)
    if (need <= room || step === FIT_STEPS) break
  }
  homeInner.classList.remove("measuring")
  if (before !== homeInner.dataset.fit && slide === null && currentPage === "home") chips.forEach(c => { c.scrollLeft = 0; c.scrollTop = 0 })
}
window.addEventListener("resize", () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => { sizeBrand(); fitHome() }, 120) })

hfStack.addEventListener("click", (e) => {
  const chip = e.target.closest(".hf-chip")
  if (chip) { const word = byId.get(chip.dataset.id); if (word) openDetail(word); return }
  const toggle = e.target.closest(".hf-toggle")
  if (toggle) { toggleBox(toggle.closest(".hf-box").dataset.box); return }
  const all = e.target.closest(".hf-seeall")
  if (all) { e.preventDefault(); openPage(all.closest(".hf-box").dataset.box) }
})

// 0.9.0: Recent chips on the empty Search page
results.addEventListener("mousedown", (e) => { if (e.target.closest(".search-recent .hf-chip")) e.preventDefault() })
results.addEventListener("click", (e) => {
  if (e.target.closest("#recent-all")) { openPage("recent"); return }
  const chip = e.target.closest(".search-recent .hf-chip")
  if (!chip) return
  const word = byId.get(chip.dataset.id)
  if (word) openDetail(word)
})

applyBoxState()

// ===== RECENT / SAVED PAGES (full lists) =====
function renderListPage(key) {
  const body = document.getElementById("list-" + key)
  const words = listFor(key).map(s => byId.get(s.id)).filter(Boolean)
  const page = document.getElementById("page-" + key)
  const clr = page.querySelector(".list-clear")
  clr.hidden = words.length === 0
  resetClearBtn(clr)
  document.getElementById(key + "-note").textContent = !words.length ? "" : key === "recent" ? t("recentNote", { n: MAX_HISTORY })
    : words.length === 1 ? t("savedOne") : t("savedMany", { n: num(words.length) })
  body.innerHTML = ""
  if (!words.length) {
    body.innerHTML = `<div class="empty-state">
      <div class="empty-icon" aria-hidden="true">${icon(key === "recent" ? "clock" : "heart", 34)}</div>
      <div class="empty-title">${t(key === "recent" ? "noRecent" : "noSaved")}</div>
      <div class="empty-text">${t(key === "recent" ? "noRecentText" : "noSavedText")}</div>
    </div>`
    return
  }
  renderRowsInto(body, words.map(word => ({ word })))
}
function resetClearBtn(btn) {
  clearTimeout(btn._t)
  btn.classList.remove("confirm")
  btn.textContent = t("clear")
}
// Clear needs a second tap (no accidental loss of saved words)
document.querySelectorAll(".list-clear").forEach(btn => btn.addEventListener("click", () => {
  if (!btn.classList.contains("confirm")) {
    btn.classList.add("confirm")
    btn.textContent = t("clearConfirm")
    clearTimeout(btn._t)
    btn._t = setTimeout(() => resetClearBtn(btn), 3000)
    return
  }
  const key = btn.dataset.clear
  localStorage.removeItem(key === "recent" ? "wt_history" : "wt_favourites")
  renderListPage(key)
  renderHomeBoxes()
  showToast(t(key === "recent" ? "recentCleared" : "savedCleared"))
}))

// ===== PRACTICE (0.11.0) =====
// Home only knows the weekly goal. The page itself (practice.js) is loaded when it is opened for the first time.
const dayNumber = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000)   // local calendar day
function cleanPractice(raw) {
  const o = raw && typeof raw === "object" ? raw : {}, w = {}
  ;["ddd", "match", "luecke", "satz", "bau"].concat(Object.keys(o.w && typeof o.w === "object" ? o.w : {})).forEach(g => {
    w[g] = {}
    const src = o.w && o.w[g]
    if (src && typeof src === "object") Object.keys(src).forEach(id => {
      const r = src[id]
      if (Array.isArray(r) && r.length >= 3 && r.every(Number.isFinite)) w[g][id] = [Math.max(0, Math.min(3, r[0] | 0)), r[1] | 0, r[2] ? 1 : 0]
    })
  })
  const days = Array.isArray(o.days) ? [...new Set(o.days.filter(Number.isInteger))].sort((a, b) => a - b).slice(-400) : []
  const obj = x => x && typeof x === "object" && !Array.isArray(x) ? x : {}, two = r => Array.isArray(r) && r.length === 2 && r.every(Number.isFinite) && r[1] > 0
  const hard = {}, art = {}, res = {}
  Object.keys(obj(o.hard)).forEach(id => { const n = o.hard[id] | 0; if (n > 0) hard[id] = Math.min(99, n) })                                      // how often a word was missed
  ;["der", "die", "das"].forEach(a => { const r = obj(o.art)[a]; art[a] = Array.isArray(r) && r.length === 3 ? r.map(n => Math.max(0, n | 0)) : [0, 0, 0] })   // right article → what was picked (der, die, das)
  Object.keys(obj(o.res)).forEach(g => { const r = obj(o.res[g]); if (two(r.last) && two(r.best)) res[g] = { last: r.last, best: r.best } })
  const goal = Number.isInteger(o.goal) && o.goal >= 2 && o.goal <= 7 ? o.goal : 4
  return { v: 1, w, days, last: obj(o.last), sound: o.sound !== false, fx: o.fx !== false, hide: !!o.hide, goal, hard, art, res }
}
let practiceData = null
const practiceStore = {
  get() {
    if (!practiceData) { let raw = null; try { raw = JSON.parse(localStorage.getItem("wt_practice") || "null") } catch (e) {} ; practiceData = cleanPractice(raw) }
    return practiceData
  },
  save() { try { localStorage.setItem("wt_practice", JSON.stringify(practiceData)) } catch (e) {} }
}
function practiceWeek() {
  const today = dayNumber(), index = (today + 3) % 7, monday = today - index, set = new Set(practiceStore.get().days)
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => set.has(monday + i))
  return { days, today: index, count: days.filter(Boolean).length }
}
// 0.11.1: the button is live. "Practice" stays; the line under it (and the icon) goes through this week, the words that
// are ready to repeat and the five games with the last result. The ring always shows the week.
const PR_GAMES = [["ddd", "Der · Die · Das", "gDdd", "tag"], ["match", "Wort-Match", "gMatch", "shuffle"], ["luecke", "Lückentext", "gGap", "gap"], ["satz", "Satz bauen", "gSatz", "order"], ["bau", "Wort-Bau", "gBau", "puzzle"]]
const PR_AGAIN = 21        // a word that "sitzt" is asked again after 21 days
const practiceDue = r => { const today = dayNumber(); return !!r[2] || (r[0] < 3 ? r[1] < today : today - r[1] >= PR_AGAIN) }
const prBtn = document.getElementById("practice-btn"), prSub = document.getElementById("practice-sub"), prIcon = document.getElementById("practice-icon")
let prLines = [], prAt = 0, prTimer = 0
function renderPracticeBox() {
  const s = practiceStore.get(), w = practiceWeek(), goal = s.goal, due = new Set()
  PR_GAMES.forEach(g => Object.keys(s.w[g[0]] || {}).forEach(id => { if (byId.has(id) && practiceDue(s.w[g[0]][id])) due.add(id) }))
  const week = w.count >= goal ? t("goalDone") : `${w.count} / ${goal} ${t("goalDays")}`
  prLines = [["target", escHtml(week)]]
  if (due.size) prLines.push(["repeat", escHtml(t("dueShort", { n: num(due.size) }))])
  PR_GAMES.forEach(g => { const r = s.res[g[0]]; prLines.push([g[3], `<b lang="de">${g[1]}</b>${r ? ` <span>${r.last[0]}/${r.last[1]}</span>` : ""}`]) })
  prBtn.setAttribute("aria-label", `${t("practice")}. ${week}`)       // a screen reader hears one calm sentence
  const len = 2 * Math.PI * 44
  document.getElementById("practice-ring").innerHTML = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/>${w.count ? `<circle class="on" cx="50" cy="50" r="44" style="--c:${len.toFixed(1)};--o:${(len * (1 - Math.min(1, w.count / goal))).toFixed(1)}"/>` : ""}</svg><span><b>${w.count}</b><small>/${goal}</small></span>`
  prAt = 0
  showPracticeLine(false)
}
function showPracticeLine(move) {
  const [ico, html] = prLines[prAt]
  prSub.innerHTML = `<span class="pr-live${move ? " in" : ""}">${html}</span>`
  prIcon.innerHTML = `<span class="pr-live${move ? " in" : ""}">${icon(ico, 19)}</span>`
}
// runs only while Home is really seen, and never with "reduce motion"
const practiceLive = () => currentPage === "home" && document.visibilityState === "visible" && !pageHome.classList.contains("search-focused") && !(reduceMotionMQ && reduceMotionMQ.matches)
function startPracticeLive() {
  if (prTimer) return
  prTimer = setInterval(() => {
    if (!prLines.length || !practiceLive()) return
    prAt = (prAt + 1) % prLines.length
    showPracticeLine(true)
  }, 2800)
}
// Words opened two or more times. The same word within 5 minutes counts once.
function getLookups() {
  try { const o = JSON.parse(localStorage.getItem("wt_lookups") || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {} } catch { return {} }
}
function countLookup(word) {
  const o = getLookups(), now = Math.floor(Date.now() / 60000), r = Array.isArray(o[word.id]) ? o[word.id] : [0, 0]
  if (r[0] && now - r[1] < 5 && now >= r[1]) return
  o[word.id] = [r[0] + 1, now]
  const ids = Object.keys(o)
  if (ids.length > 1500) ids.sort((a, b) => o[a][1] - o[b][1]).slice(0, ids.length - 1400).forEach(id => { if (o[id][0] < 2 || ids.length > 3000) delete o[id] })
  try { localStorage.setItem("wt_lookups", JSON.stringify(o)) } catch (e) {}
}
const lookedUpAgain = () => { const o = getLookups(); return Object.keys(o).filter(id => Array.isArray(o[id]) && o[id][0] >= 2 && byId.has(id)).sort((a, b) => o[b][1] - o[a][1]).map(id => byId.get(id)) }
let practice = null, practiceWait = null
function openPractice() {
  if (practice) { practice.hub(); return }
  if (practiceWait) return
  const hub = document.getElementById("pr-hub")
  hub.innerHTML = '<div class="pr-wait"><span class="cat-spin" aria-hidden="true"></span></div>'
  practiceWait = new Promise((ok, no) => {
    const s = document.createElement("script")
    s.src = "practice.js?v=" + APP_VERSION
    s.onload = ok; s.onerror = no
    document.head.appendChild(s)
  }).then(() => {
    practice = window.wtPractice({
      games: PR_GAMES, due: practiceDue, again: PR_AGAIN, t, num, icon, esc: escHtml, byId, words: dictionary, store: practiceStore, goal: () => practiceStore.get().goal, goalChanged: renderPracticeBox, week: practiceWeek,
      still: () => !!(reduceMotionMQ && reduceMotionMQ.matches),
      day: dayNumber, toast: showToast, open: openPage, back: goBack, openWord: w => openDetail(w), page: () => currentPage,
      say: (w, wait) => sayWord(w, null, wait), hush() { sayStamp++; window.wtVoice.stop() },
      lookedUp: lookedUpAgain, saved: () => getFavourites().map(w => byId.get(w.id)).filter(Boolean), recent: () => getHistory().map(w => byId.get(w.id)).filter(Boolean),
      categories: () => categories ? Promise.resolve(categories) : loadCategories().then(() => categories),
      finishDay() {
        const s = practiceStore.get(), d = dayNumber()
        if (!s.days.includes(d)) { s.days.push(d); practiceStore.save() }
        renderPracticeBox()
      }
    })
    if (currentPage === "practice") practice.hub()
  }).catch(() => {
    practiceWait = null
    hub.innerHTML = `<div class="empty-state"><div class="empty-title">${t("pageFailed")}</div><button type="button" class="settings-action-btn" id="pr-retry">${t("tryAgain")}</button></div>`
    document.getElementById("pr-retry").addEventListener("click", openPractice)
  })
}
prBtn.addEventListener("click", () => openPage("practice"))
startPracticeLive()

// ===== WORD OF THE DAY =====
let wotdWord = null
function renderWotd() {
  if (!wotdCard) return
  if (!dictionary.length) { wotdCard.hidden = true; return }
  // 0.9.1: changes at local midnight, not at 00:00 UTC (06:30 in Myanmar)
  const now = new Date()
  const dayIndex = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000) % dictionary.length
  const word = dictionary[dayIndex]
  const artClass = word.article ? `article-${word.article}` : ""
  wotdCard.innerHTML = `
    <div class="wotd-label">${icon("sparkles", 13)}<span>${t("wotd")}</span></div>
    <div class="wotd-word">
      ${word.article ? `<span class="${artClass}">${word.article}</span> ` : ""}
      <strong lang="de">${word.german}</strong>
      ${word.cefr ? `<span class="cefr-badge cefr-${word.cefr}">${word.cefr}</span>` : ""}
    </div>
    <div class="wotd-meaning" lang="my">${word.meanings ? word.meanings[0] : ""}</div>
  `
  wotdCard.setAttribute("role", "button")
  wotdCard.tabIndex = 0
  wotdCard.setAttribute("aria-label", t("wotd") + ": " + (word.article ? word.article + " " : "") + word.german)
  wotdWord = word
}
if (wotdCard) {
  wotdCard.addEventListener("click", () => wotdWord && openDetail(wotdWord))
  wotdCard.addEventListener("keydown", (e) => {
    if (wotdWord && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openDetail(wotdWord) }
  })
}
renderWotd()

// ===== RANDOM WORD =====
if (randomBtn) {
  randomBtn.addEventListener("click", () => {
    if (!dictionary.length) return
    const word = dictionary[Math.floor(Math.random() * dictionary.length)]
    openDetail(word)
  })
}

// ===== SAFE AREA / BRAND PADDING FALLBACK =====
function applySafeAreaFallback() {
  const vp = window.visualViewport
  if (!vp) return
  const topInset = Math.max(vp.offsetTop || 0, 0)
  const brand = document.getElementById("home-brand") || document.querySelector(".home-brand")
  if (brand) {
    const pad = Math.max(topInset + 12, window.innerHeight < 700 ? 14 : 40)   // short phones: tighter, so home fits without scrolling
    brand.style.paddingTop = pad + "px"
  }
}

if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", applySafeAreaFallback)
  window.addEventListener("resize", applySafeAreaFallback)
  applySafeAreaFallback()
}

// ===== SEARCH MODE =====
// One rule decides the layout: compact search mode is on while the search box has focus,
// has text, or filters are applied. Everything that can change one of those calls this,
// so the home screen can never end up half-hidden (no gear / Random but no results).
function updateSearchMode() {
  const on = document.activeElement === input || input.value.trim().length > 0 || filtersActive()
  pageHome.classList.toggle("search-focused", on)
}

// ===== FOCUS MODE =====
let resultsScrollY = 0
let isScrollingResults = false

input.addEventListener("focus", () => { updateSearchMode(); if (!input.value.trim() && !filtersActive()) renderSearchRecent() })
// Keyboard: Tab out of an empty search box goes on to the home screen (See all words, Recent, Saved)
// instead of the search-mode Filters button, which disappears a moment later.
input.addEventListener("keydown", (e) => {
  if (e.key === "Tab" && !e.shiftKey && !input.value.trim() && !filtersActive()) pageHome.classList.remove("search-focused")
})

results.addEventListener("touchstart", (e) => {
  resultsScrollY = e.touches[0].clientY
  isScrollingResults = false
}, { passive: true })

results.addEventListener("touchmove", (e) => {
  if (Math.abs(e.touches[0].clientY - resultsScrollY) > 6) isScrollingResults = true
}, { passive: true })

results.addEventListener("touchend", () => {
  setTimeout(() => { isScrollingResults = false }, 300)
}, { passive: true })

// Settings button is hidden while the search/result list is showing (and on sub pages, which have their own top bar)
new MutationObserver(() => {
  const focused = pageHome.classList.contains("search-focused")
  document.body.classList.toggle("search-active", focused)
  if (!focused) { clearTimeout(fitTimer); fitTimer = setTimeout(fitHome, 450) }
  if (focused) document.getElementById("home-inner").scrollTop = 0   // search mode is not scrollable: start from the top
}).observe(pageHome, { attributes: true, attributeFilter: ["class"] })

input.addEventListener("blur", () => {
  if (isScrollingResults) return
  setTimeout(() => {
    // not while the filter sheet is open: the layout behind it must not change
    if (!isScrollingResults && !filterSheetOpen() && !document.body.classList.contains("subpage-active")) updateSearchMode()
  }, 200)
})

// ===== CLEAR BUTTON =====
clearBtn.addEventListener("click", () => {
  input.value = ""
  clearBtn.classList.remove("visible")
  triggerSearch()
  input.focus()
  updateSearchMode()
})

const wordsLabel = n => n === 1 ? t("wordOne") : t("wordMany", { n: num(n) })

// ===== SEARCH INDEX (umlaut-insensitive, typo-tolerant) =====
// "fuer" finds "für", "strasse" finds "Straße", "gehn" suggests "gehen"
// 0.9.1: ae / oe / ue only count as ä / ö / ü after a consonant, so "neuen" is no longer read as "neun"
// (and "bauen", "Frauen", "Quelle" keep their e).
function fold(s) {
  return String(s || "").toLowerCase()
    .replace(/ß/g, "ss").replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u")
    .replace(/(^|[^aeiou])ae/g, "$1a").replace(/(^|[^aeiou])oe/g, "$1o").replace(/(^|[^aeiouq])ue/g, "$1u")
    .replace(/[-‐'’.,;:!?()]/g, "").replace(/\s+/g, " ").trim()
}

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]
const TYPE_GROUPS = ["noun", "verb", "adjective", "adverb", "preposition", "conjunction", "pronoun", "phrase", "other"]
const typeLabel = type => window.wtHasText("t_" + type) ? t("t_" + type) : type.replace(/_/g, " ")
const typeShort = type => window.wtHasText("s_" + type) ? t("s_" + type) : type.replace(/_/g, " ")
function typeGroup(w) {
  if (w.type === "modal_verb") return "verb"
  return TYPE_GROUPS.includes(w.type) ? w.type : "other"
}

const searchIndex = dictionary.map(word => {
  const g = (word.german || "").toLowerCase()
  const ag = word.article || word.gender ? ((word.article || word.gender).toLowerCase() + " " + g) : ""
  const aliases  = (word.aliases  || []).map(x => x.toLowerCase())
  const english  = (word.english  || []).flatMap(x => x.split(",")).map(x => x.trim().toLowerCase()).filter(Boolean)
  const meanings = (word.meanings || []).map(x => x.toLowerCase())
  return {
    word, g, fg: fold(g), ag, fag: ag ? fold(ag) : "",
    aliases, fa: aliases.map(fold), english, fe: english.map(fold), meanings,
    fblob: fold([g, ag, ...aliases, ...english, ...meanings].join(" ")),
    group: typeGroup(word)
  }
})

// "plural of das Haus" etc. are stored in English in the index and shown in the app language
const HINTS = { "plural of ": "h_plural", "comparative of ": "h_comparative", "superlative of ": "h_superlative", "present tense of ": "h_present",
  "past tense of ": "h_past", "perfect of ": "h_perfect", "past participle of ": "h_participle", "Konjunktiv II of ": "h_k2", "imperative of ": "h_imperative", "form of ": "h_form" }
function hintText(label) {
  for (const start in HINTS) if (label.startsWith(start)) return t(HINTS[start], { w: label.slice(start.length) })
  return label
}

// ===== 0.8.0: LEMMA MAP, INFLECTED-FORM INDEX & COMPOUND SPLITTER =====
const lemmaMap = new Map()
const lemmaFoldMap = new Map()
const inflectedMap = new Map()
const inflectedFoldMap = new Map()
// 0.9.0: Strict target maps for declension suffix-stripping fallback (plurals, comparatives, superlatives)
const declTargetMap = new Map()
const declTargetFoldMap = new Map()

const LEMMA_PRIO = { noun: 4, verb: 3, adjective: 2, adverb: 2, modal_verb: 2 }
for (const w of dictionary) {
  const low = (w.german || "").toLowerCase()
  if (!low || low.includes(" ")) continue
  const prev = lemmaMap.get(low)
  if (!prev || (LEMMA_PRIO[w.type] || 1) > (LEMMA_PRIO[prev.type] || 1)) lemmaMap.set(low, w)
  const fl = fold(low)
  const fprev = lemmaFoldMap.get(fl)
  if (!fprev || (LEMMA_PRIO[w.type] || 1) > (LEMMA_PRIO[fprev.type] || 1)) lemmaFoldMap.set(fl, w)
}

function contractedStem(adj) {
  if (/hoch$/.test(adj)) return adj.slice(0, -2) + "h"
  const m = /^(.*[a-zäöüß]{2})e([lr])$/.exec(adj)
  return m ? m[1] + m[2] : ""
}

function addDeclTarget(raw, word, label) {
  if (!raw || typeof raw !== "string") return
  const clean = raw.replace(/[!?.,]+$/g, "").trim()
  if (!clean || clean === "-" || clean === "—") return
  const low = clean.toLowerCase()
  if (low.includes(" ")) return
  const f = fold(low)
  const rec = { word, form: clean, label }
  let arr = declTargetMap.get(low)
  if (!arr) { arr = []; declTargetMap.set(low, arr) }
  if (!arr.some(x => x.word.id === word.id)) arr.push(rec)
  let farr = declTargetFoldMap.get(f)
  if (!farr) { farr = []; declTargetFoldMap.set(f, farr) }
  if (!farr.some(x => x.word.id === word.id)) farr.push(rec)
}

function addInflect(raw, word, label) {
  if (!raw || typeof raw !== "string") return
  const clean = raw.replace(/[!?.,]+$/g, "").trim()
  if (!clean || clean === "-" || clean === "—") return
  const low = clean.toLowerCase()
  if (low === (word.german || "").toLowerCase()) return
  const f = fold(low)
  const rec = { word, form: clean, label }
  let arr = inflectedMap.get(low)
  if (!arr) { arr = []; inflectedMap.set(low, arr) }
  if (!arr.some(x => x.word.id === word.id)) arr.push(rec)
  let farr = inflectedFoldMap.get(f)
  if (!farr) { farr = []; inflectedFoldMap.set(f, farr) }
  if (!farr.some(x => x.word.id === word.id)) farr.push(rec)
}

for (const w of dictionary) {
  const baseLabel = (w.article ? w.article + " " : "") + w.german
  if (w.type === "noun" && w.plural && w.plural !== "-" && w.plural !== "—") {
    w.plural.split(/[\/,]/).forEach(part => {
      const pl = part.trim().replace(/^die\s+/i, "").trim()
      if (pl) {
        addInflect(pl, w, "plural of " + baseLabel)
        addDeclTarget(pl, w, "plural of " + baseLabel)
      }
    })
  }
  if (w.type === "adjective") {
    // 0.9.1: stems that change before an ending: teuer → teur(en), dunkel → dunkl(en), hoch → hoh(en)
    const stem = contractedStem(w.german)
    if (stem) addDeclTarget(stem, w, "form of " + w.german)
    // 0.9.2: every adjective is a target itself, also when a noun has the same spelling (deutsch / Deutsch)
    addDeclTarget(w.german, w, "form of " + w.german)
    if (/e$/.test(w.german)) addDeclTarget(w.german.slice(0, -1), w, "form of " + w.german)
    if (w.komparativ) {
      addInflect(w.komparativ, w, "comparative of " + w.german)
      addDeclTarget(w.komparativ, w, "comparative of " + w.german)
    }
    if (w.superlativ) {
      addInflect(w.superlativ, w, "superlative of " + w.german)
      const bare = w.superlativ.replace(/^am\s+/i, "").trim()
      if (bare && bare !== w.superlativ) {
        addInflect(bare, w, "superlative of " + w.german)
        addDeclTarget(bare, w, "superlative of " + w.german)
        if (bare.length > 4 && bare.endsWith("en")) {
          addDeclTarget(bare.slice(0, -2), w, "superlative of " + w.german)
        }
      }
    }
  }
  if (w.forms) {
    if (w.forms.präsens && typeof w.forms.präsens === "object") {
      Object.values(w.forms.präsens).forEach(v => {
        if (typeof v === "string") v.split("/").forEach(p => addInflect(p, w, "present tense of " + w.german))
      })
    }
    if (typeof w.forms.preterite === "string") {
      w.forms.preterite.split("/").forEach(p => {
        addInflect(p, w, "past tense of " + w.german)
        // 0.9.4: wir/sie, du and ihr as well: suchte → suchten, suchtest, suchtet; ging → gingen, gingst, gingt
        const [v, ...rest] = p.trim().split(/\s+/)
        if (!/^[a-zäöüß]{3,}$/i.test(v || "")) return
        const du = /e$/.test(v) ? "st" : /(?:s|ß|z)$/.test(v) ? "t" : "st"
        ;[/e$/.test(v) ? "n" : "en", du, "t"].forEach(x => addInflect([v + x, ...rest].join(" "), w, "past tense of " + w.german))
      })
    }
    if (typeof w.forms.perfect === "string") {
      w.forms.perfect.split("/").forEach(p => {
        const s = p.trim()
        addInflect(s, w, "perfect of " + w.german)
        const stripped = s.replace(/^(?:hat|ist)(?:\s+sich)?\s+/i, "").trim()
        if (stripped && stripped !== s) addInflect(stripped, w, "past participle of " + w.german)
      })
    }
    if (typeof w.forms.konjunktiv2 === "string") {
      w.forms.konjunktiv2.split("/").forEach(p => {
        const s = p.trim()
        if (s && !/^würde\s+/i.test(s)) addInflect(s, w, "Konjunktiv II of " + w.german)
      })
    }
    if (w.forms.imperative && typeof w.forms.imperative === "object") {
      Object.values(w.forms.imperative).forEach(v => {
        if (typeof v === "string") addInflect(v, w, "imperative of " + w.german)
      })
    }
  }
}

// 0.9.0: Lightweight German declension suffix-stripping lookup.
// Strips common German declension endings and matches strictly against stored lemmas, plurals, comparatives, and superlatives.
const DECL_SUFFIXES = ["en", "er", "es", "em", "e", "n", "s"]
const DECL_COMP_SUFFIXES = ["eren", "erer", "eres", "erem", "ere"]
const DECL_SUP_SUFFIXES = ["esten", "ester", "estes", "estem", "este", "sten", "ster", "stes", "stem", "ste"]

function lookupDeclensionFallback(raw) {
  const clean = (raw || "").trim()
  const low = clean.toLowerCase()
  if (low.length < 4 || !/^[a-zäöüß]+$/.test(low)) return []

  const hits = []
  const seen = new Set()
  const pushHit = (word, label) => {
    if (!word || seen.has(word.id)) return
    seen.add(word.id)
    hits.push({ word, label })
  }
  const baseLabelFor = w => (w.article ? w.article + " " : "") + w.german

  const checkCand = (cand, useFold, allowPlusE) => {
    if (cand.length < 3) return
    const key = useFold ? fold(cand) : cand
    const tMap = useFold ? declTargetFoldMap : declTargetMap
    const lMap = useFold ? lemmaFoldMap : lemmaMap

    // 1. Stored plural / comparative / superlative target (e.g. Häusern -> Häuser, größeren -> größer, geregelteren -> geregelter)
    const tMatches = tMap.get(key)
    if (tMatches && tMatches.length) {
      tMatches.forEach(m => pushHit(m.word, m.label))
    }
    // 2. Stored lemma (e.g. elektrisches -> elektrisch, schönen -> schön, Freundes -> Freund)
    const lem = lMap.get(key)
    if (lem) {
      pushHit(lem, "form of " + baseLabelFor(lem))
    }
    // 3. Safe +e lemma check for -e adjectives/nouns (e.g. müdem -> müde, leisen -> leise)
    if (allowPlusE && !cand.endsWith("e")) {
      const lemE = lMap.get(key + "e")
      if (lemE && (lemE.type === "adjective" || lemE.type === "noun")) {
        pushHit(lemE, "form of " + baseLabelFor(lemE))
      }
    }
  }

  for (const useFold of [false, true]) {
    // Pass A: single-step declension suffixes (-en, -er, -es, -em, -e, -n, -s)
    for (const suf of DECL_SUFFIXES) {
      if (low.length - suf.length >= 3 && low.endsWith(suf)) {
        const stem = low.slice(0, -suf.length)
        checkCand(stem, useFold, suf !== "e")
      }
    }
    if (hits.length) return hits

    // Pass B: iterative comparative + declension peeling (-eren -> -er -> base)
    for (const suf of DECL_COMP_SUFFIXES) {
      if (low.length - suf.length >= 3 && low.endsWith(suf)) {
        const base = low.slice(0, -suf.length)
        checkCand(base + "er", useFold, false)
        const lMap = useFold ? lemmaFoldMap : lemmaMap
        const lem = lMap.get(useFold ? fold(base) : base)
        if (lem && lem.type === "adjective") {
          pushHit(lem, "comparative of " + lem.german)
        }
      }
    }
    if (hits.length) return hits

    // Pass C: superlative + declension peeling (-sten/-ster/-stes/-stem/-ste)
    for (const suf of DECL_SUP_SUFFIXES) {
      if (low.length - suf.length >= 3 && low.endsWith(suf)) {
        const base = low.slice(0, -suf.length)
        const tMap = useFold ? declTargetFoldMap : declTargetMap
        const tMatches = tMap.get(useFold ? fold(base + "sten") : (base + "sten"))
        if (tMatches && tMatches.length) tMatches.forEach(m => pushHit(m.word, m.label))
        const lMap = useFold ? lemmaFoldMap : lemmaMap
        const lem = lMap.get(useFold ? fold(base) : base)
        if (lem && lem.type === "adjective") {
          pushHit(lem, "superlative of " + lem.german)
        }
      }
    }
    if (hits.length) return hits
  }

  return hits
}

const FUGEN = ["", "s", "es", "n", "en", "e", "er"]
function splitCompound(raw) {
  const q = (raw || "").trim().toLowerCase()
  if (q.length < 6 || !/^[a-zäöüß]+$/.test(q)) return null
  if (lemmaMap.has(q)) return null

  const partScore = w => (w.type === "noun" ? 4 : w.type === "verb" || w.type === "adjective" ? 3 : 1)
  let best = null, bestScore = -1

  // Try 2-part splits first
  for (let i = 3; i <= q.length - 3; i++) {
    const leftStr = q.slice(0, i)
    const leftW = lemmaMap.get(leftStr)
    if (!leftW) continue
    for (const f of FUGEN) {
      if (f && !q.startsWith(f, i)) continue
      const rightStr = q.slice(i + f.length)
      if (rightStr.length < 3) continue
      const rightW = lemmaMap.get(rightStr)
      if (!rightW) continue
      const sc = partScore(leftW) * 10 + partScore(rightW) * 12 + Math.min(leftStr.length, rightStr.length) * 2 - (f ? 1 : 0)
      if (sc > bestScore) { bestScore = sc; best = [leftW, rightW] }
    }
  }
  if (best) return best

  // Try 3-part splits for very long compounds (>= 10 chars)
  if (q.length >= 10) {
    for (let i = 3; i <= q.length - 6; i++) {
      const w1 = lemmaMap.get(q.slice(0, i))
      if (!w1) continue
      for (const f1 of FUGEN) {
        if (f1 && !q.startsWith(f1, i)) continue
        const rest = q.slice(i + f1.length)
        if (rest.length < 6) continue
        for (let j = 3; j <= rest.length - 3; j++) {
          const w2 = lemmaMap.get(rest.slice(0, j))
          if (!w2) continue
          for (const f2 of FUGEN) {
            if (f2 && !rest.startsWith(f2, j)) continue
            const w3 = lemmaMap.get(rest.slice(j + f2.length))
            if (!w3) continue
            const sc = partScore(w1) + partScore(w2) + partScore(w3)
            if (sc > bestScore) { bestScore = sc; best = [w1, w2, w3] }
          }
        }
      }
    }
  }
  return best
}

// ----- filters (level + word type) -----
const filters = { levels: new Set(), types: new Set() }
function filtersActive() { return filters.levels.size + filters.types.size > 0 }
function passesFilters(e, f = filters) {
  return (!f.levels.size || f.levels.has(e.word.cefr)) &&
         (!f.types.size  || f.types.has(e.group))
}

// Live count for the filter sheet: entries passing a filter set (the draft) plus the current search text
function countMatches(f) {
  const q = input.value.toLowerCase().trim(), fq = fold(q)
  return searchIndex.filter(e => passesFilters(e, f) && (!q || scoreEntry(e, q, fq) > 0)).length
}

// ----- ranking -----
function scoreEntry(e, q, f) {
  if (e.g === q || e.ag === q) return 110                                  // the headword itself (incl. "der Hund")
  if (e.aliases.includes(q)) return 100
  if (e.fg === f || (e.fag && e.fag === f) || e.fa.includes(f)) return 90  // exact, ignoring umlauts
  if (e.g.startsWith(q) || (e.ag && e.ag.startsWith(q))) return 80
  if (e.fg.startsWith(f) || (e.fag && e.fag.startsWith(f))) return 70
  if (e.fe.includes(f) || e.meanings.includes(q)) return 65                // exact English / Burmese meaning
  if (e.fa.some(x => x.startsWith(f))) return 60
  if (e.fe.some(x => x.startsWith(f)) || e.meanings.some(x => x.startsWith(q))) return 50
  if (e.fblob.includes(f)) return 20
  return 0
}

// Damerau–Levenshtein (insert / delete / replace / swap), for "did you mean"
function editDistance(a, b, max) {
  const la = a.length, lb = b.length
  if (Math.abs(la - lb) > max) return max + 1
  const d = []
  for (let i = 0; i <= la; i++) d[i] = [i]
  for (let j = 1; j <= lb; j++) d[0][j] = j
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1)
      d[i][j] = v
    }
  }
  return d[la][lb]
}
function fuzzyDist(e, f, max) {
  let best = max + 1
  for (const c of [e.fg, ...e.fa, ...e.fe]) {
    const d = editDistance(f, c, max)
    if (d < best) best = d
    if (best === 0) break
  }
  return best
}

// ----- results list -----
const PAGE_SIZE = 100
function buildRow(row) {
  const div = document.createElement("div")
  if (row.divider) { div.className = "result-divider"; div.textContent = row.divider; return div }
  const word = row.word
  const btn = document.createElement("button")
  btn.type = "button"
  btn.className = "result-item"
  const artClass = word.article ? `article-${word.article}` : ""
  btn.innerHTML = `
    <span class="result-head" lang="de">
      ${word.article ? `<span class="result-article ${artClass}">${word.article}</span> ` : ""}
      ${word.german}
      <small class="result-meta" lang="${window.wtLang()}">${word.cefr || ""}${word.type ? " · " + typeShort(word.type) : ""}</small>
    </span>
    ${row.hint ? `<span class="result-inflect" lang="de">${escHtml(row.hint)}</span>` : ""}
    <span class="result-meaning" lang="my">${word.meanings ? word.meanings[0] : ""}</span>
  `
  btn.addEventListener("click", (e) => { e.stopPropagation(); openDetail(word, row.hint || "") })
  return btn
}

function escHtml(t) {
  return String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))
}

// "Report a missing word" action, used by the empty state and under "Did you mean…"
function missingWordButton(q, big) {
  const b = document.createElement("button")
  b.type = "button"
  b.className = big ? "empty-action" : "missing-link"
  b.textContent = t("reportMissing")
  b.addEventListener("click", (e) => { e.stopPropagation(); openReport({ id: "missing", german: q }, { missing: true }) })
  return b
}

function renderEmpty(q) {
  results.innerHTML = ""
  const box = document.createElement("div")
  box.className = "empty-state"
  box.innerHTML = `
    <div class="empty-icon" aria-hidden="true">${icon("search", 34)}</div>
    <div class="empty-title">${escHtml(t("noResultsFor", { q }))}</div>
    <div class="empty-text">${t("noResultsText")}</div>`
  const actions = document.createElement("div")
  actions.className = "empty-actions"
  actions.appendChild(missingWordButton(q, true))
  if (filtersActive()) {
    const clr = document.createElement("button")
    clr.type = "button"; clr.className = "empty-secondary"; clr.textContent = t("clearFilters")
    clr.addEventListener("click", (e) => {
      e.stopPropagation(); filters.levels.clear(); filters.types.clear(); onFiltersChanged()
    })
    actions.appendChild(clr)
  }
  box.appendChild(actions)
  results.appendChild(box)
}

function buildCompoundCard(parts) {
  const card = document.createElement("div")
  card.className = "compound-card"
  const eq = parts.map(w => escHtml(w.german)).join('<span class="compound-plus">+</span>')
  card.innerHTML = `
    <div class="compound-head">${t("compoundHead")}</div>
    <div class="compound-eq" lang="de">${eq}</div>
    <div class="compound-parts"></div>
  `
  const list = card.querySelector(".compound-parts")
  parts.forEach(w => {
    const b = document.createElement("button")
    b.type = "button"
    b.className = "compound-part"
    const art = w.article ? `<span class="article-${escHtml(w.article)}">${escHtml(w.article)}</span> ` : ""
    b.innerHTML = `
      <span class="compound-part-main">
        <span class="compound-part-de" lang="de">${art}${escHtml(w.german)}</span>
        <span class="compound-part-mm" lang="my">${w.meanings ? escHtml(w.meanings[0]) : ""}</span>
      </span>
      ${icon("chevron-right", 16)}
    `
    b.addEventListener("click", (e) => { e.stopPropagation(); openDetail(w) })
    list.appendChild(b)
  })
  return card
}

function renderRows(strict, fuzzy, q, hints, compoundParts) {
  results.innerHTML = ""
  if (compoundParts && compoundParts.length) {
    results.appendChild(buildCompoundCard(compoundParts))
  }
  const rows = strict.map(word => ({ word, hint: hints && hints.get(word.id) || "" }))
  if (fuzzy.length) {
    rows.push({ divider: t("didYouMean") })
    fuzzy.forEach(word => rows.push({ word }))
  }
  renderRowsInto(results, rows)
  if (q && !strict.length && (fuzzy.length || (compoundParts && compoundParts.length))) {
    results.appendChild(missingWordButton(q, false))
  }
  staggerResults()
}

// 0.7.5: result rows fade and slide up in a short stagger (first 10 rows only, whole sequence ≤ ~200 ms).
// Only when a list appears (search opened, filters applied); while typing the rows just update, so typing never lags.
let staggerNext = false
function staggerResults() {
  if (!staggerNext) return
  staggerNext = false
  if (reduceMotion()) return
  const items = results.querySelectorAll(".result-item")
  const n = Math.min(items.length, 10)
  const step = n > 1 ? Math.min(12, 80 / (n - 1)) : 0
  for (let i = 0; i < n; i++) {
    items[i].style.setProperty("--d", Math.round(i * step) + "ms")
    items[i].classList.add("ri-in")
  }
}

// Rows in pages of PAGE_SIZE with a "Show more" button (search results, browse, recent, saved)
// "from": start in the middle of the list (A–Z jump); the words before it come with "Show earlier words"
function renderRowsInto(container, rows, from = 0) {
  let shown = from, first = from
  const more = document.createElement("button")
  more.className = "show-more-btn"
  if (first > 0) {
    const early = document.createElement("button")
    early.className = "show-more-btn show-earlier"
    early.textContent = t("showEarlier")
    early.addEventListener("click", (e) => {
      e.stopPropagation()
      const page = container.closest(".page"), before = page.scrollHeight, y = page.scrollTop, next = early.nextSibling
      const start = Math.max(0, first - PAGE_SIZE)
      rows.slice(start, first).forEach(r => container.insertBefore(buildRow(r), next))
      first = start
      if (!first) early.remove()
      page.scrollTop = y + page.scrollHeight - before        // the words on the screen stay where they are
    })
    container.appendChild(early)
  }
  function addChunk() {
    rows.slice(shown, shown + PAGE_SIZE).forEach(r => container.insertBefore(buildRow(r), more.parentNode ? more : null))
    shown = Math.min(rows.length, shown + PAGE_SIZE)
    if (shown < rows.length) { more.textContent = t("showMore", { n: num(rows.length - shown) }); container.appendChild(more) }
    else if (more.parentNode) more.remove()
  }
  more.addEventListener("click", (e) => { e.stopPropagation(); addChunk() })
  addChunk()
}

// ===== SEARCH =====
// Empty search: the last 8 words, then "All recent" as the last entry (0.10.0)
function renderSearchRecent() {
  const list = getHistory().map(h => byId.get(h.id)).filter(Boolean).slice(0, 8)
  results.innerHTML = '<div class="search-recent" id="search-recent"><div class="search-recent-title">' + icon("clock", 13) + '<span>' + t("recent") + '</span></div>' +
    (list.length ? '<div class="search-recent-list">' + list.map(chipHtml).join("") + '<button type="button" class="hf-chip recent-all" id="recent-all">' + t("allRecent") + icon("chevron-right", 14) + '</button></div>' : '<div class="search-recent-empty">' + t("lookedUpEmpty") + '</div>') + '</div>'
}
let searchTimer = null
function scheduleSearch() {
  clearTimeout(searchTimer)
  if (!input.value.trim()) { triggerSearch(); return }
  searchTimer = setTimeout(triggerSearch, 130)
}

function triggerSearch() {
  clearTimeout(searchTimer)
  const rawQ = input.value.trim()
  const q = rawQ.toLowerCase()
  const f = fold(q)
  let strict = [], fuzzy = [], compoundParts = null
  const hints = new Map()

  if (!q) {
    if (!filtersActive()) {
      renderSearchRecent()
      if (resultCount) resultCount.textContent = ""
      return
    }
    strict = searchIndex.filter(e => passesFilters(e))
      .sort((x, y) => x.fg.localeCompare(y.fg, "de")).map(e => e.word)
  } else {
    // Inflected-form lookup (e.g. Häuser → plural of das Haus, besser → comparative of gut, gegangen → past participle of gehen)
    const infMatches = inflectedMap.get(q) || inflectedFoldMap.get(f) || []
    const infExact = inflectedMap.has(q)
    const infIds = new Set()
    infMatches.forEach(m => {
      const entry = searchIndex.find(e => e.word.id === m.word.id)
      if (entry && !passesFilters(entry)) return
      infIds.add(m.word.id)
      hints.set(m.word.id, `${rawQ} → ${hintText(m.label)}`)
    })

    // 0.9.1: endings (guten → gut, Kindern → Kind) are always looked up, so a chance match inside another word
    // ("alten" in "halten") no longer hides the real one. If the query is itself a headword (0.9.2: der Junge / junge)
    // or a known form (die Alten), only adjectives are added.
    const declIds = new Set()
    const isLemma = lemmaMap.has(q)
    lookupDeclensionFallback(rawQ).forEach(m => {
      if (infIds.has(m.word.id) || m.word.german.toLowerCase() === q) return
      if ((isLemma || infIds.size) && m.word.type !== "adjective") return
      declIds.add(m.word.id)
      hints.set(m.word.id, `${rawQ} → ${hintText(m.label)}`)
    })

    const scored = []
    searchIndex.forEach(e => {
      if (!passesFilters(e)) return
      let s = scoreEntry(e, q, f)
      // 0.9.1: an inflected form ranks below the headword itself ("arbeiten" → arbeiten, then die Arbeit)
      // A form that only matches without its umlaut ("großen" ~ Größen) ranks below an exact ending match (groß).
      if (infIds.has(e.word.id)) s = Math.max(s, infExact ? 95 : 91)
      if (declIds.has(e.word.id)) s = Math.max(s, infExact ? 88 : 92)
      if (s > 0) scored.push({ e, s })
    })
    scored.sort((x, y) => y.s - x.s || x.e.fg.localeCompare(y.e.fg, "de"))
    strict = scored.map(x => x.e.word)

    // Compound word splitter when no exact/inflected/declension match exists
    if (!strict.length) {
      compoundParts = splitCompound(q)
    }

    // few hits → offer close spellings
    const max = f.length <= 3 ? 0 : f.length <= 7 ? 1 : 2
    if (strict.length < 3 && max > 0 && /^[\x00-\u024f]+$/.test(f)) {
      const have = new Set(strict.map(w => w.id))
      const fz = []
      searchIndex.forEach(e => {
        if (have.has(e.word.id) || !passesFilters(e)) return
        const d = fuzzyDist(e, f, max)
        if (d <= max) fz.push({ e, d })
      })
      fz.sort((x, y) => x.d - y.d || x.e.fg.localeCompare(y.e.fg, "de"))
      fuzzy = fz.slice(0, 10).map(x => x.e.word)
    }
  }

  if (resultCount) {
    const n = strict.length
    let txt = n === 0 ? t(compoundParts ? "compoundWord" : fuzzy.length ? "noExact" : "noResults")
            : !q ? wordsLabel(n)
            : n === 1 ? t("resultOne") : t("resultMany", { n: num(n) })
    resultCount.textContent = txt
  }
  staggerNext = !results.querySelector(".result-item")
  if (q && !strict.length && !fuzzy.length && !compoundParts) renderEmpty(rawQ)
  else renderRows(strict, fuzzy, rawQ, hints, compoundParts)
}

input.addEventListener("input", () => {
  closeFilterSheet()
  clearBtn.classList.toggle("visible", input.value.trim().length > 0)
  updateSearchMode()
  scheduleSearch()
})
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") triggerSearch()
})

// ===== 0.8.0: ä ö ü ß QUICK-KEY STRIP =====
const umlautStrip = document.getElementById("umlaut-strip")
if (umlautStrip) {
  umlautStrip.addEventListener("mousedown", (e) => {
    if (e.target.closest(".umlaut-key")) e.preventDefault()
  })
  umlautStrip.addEventListener("click", (e) => {
    const key = e.target.closest(".umlaut-key")
    if (!key) return
    const ch = key.dataset.char || ""
    const start = input.selectionStart != null ? input.selectionStart : input.value.length
    const end   = input.selectionEnd != null ? input.selectionEnd : input.value.length
    input.value = input.value.slice(0, start) + ch + input.value.slice(end)
    const pos = start + ch.length
    input.focus({ preventScroll: true })
    try { input.setSelectionRange(pos, pos) } catch (err) {}
    closeFilterSheet()
    clearBtn.classList.toggle("visible", input.value.trim().length > 0)
    updateSearchMode()
    triggerSearch()
  })
}

// ===== FILTER UI =====
// The picker is a bottom sheet (#filter-sheet); the chips under the search bar show what is active.
const filterToggle = document.getElementById("filter-toggle")
const filterSheet  = document.getElementById("filter-sheet")
const filterCard   = document.getElementById("filter-sheet-card")
const filterApply  = document.getElementById("filter-apply")
const filterLevels = document.getElementById("filter-levels")
const filterTypes  = document.getElementById("filter-types")
const filterBadge  = document.getElementById("filter-badge")
const filterClear  = document.getElementById("filter-clear")
const activeFilters = document.getElementById("active-filters")
const filterClose  = document.getElementById("filter-close")

// The sheet edits a DRAFT copy. "filters" (applied) only changes when the sheet's button is pressed;
// close ✕, backdrop, swipe down, Escape and typing all discard the draft.
const draft = { levels: new Set(), types: new Set() }

function buildFilterChips() {
  if (!filterLevels || !filterTypes) return
  const lc = {}, tc = {}
  searchIndex.forEach(e => { lc[e.word.cefr] = (lc[e.word.cefr] || 0) + 1; tc[e.group] = (tc[e.group] || 0) + 1 })
  const chip = (kind, val, label) =>
    `<button type="button" class="filter-chip" data-kind="${kind}" data-val="${val}">${label}</button>`
  filterLevels.innerHTML = LEVELS.filter(l => lc[l]).map(l => chip("level", l, l)).join("")
  filterTypes.innerHTML  = TYPE_GROUPS.filter(g => tc[g]).map(g => chip("type", g, typeLabel(g))).join("")
  updateSheetUI()
}

// Applied state: badge, button colour, chips under the search bar
function updateFilterUI() {
  const n = filters.levels.size + filters.types.size
  if (filterBadge) { filterBadge.textContent = n; filterBadge.hidden = n === 0 }
  if (filterToggle) filterToggle.classList.toggle("has-filters", n > 0)
  renderActiveFilters()
}

// Draft state: chip highlights, Clear, and the live "Show N results" label
function updateSheetUI() {
  const n = draft.levels.size + draft.types.size
  if (filterClear) filterClear.hidden = n === 0
  filterSheet.querySelectorAll(".filter-chip").forEach(c => {
    const set = c.dataset.kind === "level" ? draft.levels : draft.types
    c.classList.toggle("active", set.has(c.dataset.val))
  })
  const count = countMatches(draft)
  const fmt = num(count)
  filterApply.textContent = n === 0 && !input.value.trim() ? t("showAllWords", { n: fmt })
    : count === 1 ? t("showOneResult") : t("showResults", { n: fmt })
}

// Chips under the search bar, e.g. "B1 ✕" / "Verb ✕" — shown only while filters are active
function renderActiveFilters() {
  if (!activeFilters) return
  activeFilters.innerHTML =
    LEVELS.filter(l => filters.levels.has(l)).map(l => activeChip("level", l, l)).join("") +
    TYPE_GROUPS.filter(g => filters.types.has(g)).map(g => activeChip("type", g, typeLabel(g))).join("") +
    (filters.levels.size + filters.types.size >= 2
      ? `<button type="button" class="active-chip clear-all-chip" data-kind="all" aria-label="${t("clearAllAria")}">${t("clearAll")}</button>` : "")
}
function activeChip(kind, val, label) {
  return `<button type="button" class="active-chip" data-kind="${kind}" data-val="${val}" aria-label="${t("removeFilter", { x: label })}">${label}${icon("x", 13)}</button>`
}

// 0.9.7: an open sheet (Settings, Filters, Report) has its own history entry, so the phone's Back closes the sheet
// instead of leaving the page. Closing it with ✕ or a tap outside removes that entry again.
let sheetEntry = false, ignorePop = 0
function sheetOpened() {
  if (sheetEntry) return
  sheetEntry = true
  history.pushState(Object.assign({}, history.state, { sheet: true }), "", location.href)
}
function sheetClosed() {
  if (!sheetEntry) return
  sheetEntry = false
  ignorePop++
  history.back()
}

// ----- sheet open / close -----
function filterSheetOpen() { return !!filterSheet && filterSheet.classList.contains("open") }
function openFilterSheet() {
  if (!filterSheet) return
  closeSettings()                                   // only one panel open at a time
  draft.levels = new Set(filters.levels)            // always start from what is applied (never a stale draft)
  draft.types  = new Set(filters.types)
  updateSheetUI()
  filterSheet.querySelector(".sheet-body").scrollTop = 0
  filterSheet.classList.add("open")
  sheetOpened()
  filterSheet.setAttribute("aria-hidden", "false")
  filterToggle.setAttribute("aria-expanded", "true")
  input.blur()                                      // closes the iOS keyboard so it can't cover the button
}
// Closing = discarding the draft. The apply button calls applyDraft() instead.
function closeFilterSheet() {
  if (!filterSheetOpen()) return
  filterSheet.classList.remove("open")
  sheetClosed()
  filterSheet.setAttribute("aria-hidden", "true")
  filterToggle.setAttribute("aria-expanded", "false")
  filterCard.style.transform = ""
  updateSearchMode()                                // the blur handler skipped this while the sheet was open
}
function applyDraft() {
  filters.levels = new Set(draft.levels)
  filters.types  = new Set(draft.types)
  closeFilterSheet()
  onFiltersChanged()
}
function closeSettings() {
  if (!panel.classList.contains("open")) return
  if (peekTimer) endPeek(true)
  panel.classList.remove("open"); overlay.classList.remove("show")
  sheetClosed()
  panel.setAttribute("aria-hidden", "true")
  if (document.activeElement && panel.contains(document.activeElement) && settingsOpener && settingsOpener.offsetParent) settingsOpener.focus({ preventScroll: true })
}

function onFiltersChanged() {
  updateFilterUI()
  updateSearchMode()
  triggerSearch()
}

if (filterToggle && filterSheet) {
  buildFilterChips()
  updateFilterUI()
  filterToggle.addEventListener("click", openFilterSheet)
  filterApply.addEventListener("click", applyDraft)
  filterClose.addEventListener("click", closeFilterSheet)
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return
    if (reportSheet && reportSheet.classList.contains("open")) return closeReport()
    if (panel.classList.contains("open")) return closeSettings()
    if (filterSheetOpen()) return closeFilterSheet()
    if (document.body.classList.contains("subpage-active")) goBack()
  })
  filterSheet.addEventListener("click", (e) => {
    if (e.target === filterSheet) return closeFilterSheet()   // tap on the dim backdrop
    const c = e.target.closest(".filter-chip")
    if (!c) return
    const set = c.dataset.kind === "level" ? draft.levels : draft.types
    if (set.has(c.dataset.val)) set.delete(c.dataset.val); else set.add(c.dataset.val)
    updateSheetUI()
  })
  filterClear.addEventListener("click", () => {
    draft.levels.clear(); draft.types.clear()
    updateSheetUI()
  })
  // Active chips: tap to remove that one filter
  activeFilters.addEventListener("click", (e) => {
    const c = e.target.closest(".active-chip")
    if (!c) return
    if (c.dataset.kind === "all") { filters.levels.clear(); filters.types.clear() }
    else (c.dataset.kind === "level" ? filters.levels : filters.types).delete(c.dataset.val)
    onFiltersChanged()
  })

  // Drag the sheet down to close it (touch). Only starts when the chip area is scrolled to the top.
  let dragY0 = null, dragDy = 0
  filterCard.addEventListener("touchstart", (e) => {
    const body = filterCard.querySelector(".sheet-body")
    dragY0 = body.scrollTop <= 0 || !body.contains(e.target) ? e.touches[0].clientY : null
    dragDy = 0
  }, { passive: true })
  filterCard.addEventListener("touchmove", (e) => {
    if (dragY0 === null) return
    dragDy = e.touches[0].clientY - dragY0
    if (dragDy <= 0) { filterCard.style.transform = ""; return }
    filterCard.classList.add("dragging")
    filterCard.style.transform = `translateY(${dragDy}px)`
  }, { passive: true })
  filterCard.addEventListener("touchend", () => {
    filterCard.classList.remove("dragging")
    if (dragY0 !== null && dragDy > 80) closeFilterSheet()
    else filterCard.style.transform = ""
    dragY0 = null
  }, { passive: true })
}

// ===== PRONUNCIATION (TTS) =====
// Uses a German voice when the device has one; otherwise says so instead of staying silent.
function findGermanVoice() {
  const voices = window.speechSynthesis.getVoices() || []
  return voices.find(v => v.lang === "de-DE") || voices.find(v => /^de([-_]|$)/i.test(v.lang)) || null
}
function speakWord(text) {
  const ss = window.speechSynthesis
  if (!ss || typeof window.SpeechSynthesisUtterance === "undefined") { showToast(t("noVoice")); return }
  const go = () => {
    const voice = findGermanVoice()
    if (!voice) { showToast(t("noVoice")); return }
    ss.cancel()
    const utt = new SpeechSynthesisUtterance(text)
    utt.voice = voice
    utt.lang = voice.lang
    utt.rate = getSpeechRate()
    ss.speak(utt)
  }
  if (ss.getVoices().length) go()
  else {   // some browsers fill the voice list late
    let done = false
    const once = () => { if (done) return; done = true; go() }
    ss.addEventListener("voiceschanged", once, { once: true })
    setTimeout(once, 900)
  }
}

// 0.10.0: the natural voice (voice.js); if there is no sound for this word right now, the phone's own voice speaks
let phoneVoiceReady = false, sayStamp = 0
function sayWord(word, btn, wait = 0) {               // wait: a tone is playing, the voice starts after it
  const my = ++sayStamp, from = Date.now() + wait
  if (btn) { btn.classList.add("speaking"); setTimeout(() => btn.classList.remove("speaking"), 1200) }
  const text = (word.article ? word.article + " " : "") + word.german
  const said = window.wtVoice.speak(word, getSpeechRate() / 0.9, 0, wait)
  // iPhones let the phone's voice speak later only if a tap has started it once: start it silently here
  if (!phoneVoiceReady && /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) && window.speechSynthesis && window.SpeechSynthesisUtterance) {
    phoneVoiceReady = true
    try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u) } catch (e) {}
  }
  return said.then(ok => { if (!ok) setTimeout(() => { if (my === sayStamp) speakWord(text) }, Math.max(0, from - Date.now())) })
}

// ===== SHARE =====
function wordUrl(word) {
  return location.origin + location.pathname + location.search + wordHash(word)
}
function shareWord(word, btn) {
  const text = `${word.article ? word.article + " " : ""}${word.german} — ${word.meanings ? word.meanings[0] : ""}`
  const url = wordUrl(word)
  if (navigator.share) {
    navigator.share({ title: "WortTrek", text, url }).catch(() => {})
  } else {
    navigator.clipboard.writeText(text + "\n" + url).then(() => {
      showToast(t("linkCopied"))
      const lbl = btn && btn.querySelector(".share-label")
      if (lbl) { lbl.innerHTML = icon("check", 16) + t("copied"); setTimeout(() => { lbl.textContent = t("share") }, 1500) }
    }).catch(() => {})
  }
}

// ===== SWIPE BACK =====
let swipeStartX = 0
let swipeStartY = 0

document.querySelectorAll("#page-detail, .subpage").forEach(pg => {
  pg.addEventListener("touchstart", (e) => {
    swipeStartX = e.touches[0].clientX
    swipeStartY = e.touches[0].clientY
  }, { passive: true })
  pg.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - swipeStartX
    const dy = Math.abs(e.changedTouches[0].clientY - swipeStartY)
    if (swipeStartX < 60 && dx > 60 && dy < 80) goBack()
  }, { passive: true })
})

// ===== DETAIL PAGE =====
let currentWord = null

// ===== WORD FORMS =====
// zu-infinitive: separable verbs put "zu" between prefix and stem (aufräumen → aufzuräumen).
// The prefix is read from the stored ich-form ("räume auf" → "auf"), so no data change is needed.
function separablePrefix(word) {
  const inf = word.german.replace(/^sich\s+/i, "").trim()
  const ich = (word.forms && word.forms.präsens && word.forms.präsens.ich) || ""
  const parts = ich.trim().split(/\s+/)
  if (parts.length < 2 || inf.includes(" ")) return ""
  // 0.9.1: the prefix can be written as several words: "stelle wieder her" → "wiederher"
  for (let i = 1; i < parts.length; i++) {
    const p = parts.slice(i).join("").toLowerCase()
    if (/^[a-zäöüß]+$/.test(p) && inf.toLowerCase().startsWith(p) && inf.length > p.length + 2) return p
  }
  return ""
}
function zuInfinitive(word) {
  let inf = word.german.trim(), refl = ""
  if (/^sich\s/i.test(inf)) { refl = "sich "; inf = inf.replace(/^sich\s+/i, "") }
  if (inf.includes(" ")) {                          // "Rad fahren" → "Rad zu fahren"
    const i = inf.lastIndexOf(" ")
    return refl + inf.slice(0, i) + " zu " + inf.slice(i + 1)
  }
  const p = separablePrefix(word)
  if (p) return refl + inf.slice(0, p.length) + "zu" + inf.slice(p.length)
  return refl + "zu " + inf
}

// Every written form of a word that may appear in an example (for highlighting)
const formCache = new Map()
function wordForms(word) {
  if (formCache.has(word.id)) return formCache.get(word.id)
  const set = new Set()
  const add = v => { if (typeof v === "string") { v = v.replace(/[!?.]/g, "").replace(/^am\s+/, "").trim(); if (v && v !== "—") set.add(v) } }
  add(word.german); (word.aliases || []).forEach(add); add(word.plural); add(word.komparativ); add(word.superlativ)
  const f = word.forms
  if (f) {
    Object.values(f.präsens || {}).forEach(add)
    add(f.preterite); add(f.konjunktiv1)
    if (f.perfect) add(f.perfect.split(/\s+/).pop())                  // participle
    Object.values(f.imperative || {}).forEach(v => add(String(v).replace(/\s+Sie$/, "")))
  }
  // multi-word forms ("sieht aus", "sich scheiden lassen"): also their longer single words
  for (const v of [...set]) if (v.includes(" ")) v.split(/\s+/).forEach(p => { if (p.length > 3 && p.toLowerCase() !== "sich") set.add(p) })
  // 0.9.1: forms that are not stored but follow from the stored ones
  const sep = separablePrefix(word)
  if (word.type === "adjective") {
    const stems = [word.german, word.german.replace(/e$/, ""), contractedStem(word.german), word.komparativ,
      (word.superlativ || "").replace(/^am\s+/, "").replace(/en$/, "")]
    stems.forEach(s => { if (s && !s.includes(" ")) ["e", "en", "er", "es", "em"].forEach(x => add(s + x)) })
  } else if (word.type === "noun") {
    const g = word.german
    if (/e$/.test(g)) add(g + "n")                                  // im Freien
    ;(/(?:s|ß|x|z)$/.test(g) ? ["es", "ses"] : ["s", "es"]).forEach(x => add(g + x))
    if (word.plural && /(?:e|er|el|ern)$/.test(word.plural)) add(word.plural + "n")
  } else if (f) {
    const main = v => String(v || "").replace(/^sich\s+/i, "").trim().split(/[\s!]+/)[0]
    String(f.preterite || "").split("/").forEach(v => {          // raubte → raubten, barg → bargen
      const t = main(v)
      if (t) ["", "st", /e$/.test(t) ? "n" : "en", "t"].forEach(x => add(t + x))
    })
    if (sep) {
      Object.values(f.präsens || {}).concat(Object.values(f.imperative || {})).forEach(v => { const t = main(v); if (t.length > 2) add(t) })
      add(zuInfinitive(word))                                    // zuzuhören, einzudämmen
      // 0.9.4: joined again in a subordinate clause (wenn man hinsieht), and the short imperative (Schließ auf!)
      const imp = main((f.imperative || {}).du)
      if (/[^aeiou]e$/.test(imp)) add(imp.slice(0, -1))
      const pre = String(f.preterite || "").split("/").map(main).filter(Boolean)
      Object.values(f.präsens || {}).map(main).concat(pre, pre.map(t => t + (/e$/.test(t) ? "n" : "en"))).forEach(t => { if (t.length > 1) add(sep + t) })
    }
    const ich = main(f.präsens && f.präsens.ich)                 // bedauere / bedaure
    if (/ere$/.test(ich)) add(ich.replace(/ere$/, "re"))
  }
  // 0.9.4: inflected headwords (nächster → nächste, derselbe → derselben, zehnte → zehnten) and "um … zu"
  if (/^(adjective|pronoun|number)$/.test(word.type) && !word.german.includes(" ")) {
    const g = word.german
    if (/[^e]er$/.test(g) && !word.komparativ && g.length > 5) ["e", "en", "es", "em"].forEach(x => add(g.slice(0, -2) + x))
    if (/^d(?:er|ie|as)(?:selbe|jenige)$/.test(g)) ["der", "die", "das", "den", "dem", "des"].forEach(d => { add(d + g.slice(3)); add(d + g.slice(3) + "n") })
    if (word.type === "number" && /te$/.test(g)) ["n", "r", "s"].forEach(x => add(g + x))
  }
  if (word.german.includes("…")) word.german.split("…").forEach(add)
  const list = [...set].sort((a, b) => b.length - a.length)
  formCache.set(word.id, list)
  return list
}
const LOOKBEHIND = (() => { try { new RegExp("(?<!a)b"); return true } catch (e) { return false } })()
const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
// Unicode-aware word boundaries: \b fails next to ä/ö/ü/ß, lookarounds on \p{L} do not
function highlightForms(text, word) {
  const forms = wordForms(word)
  let html = escHtml(text)
  if (!forms.length) return html
  // Whole-word match. Lookbehind needs iOS 16.4+, so older Safari gets an equivalent without it.
  const alt = forms.map(f => reEsc(escHtml(f))).join("|")
  const apo = "(?:(?:&#39;|’)\\p{L}+)?"      // 0.9.2: geht's, mach's are one word
  let hit = false
  if (LOOKBEHIND) {
    const re = new RegExp(`(?<![\\p{L}\\p{M}])(${alt})${apo}(?![\\p{L}\\p{M}])`, "giu")
    html = html.replace(re, m => { hit = true; return `<mark class="example-highlight">${m}</mark>` })
  } else {
    const re = new RegExp(`(^|[^\\p{L}\\p{M}])((?:${alt})${apo})(?![\\p{L}\\p{M}])`, "giu")
    html = html.replace(re, (m, pre, w) => { hit = true; return `${pre}<mark class="example-highlight">${w}</mark>` })
  }
  // 0.9.4: the noun is only there as the last part of a compound: mark that part (Tennis[turnier])
  if (!hit && word.type === "noun") {
    const re = new RegExp(`(\\p{L}{3,}-?)(${alt})(?![\\p{L}\\p{M}])`, "giu")
    html = html.replace(re, (m, pre, w) => { hit = true; return `${pre}<mark class="example-highlight">${w}</mark>` })
  }
  // separable verbs: also mark the detached prefix at the end of the clause ("Du siehst gut aus.")
  const p = separablePrefix(word)
  if (hit && p) {
    html = LOOKBEHIND
      ? html.replace(new RegExp(`(?<![\\p{L}>])(${reEsc(p)})(?=\\s*[.,!?;:]|$)`, "iu"), '<mark class="example-highlight">$1</mark>')
      : html.replace(new RegExp(`(^|[^\\p{L}>])(${reEsc(p)})(?=\\s*[.,!?;:]|$)`, "iu"), '$1<mark class="example-highlight">$2</mark>')
  }
  return html
}
function hasHighlight(word) {    // used by the test harness
  return (word.examples || []).some(e => highlightForms(e.de, word).includes("<mark"))
}
window.wtDebug = { zuInfinitive, hasHighlight, separablePrefix }


const GENDER = { der: "masculine", die: "feminine", das: "neuter" }      // keys in i18n.js
function nounLine(word) {
  if (word.type !== "noun") return ""
  if (word.pluralOnly) return `<div class="noun-line"><span class="art-pill article-die">${t("plural")}</span></div>`   // die Eltern
  const g = word.article || word.gender
  const art = g ? `<span class="art-pill article-${g}">${GENDER[g] ? t(GENDER[g]) : g}</span>` : ""
  const pl = word.plural && word.plural !== "—"
    ? `<span class="plural-pill"><span class="pl-label">${t("plural")}</span> <span lang="de"><span class="article-die">die</span> ${word.plural}</span></span>`
    : `<span class="plural-pill none">${t("noPlural")}</span>`
  return `<div class="noun-line">${art}${pl}</div>`
}

// ===== ROUTING (#/w/<id>, #/recent, #/saved, #/browse) =====
// Opening a word or a list page pushes a history entry, so the phone / browser Back button, the ← buttons
// and swipe-back all go through history.back(). Deep links work on a cold start.
const ROUTE_PREFIX = "#/w/"
const BROWSE_PICK = "#/browse/filter"      // the filter page of the word list
const PAGE_ROUTES = { "#/recent": "recent", "#/saved": "saved", "#/browse": "browse", [BROWSE_PICK]: "browse", "#/categories": "categories", "#/practice": "practice", "#/practice/round": "play" }
const CAT_PREFIX = "#/c/"      // #/c/<collection id>
const pageEls = {
  home, detail,
  recent: document.getElementById("page-recent"),
  saved:  document.getElementById("page-saved"),
  browse: document.getElementById("page-browse"),
  categories: document.getElementById("page-categories"),
  category: document.getElementById("page-category"),
  practice: document.getElementById("page-practice"),
  play: document.getElementById("page-play")
}
let currentPage = "home"
// 0.7.5: which page lies under the word page (home, or Recent / Saved / Browse), kept visible while the word page
// slides in and out so the slide never reveals the wrong screen.
let detailUnder = "home"
function wordHash(word) { return ROUTE_PREFIX + encodeURIComponent(word.id) }
function routeWordId() {
  if (!location.hash.startsWith(ROUTE_PREFIX)) return null
  const raw = location.hash.slice(ROUTE_PREFIX.length)
  try { return decodeURIComponent(raw) } catch (e) { return raw }   // damaged link → "Word not found"
}
function routePage() { return PAGE_ROUTES[location.hash] || (location.hash.startsWith(CAT_PREFIX) ? "category" : null) }

function showPage(name) {
  const prev = currentPage
  if (name === "detail" && prev !== "detail") detailUnder = prev
  Object.entries(pageEls).forEach(([k, el]) => {
    const under = name === "detail" && k === detailUnder && k !== "home"
    el.classList.toggle("active", k === name || under)
    el.classList.toggle("under-detail", under)
  })
  animatePages(prev, name)
  currentPage = name
  document.body.classList.toggle("detail-active", name === "detail")
  document.body.classList.toggle("subpage-active", name !== "home")
  if (name !== "home") { isScrollingResults = false; pageHome.classList.remove("search-focused"); input.blur() }
  if (name !== "detail") currentWord = null
}
function openDetail(word, inflectHint = "") {
  if (currentPage !== "play" && currentPage !== "practice") countLookup(word)
  if (location.hash !== wordHash(word)) history.pushState({ wt: "detail", hint: inflectHint }, "", wordHash(word))
  showDetail(word, inflectHint)
}
function openPage(name) {
  const hash = name === "play" ? "#/practice/round" : "#/" + name
  if (location.hash !== hash) history.pushState({ wt: name }, "", hash)
  showSubpage(name)
  pageEls[name].scrollTop = 0
}
function showSubpage(name) {
  if (name === "play" && !(practice && practice.play())) {      // a round cannot be opened from a link
    history.replaceState({ wt: "practice" }, "", "#/practice")
    name = "practice"
  }
  showPage(name)
  if (name === "practice") openPractice()
  if (name === "recent" || name === "saved") renderListPage(name)
  if (name === "browse") syncBrowse()
  if (name === "categories") renderCategories()
  if (name === "category") renderCategory()
}
function showHome() {
  showPage("home")
  updateSearchMode()   // back to the results (or home) exactly as it was
}
function goBack() {
  if (routeWordId() !== null || routePage()) history.back()   // popstate → route()
  else showHome()
}
function route() {
  closeFilterSheet(); closeReport(); closeSettings()
  const id = routeWordId()
  if (id !== null) {
    const word = byId.get(id)
    if (word) { showDetail(word); return }
    history.replaceState(null, "", location.pathname + location.search)
    showToast(t("wordNotFound"))
  }
  const p = routePage()
  if (p) { showSubpage(p); return }
  if (currentPage !== "home") showHome()
}
window.addEventListener("popstate", e => {
  if (ignorePop > 0) { ignorePop--; return }
  if (sheetEntry) { sheetEntry = false; closeFilterSheet(); closeReport(); closeSettings(); return }
  if (e.state && typeof e.state.q === "string" && e.state.q !== input.value) setSearchText(e.state.q)
  skipSlide = !!e.hasUAVisualTransition
  try { route() } finally { skipSlide = false }
})

// ===== 0.9.5: PAGE SLIDES =====
// Every page slides in from the right and back out to the right, while the page underneath moves a little and dims.
// Transform and opacity only. A Back during the slide starts from where the page is at that moment.
const SLIDE_MS = 420
const SLIDE_EASE = "cubic-bezier(0.32, 0.72, 0, 1)"
const PAGE_DEPTH = { home: 0, recent: 1, saved: 1, browse: 1, categories: 1, practice: 1, category: 2, play: 2, detail: 3 }
let slide = null          // { top, under, anims } while two pages are moving
let skipSlide = false     // the browser already animated its own swipe-back
function stopSlide() {
  if (!slide) return
  const s = slide
  slide = null
  s.anims.forEach(a => { a.onfinish = null; try { a.cancel() } catch (e) {} })
  s.top.classList.remove("slide-top", "leaving")
  s.under.classList.remove("slide-under")
}
function animatePages(prev, name) {
  if (prev === name) return                  // word → another word: no slide
  const forward = (PAGE_DEPTH[name] || 0) > (PAGE_DEPTH[prev] || 0)
  const top = pageEls[forward ? name : prev], under = pageEls[forward ? prev : name]
  let from = forward ? 100 : 0
  if (slide && slide.top === top) {
    const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(top).transform)
    if (m) from = Math.max(0, Math.min(100, parseFloat(m[1].split(",")[4]) / (top.offsetWidth || 1) * 100))
  }
  stopSlide()
  if (skipSlide || reduceMotion() || !top.animate) return
  const to = forward ? 0 : 100
  const lower = x => ({ transform: `translateX(${(x - 100) * 0.25}%)`, opacity: 0.55 + x * 0.0045 })
  const opts = { duration: SLIDE_MS, easing: SLIDE_EASE, fill: "both" }
  top.classList.add("slide-top")
  top.classList.toggle("leaving", !forward)
  under.classList.add("slide-under")
  const a = top.animate([{ transform: `translateX(${from}%)` }, { transform: `translateX(${to}%)` }], opts)
  const b = under.animate([lower(from), lower(to)], opts)
  slide = { top, under, anims: [a, b] }
  a.onfinish = stopSlide
}

// 0.8.0: accurate German verb regular/irregular classification
const IRREGULAR_PRET_TOKENS = new Set([
  "wusste", "wußte", "kannte", "brachte", "dachte", "hatte", "mochte",
  "rannte", "brannte", "sandte", "konnte", "musste", "mußte", "durfte",
  "sollte", "wollte", "nannte", "wandte", "deuchte"
])
const INSEP_PREFIXES = ["be", "emp", "ent", "er", "ge", "hinter", "miss", "über", "um", "unter", "ver", "voll", "wider", "zer"]
function isRegularVerb(word) {
  if (!word || word.type === "modal_verb" || !word.forms || !word.forms.preterite) return false
  const tok = String(word.forms.preterite).trim().split(/[\s/,]+/)[0].toLowerCase()
  if (!tok.endsWith("te")) return false
  if (IRREGULAR_PRET_TOKENS.has(tok)) return false
  for (const pre of INSEP_PREFIXES) {
    if (tok.startsWith(pre) && IRREGULAR_PRET_TOKENS.has(tok.slice(pre.length))) return false
  }
  return true
}

// 0.8.0: tokenize German example sentences into tappable words (preserving <mark> highlights & punctuation)
function tokenizeExample(deText, word) {
  const highlighted = highlightForms(deText, word)
  // Split into HTML tags vs plain text segments so we never break <mark> tags
  return highlighted.split(/(<[^>]+>)/g).map(seg => {
    if (seg.startsWith("<")) return seg
    // 0.9.1: HTML entities (&quot;) stay untouched; accented letters (Café) belong to the word
    return seg.replace(/[\p{L}\p{M}]+(?:(?:&#39;|’)[\p{L}\p{M}]+)*|&(?:[a-z]+|#\d+);/gu, tok =>
      tok[0] === "&" ? tok : `<span class="ex-tok" role="button" tabindex="0" data-tok="${tok}">${tok}</span>`
    )
  }).join("")
}

// 0.8.0: lookup a tapped German word from an example sentence
function lookupExampleToken(rawTok) {
  // 0.9.2: "geht's" → look up "geht" (unless the whole form is an entry)
  const cut = String(rawTok || "").search(/['’]/)
  if (cut > 0 && !lemmaMap.has(rawTok.toLowerCase())) rawTok = rawTok.slice(0, cut)
  const low = (rawTok || "").trim().toLowerCase()
  if (!low) return null
  if (lemmaMap.has(low)) return { word: lemmaMap.get(low), hint: "" }
  const inf = inflectedMap.get(low)
  if (inf && inf.length) return { word: inf[0].word, hint: `${rawTok} → ${hintText(inf[0].label)}` }
  // 0.9.0: German declension suffix-stripping fallback (plurals, comparatives, superlatives, declined lemmas)
  const decl = lookupDeclensionFallback(rawTok)
  if (decl.length) return { word: decl[0].word, hint: rawTok + " → " + hintText(decl[0].label) }
  const parts = splitCompound(low)
  if (parts && parts.length) return { word: parts[0], hint: `${rawTok} → ${parts.map(p => p.german).join(" + ")}` }
  return null
}

// 0.8.0: expandable full verb conjugation table HTML
function buildAllFormsHtml(word) {
  const f = word.forms
  if (!f) return ""
  const blocks = []
  if (f.präsens && typeof f.präsens === "object") {
    const p = f.präsens
    const cells = [
      ["ich", p.ich], ["du", p.du], ["er/sie/es", p.er],
      ["wir", p.wir], ["ihr", p.ihr], ["sie/Sie", p.sie]
    ].filter(([, v]) => v && v !== "—")
    if (cells.length) {
      blocks.push(`<div class="conj-group"><div class="conj-title">Präsens</div><div class="conj-grid">${
        cells.map(([pr, val]) => `<div class="conj-cell"><span class="conj-pron">${pr}</span><span class="conj-val" lang="de">${escHtml(val)}</span></div>`).join("")
      }</div></div>`)
    }
  }
  const tenseRows = [
    ["Präteritum", f.preterite],
    ["Perfekt", f.perfect],
    ["Konjunktiv I", f.konjunktiv1],
    ["Konjunktiv II", f.konjunktiv2]
  ].filter(([, v]) => v && v !== "—")
  if (tenseRows.length) {
    blocks.push(`<div class="conj-group"><div class="conj-title">${t("tenses")}</div>${
      tenseRows.map(([lbl, val]) => `<div class="form-row"><span class="form-label">${lbl}</span><span class="form-value" lang="de">${escHtml(val)}</span></div>`).join("")
    }</div>`)
  }
  if (f.imperative && typeof f.imperative === "object") {
    const imp = [["du", f.imperative.du], ["ihr", f.imperative.ihr], ["Sie", f.imperative.sie]].filter(([, v]) => v && v !== "—")
    if (imp.length) {
      blocks.push(`<div class="conj-group"><div class="conj-title">Imperativ</div><div class="conj-grid">${
        imp.map(([pr, val]) => `<div class="conj-cell"><span class="conj-pron">${pr}</span><span class="conj-val" lang="de">${escHtml(val)}</span></div>`).join("")
      }</div></div>`)
    }
  }
  if (!blocks.length) return ""
  return `
    <button type="button" class="all-forms-toggle" id="all-forms-toggle" aria-expanded="false" aria-controls="all-forms-panel">
      <span>${t("allForms")}</span>${icon("chevron-down", 16, "af-chev")}
    </button>
    <div class="all-forms-panel" id="all-forms-panel" hidden>${blocks.join("")}</div>
  `
}

function showDetail(word, inflectHint = "") {
  showPage("detail")
  detail.scrollTop = 0
  currentWord = word

  addToHistory(word)
  renderHomeBoxes()

  topbarTitle.textContent = (word.article ? word.article + " " : "") + word.german
  const fav = isFavourite(word.id)

  const cefrBadge = word.cefr ? `<span class="cefr-badge cefr-${word.cefr}">${word.cefr}</span>` : ""

  let tags = ""
  if (word.type === "verb" && word.forms?.preterite) {
    tags += isRegularVerb(word) ? `<span class="verb-tag regular">${t("regular")}</span>` : `<span class="verb-tag irregular">${t("irregular")}</span>`
  }
  if (word.separable) tags += `<span class="verb-tag separable">${t("separable")}</span>`
  if (word.type && word.type !== "verb" && word.type !== "noun") tags += `<span class="verb-tag pos">${escHtml(typeLabel(word.type))}</span>`
  // 0.9.0 (2.9): Optional prepositions & register pills (hide gracefully when absent)
  const preps = (Array.isArray(word.prepositions) ? word.prepositions : typeof word.prepositions === "string" ? [word.prepositions] : [])
    .map(p => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean)
  preps.forEach(p => { tags += `<span class="verb-tag prep-tag" lang="de">${escHtml(p)}</span>` })
  if (typeof word.register === "string" && word.register.trim()) {
    tags += `<span class="verb-tag reg-tag" lang="de">${escHtml(word.register.trim())}</span>`
  }

  // 0.9.0 (2.8): Optional pronunciation row near headword / TTS
  let pronRow = ""
  if (word.pronunciation && typeof word.pronunciation === "object") {
    const pStress = typeof word.pronunciation.stress === "string" ? word.pronunciation.stress.trim() : ""
    const pIpa    = typeof word.pronunciation.ipa === "string" ? word.pronunciation.ipa.trim() : ""
    const pMm     = typeof word.pronunciation.mm === "string" ? word.pronunciation.mm.trim() : ""
    const pParts  = []
    if (pStress) pParts.push(`<span class="pron-stress" lang="de">${escHtml(pStress)}</span>`)
    if (pIpa)    pParts.push(`<span class="pron-ipa">${escHtml(pIpa)}</span>`)
    if (pMm)     pParts.push(`<span class="pron-mm" lang="my">${escHtml(pMm)}</span>`)
    if (pParts.length) {
      pronRow = `<div class="pron-row" id="pron-row">${pParts.join('<span class="pron-sep" aria-hidden="true">·</span>')}</div>`
    }
  }

  // 0.9.0 (2.10): Optional compact Burmese usage / trap tip callout
  const noteMmHtml = (typeof word.note_mm === "string" && word.note_mm.trim())
    ? `<div class="section note-mm-card" id="note-mm-card"><span class="note-mm-icon" aria-hidden="true">${icon("lightbulb", 16)}</span><span class="note-mm-text" lang="my">${escHtml(word.note_mm.trim())}</span></div>`
    : ""

  const artClass = word.article ? `article-${word.article}` : ""

  const erForm    = word.forms?.präsens?.er  ? `<div class="form-row"><span class="form-label">er/sie/es</span><span class="form-value">${word.forms.präsens.er}</span></div>` : ""
  const preterite = word.forms?.preterite    ? `<div class="form-row"><span class="form-label">Präteritum (ich/er)</span><span class="form-value">${word.forms.preterite}</span></div>` : ""
  const perfect   = word.forms?.perfect      ? `<div class="form-row perfekt-row"><span class="form-label">Perfekt ${icon("star", 12, "perfekt-star")}</span><span class="form-value perfekt-val">${word.forms.perfect}</span></div>` : ""
  const k2        = word.forms?.konjunktiv2  ? `<div class="form-row"><span class="form-label">Konj. II</span><span class="form-value">${word.forms.konjunktiv2}</span></div>` : ""
  const k1        = word.forms?.konjunktiv1  ? `<div class="form-row"><span class="form-label">Konj. I</span><span class="form-value">${word.forms.konjunktiv1}</span></div>` : ""
  const infinitiv = word.type === "verb"     ? `<div class="form-row"><span class="form-label">Inf. mit zu</span><span class="form-value">${zuInfinitive(word)}</span></div>` : ""
  const imperative = word.forms?.imperative
    ? `<div class="form-row"><span class="form-label">Imperativ</span><span class="form-value">${
        [word.forms.imperative.du, word.forms.imperative.ihr, word.forms.imperative.sie]
          .filter(v => v && v !== "—").join(" · ")
      }</span></div>` : ""

  const allFormsHtml = word.type === "verb" ? buildAllFormsHtml(word) : ""
  const verbFormsBlock = (erForm || preterite || perfect || k2 || k1 || infinitiv || imperative)
    ? `<div class="section forms-block"><div class="section-title">${t("formsTitle")}</div>${erForm}${preterite}${perfect}${k2}${k1}${infinitiv}${imperative}${allFormsHtml}</div>` : ""

  const adjForms = (word.type === "adjective" && (word.komparativ || word.superlativ))
    ? `<div class="section forms-block">
        <div class="section-title">${t("comparison")}</div>
        <div class="form-row"><span class="form-label">Positiv</span><span class="form-value">${word.german}</span></div>
        ${word.komparativ ? `<div class="form-row"><span class="form-label">Komparativ</span><span class="form-value">${word.komparativ}</span></div>` : ""}
        ${word.superlativ ? `<div class="form-row perfekt-row"><span class="form-label">Superlativ</span><span class="form-value perfekt-val">${word.superlativ}</span></div>` : ""}
       </div>` : ""

  let usageNote = ""
  if (word.usage) {
    const caseMatch = word.usage.match(/^\[(\+\s?[A-Za-z+\s]+)\]/)
    let caseBadge = "", usageText = word.usage
    if (caseMatch) {
      caseBadge = `<span class="case-badge">${caseMatch[1].trim()}</span> `
      usageText = word.usage.replace(caseMatch[0], "").trim()
    }
    usageNote = `<div class="section usage-note"><span class="usage-icon">${icon("lightbulb", 17)}</span><span>${caseBadge}${usageText}</span></div>`
  }

  const inflectBanner = inflectHint ? `<div class="inflect-banner" lang="de">${escHtml(inflectHint)}</div>` : ""
  detailCard.innerHTML = `
    ${inflectBanner}
    <div class="word" lang="de">${word.article ? `<span class="article ${artClass}">${escHtml(word.article)}</span>` : ""}<span class="word-text">${escHtml(word.german)}</span>${cefrBadge}</div>
    ${nounLine(word)}
    ${pronRow}
    ${tags ? `<div class="word-tags">${tags}</div>` : ""}
    <div class="card-actions" role="group" aria-label="${t("wordActions")}">
      <button class="card-act" id="speak-btn" data-act="speak" type="button" aria-label="${t("listenAria")}">${icon("volume", 18)}<span class="act-label">${t("listen")}</span></button>
      <button class="card-act card-act-icon" id="copy-btn" data-act="copy" type="button" aria-label="${t("copy")}">${icon("copy", 18)}<span class="act-label">${t("copy")}</span></button>
      <button class="card-act${fav ? " fav-active" : ""}" id="fav-btn" data-act="fav" type="button" aria-pressed="${fav}"><span class="fav-icon" aria-hidden="true">${icon("heart", 18, "", fav)}</span><span class="act-label fav-label">${t(fav ? "savedState" : "save")}</span></button>
      <button class="card-act" id="share-btn" data-act="share" type="button">${icon("share", 18)}<span class="act-label share-label">${t("share")}</span></button>
    </div>
    ${word.meanings ? word.meanings.map(m => `<div class="meaning" lang="my">• ${m}</div>`).join("") : ""}
    ${word.english ? `<div class="english-line" lang="en">${word.english.join(" · ")}</div>` : ""}
    ${noteMmHtml}${verbFormsBlock}${adjForms}${usageNote}
    ${word.examples && word.examples.length ? `<div class="section"><div class="section-title">${t("example")}</div>${
      word.examples.map(e => `<div class="example">
        <div class="example-de" lang="de">${tokenizeExample(e.de, word)}</div>
        <div class="example-mm" lang="my">${e.mm}</div>
      </div>`).join("")
    }</div>` : ""}
    <button class="report-btn" id="report-btn" type="button">${icon("flag", 15)}<span>${t("reportMistake")}</span></button>
  `
  const afBtn = document.getElementById("all-forms-toggle")
  const afPanel = document.getElementById("all-forms-panel")
  if (afBtn && afPanel) {
    afBtn.addEventListener("click", () => {
      const open = afBtn.getAttribute("aria-expanded") !== "true"
      afBtn.setAttribute("aria-expanded", open ? "true" : "false")
      afPanel.hidden = !open
    })
  }
  const reportBtn = document.getElementById("report-btn")
  if (reportBtn) reportBtn.addEventListener("click", () => openReport(word))
  fitHeadword()
  requestAnimationFrame(fitHeadword)   // again once the page is on screen
}

// 0.9.3: long headwords must not run off the card. In this order: shrink a little; put the article on its own
// line; shrink more; hyphenate at the entry's own syllable marks (Bun·des·…). Short words are untouched.
function fitHeadword() {
  const el = detailCard.querySelector(".word"), txt = el && el.querySelector(".word-text")
  if (!txt || !el.clientWidth) return
  const german = txt.dataset.w || (txt.dataset.w = txt.textContent)
  el.style.fontSize = ""; el.classList.remove("word-split", "word-break"); txt.textContent = german
  const full = parseFloat(getComputedStyle(el).fontSize)
  const tooWide = () => el.scrollWidth > el.clientWidth
  const shrink = min => {
    for (let size = full; tooWide() && size > min;) {
      size = Math.max(min, Math.min(size - 1, Math.floor(size * el.clientWidth / el.scrollWidth)))
      el.style.fontSize = size + "px"
    }
    return !tooWide()
  }
  if (!tooWide() || shrink(full * 0.75)) return
  el.classList.add("word-split"); el.style.fontSize = ""
  if (shrink(full * 0.65)) return
  const parts = String((currentWord && currentWord.pronunciation && currentWord.pronunciation.stress) || "").split("·")
  if (parts.length > 1 && parts.join("").toLowerCase() === german.toLowerCase()) {
    let at = 0
    txt.textContent = parts.map(x => german.slice(at, at += x.length)).join("\u00AD")
  }
  if (tooWide()) el.classList.add("word-break")
}
if ("ResizeObserver" in window) new ResizeObserver(fitHeadword).observe(detailCard)   // card shown, rotated, text size changed
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHeadword)

// Delegated handler for tapping any German word inside an example sentence
detailCard.addEventListener("click", (e) => {
  const tok = e.target.closest(".ex-tok")
  if (!tok) return
  const raw = tok.dataset.tok || tok.textContent || ""
  const found = lookupExampleToken(raw)
  if (!found) { showToast(t("notInDict", { w: raw })); return }
  if (currentWord && found.word.id === currentWord.id) { showToast(t("already")); return }
  openDetail(found.word, found.hint)
})
detailCard.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return
  const tok = e.target.closest(".ex-tok")
  if (!tok) return
  e.preventDefault()
  tok.click()
})

// ===== REPORT A MISTAKE =====
// 0.7.3: reports open the user's email app (mailto:) with everything filled in. Works on the web and
// inside the Android app; no server or Netlify form needed.
const REPORT_EMAIL = "residentlobster@gmail.com"
function appVersion() { const v = document.getElementById("app-version"); return v ? v.textContent.trim() : "" }
function reportMailto(word, issue, message, missing) {
  const v = appVersion()
  const name = (word.article ? word.article + " " : "") + word.german
  const subject = missing ? `WortTrek missing word: ${word.german} (v${v})` : `WortTrek report: ${name} (v${v})`
  const lines = missing
    ? ["Missing word: " + word.german]
    : ["Word: " + name, "Word ID: " + word.id, "Issue: " + (issue || "-")]
  lines.push("", message || "(no note)", "", "--", "App version: " + v)
  return "mailto:" + REPORT_EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(lines.join("\n"))
}
function openMailto(url) {
  const a = document.createElement("a")
  a.href = url
  a.hidden = true
  document.body.appendChild(a)
  a.click()
  a.remove()
}

const reportSheet  = document.getElementById("report-sheet")
const reportWordEl = document.getElementById("report-word")
const reportChips  = document.getElementById("report-chips")
const reportMsg    = document.getElementById("report-msg")
const reportSend   = document.getElementById("report-send")
const reportStatus = document.getElementById("report-status")
let reportWord = null, reportIssue = "", reportMissing = false, reportReturnFocus = null
const reportTitle = reportSheet ? reportSheet.querySelector(".report-title") : null

function setReportStatus(text, kind) {
  reportStatus.textContent = text
  reportStatus.className = "report-status" + (kind ? " " + kind : "")
}
function openReport(word, opts = {}) {
  if (!reportSheet) return
  reportReturnFocus = document.activeElement
  reportMissing = !!opts.missing
  reportWord = word; reportIssue = reportMissing ? "Missing word" : ""
  reportSheet.classList.toggle("missing", reportMissing)
  if (reportTitle) reportTitle.textContent = t(reportMissing ? "reportMissing" : "reportMistake")
  reportMsg.placeholder = t(reportMissing ? "missingPh" : "reportPh")
  reportMsg.value = ""
  setReportStatus("")
  reportSend.disabled = false
  reportChips.querySelectorAll(".report-chip").forEach(c => c.classList.remove("active"))
  reportWordEl.textContent = reportMissing ? `“${word.german}”` : (word.article ? word.article + " " : "") + word.german
  reportSheet.classList.add("open")
  sheetOpened()
  input.blur()
  const first = reportMissing ? document.getElementById("report-x") : reportChips.querySelector(".report-chip")
  if (first) first.focus({ preventScroll: true })
}
function closeReport() {
  if (!reportSheet || !reportSheet.classList.contains("open")) return
  reportSheet.classList.remove("open")
  sheetClosed()
  if (reportReturnFocus && document.contains(reportReturnFocus)) reportReturnFocus.focus({ preventScroll: true })
}

if (reportSheet) {
  document.getElementById("report-x").addEventListener("click", closeReport)
  reportSheet.addEventListener("click", (e) => { if (e.target === reportSheet) closeReport() })
  reportChips.addEventListener("click", (e) => {
    const c = e.target.closest(".report-chip")
    if (!c) return
    const was = c.classList.contains("active")
    reportChips.querySelectorAll(".report-chip").forEach(x => x.classList.remove("active"))
    reportIssue = was ? "" : c.dataset.issue
    if (!was) c.classList.add("active")
  })
  reportSend.addEventListener("click", () => {
    if (!reportWord) return
    const message = reportMsg.value.trim()
    if (!reportIssue && message.length < 3) {
      setReportStatus(t("reportNeed"), "err")
      return
    }
    const url = reportMailto(reportWord, reportIssue, message, reportMissing)
    reportSend.dataset.href = url
    openMailto(url)
    setReportStatus(t("reportOpening", { m: REPORT_EMAIL }), "ok")
  })
}

// ===== CARD ACTIONS: Listen / Save / Share (inside the word card) =====
function setFavButton(btn, on) {
  btn.classList.toggle("fav-active", on)
  btn.setAttribute("aria-pressed", on ? "true" : "false")
  btn.querySelector(".fav-icon").innerHTML = icon("heart", 18, "", on)
  btn.querySelector(".fav-label").textContent = t(on ? "savedState" : "save")
}
detailCard.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]")
  if (!b || !currentWord) return
  const act = b.dataset.act
  if (act === "fav") {
    const nowSaved = toggleFavourite(currentWord)
    setFavButton(b, nowSaved)
    renderHomeBoxes()
    // 0.7.5: the heart pops, and a short toast confirms
    if (!reduceMotion()) {
      b.classList.remove("fav-pop")
      void b.offsetWidth
      b.classList.add("fav-pop")
    }
    showToast(t(nowSaved ? "savedState" : "removed"), 1400)
  } else if (act === "speak") {
    sayWord(currentWord, b)
  } else if (act === "share") {
    shareWord(currentWord, b)
  } else if (act === "copy") {
    copyHeadword(currentWord, b)
  }
})

// 0.9.0: one-tap copy of the headword (with article for nouns)
async function copyHeadword(word, btn) {
  const text = (word.article ? word.article + " " : "") + word.german
  let ok = false
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true } } catch (e) {}
  if (!ok) {
    try {
      const ta = document.createElement("textarea")
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0"
      document.body.appendChild(ta); ta.select(); ok = document.execCommand("copy"); ta.remove()
    } catch (e) {}
  }
  window.wtLastCopied = ok ? text : ""
  if (!ok) { showToast(t("copyFail")); return }
  btn.querySelector("svg").outerHTML = icon("check", 18); btn.classList.add("copied")
  showToast(t("copiedWord", { w: text }), 1600)
  setTimeout(() => { if (btn.isConnected) { btn.querySelector("svg").outerHTML = icon("copy", 18); btn.classList.remove("copied") } }, 1400)
}

// ===== BACK BUTTONS =====
backBtn.addEventListener("click", goBack)
// 0.11.0: search the next word from the word page. A new history entry, so Back returns to this word, and one step
// further back the earlier search is still there. The box is focused inside the tap, otherwise iOS keeps its keyboard shut.
document.getElementById("detail-search-btn").addEventListener("click", () => {
  history.replaceState(Object.assign({}, history.state, { q: input.value }), "", location.hash)
  history.pushState({ wt: "search" }, "", location.pathname + location.search)
  setSearchText("")
  skipSlide = true
  try { showHome() } finally { skipSlide = false }
  input.focus({ preventScroll: true })
})
function setSearchText(q) {
  input.value = q
  clearBtn.classList.toggle("visible", q.trim().length > 0)
  if (q.trim() || filtersActive()) triggerSearch(); else results.innerHTML = ""
}
document.querySelectorAll("[data-back]").forEach(b => b.addEventListener("click", goBack))

// ===== HOME: SEE ALL WORDS (browse) =====
document.getElementById("browse-btn").addEventListener("click", openBrowse)

// ===== SETTINGS =====
let settingsOpener = settingsBtn
function openSettings(opener) {
  settingsOpener = opener || settingsBtn
  closeFilterSheet(); panel.classList.add("open"); overlay.classList.add("show")
  sheetOpened()
  panel.setAttribute("aria-hidden", "false")
  const first = document.getElementById("settings-x")
  if (first) setTimeout(() => first.focus({ preventScroll: true }), 50)
}
settingsBtn.addEventListener("click", () => openSettings(settingsBtn))
if (detailSettingsBtn) detailSettingsBtn.addEventListener("click", () => openSettings(detailSettingsBtn))
overlay.addEventListener("click", closeSettings)

// 0.9.8: on the very first visit Settings slides in once by itself and goes away again, then its button glows, so people
// know it is there. Touching the panel keeps it open.
let peekTimer = null
function endPeek(closing) {
  clearTimeout(peekTimer); peekTimer = null
  root.classList.remove("wt-peek")
  if (!closing) return
  settingsBtn.classList.add("hint")
  setTimeout(() => settingsBtn.classList.remove("hint"), 3200)
}
document.addEventListener("wt-peek", () => {
  localStorage.removeItem("wt_peek")
  if (currentPage !== "home" || sheetEntry || document.activeElement === input || panel.classList.contains("open")) { root.classList.remove("wt-peek"); return }
  panel.classList.add("open"); overlay.classList.add("show")
  peekTimer = setTimeout(closeSettings, 2400)
})
panel.addEventListener("pointerdown", () => {
  if (!peekTimer) return
  endPeek(false)
  sheetOpened()
  panel.setAttribute("aria-hidden", "false")
})

// ===== THEME (0.9.7) =====
// Two choices: the style (Glass or Solid) and the colour mode (System, Light, Dark, Eye Care). Eye Care looks the same in both.
// The first paint and the phone check are in index.html (window.wtTheme), which sets data-theme and data-tone.
const root = document.documentElement
const MODES = ["system", "light", "dark", "paper"]
let themeMode = localStorage.getItem("theme"), themeStyle = localStorage.getItem("wt_style")
if (!MODES.includes(themeMode)) themeMode = "system"
if (themeStyle !== "glass" && themeStyle !== "solid") themeStyle = window.wtTheme.auto
localStorage.removeItem("wt_glass")   // 0.7.2 glass switch

// 0.7.5: switching themes cross-fades the colours (View Transitions where the browser has them, otherwise a
// short colour transition on the themed elements). Not on the first call at start-up.
let themeApplied = false
function withThemeFade(change) {
  if (!themeApplied || reduceMotion()) { change(); return }
  if (document.startViewTransition) {
    try { document.startViewTransition(change); return } catch (e) {}
  }
  const rootEl = document.documentElement
  rootEl.classList.add("theme-fade")
  change()
  clearTimeout(withThemeFade.t)
  withThemeFade.t = setTimeout(() => rootEl.classList.remove("theme-fade"), 300)
}
function markChoice(sel, isOn) {
  document.querySelectorAll(sel).forEach(b => {
    const on = isOn(b)
    b.classList.toggle("active", on)
    b.setAttribute("aria-checked", on ? "true" : "false")
  })
}
function applyTheme() {
  withThemeFade(applyThemeNow)
  themeApplied = true
}
function applyThemeNow() {
  window.wtTheme.apply(themeMode, themeStyle)
  markChoice(".theme-option", b => b.dataset.pick === themeMode)
  markChoice(".style-btn", b => b.dataset.style === themeStyle)
  const reading = themeMode === "paper"
  document.getElementById("style-seg").classList.toggle("off", reading)
  document.querySelectorAll(".style-btn").forEach(b => { b.disabled = reading })
  document.getElementById("style-note").hidden = !reading
  // the browser's own bars take the colour of the theme, not of the phone's day / night setting
  const bg = getComputedStyle(root).getPropertyValue("--bg").trim()
  if (bg) document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = bg })
}
applyTheme()
document.querySelectorAll(".theme-option").forEach(btn => btn.addEventListener("click", () => {
  themeMode = btn.dataset.pick
  localStorage.setItem("theme", themeMode)
  applyTheme()
}))
document.querySelectorAll(".style-btn").forEach(btn => btn.addEventListener("click", () => {
  themeStyle = btn.dataset.style
  localStorage.setItem("wt_style", themeStyle)
  applyTheme()
}))
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (themeMode === "system") applyTheme() })

// ===== SPEECH RATE (Slow / Normal / Fast) =====
const RATES = ["0.6", "0.9", "1.1"]
function getSpeechRate() {
  const r = localStorage.getItem("wt_speech_rate")
  return parseFloat(RATES.includes(r) ? r : "0.9")
}
function applyRate(r) {
  if (!RATES.includes(r)) r = "0.9"
  localStorage.setItem("wt_speech_rate", r)
  document.querySelectorAll(".rate-btn").forEach(b => {
    const on = b.dataset.rate === r
    b.classList.toggle("active", on)
    b.setAttribute("aria-checked", on ? "true" : "false")
  })
}
applyRate(localStorage.getItem("wt_speech_rate") || "0.9")
document.querySelectorAll(".rate-btn").forEach(btn => btn.addEventListener("click", () => applyRate(btn.dataset.rate)))

// ===== BROWSE PAGE (See all words) =====
// 0.11.0: "See all words" opens the list at once. "Change" opens the filter page (#/browse/filter) with the levels and
// word types; nothing picked = all words. "Show" puts the choice to work, Back leaves everything as it was.
// The search box above the list stays in view and looks only inside the chosen level and word type.
const browse = { levels: new Set(), types: new Set(), q: "", drawn: false, keep: null, apply: false, letters: new Map(), rows: [] }
const browsePage    = pageEls.browse
const browsePick    = document.getElementById("browse-pick")
const browseLevels  = document.getElementById("browse-levels")
const browseTypes   = document.getElementById("browse-types")
const browseShow    = document.getElementById("browse-show")
const browseSummary = document.getElementById("browse-summary")
const browseSummaryText = document.getElementById("browse-summary-text")
const browseResults = document.getElementById("browse-results")
const browseTools   = document.getElementById("browse-tools")
const browseInput   = document.getElementById("browse-input")
const browseClear   = document.getElementById("browse-clear")
const browseAz      = document.getElementById("browse-az")
const browseLetters = document.getElementById("browse-letters")
const AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("")
let browseSorted = null, browseTimer = null

function buildBrowseChips() {
  const lc = {}, tc = {}
  searchIndex.forEach(e => { lc[e.word.cefr] = (lc[e.word.cefr] || 0) + 1; tc[e.group] = (tc[e.group] || 0) + 1 })
  const chip = (kind, val, label) =>
    `<button type="button" class="filter-chip browse-chip" data-kind="${kind}" data-val="${val}" aria-pressed="false">${label}</button>`
  browseLevels.innerHTML = LEVELS.filter(l => lc[l]).map(l => chip("level", l, l)).join("")
  browseTypes.innerHTML = TYPE_GROUPS.filter(g => tc[g]).map(g => chip("type", g, typeLabel(g))).join("")
}
function browseMatches() {
  if (!browseSorted) { const order = new Intl.Collator("de").compare; browseSorted = searchIndex.slice().sort((x, y) => order(x.fg, y.fg)) }
  return browseSorted.filter(e => passesFilters(e, browse))
}
const browsePicking = () => location.hash === BROWSE_PICK
function updateBrowseUI() {
  browsePage.querySelectorAll(".browse-chip").forEach(c => {
    const set = c.dataset.kind === "level" ? browse.levels : browse.types
    const on = set.has(c.dataset.val)
    c.classList.toggle("active", on)
    c.setAttribute("aria-pressed", on ? "true" : "false")
  })
  if (!browsePicking()) return
  const n = browseMatches().length, fmt = num(n)
  const all = browse.levels.size + browse.types.size === 0
  browseShow.disabled = n === 0
  browseShow.textContent = n === 0 ? t("noWordsMatch") : all ? t("showAllWords", { n: fmt }) : n === 1 ? t("showOneWord") : t("showWords", { n: fmt })
}
function browseLabel() {
  const lv = browse.levels.size ? LEVELS.filter(l => browse.levels.has(l)).join(", ") : t("allLevels")
  const ty = browse.types.size ? TYPE_GROUPS.filter(g => browse.types.has(g)).map(typeLabel).join(", ") : t("allTypes")
  return lv + " · " + ty
}
const letterOf = e => { const c = (e.fg[0] || "").toUpperCase(); return c >= "A" && c <= "Z" ? c : "" }
// The rows of the list: every word under its letter, or the best matches first while searching
function browseRows() {
  const found = browseMatches(), raw = browse.q.trim(), q = raw.toLowerCase(), f = fold(q)
  browse.letters = new Map()
  if (q) {
    const forms = new Map((inflectedMap.get(q) || inflectedFoldMap.get(f) || []).map(m => [m.word.id, `${raw} → ${hintText(m.label)}`]))
    const scored = []
    found.forEach((e, i) => { let s = scoreEntry(e, q, f); if (forms.has(e.word.id)) s = Math.max(s, 91); if (s > 0) scored.push({ e, s, i }) })
    scored.sort((x, y) => y.s - x.s || x.i - y.i)
    return { count: scored.length, rows: scored.map(x => ({ word: x.e.word, hint: scoreEntry(x.e, q, f) >= 80 ? "" : forms.get(x.e.word.id) || "" })) }
  }
  const rows = []
  let at = null
  found.forEach(e => {
    const l = letterOf(e)
    if (l !== at) { at = l; if (l && !browse.letters.has(l)) { browse.letters.set(l, rows.length); rows.push({ divider: l }) } }
    rows.push({ word: e.word })
  })
  return { count: found.length, rows }
}
function closeLetters() { browseLetters.hidden = true; browseAz.setAttribute("aria-expanded", "false") }
function showBrowseResults() {
  const r = browseRows()
  browse.rows = r.rows
  browse.drawn = true
  browseSummaryText.textContent = browseLabel() + " — " + wordsLabel(r.count)
  closeLetters()
  browseAz.disabled = browse.letters.size < 2
  browseClear.classList.toggle("visible", browse.q.trim().length > 0)
  browseResults.innerHTML = r.count ? "" : `<div class="empty-state"><div class="empty-icon" aria-hidden="true">${icon("search", 34)}</div><div class="empty-title">${browse.q.trim() ? escHtml(t("noResultsFor", { q: browse.q.trim() })) : t("noWordsMatch")}</div></div>`
  if (r.count) renderRowsInto(browseResults, r.rows)
  browsePage.scrollTop = 0
}
function jumpToLetter(l) {
  const at = browse.letters.get(l)
  closeLetters()
  if (at === undefined) return
  browseResults.innerHTML = ""
  renderRowsInto(browseResults, browse.rows, at)
  const head = browseResults.querySelector(".result-divider")
  for (let i = 0; i < 2; i++) browsePage.scrollTop += head.getBoundingClientRect().top - browseTools.getBoundingClientRect().bottom + 10   // twice: the box moves until it sticks
}
// Which of the two views belongs to the address: the list, or the filter page
function syncBrowse() {
  const pick = browsePicking(), keep = browse.keep
  let y = null
  if (!pick && keep) {
    if (browse.apply) browse.drawn = false                       // "Show": new choice
    else { browse.levels = keep.levels; browse.types = keep.types; y = keep.y }
    browse.keep = null
  }
  browse.apply = false
  updateBrowseUI()
  browsePick.hidden = !pick
  browseSummary.hidden = browseTools.hidden = browseResults.hidden = pick
  if (!pick && !browse.drawn) showBrowseResults()
  else if (y !== null) browsePage.scrollTop = y
}
function resetBrowse() {
  browse.levels.clear(); browse.types.clear(); browse.q = browseInput.value = ""; browse.drawn = false; browse.keep = null
  browseResults.innerHTML = ""
}
function openBrowse() {
  resetBrowse()
  openPage("browse")
}
buildBrowseChips()
browsePick.addEventListener("click", (e) => {
  const c = e.target.closest(".browse-chip")
  if (!c) return
  const set = c.dataset.kind === "level" ? browse.levels : browse.types
  if (set.has(c.dataset.val)) set.delete(c.dataset.val); else set.add(c.dataset.val)
  updateBrowseUI()
})
browseShow.addEventListener("click", () => { browse.apply = true; history.back() })          // popstate → syncBrowse()
document.getElementById("browse-change").addEventListener("click", () => {
  browse.keep = { levels: new Set(browse.levels), types: new Set(browse.types), y: browsePage.scrollTop }
  closeLetters()
  history.pushState({ wt: "browse-pick" }, "", BROWSE_PICK)
  syncBrowse()
  browsePage.scrollTop = 0
})
browseInput.addEventListener("input", () => {
  browse.q = browseInput.value
  browseClear.classList.toggle("visible", browse.q.trim().length > 0)
  clearTimeout(browseTimer)
  browseTimer = setTimeout(showBrowseResults, browse.q.trim() ? 130 : 0)
})
browseInput.addEventListener("focus", closeLetters)
browseInput.addEventListener("keydown", e => { if (e.key === "Enter") browseInput.blur() })
browseClear.addEventListener("click", () => { browseInput.value = browse.q = ""; showBrowseResults(); browseInput.focus({ preventScroll: true }) })
browseAz.addEventListener("click", () => {
  if (!browseLetters.hidden) { closeLetters(); return }
  browseInput.blur()
  browseLetters.innerHTML = AZ.map(l => `<button type="button" data-letter="${l}" lang="de"${browse.letters.has(l) ? "" : " disabled"}>${l}</button>`).join("")
  browseLetters.hidden = false
  browseAz.setAttribute("aria-expanded", "true")
})
browseLetters.addEventListener("click", e => { const b = e.target.closest("[data-letter]"); if (b) jumpToLetter(b.dataset.letter) })
browseResults.addEventListener("pointerdown", () => { if (!browseLetters.hidden) closeLetters() })
resetBrowse()

// ===== CATEGORIES (0.9.3) =====
// data/kategorien.json: { categories: [{ id, de, my, words: [entry ids] }] }, shown in file order.
// Loaded separately from the word files: if it is missing, the dictionary itself still works.
const catList  = document.getElementById("cat-list")
const catTitle = document.getElementById("cat-title")
const catNote  = document.getElementById("cat-note")
const catWords = document.getElementById("cat-words")
const catLevelsEl = document.getElementById("cat-levels")
const catPick = new Set()
let categories = null, catFailed = false, catShown = null

function loadCategories() {
  catFailed = false
  return fetch("data/kategorien.json")
    .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json() })
    .then(j => {
      categories = (j.categories || []).map(c => ({
        id: String(c.id), de: String(c.de), my: String(c.my || ""),
        words: [...new Set(c.words || [])].map(id => byId.get(id)).filter(Boolean)
      })).filter(c => c.words.length)
    })
    .catch(() => { catFailed = true })
    .then(() => {
      if (currentPage === "categories") renderCategories()
      if (currentPage === "category") renderCategory()
      renderHomeCategory()
    })
}
// Shown while the list is loading or could not be loaded; returns true when there is nothing else to draw
function catPlaceholder(box) {
  if (categories) return false
  box.innerHTML = catFailed
    ? `<div class="empty-state">${t("catLoadFail")}<br><button class="browse-change cat-retry" type="button">${t("tryAgain")}</button></div>`
    : `<div class="empty-state">${t("loading")}</div>`
  const b = box.querySelector(".cat-retry")
  if (b) b.addEventListener("click", () => { catFailed = false; catPlaceholder(box); loadCategories() })
  return true
}
function renderCategories() {
  if (catPlaceholder(catList)) return
  if (catList.querySelector(".cat-card")) return
  catList.innerHTML = categories.map(c => `
    <button type="button" class="cat-card" data-cat="${escHtml(c.id)}">
      <span class="cat-names"><span class="cat-de" lang="de">${escHtml(c.de)}</span><span class="cat-my" lang="my">${escHtml(c.my)}</span></span>
      ${icon("chevron-right", 18, "cat-go")}
    </button>`).join("")
}
function openCategory(id) {
  const hash = CAT_PREFIX + encodeURIComponent(id)
  if (location.hash !== hash) history.pushState({ wt: "category" }, "", hash)
  showSubpage("category")
}
// Words by level (A1 first), then alphabetically. Not redrawn when coming back from a word card, so the scroll position stays.
function renderCategory() {
  if (!categories) { catTitle.textContent = ""; catNote.textContent = ""; catLevelsEl.innerHTML = ""; catShown = null }
  if (catPlaceholder(catWords)) return
  let id = location.hash.slice(CAT_PREFIX.length)
  try { id = decodeURIComponent(id) } catch (e) {}
  const c = categories.find(x => x.id === id)
  if (!c) {
    history.replaceState({ wt: "categories" }, "", "#/categories")
    showSubpage("categories")
    showToast(t("catNotFound"))
    return
  }
  if (catShown === c.id) return
  catShown = c.id
  catPick.clear()
  catTitle.textContent = c.de
  drawCategory(c)
  pageEls.category.scrollTop = 0
}
// Level pills inside a category: several can be on; none = all words
function drawCategory(c) {
  const have = LEVELS.filter(l => c.words.some(w => w.cefr === l))
  const pill = (val, label, on) => `<button type="button" class="filter-chip${on ? " active" : ""}" data-val="${val}" aria-pressed="${on}">${label}</button>`
  catLevelsEl.innerHTML = have.length > 1 ? have.map(l => pill(l, l, catPick.has(l))).join("") : ""
  const words = catPick.size ? c.words.filter(w => catPick.has(w.cefr)) : c.words
  catNote.innerHTML = `<span lang="my">${escHtml(c.my)}</span> · ${wordsLabel(words.length)}`
  const rows = []
  LEVELS.concat("").forEach(l => {
    const list = words.filter(w => l ? w.cefr === l : !LEVELS.includes(w.cefr))
    if (!list.length) return
    list.sort((x, y) => x.german.localeCompare(y.german, "de"))
    rows.push({ divider: l || t("other") })
    list.forEach(word => rows.push({ word }))
  })
  catWords.innerHTML = ""
  renderRowsInto(catWords, rows)
}
catLevelsEl.addEventListener("click", e => {
  const b = e.target.closest(".filter-chip"), c = categories && categories.find(x => x.id === catShown)
  if (!b || !c) return
  const v = b.dataset.val
  if (catPick.has(v)) catPick.delete(v)
  else catPick.add(v)
  drawCategory(c)
  pageEls.category.scrollTop = 0
})

// ----- one category on the home screen (0.9.7) -----
// Starts with the first one (Leben in Deutschland). The next one comes after 3 visits, or on the next visit once it was opened.
// A visit = the app was started, or came back after half an hour in the background; going back to Home does not count.
const HOME_CAT_KEY = "wt_home_cat", HOME_CAT_VISITS = 3, AWAY_MS = 30 * 60 * 1000
const homeCat = document.getElementById("home-cat")
function readHomeCat() {
  try {
    const v = JSON.parse(localStorage.getItem(HOME_CAT_KEY) || "null")
    if (v && Number.isInteger(v.i) && v.i >= 0 && Number.isInteger(v.n)) return v
  } catch (e) {}
  return { i: 0, n: 0, used: false }
}
function saveHomeCat(v) { try { localStorage.setItem(HOME_CAT_KEY, JSON.stringify(v)) } catch (e) {} }
function countVisit() {
  const v = readHomeCat()
  if (v.used || v.n >= HOME_CAT_VISITS) { v.i++; v.n = 0; v.used = false; delete v.show }
  v.n++
  saveHomeCat(v)
}
function renderHomeCategory() {
  const v = readHomeCat()
  if (categories && categories.length) {
    const c = categories[v.i % categories.length]
    v.i = v.i % categories.length
    v.show = { id: c.id, de: c.de, my: c.my }         // remembered, so the card is there at once on the next start
    saveHomeCat(v)
  }
  const wasHidden = homeCat.hidden
  homeCat.hidden = !v.show
  if (v.show) {
    homeCat.dataset.cat = String(v.show.id)
    document.getElementById("home-cat-de").textContent = String(v.show.de || "")
    document.getElementById("home-cat-my").textContent = String(v.show.my || "")
  }
  if (wasHidden !== homeCat.hidden) fitHome()
}
document.getElementById("home-cat-btn").addEventListener("click", () => {
  const v = readHomeCat()
  v.used = true
  saveHomeCat(v)
  openCategory(homeCat.dataset.cat)
})
document.getElementById("home-cat-all").addEventListener("click", e => { e.preventDefault(); openPage("categories") })
let awaySince = 0
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") { awaySince = Date.now(); return }
  if (awaySince && Date.now() - awaySince > AWAY_MS) { countVisit(); renderHomeCategory(); renderWotd() }
  awaySince = 0
})
countVisit()
renderHomeCategory()
document.getElementById("categories-btn").addEventListener("click", () => { closeFilterSheet(); openPage("categories") })
catList.addEventListener("click", e => {
  const b = e.target.closest(".cat-card")
  if (b) openCategory(b.dataset.cat)
})
loadCategories()

// ===== FONT SIZE =====
const savedSize = localStorage.getItem("wt_fontsize") || "medium"

function applyFontSize(size) {
  localStorage.setItem("wt_fontsize", size)
  root.setAttribute("data-fontsize", size)
  document.querySelectorAll(".font-size-btn").forEach(b => b.classList.toggle("active", b.dataset.size === size))
  fitHome()
}

applyFontSize(savedSize)
document.querySelectorAll(".font-size-btn").forEach(btn => btn.addEventListener("click", () => applyFontSize(btn.dataset.size)))

// ===== APP LANGUAGE (0.9.7) =====
// i18n.js changes the fixed texts of the page; everything built here is drawn again.
function markLanguage() { markChoice(".lang-btn", b => b.dataset.lang === window.wtLang()) }
document.querySelectorAll(".lang-btn").forEach(btn => btn.addEventListener("click", () => window.wtSetLang(btn.dataset.lang)))
document.addEventListener("wt-lang", () => {
  markLanguage()
  renderDatasetDate()
  renderWotd()
  buildFilterChips(); updateFilterUI()
  buildBrowseChips(); updateBrowseUI()
  if (browse.drawn) showBrowseResults()
  const cat = categories && categories.find(x => x.id === catShown)
  if (cat) drawCategory(cat)
  if (currentPage === "recent" || currentPage === "saved") renderListPage(currentPage)
  if (practice && currentPage === "practice") practice.hub()
  if (practice && currentPage === "play") practice.play()
  drawVoice()
  if (currentPage === "detail" && currentWord) {
    const y = detail.scrollTop
    showDetail(currentWord)
    detail.scrollTop = y
  }
  if (input.value.trim() || filtersActive()) triggerSearch()
  renderHomeBoxes()
})
markLanguage()

// ===== SETTINGS: NATURAL VOICE (0.10.0) =====
const voiceBox = document.getElementById("voice-box")
let voiceSure = null
function drawVoice(st) {
  const V = window.wtVoice, s = st && st.state ? st : V.status(), mb = V.mb
  if (!s.sizeAll) { voiceBox.innerHTML = `<div class="settings-hint">${t("voiceNone")}</div>`; return }
  const btn = (act, label, size, cls = "") => `<button type="button" class="settings-action-btn ${cls}" data-voice="${act}"><span>${label}</span>${size ? `<small>${mb(size)} MB</small>` : ""}</button>`
  const del = btn("remove", t(voiceSure ? "voiceSure" : "voiceDelete"), 0, "voice-del")
  if (s.want && !(s.full && s.state !== "loading")) {
    const run = s.state === "loading", p = s.all ? s.bytes / s.all : 0
    if (run && voiceBox.dataset.run === s.want) {          // only the numbers change, so the buttons stay tappable
      voiceBox.querySelector(".pr-bar i").style.transform = `scaleX(${p})`
      voiceBox.querySelector(".voice-text").textContent = t("voiceLoading", { a: Math.round(s.bytes / 1e6), b: mb(s.all) })
      return
    }
    voiceBox.dataset.run = run ? s.want : ""
    voiceBox.innerHTML = `<div class="pr-bar"><i style="transform:scaleX(${p})"></i></div>
      <div class="settings-hint voice-text" role="status">${s.error === "full" ? t("voiceFull") : s.error ? t("voiceNet") : t(run ? "voiceLoading" : "voicePaused", { a: Math.round(s.bytes / 1e6), b: mb(s.all) })}</div>
      <div class="backup-actions">${run ? btn("pause", t("voicePause")) : btn("go", t("voiceGo"))}${del}</div>`
    return
  }
  voiceBox.dataset.run = ""
  voiceBox.innerHTML = s.want
    ? `<div class="voice-ok">${icon("check", 16)}<span>${t(s.want === "all" ? "voiceAll" : "voiceA")} · ${t("voiceDone")}</span></div><div class="backup-actions">${s.want === "a" ? btn("all", t("voiceAll"), s.all < s.sizeAll ? s.sizeAll - s.sizeA : 0) : ""}${del}</div>`
    : `<div class="backup-actions">${btn("a", t("voiceA"), s.sizeA)}${btn("all", t("voiceAll"), s.sizeAll)}</div><div class="settings-hint">${t("voiceHint")}</div>`
}
voiceBox.addEventListener("click", e => {
  const b = e.target.closest("[data-voice]")
  if (!b) return
  const act = b.dataset.voice, V = window.wtVoice
  if (act === "remove") {
    clearTimeout(voiceSure)
    if (!voiceSure) { voiceBox.dataset.run = ""; voiceSure = setTimeout(() => { voiceSure = null; voiceBox.dataset.run = ""; drawVoice() }, 3000); drawVoice(); return }
    voiceSure = null
    V.remove()
  } else if (act === "pause") V.pause()
  else if (act === "go") V.start()
  else V.start(act)
})
window.wtVoice.on(drawVoice)
window.wtVoice.info().then(drawVoice, () => drawVoice())
setTimeout(() => window.wtVoice.resume(), 3000)

// ===== SETTINGS CLOSE BUTTON =====
const settingsX = document.getElementById("settings-x")
if (settingsX) settingsX.addEventListener("click", closeSettings)

// ===== FLOATING SEARCH CHROME =====
// In search mode the compact bar + search box + filter row float over the result list.
// The list gets top padding equal to the chrome's height so the first row is never hidden.
const searchChrome = document.getElementById("search-chrome")
if (searchChrome) {
  const setChromeH = () => pageHome.style.setProperty("--chrome-h", searchChrome.offsetHeight + "px")
  if (window.ResizeObserver) new ResizeObserver(setChromeH).observe(searchChrome)
  setChromeH()
}

// ===== COLD START DEEP LINK & ?q=<word> =====
function extractInitialQuery() {
  const params = new URLSearchParams(location.search)
  const raw = params.get("q") || ""
  if (!raw) return ""
  let cleaned = raw
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  cleaned = cleaned.replace(/^[„“”"'«»()\[\]{}.,;:!?—–\-\s]+|[„“”"'«»()\[\]{}.,;:!?—–\-\s]+$/g, "").trim()
  if (!cleaned) return ""
  const words = cleaned.split(/\s+/)
  if (words.length > 3 || cleaned.length > 48) {
    const cleanTok = t => t.replace(/^[„“”"'«»()\[\]{}.,;:!?—–\-]+|[„“”"'«»()\[\]{}.,;:!?—–\-]+$/g, "")
    const first = cleanTok(words[0] || "")
    const second = cleanTok(words[1] || "")
    if (/^(der|die|das|ein|eine)$/i.test(first) && second) return first + " " + second
    return first || cleaned.slice(0, 48).trim()
  }
  return cleaned
}

function resolveDirectLookup(rawQ) {
  const q = (rawQ || "").trim()
  const low = q.toLowerCase()
  if (!low) return null
  if (lemmaMap.has(low)) return { word: lemmaMap.get(low), hint: "" }
  const artMatch = searchIndex.find(e => e.ag && e.ag === low)
  if (artMatch) return { word: artMatch.word, hint: "" }
  const inf = inflectedMap.get(low) || inflectedFoldMap.get(fold(low))
  if (inf && inf.length === 1) return { word: inf[0].word, hint: q + " → " + hintText(inf[0].label) }
  const decl = lookupDeclensionFallback(q)
  if (decl.length === 1) return { word: decl[0].word, hint: q + " → " + hintText(decl[0].label) }
  return null
}

// Opened as …/#/w/<id> (or #/recent, #/saved, #/browse): put the home screen under it in history, so Back lands on home.
renderHomeBoxes()
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHome).catch(() => {})
if (routeWordId() !== null || routePage()) {
  const h = location.hash === BROWSE_PICK ? "#/browse" : location.hash
  history.replaceState(null, "", location.pathname + location.search)
  history.pushState({ wt: "detail" }, "", h)
  route()
} else {
  const initialQ = extractInitialQuery()
  if (initialQ) {
    input.value = initialQ
    clearBtn.classList.add("visible")
    updateSearchMode()
    triggerSearch()
    const direct = resolveDirectLookup(initialQ)
    if (direct) {
      history.replaceState(null, "", location.pathname)
      openDetail(direct.word, direct.hint)
    }
  }
}



// ===== 0.8.0: BACKUP & RESTORE (SAVED / RECENT) =====
const backupExportBtn = document.getElementById("backup-export-btn")
const backupImportBtn = document.getElementById("backup-import-btn")
const backupImportInput = document.getElementById("backup-import-input")

if (backupExportBtn) {
  backupExportBtn.addEventListener("click", () => {
    const payload = {
      app: "WortTrek",
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      saved: getFavourites(),
      recent: getHistory(),
      practice: practiceStore.get(),
      lookups: getLookups()
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    const day = new Date().toISOString().slice(0, 10)
    a.href = url
    a.download = `worttrek-backup-${day}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    showToast(t("exported", { a: payload.saved.length, b: payload.recent.length }))
  })
}

function normalizeBackupList(arr) {
  if (!Array.isArray(arr)) return []
  const out = [], seen = new Set()
  for (const item of arr) {
    if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id) continue
    if (seen.has(item.id)) continue
    seen.add(item.id)
    const live = byId.get(item.id)
    if (live) {
      out.push({ id: live.id, german: live.german, article: live.article || "", meanings: live.meanings })
    } else if (typeof item.german === "string" && item.german.trim()) {
      out.push({ id: item.id, german: item.german.trim(), article: item.article || "", meanings: Array.isArray(item.meanings) ? item.meanings : null })
    }
  }
  return out
}

// Practice progress from a backup: for each word the newer answer wins, goal days and lookups are put together
function mergePractice(parsed) {
  if (parsed.practice && typeof parsed.practice === "object") {
    const inc = cleanPractice(parsed.practice), s = practiceStore.get()
    Object.keys(inc.w).forEach(g => {
      const mine = s.w[g] || (s.w[g] = {})
      Object.keys(inc.w[g]).forEach(id => { const a = inc.w[g][id], b = mine[id]; if (!b || a[1] > b[1] || (a[1] === b[1] && a[0] > b[0])) mine[id] = a })
    })
    if (!s.days.length) s.goal = inc.goal
    s.days = [...new Set(s.days.concat(inc.days))].sort((a, b) => a - b).slice(-400)
    if (!s.last.game) s.last = inc.last
    Object.keys(inc.hard).forEach(id => { s.hard[id] = Math.max(s.hard[id] || 0, inc.hard[id]) })
    Object.keys(inc.art).forEach(a => { s.art[a] = s.art[a].map((n, i) => Math.max(n, inc.art[a][i])) })
    Object.keys(inc.res).forEach(g => { const a = inc.res[g], b = s.res[g]; if (!b) s.res[g] = a; else if (a.best[0] / a.best[1] > b.best[0] / b.best[1]) b.best = a.best })
    practiceStore.save()
  }
  if (parsed.lookups && typeof parsed.lookups === "object" && !Array.isArray(parsed.lookups)) {
    const o = getLookups()
    Object.keys(parsed.lookups).forEach(id => {
      const a = parsed.lookups[id], b = o[id]
      if (Array.isArray(a) && a.length === 2 && a.every(Number.isFinite)) o[id] = b ? [Math.max(a[0], b[0]), Math.max(a[1], b[1])] : a
    })
    try { localStorage.setItem("wt_lookups", JSON.stringify(o)) } catch (e) {}
  }
}

function mergeLists(incoming, existing, limit) {
  const out = [], seen = new Set()
  for (const item of [...incoming, ...existing]) {
    if (!item || !item.id || seen.has(item.id)) continue
    seen.add(item.id)
    out.push(item)
    if (limit && out.length >= limit) break
  }
  return out
}

if (backupImportBtn && backupImportInput) {
  backupImportBtn.addEventListener("click", () => { backupImportInput.value = ""; backupImportInput.click() })
  backupImportInput.addEventListener("change", () => {
    const file = backupImportInput.files && backupImportInput.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""))
        if (!parsed || typeof parsed !== "object" || (!Array.isArray(parsed.saved) && !Array.isArray(parsed.recent))) {
          showToast(t("badBackup"))
          return
        }
        const inSaved = normalizeBackupList(parsed.saved)
        const inRecent = normalizeBackupList(parsed.recent)
        const mergedSaved = mergeLists(inSaved, getFavourites(), 0)
        const mergedRecent = mergeLists(inRecent, getHistory(), MAX_HISTORY)
        localStorage.setItem("wt_favourites", JSON.stringify(mergedSaved))
        localStorage.setItem("wt_history", JSON.stringify(mergedRecent))
        mergePractice(parsed)
        renderHomeBoxes()
        if (currentPage === "saved") renderListPage("saved")
        if (currentPage === "recent") renderListPage("recent")
        showToast(t("restored", { a: inSaved.length, b: Math.min(inRecent.length, MAX_HISTORY) }))
      } catch (err) {
        showToast(t("badBackup"))
      }
    }
    reader.readAsText(file)
  })
}

// ===== 0.8.0: MANUAL CHECK FOR UPDATES IN SETTINGS =====
const checkUpdateBtn = document.getElementById("check-update-btn")
const updateStatusEl = document.getElementById("update-status")
if (checkUpdateBtn) {
  checkUpdateBtn.addEventListener("click", async () => {
    checkUpdateBtn.disabled = true
    if (updateStatusEl) { updateStatusEl.className = "update-status"; updateStatusEl.textContent = t("updChecking") }
    try {
      let reg = window.wtSwReg || (navigator.serviceWorker && navigator.serviceWorker.getRegistration ? await navigator.serviceWorker.getRegistration() : null)
      if (reg) {
        await reg.update().catch(() => {})
        if (reg.waiting) {
          if (updateStatusEl) { updateStatusEl.className = "update-status ok"; updateStatusEl.textContent = t("updFound") }
          reg.waiting.postMessage({ type: "SKIP_WAITING" })
          return
        }
      }
      const res = await fetch("index.html?wt_check=" + Date.now(), { cache: "no-store" })
      if (!res.ok) throw new Error("HTTP " + res.status)
      const txt = await res.text()
      const m = txt.match(/<meta\s+name="wt-version"\s+content="([^"]+)"/i)
      const remoteVer = m ? m[1] : APP_VERSION
      if (remoteVer !== APP_VERSION) {
        if (updateStatusEl) { updateStatusEl.className = "update-status ok"; updateStatusEl.textContent = t("updTo", { v: remoteVer }) }
        if (window.caches) {
          const ks = await caches.keys()
          await Promise.all(ks.filter(k => k.startsWith("worttrek-")).map(k => caches.delete(k)))
        }
        location.reload()
        return
      }
      const msg = t("updLatest", { v: APP_VERSION })
      if (updateStatusEl) { updateStatusEl.className = "update-status ok"; updateStatusEl.textContent = msg }
      showToast(msg)
    } catch (err) {
      const msg = t("updOffline")
      if (updateStatusEl) { updateStatusEl.className = "update-status err"; updateStatusEl.textContent = msg }
      showToast(msg)
    } finally {
      checkUpdateBtn.disabled = false
    }
  })
}

})
