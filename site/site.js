// Mounts the browser agent runtime inside the floating assistant popup,
// with AI model & API key settings in a separate modal dialog.
// Adapted from skills/agentify-website/templates/site.js (Apache-2.0).

export class AssistantMount {
  static GREETING =
    "I can inspect public GitHub repositories for eight sourced pre-PR signals (guide, DCO/CLA, test commands, PR checklist, starter issues, merge speed, external PR acceptance, and recent merges) or list the offline saved snapshots — with direct source links and no scores.";

  static DIALOGS = {};

  static wirePopup() {
    const launcher = document.querySelector("#assistant-launcher");
    const popup = document.querySelector("#assistant");
    const closeBtn = document.querySelector("#assistant-close");
    const settingsBtn = document.querySelector("#open-settings-btn");
    const settingsModal = document.querySelector("#settings-modal");
    const settingsCloseBtn = document.querySelector("#settings-modal-close");
    if (!launcher || !popup) return;

    const setSettingsOpen = (open) => {
      if (!settingsModal) return;
      settingsModal.hidden = !open;
      settingsBtn?.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        const details = settingsModal.querySelector(".ns-settings");
        if (details) details.open = true;
        const focusTarget = settingsModal.querySelector("#ns-key") || settingsCloseBtn;
        focusTarget?.focus();
      } else {
        settingsBtn?.focus();
      }
    };

    const setOpen = (open) => {
      if (!open && settingsModal && !settingsModal.hidden) {
        setSettingsOpen(false);
      }
      popup.hidden = !open;
      launcher.setAttribute("aria-expanded", open ? "true" : "false");
      launcher.setAttribute("aria-label", open ? "Close assistant chat" : "Open assistant chat");
      launcher.classList.toggle("is-open", open);
      if (open) {
        const focusTarget = document.querySelector("#ns-input") || closeBtn;
        focusTarget?.focus();
      } else {
        launcher.focus();
      }
    };

    launcher.addEventListener("click", () => setOpen(popup.hidden));
    document.querySelector("#open-assistant-from-ledger")?.addEventListener("click", () => setOpen(true));
    closeBtn?.addEventListener("click", () => setOpen(false));

    settingsBtn?.addEventListener("click", () => setSettingsOpen(true));
    settingsCloseBtn?.addEventListener("click", () => setSettingsOpen(false));
    settingsModal?.querySelector("[data-settings-close]")?.addEventListener("click", () => setSettingsOpen(false));

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (settingsModal && !settingsModal.hidden) {
        setSettingsOpen(false);
      } else if (!popup.hidden) {
        setOpen(false);
      }
    });
  }

  static async start() {
    AssistantMount.wirePopup();
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Optional BYOK key needed to chat — click AI model settings above to connect a provider."
        : "Assistant connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still use the ledger directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    try {
      return await AssistantMount.defaultReview(items);
    } finally {
      AssistantMount.keepFocusInChat();
    }
  }

  static async consent(info) {
    try {
      return await AssistantMount.defaultConsent(info);
    } finally {
      AssistantMount.keepFocusInChat();
    }
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
