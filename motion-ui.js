// UI animations, built on Motion (the plain-JavaScript version of Framer Motion).
// Purely visual: it wraps the view functions in index.html and watches class
// changes. If Motion is missing, or the user prefers reduced motion, nothing
// here runs and the app behaves as it does without this file.
(() => {
  "use strict";
  if (!window.Motion || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { animate } = window.Motion;
  const root = document.documentElement;
  const SPRING = { type: "spring", stiffness: 420, damping: 36 };
  root.classList.add("motion-on");

  // One animation per element; inline styles are cleared at the end so the
  // stylesheet stays in charge (a stuck transform would trap dropdowns).
  const running = new WeakMap();
  function play(el, keyframes, options, done) {
    const old = running.get(el);
    if (old) old.stop();
    const anim = animate(el, keyframes, options);
    running.set(el, anim);
    anim.finished.then(() => {
      if (running.get(el) !== anim) return;
      if (done) done();
      // Motion writes its final values one frame after "finished"
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (running.get(el) !== anim) return;   // a newer animation took over
        running.delete(el);
        for (const p of ["opacity", "transform", "will-change"]) el.style.removeProperty(p);
      }));
    }).catch(() => {});
  }

  // ── Views: visible children rise in one after another
  function enter(items, x = 0) {
    [...items].filter(el => el.offsetParent).slice(0, 12).forEach((el, i) => {
      el.style.opacity = "0";
      play(el, x ? { opacity: [0, 1], x: [x, 0] } : { opacity: [0, 1], y: [16, 0] },
        { ...SPRING, stiffness: 300, damping: 30, delay: i * 0.04 });
    });
  }
  const kids = sel => () => document.querySelector(sel).children;
  const VIEWS = {
    bootLogin: [() => document.querySelectorAll(".lg-brand,.login-card,.login-card > :not(.err-msg)")],
    showHome: [() => document.querySelectorAll(".hm-brand,.hm-panel,.hm-panel > *,.hm-card,.hm-go")],
    showMain: [kids("#app .content > div:not(.module-tabs-row):not([style*='none'])")],
    showReport: [kids("#rpt-content")], showMasterData: [kids("#md-content")],
    hideReport: [kids("#salary-section"), -24], hideMasterData: [kids("#rpt-content"), -24],
    switchModule: [m => kids({ fin: "#finance-section", rem: "#reminder-section", rent: "#rent-section" }[m] || "#salary-section")()],
    switchFinSub: [sub => kids(sub === "loan" ? "#fin-list-view" : "#chit-list-view")()],
    switchRentSub: [sub => kids(sub === "dash" ? "#rent-dash" : sub === "report" ? "#rent-report" : "#rent-list-view")()],
    openFinPerson: [kids("#fin-person-view"), 24], openChit: [kids("#chit-view"), 24],
    openRentHouse: [kids("#rent-house-view"), 24],
    openUserDetail: [kids("#rpt-detail-view"), 24], backToSummary: [kids("#rpt-summary-view"), -24],
    showMsCatBreakdown: [kids("#ms-cat-view"), 24], backToMsSummary: [kids("#ms-summary-view"), -24],
    openMsUserDrilldown: [kids("#ms-user-view"), 24], backToCatBreakdown: [kids("#ms-cat-view"), -24],
    openSavingUserDetail: [kids("#sv-rpt-detail-view"), 24], backToSavingSummary: [kids("#sv-rpt-summary-view"), -24],
    setFilter: [kids("#tx-list")], setDateFilter: [kids("#tx-list")]
  };
  let depth = 0;   // views call each other (Finance → its sub-tab); only the outermost animates
  for (const [name, [items, x]] of Object.entries(VIEWS)) {
    const original = window[name];
    if (typeof original !== "function") continue;
    window[name] = function (...args) {
      depth++;
      try { return original.apply(this, args); }
      finally {
        depth--;
        if (!depth) try { enter(items(...args), x); } catch (e) { console.warn("motion-ui:", name, e); }
      }
    };
  }

  // Runs `after` each time the global function `name` has run
  function follow(name, after) {
    const original = window[name];
    if (typeof original !== "function") return;
    window[name] = function (...args) {
      const result = original.apply(this, args);
      try { after(); } catch (e) { console.warn("motion-ui:", name, e); }
      return result;
    };
  }

  // ── Dashboard amounts count to their new value. The app writes the exact
  // text first; the count only passes through on the way and ends on that text.
  const AMOUNTS = ["s-bal", "s-inc", "s-exp", "s-prev-bal"].map(id => document.getElementById(id));
  const counts = new Map();   // element → { text, value, shown, frame }
  const valueOf = text => (/^-/.test(text) ? -1 : 1) * parseFloat(text.replace(/[^\d.]/g, ""));
  function stopCount(el) {
    const c = counts.get(el);
    if (!c || !c.frame) return;
    cancelAnimationFrame(c.frame);
    c.frame = 0;
    c.shown = c.value;
    el.textContent = c.text;
  }
  function countTo(el, from) {
    const text = el.textContent, value = valueOf(text), old = counts.get(el);
    if (S.amountsHidden || isNaN(value)) return;
    if (from === undefined) {
      if (old && old.text === text) return;          // same amount again: let a running count finish
      from = old ? old.shown : 0;
    }
    if (old) cancelAnimationFrame(old.frame);
    const c = { text, value, shown: value, frame: 0 };
    counts.set(el, c);
    if (from === value || !el.offsetParent) return;
    const sign = /^\+/.test(text) ? "+" : "", began = performance.now();
    const step = now => {
      const p = Math.min(1, Math.max(0, (now - began) / 800));
      if (p === 1) { c.frame = 0; c.shown = value; el.textContent = text; return; }
      c.shown = Math.round(from + (value - from) * (1 - (1 - p) ** 3));
      el.textContent = (c.shown < 0 ? "-" : sign) + fmtINR(Math.abs(c.shown));
      c.frame = requestAnimationFrame(step);
    };
    step(began);
  }
  // Hiding amounts stores the text on screen, so it must be the final one
  const mask = window.maskAmounts;
  window.maskAmounts = function (hide) { AMOUNTS.forEach(stopCount); return mask(hide); };

  // ── Spending bars grow one after another (from their old length if they had one)
  let bars = { key: "", began: 0, from: {} }, widths = {};
  function growBars(fromZero) {
    const cards = [...document.querySelectorAll("#cats-list .cat-card")].filter(c => c.querySelector(".cat-fill"));
    if (!cards.length || !cards[0].offsetParent) return;
    const now = {};
    cards.forEach(c => { now[c.querySelector(".cat-name").textContent] = parseFloat(c.querySelector(".cat-fill").style.width) || 0; });
    const key = JSON.stringify(now);
    if (fromZero || key !== bars.key) bars = { key, began: performance.now(), from: fromZero ? {} : widths };
    widths = now;
    const passed = performance.now() - bars.began;
    if (passed > 1500) return;
    cards.forEach((c, i) => {   // the list is redrawn during a load: continue where it was
      const name = c.querySelector(".cat-name").textContent, from = (bars.from[name] || 0) / (now[name] || 1);
      c.querySelector(".cat-fill").animate([{ transform: `scaleX(${from})` }, { transform: "none" }],
        { duration: 750, delay: i * 90, easing: "cubic-bezier(.2,.8,.3,1)", fill: "backwards" }).currentTime = passed;
    });
  }
  follow("renderSummary", () => { AMOUNTS.forEach(el => countTo(el)); growBars(); });
  follow("showMain", () => { AMOUNTS.forEach(el => { stopCount(el); countTo(el, 0); }); growBars(true); });
  const change = window.changeMonth;   // another month starts from zero
  const reset = () => { AMOUNTS.forEach(stopCount); counts.clear(); widths = {}; bars.key = ""; };
  window.changeMonth = function () { reset(); return change(); };
  MONTH_COMBO_ONCHANGE["month-pick"] = window.changeMonth;

  // ── Saved transaction: a new row opens, and it glows once it is on screen
  let seen = null;
  follow("renderTxs", () => {
    if (seen) seen.disconnect();
    seen = null;
    const t = S.glowTx;
    if (!t) return;
    if (Date.now() - t.at > 60000) { S.glowTx = null; return; }
    const card = document.querySelector(`#tx-list .tx-card[data-id="${CSS.escape(t.id)}"]`);
    if (!card) return;
    if (t.isNew) {
      t.isNew = false;
      card.animate([{ height: 0, paddingTop: 0, paddingBottom: 0, opacity: 0, overflow: "hidden" },
                    { height: card.offsetHeight + "px", opacity: 1, overflow: "hidden" }], { duration: 380, easing: "cubic-bezier(.2,.9,.3,1)" });
    }
    seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      S.glowTx = null;
      card.animate([{ boxShadow: "0 0 0 2px #7be0b0,0 0 28px rgba(123,224,176,.65)" },
                    { boxShadow: "0 0 0 2px rgba(123,224,176,0),0 0 28px rgba(123,224,176,0)" }], { duration: 1700, easing: "ease-in" });
    }, { threshold: 0.6 });
    seen.observe(card);
  });

  // ── Deleted transaction slides out and the list closes up (awaited by delTx)
  window.txLeave = async id => {
    const card = document.querySelector(`#tx-list .tx-card[data-id="${CSS.escape(id)}"]`);
    if (!card || !card.offsetParent || document.hidden) return;
    card.style.pointerEvents = "none";
    const gap = getComputedStyle(card.parentElement).rowGap;
    const run = (frames, duration) => card.animate(frames, { duration, easing: "ease-in", fill: "forwards" }).finished.catch(() => {});
    await run([{ transform: "none", opacity: 1 }, { transform: "translateX(-105%)", opacity: 0 }], 240);
    await run([{ height: card.offsetHeight + "px", overflow: "hidden" },
               { height: 0, paddingTop: 0, paddingBottom: 0, borderWidth: 0, marginBottom: "-" + gap, overflow: "hidden" }], 180);
  };

  // ── Wrong user ID or password: the panel shakes its head
  const showError = window.showErr;
  window.showErr = function (id, msg) {
    showError(id, msg);
    const pane = document.getElementById(id).closest(".login-card,.sheet");
    if (pane) pane.animate({ translate: ["0", "-9px", "8px", "-6px", "4px", "0"] }, { duration: 420, easing: "ease-out" });
  };

  // ── Popups: sheet springs up, slides away on close
  document.querySelectorAll(".backdrop").forEach(bd => {
    const sheet = bd.querySelector(".sheet");
    let open = bd.classList.contains("open");
    new MutationObserver(() => {
      const now = bd.classList.contains("open");
      if (now === open) return;
      open = now;
      if (now) {
        bd.classList.remove("closing");
        play(bd, { opacity: [0, 1] }, { duration: 0.2 });
        play(sheet, { y: ["100%", "0%"] }, { ...SPRING, stiffness: 360 });
      } else {
        bd.classList.add("closing");   // stays visible, ignores taps
        play(sheet, { y: "100%" }, { duration: 0.22, ease: "easeIn" });
        play(bd, { opacity: 0 }, { duration: 0.24 }, () => bd.classList.remove("closing"));
      }
    }).observe(bd, { attributes: true, attributeFilter: ["class"] });
  });

  // ── Tabs: the dark pill slides to the active tab
  document.querySelectorAll(".fin-subtabs").forEach(bar => {
    const pill = document.createElement("span");
    pill.className = "tab-pill";
    pill.setAttribute("aria-hidden", "true");
    bar.prepend(pill);
    let last = null, slide = null;
    const place = glide => {
      const tab = bar.querySelector(".fin-subtab.active");
      if (!tab || !tab.offsetWidth) { last = null; return; }
      const to = { left: tab.offsetLeft, width: tab.offsetWidth };
      if (last && last.left === to.left && last.width === to.width) return;
      if (slide) slide.stop();
      if (glide && last) slide = animate(pill, { left: to.left + "px", width: to.width + "px" }, SPRING);
      else { slide = null; pill.style.left = to.left + "px"; pill.style.width = to.width + "px"; }
      last = to;
    };
    new MutationObserver(() => place(true)).observe(bar, { attributes: true, attributeFilter: ["class"], subtree: true });
    new ResizeObserver(() => place(false)).observe(bar);
    if (document.fonts) document.fonts.ready.then(() => place(false));
  });

  // ── Press feedback (delegated, so re-rendered lists work too)
  const PRESS = ".btn,.fab,.hm-go,.hm-logout,.fin-card,.rpt-user-card,.pill,.date-pill,.report-btn,.back-btn,.eye-toggle-btn,.fin-icon-btn,.ms-cat-link,.prev-bal-row";
  let pressed = null;
  const release = () => {
    if (pressed) play(pressed, { scale: 1 }, { type: "spring", stiffness: 500, damping: 18 });
    pressed = null;
  };
  document.addEventListener("pointerdown", e => {
    const el = e.target.closest(PRESS);
    if (!el || el.disabled) return;
    pressed = el;
    const old = running.get(el);
    if (old) { old.stop(); el.style.removeProperty("opacity"); }
    running.set(el, animate(el, { scale: 0.96 }, { duration: 0.1 }));
  }, { passive: true });
  for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, release, { passive: true });
})();
