// ===== PRACTICE (0.10.0) =====
// Loaded only when the Practice page is opened (see app.js). Two games: "ddd" = Der · Die · Das, "match" = Wort-Match.
// Progress is kept per game and word: [step 0–3, day of the last right answer, missed last time]. Step 3 = "sitzt".
window.wtPractice = function (A) {
  "use strict"
  const { t, num, icon, esc, byId, words } = A
  const ROUND = 10, AGAIN = 21        // a word that "sitzt" is asked again after 21 days
  const hub = document.getElementById("pr-hub"), box = document.getElementById("pr-play")
  const title = document.getElementById("play-title"), soundBtn = document.getElementById("play-sound")
  const GAMES = [["ddd", "Der · Die · Das", "gDdd", "tag"], ["match", "Wort-Match", "gMatch", "shuffle"]]
  const LEVELS = ["A1–A2", "A1", "A2", "B1", "B2", "C1", "C2"]
  const store = A.store
  let round = null, timer = null, cats = null

  // ---- which words fit a game ----
  // the same thing with two correct articles (der/das Laptop), and nouns that change like adjectives (der/die Angeklagte)
  const TWO = new Set("teil virus coronavirus computervirus e-mail mail sms liter meter laptop event radar blog gummi filter cola yoga link silvester pack joghurt ketchup kaugummi bonbon poster dschungel curry barock gulasch keks spray essay podcast account match sims sakko triangel pyjama knäuel primat marzipan parka tattoo terminal techtelmechtel zölibat zepter toto python prospekt pflichtteil nougat nutella mousse mündel lampion lasso kosovo khaki juwel iglu hektar gelee dotter dispens cartoon biotop baguette aquädukt aspirin abscheu hood puder pub quader carport".split(" "))
  const LIKE_ADJ = new Set("grüne abgeordnete bundestagsabgeordnete landtagsabgeordnete erziehungsberechtigte jugendliche erwachsene angeklagte angestellte bekannte verwandte deutsche kranke arbeitslose reisende verletzte tote fremde selbstständige selbständige vorsitzende studierende gefangene obdachlose verdächtige behinderte beteiligte betroffene verlobte geliebte freiwillige angehörige heilige jüngste älteste elfte".split(" "))
  const rude = w => /vulg|derb/i.test(w.register || "")
  const fits = {}
  function eligible(game) {
    if (fits[game]) return fits[game]
    const s = new Set()
    if (game === "ddd") {
      const arts = new Map()
      words.forEach(w => { if (w.type === "noun") { const k = w.german.toLowerCase(); arts.set(k, (arts.get(k) || new Set()).add(w.article || "-")) } })
      words.forEach(w => {
        const k = w.german.toLowerCase()
        if (w.type === "noun" && w.article && !w.pluralOnly && !w.noArticle && w.meanings && !rude(w) && arts.get(k).size === 1 && !TWO.has(k) && !LIKE_ADJ.has(k)) s.add(w.id)
      })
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
  function pool(src) {
    const s = store.get()
    if (src === "again") return A.lookedUp()
    if (src === "saved") return A.saved()
    if (src === "recent") return A.recent()
    if (src === "cat") { const c = cats && cats.find(x => x.id === s.last.cat); return c ? c.words.map(i => byId.get(i)).filter(Boolean) : [] }
    return words.filter(levelOf(s.last.level || LEVELS[0]))
  }
  function sourceName(src) {
    const s = store.get()
    if (src === "cat") { const c = cats && cats.find(x => x.id === s.last.cat); return c ? (window.wtLang() === "my" ? c.my : c.de) : t("categories") }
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
  function pickRound(game) {
    const ok = eligible(game), src = currentSource(), own = pool(src).filter(w => ok.has(w.id))
    const a = choose(game, own, ROUND), have = new Set(a.map(w => w.id))
    const level = store.get().last.level || LEVELS[0]
    let b = []
    if (a.length < ROUND) b = choose(game, words.filter(w => levelOf(level)(w) && ok.has(w.id) && !have.has(w.id)), ROUND - a.length)
    const note = b.length && src !== "level" ? (a.length ? t("topUp", { a: a.length, s: sourceName(src), b: b.length, l: level }) : t("topAll", { s: sourceName(src), l: level })) : ""
    return { list: shuffle(a.concat(b)), note }
  }

  // ---- progress ----
  function answer(game, id, right) {
    const s = store.get(), g = s.w[game] || (s.w[game] = {}), r = g[id] || [0, -1, 0], today = A.day(), before = r[0]
    if (right) { if (r[1] !== today) { r[0] = Math.min(3, r[0] + 1); r[1] = today } r[2] = 0 }
    else { r[0] = Math.max(0, r[0] - 1); r[2] = 1 }
    g[id] = r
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

  // ---- hub ----
  function renderHub() {
    clearTimeout(timer)
    round = null
    if (!cats) A.categories().then(c => { cats = c || []; if (A.page() === "practice") renderHub() }).catch(() => { cats = [] })
    const s = store.get(), week = A.week(), tot = totals(), src = currentSource(), names = t("weekDays").split(" ")
    const keep = hub.querySelector(".pr-src"), x = keep ? keep.scrollLeft : 0
    const srcs = [["again", t("srcAgain"), A.lookedUp().length], ["saved", t("saved"), A.saved().length], ["recent", t("recent"), A.recent().length], ["level", t("level")], ["cat", t("categories")]]
    const last = GAMES.find(g => g[0] === s.last.game) || GAMES[0]
    hub.innerHTML = `
      <section class="pr-box pr-week">
        <div class="pr-goal"><b>${week.count} / ${A.goal}</b> <span>${t(week.count >= A.goal ? "goalDone" : "goalDays")}</span></div>
        <div class="pr-days">${names.map((n, i) => `<span class="pr-day${week.days[i] ? " on" : ""}${i === week.today ? " now" : ""}"><i>${week.days[i] ? icon("check", 14) : ""}</i><small>${n}</small></span>`).join("")}</div>
        <div class="pr-tot"><span><b>${num(tot.sits)}</b> <em lang="de">sitzt</em> <small>${t("sitsSub")}</small></span><span><b>${num(tot.learn)}</b> <em lang="de">lernen</em> <small>${t("learnSub")}</small></span></div>
      </section>
      <button type="button" class="sheet-apply pr-start" data-start="${last[0]}"><span>${t("start10")}</span><small>${last[1]} · ${esc(sourceName(src))}</small></button>
      <div class="pr-label" id="pr-src-label">${t("wordsFrom")}</div>
      <div class="pr-src" role="group" aria-labelledby="pr-src-label">${srcs.map(([k, n, c]) => `<button type="button" class="filter-chip${k === src ? " active" : ""}" data-src="${k}" aria-pressed="${k === src}">${esc(n)}${c === undefined ? "" : ` <span class="pr-n">${c}</span>`}</button>`).join("")}</div>
      ${src === "level" ? `<div class="pr-sub" role="group" aria-label="${t("level")}">${LEVELS.map(l => { const on = l === (s.last.level || LEVELS[0]); return `<button type="button" class="filter-chip${on ? " active" : ""}" data-level="${l}" aria-pressed="${on}">${l}</button>` }).join("")}</div>` : ""}
      ${src === "cat" ? `<div class="pr-sub pr-cats" role="group" aria-label="${t("categories")}">${(cats || []).map(c => `<button type="button" class="filter-chip${c.id === s.last.cat ? " active" : ""}" data-cat="${esc(c.id)}" aria-pressed="${c.id === s.last.cat}">${esc(window.wtLang() === "my" ? c.my : c.de)}</button>`).join("")}</div>` : ""}
      ${src === "again" && !A.lookedUp().length ? `<div class="pr-hint">${t("againHint")}</div>` : ""}
      <div class="pr-label">${t("chooseGame")}</div>
      <div class="pr-games">${GAMES.map(g => { const q = totals(g[0]); return `<button type="button" class="pr-game" data-start="${g[0]}"><span class="pr-gi">${icon(g[3], 20)}</span><span class="pr-gt"><b lang="de">${g[1]}</b><small>${t(g[2])}</small></span>${q.sits + q.learn ? `<span class="pr-gn">${num(q.sits)} <em lang="de">sitzt</em></span>` : ""}</button>` }).join("")}</div>`
    const row = hub.querySelector(".pr-src")
    row.scrollLeft = x
    if (!keep) { const on = row.querySelector(".active"); if (on) row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - 40) }
  }
  hub.addEventListener("click", e => {
    const b = e.target.closest("button")
    if (!b) return
    const s = store.get()
    if (b.dataset.start) { s.last.game = b.dataset.start; store.save(); begin(b.dataset.start); return }
    if (b.dataset.src) { s.last.src = b.dataset.src; if (b.dataset.src === "cat" && !s.last.cat && cats && cats[0]) s.last.cat = cats[0].id }
    else if (b.dataset.level) s.last.level = b.dataset.level
    else if (b.dataset.cat) s.last.cat = b.dataset.cat
    else return
    store.save(); renderHub()
    const k = Object.keys(b.dataset)[0], again = [...hub.querySelectorAll(`[data-${k}]`)].find(x => x.dataset[k] === b.dataset[k])
    if (again) again.focus({ preventScroll: true })          // the page was drawn again: keep the keyboard where it was
  })

  // ---- round ----
  function begin(game, again) {
    const p = pickRound(game)
    if (p.list.length < 5) { A.toast(t("tooFew")); return }
    round = { game, note: p.note, list: p.list, queue: p.list.slice(), first: {}, up: [], sat: [], done: 0, over: false, combo: 0, best: 0 }
    if (game === "match") makeBoards()
    if (!again) A.open("play")
    renderPlay()
  }
  const gameName = () => GAMES.find(g => g[0] === round.game)[1]
  const name = w => (w.article ? w.article + " " : "") + w.german
  const say = w => { if (store.get().sound !== false) A.say(w) }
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
  }
  soundBtn.addEventListener("click", () => { const s = store.get(); s.sound = s.sound === false; store.save(); if (!s.sound) A.hush(); drawSound() })
  function renderPlay() {
    clearTimeout(timer)
    if (!round) return false
    drawSound()
    if (round.over) summary()
    else if (round.game === "ddd") drawNoun()
    else drawBoard()
    return true
  }

  // ---- Der · Die · Das ----
  function drawNoun() {
    const w = round.queue[0], hide = !!store.get().hide
    round.picked = null
    frame(`${round.note ? `<div class="pr-note">${esc(round.note)}</div>` : ""}
      <div class="pr-card" id="pr-card">
        <div class="pr-ask">${t("gDdd")}</div>
        <div class="pr-word" lang="de"><span class="pr-gap" id="pr-gap">___</span> ${esc(w.german)}</div>
        <div class="pr-mean${hide ? " off" : ""}" id="pr-mean" lang="my">${esc(w.meanings[0])}</div>
        <button type="button" class="pr-eye" data-eye aria-pressed="${hide}">${icon(hide ? "eye" : "eye-off", 15)}<span>${t(hide ? "showMean" : "hideMean")}</span></button>
        <div class="pr-fb" id="pr-fb" aria-live="polite"></div>
      </div>
      <div class="pr-arts">${["der", "die", "das"].map(a => `<button type="button" class="pr-art art-${a}" data-art="${a}" lang="de">${a}</button>`).join("")}</div>
      <button type="button" class="sheet-apply pr-next" data-next disabled>${t("next")}</button>`)
    progress()
  }
  function pickArt(a) {
    if (round.picked) return
    const w = round.queue[0], right = a === w.article
    round.picked = a
    first(w, right)
    round.queue.shift()
    if (right) round.done++
    else round.queue.push(w)
    box.querySelectorAll(".pr-art").forEach(b => { b.classList.add(b.dataset.art === w.article ? "right" : b.dataset.art === a ? "wrong" : "dim"); b.disabled = true })
    const gap = document.getElementById("pr-gap")
    gap.textContent = w.article
    gap.className = "pr-gap set article-" + w.article
    document.getElementById("pr-mean").classList.remove("off")
    const extra = right ? "" : [ruleFor(w) && `<div class="pr-rule">${icon("lightbulb", 15)}<span>${esc(ruleFor(w))}</span></div>`,
      w.plural && w.plural !== "-" ? `<div class="pr-pl">${t("pluralWord")}: <b lang="de">die ${esc(w.plural)}</b></div>` : "",
      w.note_mm ? `<div class="pr-tip" lang="my">${esc(w.note_mm)}</div>` : ""].filter(Boolean).join("")
    document.getElementById("pr-fb").innerHTML = `<div class="pr-res ${right ? "ok" : "no"}">${icon(right ? "check" : "x", 17)}<span>${right ? t("rightAns") : esc(t("wrongAns", { w: name(w) }))}</span></div>${extra}`
    document.getElementById("pr-card").classList.add(right ? "ok" : "no")
    const n = box.querySelector("[data-next]")
    n.disabled = false
    progress()
    say(w)
    if (right) timer = setTimeout(nextNoun, 1500)
    else n.focus({ preventScroll: true })
  }
  function nextNoun() {
    clearTimeout(timer)
    if (!round || round.over || !round.picked) return
    if (!round.queue.length) return finish()
    drawNoun()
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
    if (side === "de") say(byId.get(id))
    if (!sel || sel.side === side) {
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
      ;[b, sel.b].forEach(x => { x.classList.remove("bad"); void x.offsetWidth; x.classList.add("bad"); setTimeout(() => x.classList.remove("bad"), 450) })
      return
    }
    const w = byId.get(id)
    first(w, true)
    round.gone.add(id); round.done++; round.combo++
    round.best = Math.max(round.best, round.combo)
    combo.textContent = round.combo > 1 ? "Combo ×" + round.combo : ""
    combo.classList.remove("pop"); void combo.offsetWidth; combo.classList.add("pop")
    ;[b, sel.b].forEach(x => { x.classList.add("gone"); x.disabled = true })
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
    round.goalNow = A.finishDay()
    summary()
  }
  function summary() {
    const all = round.list.length, ok = round.list.filter(w => round.first[w.id]).length, miss = round.list.filter(w => round.first[w.id] === false), wk = A.week()
    title.textContent = gameName()
    frame(`<div class="pr-card pr-sum" tabindex="-1" id="pr-sum">
        <div class="pr-score">${ok}<small> / ${all}</small></div>
        <div class="pr-ask">${t("firstTry")}</div>
        ${round.best > 2 ? `<div class="pr-pl">Combo ×${round.best}</div>` : ""}
        ${miss.length ? "" : `<div class="pr-res ok">${icon("check", 17)}<span>${t("allRight")}</span></div>`}
        ${round.up.length ? `<div class="pr-pl">${t(round.up.length === 1 ? "upOne" : "upMany", { n: round.up.length })}</div>` : ""}
        ${round.sat.length ? `<div class="pr-pl"><em lang="de">sitzt</em>: <b lang="de">${round.sat.map(w => esc(name(w))).join(", ")}</b></div>` : ""}
        <div class="pr-pl">${wk.count} / ${A.goal} ${t(wk.count >= A.goal ? "goalDone" : "goalDays")}</div>
      </div>
      ${miss.length ? `<div class="pr-label">${t("lookAgain")}</div><div class="pr-miss">${miss.map(w => `<button type="button" class="pr-row" data-word="${esc(w.id)}"><span><b lang="de">${w.article ? `<span class="article-${w.article}">${w.article}</span> ` : ""}${esc(w.german)}</b><small lang="my">${esc(w.meanings[0])}</small></span>${icon("chevron-right", 18)}</button>`).join("")}</div>` : ""}
      <button type="button" class="sheet-apply" data-again>${t("playAgain")}</button>
      <button type="button" class="settings-action-btn pr-back" data-hub>${t("done")}</button>`)
    box.parentNode.scrollTop = 0
  }
  box.addEventListener("click", e => {
    const b = e.target.closest("button")
    if (!b || !round || b.disabled) return
    if (b.dataset.art) pickArt(b.dataset.art)
    else if ("next" in b.dataset) nextNoun()
    else if ("eye" in b.dataset) { const s = store.get(); s.hide = !s.hide; store.save(); if (!round.picked) drawNoun(); else { b.querySelector("span").textContent = t(s.hide ? "showMean" : "hideMean") } }
    else if (b.dataset.side) tapTile(b)
    else if (b.dataset.word) { const w = byId.get(b.dataset.word); if (w) A.openWord(w) }
    else if ("again" in b.dataset) begin(round.game, true)
    else if ("hub" in b.dataset) A.back()
  })

  return { hub: renderHub, play: renderPlay, eligible: g => eligible(g).size, rules: () => { ruleFor(words[0]); return rules } }
}
