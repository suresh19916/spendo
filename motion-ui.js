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
    bootLogin: [kids("#login-screen")],
    showHome: [kids("#home-screen .hm-wrap")],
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
