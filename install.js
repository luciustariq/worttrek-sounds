// WortTrek install prompt — a bottom banner on every device that isn't already running the installed app.
//  • Android / Chromium (Chrome, Edge, Samsung Internet): real "Install" button (beforeinstallprompt)
//  • iPhone / iPad (Safari has no install API): shows "Share → Add to Home Screen" steps
//  • Firefox on Android and other mobile browsers without the API: shows menu instructions
// Hidden when already installed, after "X" (comes back after DISMISS_DAYS), and after "Already installed".
(function () {
  "use strict"
  var T = window.wtT || function (k) { return k }

  var DISMISS_DAYS = 7          // how long the X hides the banner
  var SHOW_DELAY   = 2500       // ms after page load before the banner slides up
  var K_DISMISSED  = "wt_install_dismissed"
  var K_NEVER      = "wt_install_never"

  function get(k)    { try { return localStorage.getItem(k) } catch (e) { return null } }
  function set(k, v) { try { localStorage.setItem(k, v) } catch (e) {} }

  function isStandalone() {
    var mm = window.matchMedia
    return (mm && (mm("(display-mode: standalone)").matches ||
                   mm("(display-mode: fullscreen)").matches ||
                   mm("(display-mode: minimal-ui)").matches)) ||
           window.navigator.standalone === true               // iOS home-screen app
  }


  // ===== 0.7.6: IN-APP BROWSER POP-UP =====
  // Facebook / Messenger / Instagram / Line / Telegram / WeChat / Snapchat / TikTok open links in their own
  // browser, which cannot install a web app. Show a friendly card that sends people to Chrome / Safari.
  var K_IAB_SESSION = "wt_iab_dismissed"
  var K_IAB_NEVER   = "wt_iab_never"
  var iabUA = navigator.userAgent || ""
  var iabIsInApp = /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|Telegram|MicroMessenger|Snapchat|TikTok/i.test(iabUA)
  var iabIsIOS = /iPad|iPhone|iPod/.test(iabUA) || (/Macintosh/.test(iabUA) && navigator.maxTouchPoints > 1)
  var iabIsAndroid = /Android/i.test(iabUA)
  function sget(k) { try { return sessionStorage.getItem(k) } catch (e) { return null } }
  function sset(k, v) { try { sessionStorage.setItem(k, v) } catch (e) {} }
  var iabApplicable = iabIsInApp && (iabIsIOS || iabIsAndroid) && !isStandalone() &&
                      sget(K_IAB_SESSION) !== "1" && get(K_IAB_NEVER) !== "1"
  if (iabApplicable) { runInAppModal(); return }   // the bottom install banner stays off while this applies

  function runInAppModal() {
    var ICO = function (body, cls) {
      return '<svg class="ico ' + (cls || "") + '" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>'
    }
    var I_EXT  = ICO('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>')
    var I_COPY = ICO('<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>')
    var I_OK   = ICO('<path d="M20 6 9 17l-5-5"/>')
    var I_X    = ICO('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>')
    var android = !iabIsIOS
    var browser = android ? "Chrome" : "Safari"
    var app = /Instagram/i.test(iabUA) ? "Instagram" : /MicroMessenger/i.test(iabUA) ? "WeChat" :
              /Telegram/i.test(iabUA) ? "Telegram" : /Line\//i.test(iabUA) ? "Line" : /Snapchat/i.test(iabUA) ? "Snapchat" :
              /TikTok/i.test(iabUA) ? "TikTok" : /Messenger/i.test(iabUA) ? "Messenger" : "Facebook"

    function intentUrl() {
      var proto = location.protocol === "http:" ? "http" : "https"
      var rest = location.host + location.pathname + location.search
      return "intent://" + rest + "#Intent;scheme=" + proto + ";package=com.android.chrome;S.browser_fallback_url=" +
             encodeURIComponent(location.href) + ";end"
    }
    var canIntent = android && iabIsAndroid && /^https?:$/.test(location.protocol) &&
                    !/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname)

    var steps = android
      ? '<li><span class="iab-n">1</span><span>Tap <b>⋮</b> at the top right<br><span lang="my">ညာဘက်အပေါ် <b>⋮</b> ကိုနှိပ်ပါ</span></span></li>' +
        '<li><span class="iab-n">2</span><span>Tap <b>Open in external browser</b> (or <b>Open in Chrome</b>)<br><span lang="my"><b>Open in external browser</b> ကိုရွေးပါ</span></span></li>'
      : '<li><span class="iab-n">1</span><span>Tap <b>⋯</b> or the <b>Safari / Compass</b> icon in the corner (top or bottom right)<br><span lang="my">ညာဘက်ထောင့် (အပေါ် သို့မဟုတ် အောက်) ရှိ <b>⋯</b> (သို့) <b>Safari</b> icon ကိုနှိပ်ပါ</span></span></li>' +
        '<li><span class="iab-n">2</span><span>Tap <b>Open in external browser</b> (Safari), then <b>Share → Add to Home Screen</b><br><span lang="my"><b>Open in external browser</b> (Safari) ကိုရွေးပြီး <b>Share → Add to Home Screen</b> နှိပ်ပါ</span></span></li>'

    var copyBtn = '<button type="button" class="iab-btn ' + (android ? "iab-secondary" : "iab-primary") + '" id="iab-copy">' + I_COPY +
                  '<span id="iab-copy-label">Copy link · <span lang="my">Link ကူးရန်</span></span></button>'
    var openBtn = android
      ? '<a class="iab-btn iab-primary" id="iab-open" href="' + (canIntent ? intentUrl().replace(/"/g, "&quot;") : location.href.replace(/"/g, "&quot;")) + '">' + I_EXT + '<span>Open in Chrome</span></a>'
      : ""

    var wrap = document.createElement("div")
    wrap.className = "iab-backdrop"
    wrap.id = "iab-modal"
    wrap.innerHTML =
      '<div class="iab-card" role="dialog" aria-modal="true" aria-labelledby="iab-title" aria-describedby="iab-sub">' +
        '<button type="button" class="iab-x" id="iab-x" aria-label="Close">' + I_X + '</button>' +
        '<img class="iab-icon" src="icons/icon-192.png" alt="" width="56" height="56">' +
        '<h2 class="iab-title" id="iab-title">Open in ' + browser + ' to Install</h2>' +
        '<p class="iab-sub" id="iab-sub"><span lang="my">' + app + ' Browser ထဲကနေ App အဖြစ် Install လုပ်လို့မရပါဘူး။ ' + browser + ' နဲ့ ဖွင့်ပြီး Install လုပ်ပါ။</span><br>' +
          'The ' + app + ' browser can’t install apps. Open WortTrek in ' + browser + ' to use it offline.</p>' +
        '<div class="iab-actions">' + openBtn + copyBtn + '</div>' +
        '<ol class="iab-steps">' + steps + '</ol>' +
        '<button type="button" class="iab-continue" id="iab-continue">Continue here anyway · <span lang="my">ဒီမှာပဲ ဆက်သုံးမည်</span></button>' +
        '<label class="iab-never"><input type="checkbox" id="iab-never"> Don’t show again · <span lang="my">ထပ်မပြပါနဲ့</span></label>' +
      '</div>'

    var lastFocus = null
    function close() {
      if (document.getElementById("iab-never").checked) set(K_IAB_NEVER, "1")
      sset(K_IAB_SESSION, "1")
      wrap.classList.remove("show")
      document.removeEventListener("keydown", onKey)
      setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap) }, 260)
      if (lastFocus && lastFocus.focus) try { lastFocus.focus() } catch (e) {}
    }
    function onKey(e) { if (e.key === "Escape") close() }

    function copied() {
      var lbl = document.getElementById("iab-copy-label")
      var btn = document.getElementById("iab-copy")
      btn.classList.add("done")
      btn.firstChild.outerHTML = I_OK
      lbl.innerHTML = (android ? "Link copied" : "Copied!") + ' · <span lang="my">ကူးပြီးပါပြီ</span>'
      setTimeout(function () {
        if (!btn.isConnected) return
        btn.classList.remove("done")
        btn.firstChild.outerHTML = I_COPY
        lbl.innerHTML = 'Copy link · <span lang="my">Link ကူးရန်</span>'
      }, 2200)
    }
    function fallbackCopy(text) {
      var ta = document.createElement("textarea")
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; ta.style.top = "0"
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length)
      var ok = false
      try { ok = document.execCommand("copy") } catch (e) {}
      document.body.removeChild(ta)
      if (ok) copied()
      else window.prompt("Copy this link · Link ကိုကူးပါ", text)
    }
    function copy() {
      var text = location.href
      if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(copied, function () { fallbackCopy(text) })
      } else fallbackCopy(text)
    }

    function open() {
      if (document.getElementById("iab-modal")) return
      lastFocus = document.activeElement
      document.body.appendChild(wrap)
      wrap.addEventListener("click", function (e) { if (e.target === wrap) close() })
      document.getElementById("iab-x").addEventListener("click", close)
      document.getElementById("iab-continue").addEventListener("click", close)
      document.getElementById("iab-copy").addEventListener("click", copy)
      var ob = document.getElementById("iab-open")
      if (ob && !canIntent) ob.addEventListener("click", function (e) { e.preventDefault(); copy() })  // localhost / non-Android: copy instead
      document.addEventListener("keydown", onKey)
      requestAnimationFrame(function () { requestAnimationFrame(function () { wrap.classList.add("show") }) })
      var first = document.getElementById(android ? "iab-open" : "iab-copy")
      try { first.focus({ preventScroll: true }) } catch (e) {}
    }

    // wait for the first-load splash to finish, then a short pause, so the card never covers it
    function splashUp() {
      var c = document.documentElement.classList
      return c.contains("wt-first-load") || c.contains("wt-peek")
    }
    function waitSplash() {
      if (!splashUp()) { setTimeout(open, 350); return }
      if (!window.MutationObserver) { var t = setInterval(function () { if (!splashUp()) { clearInterval(t); setTimeout(open, 350) } }, 100); return }
      var mo = new MutationObserver(function () {
        if (splashUp()) return
        mo.disconnect()
        setTimeout(open, 350)          // the splash is hidden at this exact moment; wait a short beat after it
      })
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", waitSplash)
    else waitSplash()
  }

  // Already installed and running as the app → never show
  if (isStandalone()) return
  if (get(K_NEVER) === "1") return
  var last = Number(get(K_DISMISSED))
  if (last && Date.now() - last < DISMISS_DAYS * 864e5) return

  var ua = navigator.userAgent || ""
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  var isInAppBrowser = /FBAN|FBAV|FB_IAB|FBIOS|TikTok|Instagram|Line\/|Messenger|Telegram|MicroMessenger|Snapchat/i.test(ua)
  var isMobile = isIOS || /Android|Mobi/i.test(ua)
  var hasInstallApi = "onbeforeinstallprompt" in window

  var deferred = null
  var banner = null
  var ready = false

  var SHARE_ICON = '<svg class="install-share" width="16" height="16" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 16V3"/><path d="M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>'

  var X_ICON = '<svg class="ico ico-x" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>'

  function hide(remember) {
    if (!banner) return
    var b = banner
    banner = null
    b.classList.remove("show")
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b) }, 400)
    if (remember === "dismiss") set(K_DISMISSED, String(Date.now()))
    if (remember === "never")   set(K_NEVER, "1")
  }

  function show(mode) {
    if (banner) return
    var sub, action = ""
    if (mode === "prompt") {
      sub = T("installSub")
      action = '<button class="install-btn" type="button" id="install-go">' + T("install") + '</button>'
    } else if (mode === "ios") {
      sub = isInAppBrowser
        ? T("installIosApp", { s: SHARE_ICON })
        : T("installIos", { s: SHARE_ICON })
    } else {
      sub = T("installManual")
    }
    if (mode !== "prompt") {
      action = '<button class="install-never" type="button" id="install-never">' + T("installNever") + '</button>'
    }

    banner = document.createElement("div")
    banner.className = "install-banner"
    banner.setAttribute("role", "dialog")
    banner.setAttribute("aria-label", T("installTitle"))
    banner.innerHTML =
      '<img class="install-icon" src="icons/icon-192.png" alt="" width="48" height="48">' +
      '<div class="install-text">' +
        '<div class="install-title">' + T("installTitle") + '</div>' +
        '<div class="install-sub">' + sub + '</div>' + action +
      '</div>' +
      '<button class="install-close" type="button" id="install-x" aria-label="' + T("close") + '">' + X_ICON + '</button>'
    document.body.appendChild(banner)

    document.getElementById("install-x").addEventListener("click", function () { hide("dismiss") })
    var never = document.getElementById("install-never")
    if (never) never.addEventListener("click", function () { hide("never") })
    var go = document.getElementById("install-go")
    if (go) go.addEventListener("click", function () {
      if (!deferred) return
      deferred.prompt()
      Promise.resolve(deferred.userChoice).then(function (choice) {
        deferred = null
        hide(choice && choice.outcome === "accepted" ? "never" : "dismiss")
      }).catch(function () { hide("dismiss") })
    })

    // next frame so the slide-up transition runs
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (banner) banner.classList.add("show") }) })
  }

  // Chrome / Edge / Samsung Internet: browser says "installable" → keep the event for our own button
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault()
    deferred = e
    if (ready && !banner) show("prompt")
  })

  window.addEventListener("appinstalled", function () { deferred = null; hide("never") })

  function decide() {
    // not over the opening screen, and not over the first look at Settings
    var c = document.documentElement.classList
    if (c.contains("wt-first-load") || c.contains("wt-peek")) { setTimeout(decide, 800); return }
    ready = true
    if (deferred)                          show("prompt")
    else if (isIOS)                        show("ios")
    else if (isMobile && !hasInstallApi)   show("manual")   // e.g. Firefox on Android
    // Chromium without the event = already installed or not installable → stay quiet
  }

  function start() { setTimeout(decide, SHOW_DELAY) }
  if (document.readyState === "complete") start()
  else window.addEventListener("load", start)
})()
