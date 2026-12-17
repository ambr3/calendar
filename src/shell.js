/* App shell for Seclusa Calendar: theme toggle, About and Backup sheets,
   and the merge/replace dialog used when importing a calendar file.

   Theme follows the shared Seclusa template: system / light / dark, stored
   under ssc.pref_key_night_mode (same key as theme-boot.js). */
"use strict";

const $ = (id) => document.getElementById(id);

/* Resolves "merge", "replace" or null. Escape and Cancel both give null, so
   closing the dialog by accident never replaces anything. */
function chooseMerge(title, text) {
  return new Promise((resolve) => {
    $("ch-title").textContent = title;
    $("ch-text").textContent = text;
    const dlg = $("dlg-choice");
    const done = (v) => {
      dlg.removeEventListener("close", onClose);
      if (dlg.open) dlg.close();
      $("ch-merge").onclick = null;
      $("ch-replace").onclick = null;
      $("ch-cancel").onclick = null;
      resolve(v);
    };
    const onClose = () => done(null);
    dlg.addEventListener("close", onClose, { once: true });
    $("ch-merge").onclick = () => done("merge");
    $("ch-replace").onclick = () => done("replace");
    $("ch-cancel").onclick = () => done(null);
    if (dlg.open) dlg.close();
    dlg.showModal();
  });
}

/* Start-up screen: stays at least ~1.8s from page start so the animation can
   play, then eases away. Reduced motion skips the wait. */
(function () {
  const MIN_MS = 1800;
  function hideSplash() {
    const el = $("splash");
    if (!el) return;
    const reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const wait = reduce ? 0 : Math.max(0, MIN_MS - performance.now());
    setTimeout(() => {
      el.classList.add("leave");
      setTimeout(() => el.remove(), reduce ? 0 : 400);
    }, wait);
  }
  if (document.readyState === "complete") hideSplash();
  else window.addEventListener("load", hideSplash, { once: true });
})();

let openSheet = null;

function showSheet(id) {
  closeSheet();
  openSheet = id;
  $("scrim").classList.add("open");
  $(id).classList.add("open");
  $(id).setAttribute("aria-hidden", "false");
}

function closeSheet() {
  if (openSheet) {
    $(openSheet).classList.remove("open");
    $(openSheet).setAttribute("aria-hidden", "true");
  }
  openSheet = null;
  $("scrim").classList.remove("open");
}

(function () {
  const THEME_KEY = "ssc.pref_key_night_mode";
  const LEGACY_KEY = "privacy_calendar_theme";
  const LIGHT = "#e4e4e4";
  const DARK = "#0a0a0a";

  function safeGet(key) {
    try {
      return localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }
  function safeSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (_) {
      /* storage full or blocked: the theme is cosmetic */
    }
  }
  function safeRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch (_) { /* ignore */ }
  }

  function prefersDark() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    } catch (_) {
      return false;
    }
  }

  function readMode() {
    const v = safeGet(THEME_KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
    const legacy = safeGet(LEGACY_KEY);
    if (legacy === "light") {
      safeSet(THEME_KEY, "light");
      safeRemove(LEGACY_KEY);
      return "light";
    }
    if (legacy === "dark" || legacy === "bw") {
      safeSet(THEME_KEY, "dark");
      safeRemove(LEGACY_KEY);
      return "dark";
    }
    return "dark";
  }

  function resolve(mode) {
    if (mode === "dark") return "dark";
    if (mode === "light") return "light";
    return prefersDark() ? "dark" : "light";
  }

  function applyMode(mode) {
    const theme = resolve(mode);
    document.documentElement.setAttribute("data-theme", theme);
    const pane = document.getElementById("pane-calendar");
    if (pane) pane.setAttribute("data-theme", theme);
    const colour = theme === "dark" ? DARK : LIGHT;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      m.setAttribute("content", colour);
    });
    const scheme = document.querySelector('meta[name="color-scheme"]');
    if (scheme) scheme.setAttribute("content", theme);
  }

  function setMode(mode) {
    if (mode !== "system" && mode !== "light" && mode !== "dark") mode = "dark";
    safeSet(THEME_KEY, mode);
    safeRemove(LEGACY_KEY);
    applyMode(mode);
    if (window.SeclusaThemeSheet && typeof window.SeclusaThemeSheet.syncSheetUi === "function") {
      window.SeclusaThemeSheet.syncSheetUi(readMode);
    }
  }

  /* Import/export and clear-all call this so shell owns the theme key. */
  window.SeclusaTheme = {
    current: readMode,
    set: setMode,
    apply: applyMode,
    key: THEME_KEY,
    legacyKey: LEGACY_KEY,
  };

  if (window.matchMedia) {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (readMode() === "system") applyMode("system");
    };
    if (query.addEventListener) query.addEventListener("change", onChange);
    else if (query.addListener) query.addListener(onChange);
  }

  const scrim = $("scrim");
  const aboutBtn = $("nav-about");
  const backupBtn = $("nav-backup");
  if (scrim) scrim.addEventListener("click", closeSheet);
  if (aboutBtn) aboutBtn.addEventListener("click", () => showSheet("sheet-about"));
  if (backupBtn) {
    backupBtn.addEventListener("click", () => {
      if (typeof window.refreshCalendarBackupMeta === "function") window.refreshCalendarBackupMeta();
      showSheet("sheet-backup");
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !document.querySelector("dialog[open]")) closeSheet();
  });

  applyMode(readMode());

  if (window.SeclusaThemeSheet) {
    window.SeclusaThemeSheet.wire({
      getMode: readMode,
      setMode: setMode,
    });
  }
})();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}
