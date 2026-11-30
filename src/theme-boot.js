/*
 * Seclusa theme boot — day/night mode before first paint.
 * Page background stays the orange lines. No solid swatches, no Day/Night sky.
 *
 * Storage:
 *   ssc.pref_key_night_mode — light | dark | system
 *   Absent means dark. Calendar defaults to dark, not the device theme.
 */
(function () {
  var KEY_THEME = "ssc.pref_key_night_mode";
  var LEGACY_KEY = "privacy_calendar_theme";

  function readPref() {
    try {
      var v = localStorage.getItem(KEY_THEME);
      if (v === "light" || v === "dark" || v === "system") return v;
      var legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy === "light") return "light";
      if (legacy === "dark" || legacy === "bw") return "dark";
      return null;
    } catch (err) {
      return null;
    }
  }

  try {
    var html = document.documentElement;
    var saved = readPref();
    var theme = "dark";
    if (saved === "light" || saved === "dark") {
      theme = saved;
    } else if (saved === "system") {
      theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    html.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#e4e4e4" : "#0a0a0a");
    var scheme = document.querySelector('meta[name="color-scheme"]');
    if (scheme) scheme.setAttribute("content", theme);

    try { html.removeAttribute("style"); } catch (err) { /* ignore */ }
    html.removeAttribute("data-bg");
    html.removeAttribute("data-bg-tone");
  } catch (err) {
    /* Storage blocked, or no matchMedia. The dark default in the markup stands. */
  }

  /* Keep the shell on the visible screen when the browser is zoomed or the
     keyboard / toolbar changes the visual viewport. The layout viewport stays
     tall; without this the page scrolls. */
  function fitViewport() {
    try {
      var vv = window.visualViewport;
      var root = document.documentElement;
      if (!vv) {
        root.style.setProperty("--app-h", window.innerHeight + "px");
        root.style.removeProperty("--app-w");
        root.style.removeProperty("--app-top");
        root.style.removeProperty("--app-left");
        return;
      }
      root.style.setProperty("--app-h", vv.height + "px");
      root.style.setProperty("--app-w", vv.width + "px");
      root.style.setProperty("--app-top", vv.offsetTop + "px");
      root.style.setProperty("--app-left", vv.offsetLeft + "px");
    } catch (err) { /* ignore */ }
  }
  fitViewport();
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", fitViewport);
    window.visualViewport.addEventListener("scroll", fitViewport);
  }
  window.addEventListener("resize", fitViewport);
  window.addEventListener("orientationchange", fitViewport);
})();
