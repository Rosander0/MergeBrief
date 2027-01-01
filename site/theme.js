// Option 02 Dual Theme controller: Phosphor Oscilloscope (dark) <-> Daylight Instrument (light).
// Loaded synchronously in <head> so there is zero flash of the wrong theme on load.
(function () {
  var STORAGE_KEY = "mergebrief.theme";
  var root = document.documentElement;

  function readStoredTheme() {
    try {
      var saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "light" || saved === "dark") return saved;
    } catch (_) {}
    return "dark";
  }

  function applyTheme(theme) {
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch (_) {}
    syncButtons(theme);
  }

  function syncButtons(theme) {
    var buttons = document.querySelectorAll("[data-theme-toggle]");
    var next = theme === "dark" ? "Daylight" : "Phosphor Dark";
    buttons.forEach(function (btn) {
      btn.setAttribute("aria-pressed", theme === "light" ? "true" : "false");
      btn.setAttribute("aria-label", "Switch to " + next + " mode");
      btn.setAttribute("title", "Switch to " + next + " mode");
      var label = btn.querySelector("[data-theme-label]");
      if (label) label.textContent = theme === "dark" ? "Dark" : "Light";
    });
  }

  // Isolated transition function so alternative theme animations can be swapped cleanly.
  function toggleTheme(event) {
    var current = root.dataset.theme === "light" ? "light" : "dark";
    var next = current === "dark" ? "light" : "dark";
    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduceMotion || typeof document.startViewTransition !== "function") {
      applyTheme(next);
      return next;
    }

    var x = window.innerWidth - 64;
    var y = 44;
    if (event && typeof event.clientX === "number" && (event.clientX || event.clientY)) {
      x = event.clientX;
      y = event.clientY;
    } else if (event && event.currentTarget && event.currentTarget.getBoundingClientRect) {
      var rect = event.currentTarget.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }

    var maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    root.classList.add("is-theme-transitioning");
    var transition = document.startViewTransition(function () {
      applyTheme(next);
    });

    transition.ready.then(function () {
      document.documentElement.animate(
        {
          clipPath: [
            "circle(0px at " + x + "px " + y + "px)",
            "circle(" + maxRadius + "px at " + x + "px " + y + "px)"
          ]
        },
        {
          duration: 850,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)"
        }
      );
    }).catch(function () {});

    transition.finished.finally(function () {
      root.classList.remove("is-theme-transitioning");
    });
    return next;
  }

  applyTheme(readStoredTheme());

  // Decide synchronously before first paint whether the 4E boot splash should show (zero FOUC)
  (function () {
    if (window.location.pathname.endsWith("docs.html")) return;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var params = new URLSearchParams(window.location.search);
    var seen = false;
    try { seen = window.sessionStorage.getItem("mergebrief.booted") === "1"; } catch (_) {}
    if (!reduce && !seen && params.get("no-splash") !== "1") {
      root.classList.add("has-boot-splash");
    }
  })();

  window.MergeBriefTheme = {
    get: function () { return root.dataset.theme === "light" ? "light" : "dark"; },
    set: applyTheme,
    toggle: toggleTheme
  };

  document.addEventListener("DOMContentLoaded", function () {
    syncButtons(window.MergeBriefTheme.get());
    document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        toggleTheme(e);
      });
    });
  });
})();
