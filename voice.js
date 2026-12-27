// ===== NATURAL VOICE (0.10.0) =====
// Ready-made German sounds, about 10 words per pack: voice/a/* = A1–A2, voice/b/* = all other words.
// A pack is found by a hash of the word's id, so new words need no index. Packs are kept in IndexedDB (works in the
// browser, as an installed app and inside the Android app). Without a sound the phone's own voice speaks (app.js).
;(function () {
  "use strict"
  // Where the sounds are: next to the app, or on another server: <meta name="wt-voice" content="https://…/voice/">
  var meta = document.querySelector('meta[name="wt-voice"]')
  var BASE = (meta && meta.content) || "voice/"
  var KEEP = 100                      // packs kept from listening only (about 1,000 words); a download has no limit
  var man = null, manWait = null, db = null, have = new Map(), ready, state = "idle", want = "", err = ""
  var listeners = [], audio = null, url = "", token = 0, running = 0, stamp = 0
  try { want = localStorage.getItem("wt_voice") || "" } catch (e) {}
  var paused = false
  try { paused = localStorage.getItem("wt_voice_pause") === "1" } catch (e) {}
  function put(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch (e) {} }

  // ---- storage ----
  function openDb() {
    return new Promise(function (ok) {
      if (!window.indexedDB) return ok(null)
      var r
      try { r = indexedDB.open("wt-voice", 1) } catch (e) { return ok(null) }
      r.onupgradeneeded = function () { r.result.createObjectStore("p"); r.result.createObjectStore("m") }
      r.onsuccess = function () { r.result.onversionchange = function () { r.result.close(); db = null }; ok(r.result) }
      r.onerror = r.onblocked = function () { ok(null) }
    })
  }
  function tx(store, mode, fn) {
    return new Promise(function (ok, no) {
      if (!db) return no(new Error("no store"))
      var t, q
      try { t = db.transaction(store, mode); q = fn(t.objectStore(store)) } catch (e) { return no(e) }
      t.oncomplete = function () { ok(q && q.result) }
      t.onerror = t.onabort = function () { no(t.error || new Error("store")) }
    })
  }
  ready = openDb().then(function (d) {
    db = d
    if (!d) return
    return Promise.all([
      tx("m", "readonly", function (s) { return s.get("sizes") }),
      tx("m", "readonly", function (s) { return s.get("manifest") }),
      tx("p", "readonly", function (s) { return s.getAllKeys() })
    ]).then(function (r) {
      var sizes = r[0] || {}
      var here = new Set(r[2])
      Object.keys(sizes).forEach(function (k) { if (here.has(k)) have.set(k, sizes[k]) })      // oldest first
      r[2].forEach(function (k) { if (!have.has(k)) have.set(k, 1) })
      if (r[1] && !man) man = r[1]
    }).catch(function () {})
  })

  // ---- list of packs ----
  function getMan() {
    if (manWait) return manWait
    manWait = fetch(BASE + "manifest.json", { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status)
      return r.json()
    }).then(function (m) {
      if (!m || !m.sets || !m.sets.a || !m.sets.b) throw new Error("list")
      man = m
      ready.then(function () { tx("m", "readwrite", function (s) { return s.put(m, "manifest") }).catch(function () {}) })
      return m
    }).catch(function (e) {
      manWait = null
      return ready.then(function () { if (man) return man; throw e })
    })
    return manWait
  }
  function hash(s) {
    var b = new TextEncoder().encode(s), h = 0x811c9dc5
    for (var i = 0; i < b.length; i++) h = Math.imul(h ^ b[i], 0x01000193) >>> 0
    return h
  }
  var setOf = function (w) { return w.cefr === "A1" || w.cefr === "A2" ? "a" : "b" }
  function key(set, i) { return set + "/" + i + "?" + man.sets[set].h[i] }
  function packUrl(set, i) { return BASE + set + "/" + i + ".bin?h=" + man.sets[set].h[i] }

  // ---- packs ----
  function parse(buf) {
    var v = new DataView(buf)
    if (buf.byteLength < 8 || v.getUint32(0) !== 0x57545631) throw new Error("pack")
    var n = v.getUint32(4, true)
    return { at: 8 + n, head: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) }
  }
  function loadPack(set, i, ms) {
    var stop = window.AbortController ? new AbortController() : null
    var timer = setTimeout(function () { if (stop) stop.abort() }, ms)
    function get(cache) {
      var o = { cache: cache }
      if (stop) o.signal = stop.signal
      return fetch(packUrl(set, i), o).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status)
        return r.arrayBuffer()
      }).then(function (b) { parse(b); return b })
    }
    // a wrong answer (some hosts send a web page for a missing file) may sit in the browser's cache: ask once more, past it
    return get("default").catch(function (e) {
      if (stop && stop.signal.aborted || navigator.onLine === false || !/pack|JSON|HTTP/.test(e.message)) throw e
      return get("reload")
    }).then(function (b) { clearTimeout(timer); return b }, function (e) { clearTimeout(timer); throw e })
  }
  var sizeTimer = null
  function saveSizes() {
    clearTimeout(sizeTimer)
    sizeTimer = setTimeout(function () {
      var o = {}
      have.forEach(function (v, k) { o[k] = v })
      tx("m", "readwrite", function (s) { return s.put(o, "sizes") }).catch(function () {})
    }, 400)
  }
  function store(set, i, buf) {
    var k = key(set, i)
    return tx("p", "readwrite", function (s) { return s.put(buf, k) }).then(function () { have.delete(k); have.set(k, buf.byteLength); saveSizes(); trim() })
  }
  // Older versions of a pack always go; the oldest packs go when nothing was downloaded on purpose
  function trim() {
    if (!man) return
    var ok = {}, old = [], loose = []
    ;["a", "b"].forEach(function (s) { man.sets[s].h.forEach(function (_, i) { ok[key(s, i)] = s }) })
    have.forEach(function (_, k) { if (!ok[k]) old.push(k); else if (want !== "all" && !(want === "a" && ok[k] === "a")) loose.push(k) })
    if (loose.length > KEEP) old = old.concat(loose.slice(0, loose.length - KEEP))
    old.forEach(function (k) { have.delete(k); tx("p", "readwrite", function (s) { return s.delete(k) }).catch(function () {}) })
    if (old.length) saveSizes()
  }
  function readPack(set, i) {
    var k = key(set, i)
    return have.has(k) ? tx("p", "readonly", function (s) { return s.get(k) }) : Promise.resolve(null)
  }

  // ---- playing ----
  var SILENT = "data:audio/wav;base64,UklGRhQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YfAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIA="
  function unlock() {              // iPhones only play later if the tap itself started the player once
    if (!audio) { audio = new Audio(); audio.preload = "auto"; audio.setAttribute("playsinline", "") }
    if (audio.dataset.ok) return
    audio.src = SILENT
    var p = audio.play()
    if (p && p.then) p.then(function () { audio.dataset.ok = "1" }, function () {})
  }
  var notBefore = 0
  function playBytes(buf, part, rate, my) {
    if (my !== token) return Promise.resolve(true)
    var left = notBefore - Date.now()
    if (left > 0) return new Promise(function (r) { setTimeout(r, left) }).then(function () { return playBytes(buf, part, rate, my) })
    if (url) URL.revokeObjectURL(url)
    url = URL.createObjectURL(new Blob([new Uint8Array(buf, part[0], part[1])], { type: "audio/mpeg" }))
    audio.src = url
    audio.defaultPlaybackRate = audio.playbackRate = rate
    if ("preservesPitch" in audio) audio.preservesPitch = true
    return audio.play().then(function () { audio.dataset.ok = "1"; return true })
  }
  // true = spoken here, false = use the phone's voice. Must be called straight from the tap.
  function speak(word, rate, waitMs, delay) {
    var my = ++token
    notBefore = Date.now() + (delay || 0)
    if (window.speechSynthesis) try { speechSynthesis.cancel() } catch (e) {}
    if (audio && !audio.paused) audio.pause()
    if (state === "none" || (!man && navigator.onLine === false)) return Promise.resolve(false)
    unlock()
    var job = ready.then(function () { return man || getMan() }).then(function () {
      var first = setOf(word), order = [first, first === "a" ? "b" : "a"]
      function look(n) {
        if (n > 1) return false
        var set = order[n], i = hash(word.id) % man.sets[set].n
        return readPack(set, i).then(function (b) {
          if (b) return b
          if (n || navigator.onLine === false) return null         // the other set only if it is already here
          return loadPack(set, i, waitMs || 6000).then(function (x) { store(set, i, x).catch(function () {}); return x })
        }).then(function (b) {
          var p = b && parse(b), part = p && p.head[word.id]
          return part ? playBytes(b, [p.at + part[0], part[1]], rate, my) : look(n + 1)
        })
      }
      return look(0)
    }).catch(function () { return false })
    // slow internet: the phone's voice answers after a moment, the sound still arrives for next time
    var late = new Promise(function (ok) { setTimeout(function () { ok(null) }, waitMs || 2600) })
    return Promise.race([job, late]).then(function (r) {
      if (r === null) { if (my === token) token++; return false }
      return my === token || r ? r : true
    })
  }

  // ---- download ----
  function sets() { return want === "all" ? ["a", "b"] : want === "a" ? ["a"] : [] }
  function count(list) {
    var o = { done: 0, total: 0, bytes: 0, all: 0 }
    if (!man) return o
    list.forEach(function (s) {
      o.all += man.sets[s].bytes
      man.sets[s].h.forEach(function (_, i) { o.total++; var k = key(s, i); if (have.has(k)) { o.done++; o.bytes += have.get(k) } })
    })
    return o
  }
  function status() {
    var c = count(sets()), used = 0
    have.forEach(function (v) { used += v })
    return { state: state, want: want, error: err, done: c.done, total: c.total, bytes: Math.min(c.bytes, c.all), all: c.all, used: used,
      full: !!c.total && c.done === c.total, sizeA: man ? man.sets.a.bytes : 0, sizeAll: man ? man.sets.a.bytes + man.sets.b.bytes : 0 }
  }
  var last = 0, tellTimer = null
  function tell() {
    clearTimeout(tellTimer)
    var wait = 120 - (Date.now() - last)
    if (wait > 0 && state === "loading") { tellTimer = setTimeout(tell, wait); return }
    last = Date.now()
    var s = status()
    listeners.forEach(function (f) { f(s) })
  }
  function start(what) {
    if (what) { want = want === "all" ? "all" : what; put("wt_voice", want) }
    if (!want) return
    paused = false; put("wt_voice_pause", ""); err = ""
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {})
    run()
  }
  function run() {
    var my = ++stamp
    state = "loading"; tell()
    ready.then(function () { if (!db) throw new Error("store"); return getMan() }).then(function () {
      trim()
      var todo = []
      sets().forEach(function (s) { man.sets[s].h.forEach(function (_, i) { if (!have.has(key(s, i))) todo.push([s, i]) }) })
      var n = 0, fails = 0
      function next() {
        if (my !== stamp) return Promise.resolve()
        var j = todo[n++]
        if (!j) return Promise.resolve()
        return loadPack(j[0], j[1], 30000).then(function (b) { return store(j[0], j[1], b).catch(function (e) { e.full = true; throw e }) }).then(function () { fails = 0; tell(); return next() }, function (e) {
          if (e.full || ++fails > 5 || navigator.onLine === false) throw e
          todo.push(j)
          return new Promise(function (r) { setTimeout(r, 500 * fails) }).then(next)
        })
      }
      return Promise.all([next(), next(), next(), next()])
    }).then(function () {
      if (my !== stamp) return
      state = "idle"; tell()
    }).catch(function (e) {
      if (my !== stamp) return
      stamp++
      err = e.full ? "full" : "net"
      state = "stopped"; tell()
    })
  }
  function pause() { stamp++; paused = true; put("wt_voice_pause", "1"); state = "stopped"; err = ""; tell() }
  function remove() {
    stamp++; want = ""; put("wt_voice", ""); put("wt_voice_pause", ""); state = "idle"; err = ""
    have.clear(); saveSizes()
    return tx("p", "readwrite", function (s) { return s.clear() }).catch(function () {}).then(tell)
  }
  // Start of the app: go on with an unfinished download, and fetch corrected sounds
  function resume() {
    if (!want || paused || state === "loading" || navigator.onLine === false) return
    getMan().then(function () { return ready }).then(function () { if (!status().full) run(); else tell() }).catch(function () {})
  }
  window.addEventListener("online", function () { if (state === "stopped" && err === "net") { err = ""; state = "idle" } resume() })

  window.wtVoice = {
    speak: speak, start: start, pause: pause, remove: remove, resume: resume, status: status,
    stop: function () { token++; if (audio) audio.pause() },
    info: function () { return getMan().then(function () { return ready }).then(status) },
    on: function (f) { listeners.push(f) },
    mb: function (n) { return Math.max(1, Math.round(n / 1e6)) }
  }
})()
