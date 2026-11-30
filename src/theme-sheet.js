/* Seclusa Theme sheet — System / Light / Dark only.
   Calendar does not offer solid background swatches. */
(function (global) {
  "use strict";

  function syncSheetUi(getMode) {
    var mode = typeof getMode === "function" ? getMode() : "system";
    document.querySelectorAll("[data-theme-opt]").forEach(function (btn) {
      var opt = btn.getAttribute("data-theme-opt");
      var on = opt === mode;
      btn.setAttribute("aria-checked", on ? "true" : "false");
      btn.classList.toggle("active", on);
    });
  }

  /**
   * @param {object} opts
   * @param {function(): string} opts.getMode
   * @param {function(string): void} opts.setMode
   */
  function wire(opts) {
    opts = opts || {};
    var getMode = opts.getMode || function () { return "system"; };
    var setMode = opts.setMode || function () {};

    syncSheetUi(getMode);

    document.querySelectorAll("[data-theme-opt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var opt = btn.getAttribute("data-theme-opt");
        if (opt !== "system" && opt !== "light" && opt !== "dark") return;
        setMode(opt);
        syncSheetUi(getMode);
      });
    });
  }

  global.SeclusaThemeSheet = {
    syncSheetUi: syncSheetUi,
    wire: wire
  };
})(typeof window !== "undefined" ? window : this);
