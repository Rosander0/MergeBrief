// Mounts the reference Open Agentic Web runtime inside the A3 Raycast tabbed chat modal,
// with B4 Hardware Patch-Bay AI model settings, C1 starter prompt chips, and C2 live key LED sync.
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
    const keyPill = document.querySelector("#assistant-key-pill");
    const bannerConnectBtn = document.querySelector("#banner-connect-btn");
    const settingsModal = document.querySelector("#settings-modal");
    const settingsCloseBtn = document.querySelector("#settings-modal-close");
    if (!launcher || !popup) return;

    const setTab = (tab) => {
      popup.dataset.assistantTab = tab;
      document.querySelectorAll("[data-assistant-tab-btn]").forEach((btn) => {
        const active = btn.dataset.assistantTabBtn === tab;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", active ? "true" : "false");
      });
      // Synchronize the runtime's Dev toggle so Agents (2) shows .ns-agents and Dev Trace shows .ns-dev
      const devToggle = document.querySelector("#agent-app .ns-devtoggle");
      if (devToggle) {
        const isDevOn = devToggle.classList.contains("on");
        if (tab === "trace" && !isDevOn) devToggle.click();
        if (tab === "agents" && isDevOn) devToggle.click();
      }
    };
    AssistantMount.setTab = setTab;

    document.querySelectorAll("[data-assistant-tab-btn]").forEach((btn) => {
      btn.addEventListener("click", () => setTab(btn.dataset.assistantTabBtn));
    });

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
        setTab("chat");
        const focusTarget = document.querySelector("#ns-input") || closeBtn;
        focusTarget?.focus();
      } else {
        launcher.focus();
      }
    };

    launcher.addEventListener("click", () => setOpen(popup.hidden));
    document.querySelector("#open-assistant-from-ledger")?.addEventListener("click", () => setOpen(true));
    closeBtn?.addEventListener("click", () => setOpen(false));
    popup.querySelector("[data-assistant-close]")?.addEventListener("click", () => setOpen(false));

    settingsBtn?.addEventListener("click", () => setSettingsOpen(true));
    keyPill?.addEventListener("click", () => setSettingsOpen(true));
    bannerConnectBtn?.addEventListener("click", () => setSettingsOpen(true));
    settingsCloseBtn?.addEventListener("click", () => setSettingsOpen(false));
    settingsModal?.querySelector("[data-settings-close]")?.addEventListener("click", () => setSettingsOpen(false));

    // C1 Clickable Starter Prompt Chips
    document.querySelectorAll("[data-starter-prompt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setTab("chat");
        const prompt = btn.dataset.starterPrompt || "";
        const input = document.querySelector("#ns-input");
        const send = document.querySelector("#agent-app .ns-inputbar button");
        if (!input) return;
        input.value = prompt;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.focus();
        if (send && !send.disabled) {
          send.click();
        } else {
          setSettingsOpen(true);
        }
      });
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (settingsModal && !settingsModal.hidden) {
        setSettingsOpen(false);
      } else if (!popup.hidden) {
        setOpen(false);
      }
    });
  }

  // C2 Live Connection LED Pill synced from runtime .ns-llmbadge + engine state
  static syncConnectionState(engine) {
    const pill = document.querySelector("#assistant-key-pill");
    const pillText = document.querySelector("#assistant-key-pill-text");
    const patchPill = document.querySelector("#patchbay-status-pill");
    const patchText = document.querySelector("#patchbay-status-text");
    const banner = document.querySelector("#assistant-banner");
    const badge = document.querySelector("#agent-app .ns-llmbadge");
    const needsKey = badge
      ? badge.classList.contains("error") || badge.classList.contains("pending")
      : (engine ? AssistantMount.needsKey(engine) : true);

    const setLed = (el, textEl, connectedLabel, neededLabel) => {
      if (!el || !textEl) return;
      el.classList.toggle("is-connected", !needsKey);
      el.classList.toggle("is-needed", needsKey);
      textEl.textContent = needsKey ? neededLabel : connectedLabel;
    };

    setLed(pill, pillText, "Connected", "Key required");
    setLed(patchPill, patchText, "STATUS: CONNECTED", "STATUS: NO KEY");
    if (banner) banner.hidden = !needsKey;
  }

  static observeRuntimeStatus(engine) {
    AssistantMount.syncConnectionState(engine);
    const badge = document.querySelector("#agent-app .ns-llmbadge");
    if (!badge || typeof MutationObserver === "undefined") return;
    const obs = new MutationObserver(() => AssistantMount.syncConnectionState(engine));
    obs.observe(badge, { attributes: true, childList: true, subtree: true });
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
        ? "Optional BYOK key not connected yet — the main ledger & snapshots work offline."
        : "Assistant connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      AssistantMount.observeRuntimeStatus(booted.engine);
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
