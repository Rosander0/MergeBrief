// Mounts the browser agent runtime inside the floating assistant popup.
// Adapted from skills/agentify-website/templates/site.js (Apache-2.0).

export class AssistantMount {
  static GREETING =
    "I can inspect public GitHub repositories for factual contribution signals (guide, DCO/CLA, test commands, starter issues, PR merge time, and recent merge activity) or list the offline saved snapshots — with direct source links and no scores.";

  static DIALOGS = {};

  static wirePopup() {
    const launcher = document.querySelector("#assistant-launcher");
    const popup = document.querySelector("#assistant");
    const closeBtn = document.querySelector("#assistant-close");
    if (!launcher || !popup) return;

    const setOpen = (open) => {
      popup.hidden = !open;
      launcher.setAttribute("aria-expanded", open ? "true" : "false");
      launcher.setAttribute("aria-label", open ? "Close assistant chat" : "Open assistant chat");
      launcher.classList.toggle("is-open", open);
      if (open) {
        const focusTarget = document.querySelector("#ns-input") || document.querySelector("#ns-key") || closeBtn;
        focusTarget?.focus();
      } else {
        launcher.focus();
      }
    };

    launcher.addEventListener("click", () => setOpen(popup.hidden));
    document.querySelector("#open-assistant-from-ledger")?.addEventListener("click", () => setOpen(true));
    closeBtn?.addEventListener("click", () => setOpen(false));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !popup.hidden) {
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
        ? "Optional AI provider key required to chat (the ledger works without any key). Add a key in AI model settings below."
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
