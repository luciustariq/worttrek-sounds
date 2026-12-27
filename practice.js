// ===== PRACTICE (0.11.0) =====
// Loaded only when the Practice page is opened (see app.js). Five games: "ddd" = Der · Die · Das, "match" = Wort-Match,
// "luecke" = Lückentext, "satz" = Satz bauen, "bau" = Wort-Bau. The last three use data/spiele.json: which example sentence
// has a gap, which sentence has only one right order, and which two words a long word is made of (all checked beforehand).
// Progress is kept per game and word: [step 0–3, day of the last right answer, missed last time]. Step 3 = "sitzt".
window.wtPractice = function (A) {
  "use strict"
  const { t, num, icon, esc, byId, words } = A
  const ROUND = 10, AGAIN = 21        // a word that "sitzt" is asked again after 21 days
  const hub = document.getElementById("pr-hub"), box = document.getElementById("pr-play")
  const title = document.getElementById("play-title"), soundBtn = document.getElementById("play-sound"), fxBtn = document.getElementById("play-fx")
  const GAMES = [["ddd", "Der · Die · Das", "gDdd", "tag"], ["match", "Wort-Match", "gMatch", "shuffle"], ["luecke", "Lückentext", "gGap", "gap"], ["satz", "Satz bauen", "gSatz", "order"], ["bau", "Wort-Bau", "gBau", "puzzle"]]
  const NEEDS = { luecke: 1, satz: 1, bau: 1 }          // these need data/spiele.json
  const ART = ["der", "die", "das"], CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"]
  const LEVELS = ["A1–A2", "A1", "A2", "B1", "B2", "C1", "C2"]
  const store = A.store
  let round = null, timer = null, cats = null, data = null, dataState = "", tab = "play", month = 0, goalOpen = false, levelSize = null

  // ---- sentences and word parts for the three new games ----
  function loadData() {
    if (data || dataState === "wait") return
    dataState = "wait"
    fetch("data/spiele.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json() }).then(j => { data = j; dataState = "" }, () => { dataState = "fail" })
      .then(() => { if (A.page() === "practice") renderHub() })
  }
  const ready = game => !NEEDS[game] || !!data
  const escRe = x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  // the sentence with its gap: { de, mm, tok, tag, at }
  function gapOf(w) {
    const r = data.luecke[w.id], e = r && w.examples && w.examples[r[0]]
    if (!e || !e.de || !e.mm) return null
    const m = new RegExp("(^|[^\\p{L}-])" + escRe(r[1]) + "(?![\\p{L}-])", "u").exec(e.de)
    return m ? { de: e.de, mm: e.mm, tok: r[1], tag: r[2], at: m.index + m[1].length } : null
  }
  // the sentence in tiles: the beginning is given, "end" = the last tile is the second part of the verb
  function satzOf(w) {
    const r = data.satz[w.id], e = r && w.examples && w.examples[r[0]]
    if (!e || !e.de || !e.mm) return null
    const p = e.de.trim().replace(/\.$/, "").split(" ")
    return p.length >= r[1] + 3 ? { de: e.de.trim(), mm: e.mm, given: p.slice(0, r[1]), rest: p.slice(r[1]), end: !!r[2] } : null
  }
  function partsOf(w) {
    const r = data.bau[w.id], a = r && byId.get(r[0]), b = r && byId.get(r[1])
    if (!a || !b || !w.meanings || !a.meanings || !b.meanings) return null
    const g = w.german.toLowerCase(), i = g.lastIndexOf(b.german.toLowerCase()), f = a.german.toLowerCase()
    return i > 0 ? { a, b, link: g.startsWith(f) ? g.slice(f.length, i) : "" } : null
  }

  // ---- sound effects: made here, nothing to download. Returns how long the tone takes, so the voice can wait for it ----
  let ac = null
  const still = () => A.still()
  function fx(kind, n) {
    if (store.get().fx === false) return 0
    const C = window.AudioContext || window.webkitAudioContext
    if (!C) return 0
    try { ac = ac || new C(); if (ac.state !== "running") ac.resume().catch(() => {}) } catch (e) { return 0 }
    const at = ac.currentTime + 0.01
    const note = (f, d, len, vol, type) => {
      const o = ac.createOscillator(), g = ac.createGain()
      o.type = type || "triangle"; o.frequency.value = f
      g.gain.setValueAtTime(0.0001, at + d); g.gain.exponentialRampToValueAtTime(vol, at + d + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, at + d + len)
      o.connect(g); g.connect(ac.destination); o.start(at + d); o.stop(at + d + len + 0.03)
    }
    if (kind === "right") { note(659, 0, 0.16, 0.15); note(988, 0.09, 0.24, 0.15); return 300 }
    if (kind === "wrong") { note(208, 0, 0.18, 0.16, "sine"); note(165, 0.11, 0.24, 0.16, "sine"); if (navigator.vibrate) try { navigator.vibrate(30) } catch (e) {} ; return 330 }
    if (kind === "tap") { note(740, 0, 0.07, 0.06, "sine"); return 70 }
    if (kind === "combo") { const f = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760][Math.min(n, 10) - 1] || 523; note(f, 0, 0.14, 0.14); note(f * 1.5, 0.07, 0.22, 0.12); return 270 }
    if (kind === "end") { [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.1, 0.3, 0.13)); if (n) [2093, 2637, 3136].forEach((f, i) => note(f, 0.45 + i * 0.08, 0.4, 0.05, "sine")); return 700 }
    return 0
  }

  // ---- movement (all of it off when the phone asks for less motion) ----
  function fly(from, to) {
    if (still() || !from.animate || !to) return
    const o = box.getBoundingClientRect(), a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), c = from.cloneNode(true)
    c.classList.add("pr-fly"); c.removeAttribute("id"); c.setAttribute("aria-hidden", "true")
    Object.assign(c.style, { left: a.left - o.left + "px", top: a.top - o.top + "px", width: a.width + "px", height: a.height + "px" })
    box.appendChild(c)
    const k = Math.min(1, Math.max(0.4, b.height / a.height))
    c.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px, ${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${k})`, opacity: 0.35 }], { duration: 280, easing: "cubic-bezier(0.3, 0.7, 0.2, 1)" }).onfinish = () => c.remove()
    setTimeout(() => c.remove(), 600)
  }
  function shake(...els) { els.forEach(x => { x.classList.remove("bad"); void x.offsetWidth; x.classList.add("bad"); setTimeout(() => x.classList.remove("bad"), 450) }) }

  // ---- which words fit a game ----
  // the same thing with two correct articles (der/das Laptop), and nouns that change like adjectives (der/die Angeklagte)
  const TWO = new Set("teil virus coronavirus computervirus e-mail mail sms liter meter laptop event radar blog gummi filter cola yoga link silvester pack joghurt ketchup kaugummi bonbon poster dschungel curry barock gulasch keks spray essay podcast account match sims sakko triangel pyjama knäuel primat marzipan parka tattoo terminal techtelmechtel zölibat zepter toto python prospekt pflichtteil nougat nutella mousse mündel lampion lasso kosovo khaki juwel iglu hektar gelee dotter dispens cartoon biotop baguette aquädukt aspirin abscheu hood puder pub quader carport".split(" "))
  const LIKE_ADJ = new Set("grüne abgeordnete bundestagsabgeordnete landtagsabgeordnete erziehungsberechtigte jugendliche erwachsene angeklagte angestellte bekannte verwandte deutsche kranke arbeitslose reisende verletzte tote fremde selbstständige selbständige vorsitzende studierende gefangene obdachlose verdächtige behinderte beteiligte betroffene verlobte geliebte freiwillige angehörige heilige jüngste älteste elfte".split(" "))
  const rude = w => /vulg|derb/i.test(w.register || "")
  const fits = {}
  function eligible(game) {
    if (fits[game]) return fits[game]
    if (!ready(game)) return new Set()
    const s = new Set()
    if (game === "ddd") {
      const arts = new Map()
      words.forEach(w => { if (w.type === "noun") { const k = w.german.toLowerCase(); arts.set(k, (arts.get(k) || new Set()).add(w.article || "-")) } })
      words.forEach(w => {
        const k = w.german.toLowerCase()
        if (w.type === "noun" && w.article && !w.pluralOnly && !w.noArticle && w.meanings && !rude(w) && arts.get(k).size === 1 && !TWO.has(k) && !LIKE_ADJ.has(k)) s.add(w.id)
      })
    } else if (NEEDS[game]) {
      const of = { luecke: gapOf, satz: satzOf, bau: partsOf }[game]
      Object.keys(data[game]).forEach(id => { const w = byId.get(id); if (w && of(w)) s.add(id) })
    } else {
      words.forEach(w => { if (w.meanings && w.meanings[0].length <= 26 && w.german.length <= 17 && w.type !== "phrase" && !rude(w)) s.add(w.id) })
    }
    return (fits[game] = s)
  }
  // endings that nearly always go with one article, counted in the dictionary itself
  let rules = null
  function ruleFor(w) {
    if (!rules) {
      rules = {}
      "ung heit keit schaft tion sion tät enz anz ik ei chen lein ment tum ismus ling ist ant eur or ur".split(" ").forEach(e => {
        const c = { der: 0, die: 0, das: 0 }
        let n = 0
        words.forEach(x => { if (x.type === "noun" && x.article && !x.pluralOnly && x.german.length > e.length + 2 && x.german.endsWith(e)) { c[x.article]++; n++ } })
        const best = Object.keys(c).sort((a, b) => c[b] - c[a])[0]
        if (n >= 8 && c[best] / n >= 0.95) rules[e] = best
      })
    }
    const e = Object.keys(rules).filter(x => w.german.endsWith(x) && w.german.length > x.length + 2 && rules[x] === w.article).sort((a, b) => b.length - a.length)[0]
    return e ? t("ruleEnd", { s: e, a: w.article }) : ""
  }

  // ---- where the words come from ----
  const levelOf = l => (l === LEVELS[0] ? w => w.cefr === "A1" || w.cefr === "A2" : w => w.cefr === l)
  function pool(src, game) {
    const s = store.get()
    if (src === "due") return dueOf(game)
    if (src === "hard") return hardWords()
    if (src === "again") return A.lookedUp()
    if (src === "saved") return A.saved()
    if (src === "recent") return A.recent()
    if (src === "cat") { const c = cats && cats.find(x => x.id === s.last.cat); return c ? c.words.map(i => byId.get(i)).filter(Boolean) : [] }
    return words.filter(levelOf(s.last.level || LEVELS[0]))
  }
  function sourceName(src) {
    const s = store.get()
    if (src === "cat") { const c = cats && cats.find(x => x.id === s.last.cat); return c ? (window.wtLang() === "my" ? c.my : c.de) : t("categories") }
    if (src === "due") return t("srcDue")
    if (src === "hard") return t("hardTitle")
    return src === "again" ? t("srcAgain") : src === "saved" ? t("saved") : src === "recent" ? t("recent") : s.last.level || LEVELS[0]
  }
  function currentSource() {
    const s = store.get().last
    if (s.src) return s.src
    return A.lookedUp().length >= 5 ? "again" : "level"
  }
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
  function choose(game, list, n) {
    const rec = store.get().w[game] || {}, today = A.day(), g = { miss: [], due: [], fresh: [], rest: [] }
    shuffle(list.slice()).forEach(w => {
      const r = rec[w.id]
      if (!r) g.fresh.push(w)
      else if (r[2]) g.miss.push(w)
      else if (r[0] < 3 ? r[1] < today : today - r[1] >= AGAIN) g.due.push(w)
      else g.rest.push(w)
    })
    const old = g.miss.concat(g.due), cap = g.fresh.length >= 3 ? n - 3 : n       // always a few new words, if there are any
    return old.slice(0, cap).concat(g.fresh, old.slice(cap), g.rest).slice(0, n)
  }
  const isDue = r => { const today = A.day(); return !!r[2] || (r[0] < 3 ? r[1] < today : today - r[1] >= AGAIN) }
  const dueOf = game => { const rec = store.get().w[game] || {}, ok = eligible(game); return Object.keys(rec).filter(id => ok.has(id) && isDue(rec[id])).map(id => byId.get(id)) }
  const hardWords = () => { const h = store.get().hard; return Object.keys(h).filter(id => byId.has(id)).sort((a, b) => h[b] - h[a]).slice(0, 10).map(id => byId.get(id)) }
  function pickRound(game, only) {
    const ok = eligible(game), src = only || currentSource(), own = pool(src, game).filter(w => ok.has(w.id))
    const a = choose(game, own, ROUND), have = new Set(a.map(w => w.id))
    const level = store.get().last.level || LEVELS[0]
    let b = []
    if (a.length < ROUND) b = choose(game, words.filter(w => levelOf(level)(w) && ok.has(w.id) && !have.has(w.id)), ROUND - a.length)
    const note = b.length && src !== "level" ? (a.length ? t("topUp", { a: a.length, s: sourceName(src), b: b.length, l: level }) : t("topAll", { s: sourceName(src), l: level })) : ""
    let list = shuffle(a.concat(b))
    if (game === "satz") { const seen = new Set(); list = list.filter(w => { const x = satzOf(w).de; return seen.has(x) ? false : seen.add(x) }) }   // two words can share one sentence
    return { list, note }
  }

  // ---- progress ----
  function answer(game, id, right) {
    const s = store.get(), g = s.w[game] || (s.w[game] = {}), r = g[id] || [0, -1, 0], today = A.day(), before = r[0]
    if (right) { if (r[1] !== today) { r[0] = Math.min(3, r[0] + 1); r[1] = today } r[2] = 0 }
    else { r[0] = Math.max(0, r[0] - 1); r[2] = 1 }
    g[id] = r
    if (right) { if (s.hard[id] && --s.hard[id] < 1) delete s.hard[id] } else s.hard[id] = Math.min(99, (s.hard[id] || 0) + 1)
    store.save()
    return r[0] - before > 0 ? r[0] : 0
  }
  function totals(game) {
    const s = store.get(), all = new Map()
    Object.keys(s.w).forEach(k => { if (!game || k === game) Object.keys(s.w[k]).forEach(id => { if (byId.has(id)) all.set(id, Math.min(all.has(id) ? all.get(id) : 3, s.w[k][id][0])) }) })
    let sits = 0
    all.forEach(v => { if (v === 3) sits++ })
    return { sits, learn: all.size - sits }
  }

  // ---- start page: games, and "Progress" ----
  const ring = (part, size, inner, cls) => { const r = 44, c = 2 * Math.PI * r; return `<span class="pr-ring ${cls || ""}" style="width:${size}px;height:${size}px"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}"/><circle class="on" cx="50" cy="50" r="${r}" style="--c:${c.toFixed(1)};--o:${(c * (1 - Math.min(1, part))).toFixed(1)}"${part > 0 ? "" : " hidden"}/></svg><span>${inner}</span></span>` }
  function renderHub() {
    clearTimeout(timer)
    round = null
    loadData()
    if (!cats) A.categories().then(c => { cats = c || []; if (A.page() === "practice") renderHub() }).catch(() => { cats = [] })
    const keep = hub.querySelector(".pr-src"), x = keep ? keep.scrollLeft : 0
    hub.innerHTML = `<div class="seg pr-tabs" role="tablist">${[["play", t("chooseGame")], ["stats", t("tabStats")]].map(([k, n]) => `<button type="button" class="seg-btn${tab === k ? " active" : ""}" role="tab" aria-selected="${tab === k}" data-tab="${k}">${n}</button>`).join("")}</div>` + (tab === "stats" ? statsHtml() : playHtml())
    const row = hub.querySelector(".pr-src")
    if (!row) return
    row.scrollLeft = x
    if (!keep) { const on = row.querySelector(".active"); if (on) row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - 40) }
  }
  function bestDue() {
    const all = new Set(); let game = "", top = 0
    GAMES.forEach(g => { const d = dueOf(g[0]); d.forEach(w => all.add(w.id)); if (d.length > top) { top = d.length; game = g[0] } })
    return { n: all.size, game }
  }
  function playHtml() {
    const s = store.get(), week = A.week(), goal = A.goal(), src = currentSource(), names = t("weekDays").split(" "), due = bestDue()
    const srcs = [["again", t("srcAgain"), A.lookedUp().length], ["saved", t("saved"), A.saved().length], ["recent", t("recent"), A.recent().length], ["level", t("level")], ["cat", t("categories")]]
    const last = GAMES.find(g => g[0] === s.last.game && ready(g[0])) || GAMES[0]
    return `
      <section class="pr-box pr-week">
        <div class="pr-top">${ring(week.count / goal, 74, `<b>${week.count}</b><small>/ ${goal}</small>`)}
          <div class="pr-goal"><b>${t(week.count >= goal ? "goalDone" : "goalDays")}</b>
            <button type="button" class="pr-link" data-goalopen aria-expanded="${goalOpen}">${t("goalSet")}: ${t("goalN", { n: goal })} ${icon("chevron-down", 14)}</button></div></div>
        ${goalOpen ? `<div class="pr-goals" role="group" aria-label="${t("goalSet")}">${[2, 3, 4, 5, 6, 7].map(n => `<button type="button" class="filter-chip${n === goal ? " active" : ""}" data-goal="${n}" aria-pressed="${n === goal}">${n}</button>`).join("")}</div>` : ""}
        <div class="pr-days">${names.map((n, i) => `<span class="pr-day${week.days[i] ? " on" : ""}${i === week.today ? " now" : ""}"><i>${week.days[i] ? icon("check", 14) : ""}</i><small>${n}</small></span>`).join("")}</div>
        ${due.n ? `<button type="button" class="pr-today" data-due="${due.game}">${icon("repeat", 18)}<span>${t(due.n === 1 ? "dueOne" : "dueMany", { n: num(due.n) })}</span>${icon("chevron-right", 18)}</button>` : ""}
      </section>
      <button type="button" class="sheet-apply pr-start" data-start="${last[0]}"><span>${t("start10")}</span><small>${last[1]} · ${esc(sourceName(src))}</small></button>
      <div class="pr-label" id="pr-src-label">${t("wordsFrom")}</div>
      <div class="pr-src" role="group" aria-labelledby="pr-src-label">${srcs.map(([k, n, c]) => `<button type="button" class="filter-chip${k === src ? " active" : ""}" data-src="${k}" aria-pressed="${k === src}">${esc(n)}${c === undefined ? "" : ` <span class="pr-n">${c}</span>`}</button>`).join("")}</div>
      ${src === "level" ? `<div class="pr-sub" role="group" aria-label="${t("level")}">${LEVELS.map(l => { const on = l === (s.last.level || LEVELS[0]); return `<button type="button" class="filter-chip${on ? " active" : ""}" data-level="${l}" aria-pressed="${on}">${l}</button>` }).join("")}</div>` : ""}
      ${src === "cat" ? `<div class="pr-sub pr-cats" role="group" aria-label="${t("categories")}">${(cats || []).map(c => `<button type="button" class="filter-chip${c.id === s.last.cat ? " active" : ""}" data-cat="${esc(c.id)}" aria-pressed="${c.id === s.last.cat}">${esc(window.wtLang() === "my" ? c.my : c.de)}</button>`).join("")}</div>` : ""}
      ${src === "again" && !A.lookedUp().length ? `<div class="pr-hint">${t("againHint")}</div>` : ""}
      <div class="pr-label">${t("chooseGame")}</div>
      <div class="pr-games">${GAMES.map(g => { const r = s.res[g[0]], ok = ready(g[0]); return `<button type="button" class="pr-game" data-start="${g[0]}"${ok ? "" : " disabled"}><span class="pr-gi">${icon(g[3], 20)}</span><span class="pr-gt"><b lang="de">${g[1]}</b><small>${ok || dataState !== "fail" ? t(g[2]) : t("needNet")}</small></span>${r ? `<span class="pr-gn"><b>${r.last[0]}/${r.last[1]}</b><small>${t("bestRes")} ${r.best[0]}/${r.best[1]}</small></span>` : ""}</button>` }).join("")}</div>`
  }

  // ---- progress ----
  function statsHtml() {
    const s = store.get(), tot = totals(), hard = hardWords()
    // month: a dot for each practice day
    const now = new Date(), first = new Date(now.getFullYear(), now.getMonth() - month, 1), y = first.getFullYear(), m = first.getMonth()
    const len = new Date(y, m + 1, 0).getDate(), lead = (first.getDay() + 6) % 7, days = new Set(s.days), dayNo = d => Math.floor(Date.UTC(y, m, d) / 86400000), today = A.day()
    let n = 0, cells = '<i class="pr-md none"></i>'.repeat(lead)
    for (let d = 1; d <= len; d++) { const on = days.has(dayNo(d)); if (on) n++; cells += `<i class="pr-md${on ? " on" : ""}${dayNo(d) === today ? " now" : ""}">${d}</i>` }
    const lang = window.wtLang(), oldest = s.days.length ? s.days[0] : today
    let name = ""; try { name = new Intl.DateTimeFormat(lang === "my" ? "my-u-nu-latn" : lang, { month: "long", year: "numeric" }).format(first) } catch (e) { name = `${m + 1} / ${y}` }
    // der / die / das
    const art = ART.map((a, i) => { const r = s.art[a], all = r[0] + r[1] + r[2]; return { a, all, pct: all ? Math.round(r[i] / all * 100) : 0 } })
    const mix = [["der", "die"], ["der", "das"], ["die", "das"]].map(([p, q]) => [p, q, s.art[p][ART.indexOf(q)] + s.art[q][ART.indexOf(p)]]).sort((p, q) => q[2] - p[2])[0]
    // levels: of the words practised so far
    const lv = {}, all = new Map()
    Object.keys(s.w).forEach(g => Object.keys(s.w[g]).forEach(id => { if (byId.has(id)) all.set(id, Math.min(all.has(id) ? all.get(id) : 3, s.w[g][id][0])) }))
    all.forEach((v, id) => { const l = byId.get(id).cefr, r = lv[l] || (lv[l] = [0, 0]); r[v === 3 ? 0 : 1]++ })
    if (!levelSize) { levelSize = {}; words.forEach(w => { levelSize[w.cefr] = (levelSize[w.cefr] || 0) + 1 }) }
    return `
      <section class="pr-box pr-tot"><span><b>${num(tot.sits)}</b> <em lang="de">sitzt</em> <small>${t("sitsSub")}</small></span><span><b>${num(tot.learn)}</b> <em lang="de">lernen</em> <small>${t("learnSub")}</small></span></section>
      <section class="pr-box"><div class="pr-mhd"><button type="button" class="pr-nav" data-month="1" aria-label="${t("prevMonth")}"${dayNo(1) <= oldest ? " disabled" : ""}>${icon("chevron-left", 20)}</button><div><b>${esc(name)}</b><small>${t("monthDays", { n })}</small></div><button type="button" class="pr-nav" data-month="-1" aria-label="${t("nextMonth")}"${month ? "" : " disabled"}>${icon("chevron-right", 20)}</button></div>
        <div class="pr-month">${t("weekDays").split(" ").map(d => `<small>${d}</small>`).join("")}${cells}</div></section>
      <section class="pr-box"><h3>${t("artTitle")}</h3>${art.some(x => x.all) ? art.map(x => `<div class="pr-ln"><b class="article-${x.a}" lang="de">${x.a}</b><span class="pr-lb"><i class="art-${x.a}" style="width:${x.pct}%"></i></span><span class="pr-lv">${x.all ? x.pct + " %" : "–"}</span></div>`).join("") + (mix[2] > 1 ? `<div class="pr-say">${t("artMix", { a: `<b class="article-${mix[0]}" lang="de">${mix[0]}</b>`, b: `<b class="article-${mix[1]}" lang="de">${mix[1]}</b>` })}</div>` : "") : `<div class="pr-say">${t("artNone")}</div>`}</section>
      <section class="pr-box"><h3>${t("lvTitle")}</h3>${CEFR.map(l => { const [a, b] = lv[l] || [0, 0], all = levelSize[l] || 1, wide = n => n ? `<i style="width:max(8px, ${n / all * 100}%)"></i>` : ""; return `<div class="pr-lrow"><div class="pr-ln"><b>${l}</b><span class="pr-lb">${a ? wide(a) : b ? '<i style="width:0"></i>' : ""}${wide(b)}</span></div><small><em lang="de">sitzt</em> ${num(a)} · <em lang="de">lernen</em> ${num(b)} · <em lang="de">neu</em> ${num(Math.max(0, all - a - b))}</small></div>` }).join("")}</section>
      <section class="pr-box"><h3>${t("hardTitle")}</h3>${hard.length ? `<div class="pr-hard">${hard.map(w => `<button type="button" class="pr-hw" data-word="${esc(w.id)}"><span><b lang="de">${w.article ? `<span class="article-${w.article}">${w.article}</span> ` : ""}${esc(w.german)}</b><small lang="my">${esc(w.meanings[0])}</small></span><i>${s.hard[w.id]}×</i></button>`).join("")}</div><button type="button" class="settings-action-btn pr-hgo" data-hard>${t("hardGo")}</button>` : `<div class="pr-say">${t("hardNone")}</div>`}</section>`
  }
  hub.addEventListener("click", e => {
    const b = e.target.closest("button")
    if (!b || b.disabled) return
    const s = store.get(), d = b.dataset
    if (d.start) { s.last.game = d.start; store.save(); begin(d.start); return }
    if (d.due) { begin(d.due, false, "due"); return }
    if ("hard" in d) {                                     // the game in which most of the hard words can be asked
      const n = g => pool("hard").filter(w => eligible(g).has(w.id)).length
      begin(GAMES.map(g => g[0]).sort((p, q) => n(q) - n(p))[0], false, "hard"); return
    }
    if (d.word) { const w = byId.get(d.word); if (w) A.openWord(w); return }
    if (d.tab) { tab = d.tab; month = 0; renderHub(); hub.parentNode.scrollTop = 0 }
    else if (d.month) { month = Math.max(0, month + Number(d.month)); renderHub() }
    else if ("goalopen" in d) { goalOpen = !goalOpen; renderHub() }
    else if (d.goal) { s.goal = Number(d.goal); goalOpen = false; store.save(); A.goalChanged(); renderHub(); const g = hub.querySelector("[data-goalopen]"); if (g) g.focus({ preventScroll: true }); return }
    else {
      if (d.src) { s.last.src = d.src; if (d.src === "cat" && !s.last.cat && cats && cats[0]) s.last.cat = cats[0].id }
      else if (d.level) s.last.level = d.level
      else if (d.cat) s.last.cat = d.cat
      else return
      store.save(); renderHub()
    }
    const k = Object.keys(d)[0], again = [...hub.querySelectorAll(`[data-${k}]`)].find(x => x.dataset[k] === d[k])
    if (again) again.focus({ preventScroll: true })          // the page was drawn again: keep the keyboard where it was
  })

  // ---- round ----
  function begin(game, again, only) {
    if (!ready(game)) { loadData(); return }
    const p = pickRound(game, only)
    if (p.list.length < 5) { A.toast(t("tooFew")); return }
    round = { game, only, note: p.note, list: p.list, queue: p.list.slice(), first: {}, up: [], sat: [], done: 0, over: false, combo: 0, best: 0 }
    if (game === "match") makeBoards()
    if (!again) A.open("play")
    renderPlay()
  }
  const gameName = () => GAMES.find(g => g[0] === round.game)[1]
  const name = w => (w.article ? w.article + " " : "") + w.german
  const say = (w, wait) => { if (store.get().sound !== false) A.say(w, wait || 0) }        // the voice starts after the tone
  function first(w, right) {
    if (w.id in round.first) return
    round.first[w.id] = right
    const step = answer(round.game, w.id, right)
    if (step) { round.up.push(w); if (step === 3) round.sat.push(w) }
  }
  function frame(inner) {
    const p = round.over ? 1 : round.done / round.list.length
    box.className = "pr-play pr-" + round.game
    box.innerHTML = `<div class="pr-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${round.list.length}" aria-valuenow="${round.done}"><i style="transform:scaleX(${p})"></i></div>${inner}`
  }
  function progress() {
    const b = box.querySelector(".pr-bar")
    b.setAttribute("aria-valuenow", round.done)
    b.firstElementChild.style.transform = `scaleX(${round.done / round.list.length})`
    title.textContent = round.over ? gameName() : `${Math.min(round.done + 1, round.list.length)} / ${round.list.length}`
    if (round.game === "match" && !round.over) title.textContent = `${round.done} / ${round.list.length}`
  }
  function drawSound() {
    const on = store.get().sound !== false
    soundBtn.innerHTML = icon(on ? "volume" : "volume-off", 20)
    soundBtn.setAttribute("aria-label", t(on ? "soundOff" : "soundOn"))
    soundBtn.setAttribute("aria-pressed", on)
    const f = store.get().fx !== false
    fxBtn.innerHTML = icon(f ? "bell" : "bell-off", 20)
    fxBtn.setAttribute("aria-label", t(f ? "fxOff" : "fxOn"))
    fxBtn.setAttribute("aria-pressed", f)
  }
  fxBtn.addEventListener("click", () => { const s = store.get(); s.fx = s.fx === false; store.save(); drawSound(); A.toast(t(s.fx ? "fxIsOn" : "fxIsOff"), 1400); fx("right") })
  soundBtn.addEventListener("click", () => { const s = store.get(); s.sound = s.sound === false; store.save(); if (!s.sound) A.hush(); drawSound(); A.toast(t(s.sound ? "voiceIsOn" : "voiceIsOff"), 1400) })
  function renderPlay() {
    clearTimeout(timer)
    if (!round) return false
    drawSound()
    if (round.over) summary()
    else if (round.game === "match") drawBoard()
    else if (!round.queue.length) finish()
    else drawCard()
    return true
  }
  // the four games with one word after the other
  const drawCard = () => ({ ddd: drawNoun, luecke: drawGap, satz: drawSatz, bau: drawBau })[round.game]()
  function card(inner, below) {
    round.picked = null
    frame(`${round.note ? `<div class="pr-note">${esc(round.note)}</div>` : ""}<div class="pr-card in" id="pr-card">${inner}<div class="pr-fb" id="pr-fb" aria-live="polite"></div></div>${below}
      <button type="button" class="sheet-apply pr-next" data-next disabled>${t("next")}</button>`)
    progress()
  }
  // The word is answered. Right: on to the next one by itself. Wrong: it comes back at the end of the round.
  function settle(w, right, html, wait) {
    round.picked = true
    first(w, right)
    round.queue.shift()
    if (right) round.done++
    else round.queue.push(w)
    document.getElementById("pr-fb").innerHTML = html
    document.getElementById("pr-card").classList.add(right ? "ok" : "no")
    const n = box.querySelector("[data-next]")
    n.disabled = false
    if (n.getBoundingClientRect().bottom > innerHeight) n.scrollIntoView({ block: "end", behavior: still() ? "auto" : "smooth" })      // small phones
    progress()
    say(w, fx(right ? "right" : "wrong"))
    if (right) timer = setTimeout(nextCard, wait)
    else n.focus({ preventScroll: true })
  }
  function nextCard() {
    clearTimeout(timer)
    if (!round || round.over || !round.picked) return
    if (!round.queue.length) return finish()
    drawCard()
  }
  const verdict = (right, w) => `<div class="pr-res ${right ? "ok" : "no"}">${icon(right ? "check" : "x", 17)}<span>${right ? t("rightAns") : esc(t("wrongAns", { w }))}</span></div>`
  const peek = w => `<button type="button" class="pr-peek" data-word="${esc(w.id)}"><b lang="de">${w.article ? `<span class="article-${w.article}">${w.article}</span> ` : ""}${esc(w.german)}</b> <span lang="my">${esc(w.meanings[0])}</span>${icon("chevron-right", 16)}</button>`

  // ---- Der · Die · Das ----
  function drawNoun() {
    const w = round.queue[0], hide = !!store.get().hide
    card(`<div class="pr-ask">${t("gDdd")}</div>
        <div class="pr-word" lang="de"><span class="pr-gap" id="pr-gap">___</span> ${esc(w.german)}</div>
        <div class="pr-mean${hide ? " off" : ""}" id="pr-mean" lang="my">${esc(w.meanings[0])}</div>
        <button type="button" class="pr-eye" data-eye aria-pressed="${hide}">${icon(hide ? "eye" : "eye-off", 15)}<span>${t(hide ? "showMean" : "hideMean")}</span></button>`,
      `<div class="pr-arts">${ART.map(a => `<button type="button" class="pr-art art-${a}" data-art="${a}" lang="de">${a}</button>`).join("")}</div>`)
  }
  function pickArt(a) {
    if (round.picked) return
    const w = round.queue[0], right = a === w.article, s = store.get()
    if (!(w.id in round.first)) s.art[w.article][ART.indexOf(a)]++
    const gap = document.getElementById("pr-gap"), from = box.querySelector(`[data-art="${w.article}"]`)
    fly(from, gap)
    gap.textContent = w.article
    gap.className = "pr-gap set article-" + w.article
    box.querySelectorAll(".pr-art").forEach(b => { b.classList.add(b.dataset.art === w.article ? "right" : b.dataset.art === a ? "wrong" : "dim"); b.disabled = true })
    document.getElementById("pr-mean").classList.remove("off")
    const extra = right ? "" : [ruleFor(w) && `<div class="pr-rule">${icon("lightbulb", 15)}<span>${esc(ruleFor(w))}</span></div>`,
      w.plural && w.plural !== "-" ? `<div class="pr-pl">${t("pluralWord")}: <b lang="de">die ${esc(w.plural)}</b></div>` : "",
      w.note_mm ? `<div class="pr-tip" lang="my">${esc(w.note_mm)}</div>` : ""].filter(Boolean).join("")
    settle(w, right, verdict(right, name(w)) + extra, 1500)
  }

  // ---- Lückentext ----
  // Wrong answers have the same form as the right one (same article, same ending …), but no similar meaning.
  const LITTLE = new Set("the and for with out off not you one sth etc something someone somebody oneself have get make take put into from that who".split(" "))
  const keys = new Map()
  function keyOf(w) {
    let k = keys.get(w.id)
    if (!k) {
      k = { en: new Set((w.english || []).join(" ").toLowerCase().split(/[^a-z]+/).filter(x => x.length > 2 && !LITTLE.has(x))),
        my: (w.meanings || []).map(m => m.replace(/\s*\([^)]*\)/g, "").replace(/(သည်|သော|ခြင်း|စွာ|မှု|တယ်)$/, "").trim()).filter(m => m.length > 1) }
      keys.set(w.id, k)
    }
    return k
  }
  function near(a, b, sentence) {
    const p = keyOf(a), q = keyOf(b)
    for (const x of q.en) if (p.en.has(x)) return true
    return q.my.some(m => p.my.some(n => m.includes(n) || n.includes(m)) || (sentence && m.length > 2 && sentence.includes(m)))
  }
  let gaps = null
  function wrongFor(w, g) {
    if (!gaps) { gaps = {}; eligible("luecke").forEach(id => { const r = data.luecke[id]; (gaps[r[2]] || (gaps[r[2]] = [])).push([byId.get(id), r[1]]) }) }
    const lv = CEFR.indexOf(w.cefr), low = g.de.toLowerCase(), out = []
    const take = far => { for (const [x, tok] of shuffle(gaps[g.tag].slice())) {
      if (out.length === 3) return
      const l = tok.toLowerCase()
      if (Math.abs(CEFR.indexOf(x.cefr) - lv) > far || low.includes(l) || g.tok.toLowerCase().includes(l) || l.includes(g.tok.toLowerCase()) || out.some(o => o.toLowerCase() === l) || near(w, x, g.mm)) continue
      out.push(tok)
    } }
    take(1); if (out.length < 3) take(9)
    return out
  }
  function drawGap() {
    const w = round.queue[0], g = gapOf(w)
    card(`<div class="pr-ask">${t("gGap")}</div>
        <div class="pr-sent" lang="de">${esc(g.de.slice(0, g.at))}<span class="pr-hole" id="pr-gap">&nbsp;</span>${esc(g.de.slice(g.at + g.tok.length))}</div>
        <div class="pr-mean" lang="my">${esc(g.mm)}</div>`,
      `<div class="pr-opts">${shuffle([g.tok].concat(wrongFor(w, g))).map(o => `<button type="button" class="pr-opt" data-opt="${esc(o)}" lang="de">${esc(o)}</button>`).join("")}</div>`)
  }
  function pickGap(b) {
    if (round.picked) return
    const w = round.queue[0], g = gapOf(w), right = b.dataset.opt === g.tok, hole = document.getElementById("pr-gap")
    const good = [...box.querySelectorAll(".pr-opt")].find(x => x.dataset.opt === g.tok)
    fly(good, hole)
    hole.textContent = g.tok
    hole.classList.add("set")
    box.querySelectorAll(".pr-opt").forEach(x => { x.classList.add(x === good ? "right" : x === b ? "wrong" : "dim"); x.disabled = true })
    settle(w, right, verdict(right, g.tok) + peek(w) + (!right && w.note_mm ? `<div class="pr-tip" lang="my">${esc(w.note_mm)}</div>` : ""), 2000)
  }

  // ---- Satz bauen ----
  function drawSatz() {
    const w = round.queue[0], x = satzOf(w)
    round.at = 0; round.slip = false; round.miss = 0
    let order = shuffle(x.rest.map((_, i) => i))
    if (order.every((v, i) => v === i)) order = order.slice(1).concat(order[0])
    card(`<div class="pr-ask">${t("gSatz")}</div>
        <div class="pr-mean" lang="my">${esc(x.mm)}</div>
        <div class="pr-line" id="pr-line" lang="de">${x.given.map(p => `<span class="pr-w">${esc(p)}</span>`).join(" ")} <span class="pr-hole next" id="pr-gap">&nbsp;</span></div>`,
      `<div class="pr-tiles">${order.map(i => `<button type="button" class="pr-opt pr-piece" data-piece="${esc(x.rest[i])}" lang="de">${esc(x.rest[i])}</button>`).join("")}</div>`)
  }
  function pickPiece(b) {
    if (round.picked || b.classList.contains("used")) return
    const w = round.queue[0], x = satzOf(w), want = x.rest[round.at], fb = document.getElementById("pr-fb"), gap = document.getElementById("pr-gap")
    if (b.dataset.piece !== want) {
      round.slip = true; round.miss++
      shake(b); fx("wrong")
      const tip = round.at === 0 ? "satzVerb" : x.end && b.dataset.piece === x.rest[x.rest.length - 1] ? "satzEnd" : "satzOther"
      fb.innerHTML = `<div class="pr-rule">${icon("lightbulb", 15)}<span>${t(tip)}</span></div>`
      if (round.miss > 1) { const h = [...box.querySelectorAll(".pr-piece:not(.used)")].find(p => p.dataset.piece === want); if (h) h.classList.add("hint") }
      return
    }
    round.miss = 0
    box.querySelectorAll(".pr-piece.hint").forEach(p => p.classList.remove("hint"))
    fly(b, gap)
    b.classList.add("used"); b.disabled = true
    const verb = round.at === 0 || (x.end && round.at === x.rest.length - 1), done = ++round.at === x.rest.length
    gap.insertAdjacentHTML("beforebegin", `<span class="pr-w new${verb ? " verb" : ""}">${esc(want)}${done ? "." : ""}</span> `)
    if (!done) { fx("tap"); return }
    gap.remove()
    settle(w, !round.slip, `<div class="pr-res ${round.slip ? "back" : "ok"}">${icon(round.slip ? "repeat" : "check", 17)}<span>${t(round.slip ? "satzAgain" : "rightAns")}</span></div>${peek(w)}`, 2300)
  }

  // ---- Wort-Bau ----
  function drawBau() {
    const w = round.queue[0], p = partsOf(w)
    round.slip = false
    const all = shuffle([...eligible("bau")]), bad = []
    for (let i = 0; bad.length < 2 && i < all.length; i++) {
      const q = partsOf(byId.get(all[i])), x = bad.length ? q.b : q.a
      if ([p.a, p.b].concat(bad).some(y => y === x || y.german === x.german || near(y, x)) || near(w, x) || w.german.toLowerCase().includes(x.german.toLowerCase())) continue
      bad.push(x)
    }
    const slot = k => `<span class="pr-slot" id="pr-s${k}">?</span>`
    card(`<div class="pr-ask">${t("gBau")}</div>
        <div class="pr-mean big" lang="my">${esc(w.meanings[0])}</div>
        <div class="pr-eq" id="pr-eq" lang="de">${slot("a")}<i>+</i>${slot("b")}</div>`,
      `<div class="pr-opts">${shuffle([p.a, p.b].concat(bad)).map(x => `<button type="button" class="pr-opt" data-part="${esc(x.id)}" lang="de">${esc(x.german)}</button>`).join("")}</div>`)
  }
  function pickPart(b) {
    if (round.picked) return
    const w = round.queue[0], p = partsOf(w), k = b.dataset.part === p.a.id ? "a" : b.dataset.part === p.b.id ? "b" : ""
    if (!k) {
      round.slip = true
      shake(b); fx("wrong"); b.classList.add("dim"); b.disabled = true
      document.getElementById("pr-fb").innerHTML = `<div class="pr-rule">${icon("lightbulb", 15)}<span>${t("bauHint")}</span></div>`
      return
    }
    const slot = document.getElementById("pr-s" + k)
    fly(b, slot)
    slot.textContent = p[k].german; slot.classList.add("set")
    b.classList.add("right"); b.disabled = true
    if (box.querySelectorAll(".pr-slot.set").length < 2) { fx("tap"); return }
    box.querySelectorAll(".pr-opt:not(.right)").forEach(x => { x.classList.add("dim"); x.disabled = true })
    if (p.link) document.querySelector("#pr-eq i").insertAdjacentHTML("afterend", `<em>${esc(p.link)}</em><i>+</i>`)
    document.getElementById("pr-eq").insertAdjacentHTML("afterend", `<div class="pr-word made" lang="de"><span class="article-${w.article}">${w.article}</span> ${esc(w.german)}</div>`)
    const part = x => `<div class="pr-pl"><b lang="de">${x.article ? x.article + " " : ""}${esc(x.german)}</b> <span lang="my">${esc(x.meanings.slice(0, 2).join("၊ "))}</span></div>`
    settle(w, !round.slip, part(p.a) + part(p.b) + `<div class="pr-rule">${icon("lightbulb", 15)}<span>${t("bauRule", { h: `<b lang="de">${name(p.b)}</b>`, w: `<b lang="de">${name(w)}</b>` })}</span></div>`, 4200)
  }

  // ---- Wort-Match ----
  const clash = (a, b) => a.german.toLowerCase() === b.german.toLowerCase() || (a.meanings || []).some(m => (b.meanings || []).includes(m)) || (a.english || []).some(m => (b.english || []).includes(m))
  function makeBoards() {
    const B = [[], []], spare = []
    const put = w => { const b = B.find(x => x.length < 5 && !x.some(y => clash(w, y))); if (b) b.push(w); return !!b }
    round.list.forEach(w => { if (!put(w)) spare.push(w) })
    if (spare.length) {
      const ok = eligible("match"), used = new Set(round.list.map(w => w.id)), lv = levelOf(store.get().last.level || LEVELS[0])
      for (const w of shuffle(words.filter(x => ok.has(x.id) && !used.has(x.id) && lv(x)))) { if (B[0].length + B[1].length >= round.list.length) break; put(w) }
    }
    round.boards = B.filter(b => b.length)
    round.list = round.boards.flat()
    round.at = 0
    setBoard()
  }
  function setBoard() {
    const b = round.boards[round.at]
    round.left = shuffle(b.slice()); round.rightCol = shuffle(b.slice()); round.gone = new Set(); round.sel = null
  }
  function drawBoard() {
    const tile = (w, side) => `<button type="button" class="pr-tile${round.gone.has(w.id) ? " gone" : ""}" data-side="${side}" data-id="${esc(w.id)}" ${round.gone.has(w.id) ? "disabled" : ""} lang="${side === "de" ? "de" : "my"}">${side === "de" ? (w.article ? `<span class="article-${w.article}">${w.article}</span> ` : "") + esc(w.german) : esc(w.meanings[0])}</button>`
    frame(`${round.note ? `<div class="pr-note">${esc(round.note)}</div>` : ""}
      <div class="pr-mhead"><span>${t("matchHelp")}</span><span class="pr-combo" id="pr-combo"></span></div>
      <div class="pr-board">${round.left.map((w, i) => tile(w, "de") + tile(round.rightCol[i], "my")).join("")}</div>`)
    progress()
  }
  function tapTile(b) {
    const id = b.dataset.id, side = b.dataset.side, sel = round.sel
    if (!sel || sel.side === side) {
      if (side === "de") say(byId.get(id)); else fx("tap")
      if (sel) sel.b.classList.remove("sel")
      if (sel && sel.b === b) { round.sel = null; return }
      b.classList.add("sel"); round.sel = { id, side, b }
      return
    }
    sel.b.classList.remove("sel"); round.sel = null
    const combo = document.getElementById("pr-combo")
    if (sel.id !== id) {
      const w = byId.get(side === "de" ? id : sel.id)
      first(w, false)
      round.combo = 0; combo.textContent = ""
      shake(b, sel.b); fx("wrong")
      return
    }
    const w = byId.get(id)
    first(w, true)
    round.gone.add(id); round.done++; round.combo++
    round.best = Math.max(round.best, round.combo)
    combo.textContent = round.combo > 1 ? "Combo ×" + round.combo : ""
    combo.classList.remove("pop"); void combo.offsetWidth; combo.classList.add("pop")
    const wait = fx("combo", round.combo)
    if (side === "de") say(w, wait)
    const r1 = b.getBoundingClientRect(), r2 = sel.b.getBoundingClientRect()
    ;[[b, r1, r2], [sel.b, r2, r1]].forEach(([x, p, q]) => {                      // the two move together and melt away
      if (!still() && x.animate) {
        const dx = (q.left - p.left) / 2, dy = (q.top - p.top) / 2
        x.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(1.04)`, opacity: 0.95, offset: 0.55 }, { transform: `translate(${dx}px, ${dy}px) scale(0.75)`, opacity: 0 }], { duration: 430, easing: "ease-in-out" })
      }
      x.classList.add("gone"); x.disabled = true
    })
    progress()
    if (round.gone.size === round.boards[round.at].length) {
      timer = setTimeout(() => {
        if (!round) return
        if (++round.at >= round.boards.length) return finish()
        setBoard(); drawBoard()
        const c = document.getElementById("pr-combo"); if (round.combo > 1) c.textContent = "Combo ×" + round.combo
      }, 650)
    }
  }

  // ---- end of the round ----
  function finish() {
    round.over = true
    round.fresh = true
    const ok = round.list.filter(w => round.first[w.id]).length, all = round.list.length, r = store.get().res, o = r[round.game]
    r[round.game] = { last: [ok, all], best: o && o.best[0] / o.best[1] > ok / all ? o.best : [ok, all] }
    store.save()
    A.finishDay()
    fx("end", ok === all)
    summary()
  }
  // the score counts up, the ring fills, and a round without a mistake throws ice sparkles
  function celebrate(ok, all) {
    const n = document.getElementById("pr-count")
    if (still()) return
    const t0 = performance.now(), ms = 300 + ok * 60
    const step = now => { const p = Math.max(0, Math.min(1, (now - t0) / ms)); n.textContent = Math.round(ok * p); if (p < 1 && n.isConnected) requestAnimationFrame(step); else n.textContent = ok }
    requestAnimationFrame(step)
    if (ok < all) return
    const at = document.getElementById("pr-sum")
    for (let i = 0; i < 22; i++) {
      const c = document.createElement("i"), a = Math.random() * Math.PI * 2, d = 90 + Math.random() * 120
      c.className = "pr-ice"; c.setAttribute("aria-hidden", "true")
      c.style.cssText = `--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d * 0.8)}px;--r:${Math.round(Math.random() * 360)}deg;--s:${(0.6 + Math.random() * 0.9).toFixed(2)};animation-delay:${(0.35 + Math.random() * 0.35).toFixed(2)}s`
      at.appendChild(c); setTimeout(() => c.remove(), 2400)
    }
  }
  function summary() {
    const all = round.list.length, ok = round.list.filter(w => round.first[w.id]).length, miss = round.list.filter(w => round.first[w.id] === false), wk = A.week()
    title.textContent = gameName()
    frame(`<div class="pr-card pr-sum" tabindex="-1" id="pr-sum">
        ${ring(ok / all, 132, `<b id="pr-count">${ok}</b><small>/ ${all}</small>`, "big")}
        <div class="pr-ask">${t("firstTry")}</div>
        ${round.best > 2 ? `<div class="pr-pl">Combo ×${round.best}</div>` : ""}
        ${miss.length ? "" : `<div class="pr-res ok">${icon("check", 17)}<span>${t("allRight")}</span></div>`}
        ${round.up.length ? `<div class="pr-pl">${t(round.up.length === 1 ? "upOne" : "upMany", { n: round.up.length })}</div>` : ""}
        ${round.sat.length ? `<div class="pr-pl"><em lang="de">sitzt</em>: <b lang="de">${round.sat.map(w => esc(name(w))).join(", ")}</b></div>` : ""}
        <div class="pr-pl">${wk.count} / ${A.goal()} ${t(wk.count >= A.goal() ? "goalDone" : "goalDays")}</div>
      </div>
      ${miss.length ? `<div class="pr-label">${t("lookAgain")}</div><div class="pr-miss">${miss.map(w => `<button type="button" class="pr-row" data-word="${esc(w.id)}"><span><b lang="de">${w.article ? `<span class="article-${w.article}">${w.article}</span> ` : ""}${esc(w.german)}</b><small lang="my">${esc(w.meanings[0])}</small></span>${icon("chevron-right", 18)}</button>`).join("")}</div>` : ""}
      <button type="button" class="sheet-apply" data-again>${t("playAgain")}</button>
      <button type="button" class="settings-action-btn pr-back" data-hub>${t("done")}</button>`)
    box.parentNode.scrollTop = 0
    if (round.fresh) { round.fresh = false; celebrate(ok, all) }
  }
  box.addEventListener("click", e => {
    const b = e.target.closest("button")
    if (!b || !round || b.disabled) return
    if (b.dataset.art) pickArt(b.dataset.art)
    else if ("opt" in b.dataset) pickGap(b)
    else if ("piece" in b.dataset) pickPiece(b)
    else if (b.dataset.part) pickPart(b)
    else if ("next" in b.dataset) nextCard()
    else if ("eye" in b.dataset) { const s = store.get(); s.hide = !s.hide; store.save(); if (!round.picked) drawNoun(); else { b.querySelector("span").textContent = t(s.hide ? "showMean" : "hideMean") } }
    else if (b.dataset.side) tapTile(b)
    else if (b.dataset.word) { clearTimeout(timer); const w = byId.get(b.dataset.word); if (w) A.openWord(w) }
    else if ("again" in b.dataset) begin(round.game, true, round.only)
    else if ("hub" in b.dataset) A.back()
  })

  return { hub: renderHub, play: renderPlay, eligible: g => eligible(g).size, rules: () => { ruleFor(words[0]); return rules },
    check: { gapOf, satzOf, partsOf, wrongFor, ids: g => [...eligible(g)], ready: () => !!data } }
}
