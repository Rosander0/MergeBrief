// Deterministic, zero-key MergeBrief page controller (Option 02 Dual Instrument).
// Renders 8 sourced pre-PR signals, Bento KPI telemetry, tabbed Contract/Markdown/JSON brief dock,
// pointer-reactive isometric pipeline graphic, 4E split-curtain boot counter, Cmd+K command palette,
// and side-by-side comparison with difference highlighting.

import { formatAgentBrief } from "./engine/analyze.js";
import { BUNDLED_SNAPSHOTS, analyzeRepository, listSnapshots } from "./engine/snapshots.js";

const STATUS_LABELS = { found: "Found", not_found: "Not found", unknown: "Unknown" };
const SOURCE_MODE_LABELS = { live: "Live GitHub API", cache: "Browser cache", snapshot: "Saved snapshot" };
const MAX_PINNED_REPOS = 4;

class DeskPage {
  constructor(doc) {
    this.doc = doc;
    this.lastResult = null;
    this.pinned = new Map();
    this.chipButtons = new Map();
    this.diffOnly = false;
    this.checkedItems = new Set();
    this.cmdkIndex = 0;
    this.cmdkItems = [];

    this.form = doc.querySelector("#repo-form");
    this.input = doc.querySelector("#repo-input");
    this.submitBtn = doc.querySelector("#inspect-btn");
    this.statusBanner = doc.querySelector("#desk-status");
    this.metaBar = doc.querySelector("#repo-meta");
    this.repoLink = doc.querySelector("#repo-link");
    this.sourceBadge = doc.querySelector("#source-badge");
    this.refreshLiveBtn = doc.querySelector("#refresh-live-btn");
    this.toastRegion = doc.querySelector("#toast-region");
    this.toastTimer = null;
    this.rateLimitEl = doc.querySelector("#rate-limit");
    this.fetchedAtEl = doc.querySelector("#fetched-at");
    this.tableBody = doc.querySelector("#evidence-body");
    this.snapshotBar = doc.querySelector("#snapshot-buttons");

    // 3A Bento KPIs & 6E Telemetry Strip
    this.kpiSection = doc.querySelector("#bento-kpis");
    this.kpiExtVal = doc.querySelector("#kpi-ext-val");
    this.kpiExtBar = doc.querySelector("#kpi-ext-bar");
    this.kpiExtSub = doc.querySelector("#kpi-ext-sub");
    this.kpiMergeVal = doc.querySelector("#kpi-merge-val");
    this.kpiMergeSub = doc.querySelector("#kpi-merge-sub");
    this.kpiGateVal = doc.querySelector("#kpi-gate-val");
    this.kpiGateSub = doc.querySelector("#kpi-gate-sub");
    this.kpiCheckVal = doc.querySelector("#kpi-check-val");
    this.kpiCheckSub = doc.querySelector("#kpi-check-sub");
    this.signalSummary = doc.querySelector("#signal-summary");

    // 6D Hero SVG Pipeline
    this.pipelineSlug = doc.querySelector("#pipeline-slug");
    this.pipelineState = doc.querySelector("#pipeline-state");
    this.pipelineExtPct = doc.querySelector("#pipeline-ext-pct");
    this.pipelineStage = doc.querySelector("#hero-pipeline-stage");

    // 6C Tabbed Contract Dock
    this.contractPanel = doc.querySelector("#contract-panel");
    this.contractGates = doc.querySelector("#contract-gates");
    this.markdownPreview = doc.querySelector("#markdown-preview");
    this.jsonPreview = doc.querySelector("#json-preview");
    this.copyBriefBtn = doc.querySelector("#copy-brief-btn");
    this.heroCopyBtn = doc.querySelector("#hero-copy-btn");
    this.copyJsonBtn = doc.querySelector("#copy-json-btn");
    this.copyLinkBtn = doc.querySelector("#copy-link-btn");
    this.pinCompareBtn = doc.querySelector("#pin-compare-btn");
    this.compareAllBtn = doc.querySelector("#compare-snapshots-btn");
    this.heroCompareBtn = doc.querySelector("#hero-compare-btn");

    // 6E Compare + Diff Toggle
    this.compareSection = doc.querySelector("#compare-section");
    this.compareTable = doc.querySelector(".compare-table");
    this.compareHead = doc.querySelector("#compare-head");
    this.compareBody = doc.querySelector("#compare-body");
    this.compareDiffToggle = doc.querySelector("#compare-diff-toggle");
    this.clearCompareBtn = doc.querySelector("#clear-compare-btn");

    // 6A Command Palette
    this.cmdkModal = doc.querySelector("#cmdk-modal");
    this.cmdkInput = doc.querySelector("#cmdk-input");
    this.cmdkList = doc.querySelector("#cmdk-list");
    this.cmdkTrigger = doc.querySelector("#cmdk-trigger");

    this.renderSnapshotButtons();
    this.form?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.analyze(this.input.value);
    });
    this.copyBriefBtn?.addEventListener("click", () => this.copyAgentBrief(this.copyBriefBtn));
    this.heroCopyBtn?.addEventListener("click", () => this.copyAgentBrief(this.heroCopyBtn));
    this.copyJsonBtn?.addEventListener("click", () => this.copyJsonBrief());
    this.copyLinkBtn?.addEventListener("click", () => this.copyShareLink());
    this.pinCompareBtn?.addEventListener("click", () => this.togglePinCurrent());
    this.compareAllBtn?.addEventListener("click", () => this.compareAllSnapshots());
    this.heroCompareBtn?.addEventListener("click", () => this.compareAllSnapshots());
    this.refreshLiveBtn?.addEventListener("click", () => {
      if (this.lastResult) this.analyze(this.lastResult.slug, { preferSnapshot: false, bypassCache: true });
    });
    this.compareDiffToggle?.addEventListener("click", () => {
      this.diffOnly = !this.diffOnly;
      this.compareDiffToggle.setAttribute("aria-pressed", this.diffOnly ? "true" : "false");
      this.compareTable?.classList.toggle("is-diff-only", this.diffOnly);
    });
    this.clearCompareBtn?.addEventListener("click", () => {
      const previous = new Map(this.pinned);
      if (previous.size === 0) return;
      this.pinned.clear();
      this.renderComparison();
      this.syncPinButton();
      this.showToast(`Cleared ${previous.size} pinned ${previous.size === 1 ? "repo" : "repos"}`, {
        undo: () => {
          for (const [k, v] of previous.entries()) this.pinned.set(k, v);
          this.renderComparison();
          this.syncPinButton();
        },
      });
    });

    this.wireDockTabs();
    this.wireHeroParallax();
    this.wireCommandPalette();
    this.wireShortcuts();
    this.initBootSplash();
  }

  // 4E Split-Curtain 00->100% Hardware Counter (once per session, <=550ms, never blocks clicks)
  initBootSplash() {
    const splash = this.doc.querySelector("#boot-splash");
    const counter = this.doc.querySelector("#boot-counter");
    const bar = this.doc.querySelector("#boot-progress");
    if (!splash || !counter || typeof window === "undefined") return;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const params = new URLSearchParams(window.location.search);
    let alreadySeen = false;
    try {
      alreadySeen = window.sessionStorage.getItem("mergebrief.booted") === "1";
    } catch {}

    if (reduceMotion || alreadySeen || params.get("no-splash") === "1") {
      this.doc.documentElement.classList.remove("has-boot-splash");
      splash.remove();
      return;
    }

    this.doc.documentElement.classList.add("has-boot-splash");
    try {
      window.sessionStorage.setItem("mergebrief.booted", "1");
    } catch {}
    const duration = 950;
    const start = performance.now();

    const step = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const pct = Math.round(eased * 100);
      counter.textContent = String(pct).padStart(2, "0") + "%";
      if (bar) bar.style.width = pct + "%";
      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        splash.classList.add("is-parting");
        setTimeout(() => {
          this.doc.documentElement.classList.remove("has-boot-splash");
          splash.remove();
        }, 650);
      }
    };
    requestAnimationFrame(step);
  }

  wireDockTabs() {
    const tabs = this.doc.querySelectorAll("[data-dock-tab]");
    const panes = this.doc.querySelectorAll("[data-dock-pane]");
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.dataset.dockTab;
        tabs.forEach((t) => {
          const active = t.dataset.dockTab === target;
          t.classList.toggle("is-active", active);
          t.setAttribute("aria-selected", active ? "true" : "false");
        });
        panes.forEach((p) => {
          p.hidden = p.dataset.dockPane !== target;
        });
      });
    });
  }

  wireHeroParallax() {
    if (!this.pipelineStage || typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const card = this.pipelineStage.closest(".hero-graphic-card");
    if (!card) return;
    card.addEventListener("pointermove", (e) => {
      const rect = card.getBoundingClientRect();
      const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 6;
      const dy = ((e.clientY - rect.top) / rect.height - 0.5) * -6;
      this.pipelineStage.style.transform = `rotateX(${dy.toFixed(2)}deg) rotateY(${dx.toFixed(2)}deg)`;
    });
    card.addEventListener("pointerleave", () => {
      this.pipelineStage.style.transform = "rotateX(0deg) rotateY(0deg)";
    });
  }

  // 6A Universal Command Palette (Cmd+K / Ctrl+K)
  wireCommandPalette() {
    if (!this.cmdkModal || !this.cmdkInput || !this.cmdkList) return;
    const setOpen = (open) => {
      this.cmdkModal.hidden = !open;
      if (open) {
        this.cmdkInput.value = "";
        this.cmdkIndex = 0;
        this.renderCmdkList("");
        this.cmdkInput.focus();
      }
    };
    this.setCmdkOpen = setOpen;

    this.cmdkTrigger?.addEventListener("click", () => setOpen(true));
    this.cmdkModal.querySelector("[data-cmdk-close]")?.addEventListener("click", () => setOpen(false));
    this.cmdkInput.addEventListener("input", () => {
      this.cmdkIndex = 0;
      this.renderCmdkList(this.cmdkInput.value);
    });
    this.cmdkInput.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        if (this.cmdkItems.length) {
          this.cmdkIndex = (this.cmdkIndex + 1) % this.cmdkItems.length;
          this.syncCmdkSelection();
        }
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        if (this.cmdkItems.length) {
          this.cmdkIndex = (this.cmdkIndex - 1 + this.cmdkItems.length) % this.cmdkItems.length;
          this.syncCmdkSelection();
        }
      } else if (event.key === "Enter") {
        event.preventDefault();
        const chosen = this.cmdkItems[this.cmdkIndex];
        if (chosen) {
          setOpen(false);
          chosen.run();
        }
      } else if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    });
  }

  renderCmdkList(query) {
    if (!this.cmdkList) return;
    const q = String(query || "").trim();
    const qLower = q.toLowerCase();

    const baseActions = [
      ...BUNDLED_SNAPSHOTS.map((s) => ({
        label: `Inspect snapshot: ${s.slug}`,
        group: "Snapshot",
        run: () => this.analyze(s.slug, { preferSnapshot: true }),
      })),
      { label: "Compare all 3 bundled snapshots", group: "Compare", run: () => this.compareAllSnapshots() },
      { label: "Copy brief for AI agent (Markdown)", group: "Export", run: () => this.copyAgentBrief(this.copyBriefBtn) },
      { label: "Copy structured JSON report", group: "Export", run: () => this.copyJsonBrief() },
      {
        label: "Refresh active repo live from GitHub",
        group: "Action",
        run: () => {
          if (this.lastResult) this.analyze(this.lastResult.slug, { preferSnapshot: false, bypassCache: true });
        },
      },
      {
        label: "Toggle Phosphor Dark / Daylight Light theme",
        group: "Theme",
        run: () => window.MergeBriefTheme?.toggle(),
      },
      {
        label: "Open Ask MergeBrief AI assistant",
        group: "Assistant",
        run: () => this.doc.querySelector("#open-assistant-from-ledger")?.click(),
      },
      {
        label: "Open AI model settings (BYOK)",
        group: "Assistant",
        run: () => {
          const popup = this.doc.querySelector("#assistant");
          if (popup?.hidden) this.doc.querySelector("#assistant-launcher")?.click();
          this.doc.querySelector("#open-settings-btn")?.click();
        },
      },
      {
        label: "Open Documentation & manifest",
        group: "Docs",
        run: () => { window.location.href = "docs.html"; },
      },
    ];

    const filtered = baseActions.filter(
      (a) => !qLower || a.label.toLowerCase().includes(qLower) || a.group.toLowerCase().includes(qLower)
    );

    if (q.includes("/") && !q.includes(" ")) {
      filtered.unshift({
        label: `Inspect live GitHub repo: ${q}`,
        group: "Live GitHub",
        run: () => this.analyze(q, { preferSnapshot: false }),
      });
    }

    this.cmdkItems = filtered;
    this.cmdkList.textContent = "";
    filtered.forEach((item, idx) => {
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.className = "cmdk-item" + (idx === this.cmdkIndex ? " is-selected" : "");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", idx === this.cmdkIndex ? "true" : "false");
      const title = this.doc.createElement("span");
      title.textContent = item.label;
      const grp = this.doc.createElement("span");
      grp.className = "cmdk-item-group";
      grp.textContent = item.group;
      btn.append(title, grp);
      btn.addEventListener("click", () => {
        this.setCmdkOpen?.(false);
        item.run();
      });
      this.cmdkList.append(btn);
    });
  }

  syncCmdkSelection() {
    if (!this.cmdkList) return;
    const buttons = this.cmdkList.querySelectorAll(".cmdk-item");
    buttons.forEach((btn, i) => {
      const active = i === this.cmdkIndex;
      btn.classList.toggle("is-selected", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
      if (active) btn.scrollIntoView({ block: "nearest" });
    });
  }

  renderSnapshotButtons() {
    if (!this.snapshotBar) return;
    this.snapshotBar.textContent = "";
    this.chipButtons.clear();
    for (const snap of BUNDLED_SNAPSHOTS) {
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.className = "snapshot-chip";
      btn.textContent = snap.slug;
      btn.setAttribute("aria-pressed", "false");
      btn.title = `Load saved snapshot for ${snap.slug} (0 GitHub API calls)`;
      btn.addEventListener("click", () => {
        if (this.input) this.input.value = snap.slug;
        this.analyze(snap.slug, { preferSnapshot: true });
      });
      this.chipButtons.set(snap.slug.toLowerCase(), btn);
      this.snapshotBar.append(btn);
    }
  }

  syncActiveChip(slug, sourceMode) {
    const activeKey = sourceMode === "snapshot" ? String(slug || "").toLowerCase() : "";
    for (const [key, btn] of this.chipButtons.entries()) {
      btn.setAttribute("aria-pressed", key === activeKey ? "true" : "false");
    }
  }

  setBusy(busy, message = "") {
    if (this.submitBtn) this.submitBtn.disabled = busy;
    if (this.pipelineState) this.pipelineState.textContent = busy ? "SCANNING…" : "SYNCED";
    const pipeSvg = this.doc.querySelector("#hero-pipeline-svg");
    if (pipeSvg) pipeSvg.dataset.busy = busy ? "true" : "false";
    if (this.statusBanner) {
      this.statusBanner.textContent = message;
      this.statusBanner.dataset.state = busy ? "loading" : "idle";
    }
  }

  wireShortcuts() {
    this.doc.addEventListener("keydown", (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (this.cmdkModal) this.setCmdkOpen?.(this.cmdkModal.hidden);
        return;
      }
      if (event.key === "Escape") {
        if (this.cmdkModal && !this.cmdkModal.hidden) {
          this.setCmdkOpen?.(false);
          return;
        }
        if (this.doc.activeElement === this.input) {
          this.input.blur();
          return;
        }
      }
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || event.target?.isContentEditable) return;
      const assistantOpen = !this.doc.querySelector("#assistant")?.hidden;
      const cmdkOpen = this.cmdkModal && !this.cmdkModal.hidden;
      if (assistantOpen || cmdkOpen) return;
      event.preventDefault();
      this.input?.focus();
      this.input?.select();
    });
  }

  runTransition(updateFn) {
    const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!reduceMotion && typeof this.doc.startViewTransition === "function") {
      this.doc.startViewTransition(updateFn);
    } else {
      updateFn();
    }
  }

  renderSkeletonRows() {
    if (!this.tableBody) return;
    this.tableBody.textContent = "";
    for (let i = 1; i <= 8; i++) {
      const tr = this.doc.createElement("tr");
      tr.className = "skeleton-row";
      tr.setAttribute("aria-hidden", "true");
      const widths = ["24px", "124px", "64px", "82%", "96px"];
      const classes = ["col-index", "col-signal", "col-status", "col-detail", "col-source"];
      classes.forEach((cls, idx) => {
        const td = this.doc.createElement("td");
        td.className = cls;
        const bar = this.doc.createElement("span");
        bar.className = "skeleton-bar";
        bar.style.width = widths[idx];
        td.append(bar);
        tr.append(td);
      });
      this.tableBody.append(tr);
    }
  }

  showToast(message, { undo = null } = {}) {
    if (!this.toastRegion) return;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastRegion.textContent = "";

    const toast = this.doc.createElement("div");
    toast.className = "toast-card";
    const msg = this.doc.createElement("span");
    msg.textContent = message;
    toast.append(msg);

    if (typeof undo === "function") {
      const undoBtn = this.doc.createElement("button");
      undoBtn.type = "button";
      undoBtn.className = "toast-undo";
      undoBtn.textContent = "Undo";
      undoBtn.addEventListener("click", () => {
        undo();
        this.toastRegion.textContent = "";
        if (this.toastTimer) clearTimeout(this.toastTimer);
      });
      toast.append(undoBtn);
    }

    this.toastRegion.append(toast);
    this.toastTimer = setTimeout(() => {
      if (this.toastRegion) this.toastRegion.textContent = "";
    }, undo ? 5000 : 2400);
  }

  async analyze(repoInput, { preferSnapshot = false, bypassCache = false } = {}) {
    const trimmed = String(repoInput || "").trim();
    if (this.input && trimmed) this.input.value = trimmed;
    this.setBusy(true, preferSnapshot ? `Loading saved snapshot for ${trimmed}…` : `Inspecting ${trimmed}…`);
    if (!preferSnapshot) this.renderSkeletonRows();

    const result = await analyzeRepository(trimmed, { preferSnapshot, bypassCache });
    this.setBusy(false);

    if (!result.ok) {
      if (this.lastResult) this.renderResult(this.lastResult);
      this.renderError(result);
      return result;
    }

    this.lastResult = result;
    this.checkedItems = this.loadCheckedItems(result.slug);
    if (this.pinned.has(result.slug.toLowerCase())) {
      this.pinned.set(result.slug.toLowerCase(), result);
      this.renderComparison();
    }
    this.syncUrl(result.slug, result.source_mode);
    this.runTransition(() => this.renderResult(result));
    return result;
  }

  renderError(result) {
    if (this.statusBanner) {
      let msg = result.reason || "Could not inspect that repository";
      if (result.code === "rate_limited") {
        msg += " — select one of the saved snapshots above to inspect offline";
      }
      this.statusBanner.textContent = msg;
      this.statusBanner.dataset.state = "error";
    }
  }

  // 5A smooth number count-up
  animateNumber(el, target, suffix = "", decimals = 0) {
    if (!el) return;
    const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || typeof requestAnimationFrame !== "function") {
      el.textContent = `${decimals ? target.toFixed(decimals) : Math.round(target)}${suffix}`;
      return;
    }
    const dur = 680;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const val = target * (1 - Math.pow(1 - p, 3));
      el.textContent = `${decimals ? val.toFixed(decimals) : Math.round(val)}${suffix}`;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  renderBentoAndPipeline(result) {
    const byId = Object.fromEntries(result.rows.map((r) => [r.id, r]));

    // 6E Telemetry Summary Strip
    if (this.signalSummary) {
      const summary = computeSignalSummary(result.rows);
      this.signalSummary.hidden = false;
      this.signalSummary.textContent = "";
      const makePill = (dotCls, text) => {
        const span = this.doc.createElement("span");
        span.className = "tele-pill";
        const dot = this.doc.createElement("span");
        dot.className = `tele-dot ${dotCls}`;
        span.append(dot, this.doc.createTextNode(text));
        return span;
      };
      this.signalSummary.append(
        makePill("tele-dot-found", `${summary.found} Found`),
        makePill("tele-dot-notfound", `${summary.not_found} Not found`),
        makePill("tele-dot-unknown", `${summary.unknown} Unknown`)
      );
      if (byId.sign_off?.status === "found") {
        this.signalSummary.append(makePill("tele-dot-gate", "CLA/DCO Gate"));
      }
    }

    // 3A 4-Card Bento KPIs
    if (this.kpiSection) {
      this.kpiSection.hidden = false;
      const split = parseExternalSplit(byId.external_prs);
      if (split) {
        this.animateNumber(this.kpiExtVal, split.pct, "%", 0);
        if (this.kpiExtBar) this.kpiExtBar.style.width = `${split.pct}%`;
        if (this.kpiExtSub) this.kpiExtSub.textContent = `${split.external}/${split.total} external · ${split.internal}/${split.total} core`;
        if (this.pipelineExtPct) this.pipelineExtPct.textContent = `${split.pct}%`;
      } else {
        if (this.kpiExtVal) this.kpiExtVal.textContent = "Unknown";
        if (this.kpiExtBar) this.kpiExtBar.style.width = "0%";
        if (this.kpiExtSub) this.kpiExtSub.textContent = "Insufficient PR sample";
        if (this.pipelineExtPct) this.pipelineExtPct.textContent = "--%";
      }

      const mergeRow = byId.merge_time;
      const mergeMatch = mergeRow?.status === "found"
        ? mergeRow.detail.match(/Median\s+(<\s*1|[\d.]+)\s+(\w+).*?across\s+(\d+)/i)
        : null;
      if (mergeMatch) {
        const rawVal = mergeMatch[1];
        const unit = mergeMatch[2];
        if (rawVal.startsWith("<")) {
          if (this.kpiMergeVal) this.kpiMergeVal.textContent = `< 1 ${unit.startsWith("min") ? "min" : unit}`;
        } else {
          const num = Number(rawVal);
          this.animateNumber(this.kpiMergeVal, num, ` ${unit}`, rawVal.includes(".") ? 1 : 0);
        }
        if (this.kpiMergeSub) this.kpiMergeSub.textContent = `Across ${mergeMatch[3]} recent merged PRs`;
      } else {
        if (this.kpiMergeVal) this.kpiMergeVal.textContent = mergeRow?.status === "unknown" ? "Unknown" : "N/A";
        if (this.kpiMergeSub) this.kpiMergeSub.textContent = "Not enough merged PRs";
      }

      const gateRow = byId.sign_off;
      if (this.kpiGateVal) {
        const hasGate = gateRow?.status === "found";
        const isDco = /dco|signed-off-by|commit\s+-s/i.test(gateRow?.evidence || "");
        const isCla = /\bcla\b|contributor license/i.test(gateRow?.evidence || "");
        this.kpiGateVal.textContent = hasGate
          ? (isCla && isDco ? "CLA + DCO" : isCla ? "CLA required" : isDco ? "DCO sign-off" : "Gate found")
          : (gateRow?.status === "unknown" ? "Unknown" : "None found");
        this.kpiGateVal.classList.toggle("kpi-val-rust", hasGate);
      }
      if (this.kpiGateSub) {
        this.kpiGateSub.textContent = gateRow?.source ? shortGitHubPath(gateRow.source) : "Checked docs";
      }

      const checkCount = (result.pr_checklist_items || []).length;
      if (this.kpiCheckVal) {
        if (byId.pr_checklist?.status === "found") {
          this.animateNumber(this.kpiCheckVal, checkCount, checkCount === 1 ? " item" : " items", 0);
        } else {
          this.kpiCheckVal.textContent = byId.pr_checklist?.status === "unknown" ? "Unknown" : "0 items";
        }
      }
      if (this.kpiCheckSub) {
        this.kpiCheckSub.textContent = byId.pr_checklist?.status === "found"
          ? shortGitHubPath(byId.pr_checklist.source)
          : "No PR template found";
      }
    }

    // 6D Hero SVG Pipeline live node statuses
    if (this.pipelineSlug) this.pipelineSlug.textContent = result.slug;
    const nodeIds = ["contrib_guide", "sign_off", "how_to_test", "pr_checklist", "external_prs"];
    for (const id of nodeIds) {
      const node = this.doc.querySelector(`[data-pipe-node="${id}"]`);
      const rail = this.doc.querySelector(`[data-pipe-rail="${id}"]`);
      const row = byId[id];
      const status = id === "sign_off" && row?.status === "found" ? "gate" : (row?.status || "unknown");
      if (node) node.dataset.status = status;
      if (rail) rail.dataset.status = status;
    }
  }

  renderResult(result) {
    this.syncActiveChip(result.slug, result.source_mode);
    this.renderBentoAndPipeline(result);

    if (this.metaBar) this.metaBar.hidden = false;
    if (this.repoLink) {
      this.repoLink.href = safeGitHubUrl(result.repo_url);
      this.repoLink.textContent = result.slug;
    }
    if (this.sourceBadge) {
      this.sourceBadge.textContent = SOURCE_MODE_LABELS[result.source_mode] || result.source_mode;
      this.sourceBadge.dataset.mode = result.source_mode;
    }
    if (this.refreshLiveBtn) {
      this.refreshLiveBtn.hidden = result.source_mode === "live";
    }
    if (this.fetchedAtEl) {
      const dateText = result.fetched_at ? result.fetched_at.slice(0, 16).replace("T", " ") + " UTC" : "";
      this.fetchedAtEl.textContent = dateText
        ? (result.source_mode === "snapshot" ? `Snapshot ${dateText}` : `Fetched ${dateText}`)
        : "";
    }
    if (this.rateLimitEl) {
      const rl = result.rate_limit;
      if (result.source_mode === "snapshot" && !result.fallback_reason) {
        this.rateLimitEl.textContent = "0 API calls used";
      } else if (rl && typeof rl.remaining === "number" && typeof rl.limit === "number") {
        this.rateLimitEl.textContent = `GitHub quota ${rl.remaining}/${rl.limit}`;
      } else {
        this.rateLimitEl.textContent = "Offline snapshot";
      }
    }
    if (this.statusBanner) {
      if (result.fallback_reason === "rate_limited") {
        this.statusBanner.textContent = `GitHub rate limit reached — showing saved snapshot for ${result.slug}`;
        this.statusBanner.dataset.state = "warning";
      } else if (result.fallback_reason === "network_error") {
        this.statusBanner.textContent = `Live GitHub request failed — showing saved snapshot for ${result.slug}`;
        this.statusBanner.dataset.state = "warning";
      } else {
        this.statusBanner.textContent = "";
        this.statusBanner.dataset.state = "idle";
      }
    }

    if (!this.tableBody) return;
    this.tableBody.textContent = "";

    result.rows.forEach((row, index) => {
      const tr = this.doc.createElement("tr");
      tr.style.setProperty("--row-i", String(index));

      const idxTd = this.doc.createElement("td");
      idxTd.className = "col-index";
      idxTd.textContent = String(index + 1).padStart(2, "0");

      const signalTd = this.doc.createElement("th");
      signalTd.scope = "row";
      signalTd.className = "col-signal";
      const signalTitle = this.doc.createElement("span");
      signalTitle.className = "signal-label";
      signalTitle.textContent = row.label;
      const signalId = this.doc.createElement("code");
      signalId.className = "signal-id";
      signalId.textContent = row.id;
      signalTd.append(signalTitle, signalId);

      const statusTd = this.doc.createElement("td");
      statusTd.className = "col-status";
      const isGate = row.id === "sign_off" && row.status === "found";
      statusTd.append(this.makeStatusMarker(isGate ? "gate" : row.status, isGate ? "Gate found" : undefined));

      const detailTd = this.doc.createElement("td");
      detailTd.className = "col-detail";
      const detailP = this.doc.createElement("p");
      detailP.className = "row-detail";
      detailP.textContent = row.detail;
      detailTd.append(detailP);
      const split = parseExternalSplit(row);
      if (split) {
        const meter = this.doc.createElement("div");
        meter.className = "split-meter";
        meter.setAttribute("role", "img");
        meter.setAttribute(
          "aria-label",
          `${split.pct}% external contributors (${split.external} of ${split.total} merged PRs)`
        );
        const track = this.doc.createElement("div");
        track.className = "split-track";
        const fill = this.doc.createElement("div");
        fill.className = "split-fill";
        fill.style.width = `${split.pct}%`;
        track.append(fill);
        const caption = this.doc.createElement("span");
        caption.className = "split-caption";
        caption.textContent = `External ${split.pct}% (${split.external}/${split.total}) · Maintainers ${100 - split.pct}% (${split.internal}/${split.total})`;
        meter.append(track, caption);
        detailTd.append(meter);
      }
      if (row.evidence) {
        const quote = this.doc.createElement("blockquote");
        quote.className = "row-evidence";
        quote.append(renderInlineMarkdown(this.doc, row.evidence));
        detailTd.append(quote);
      }

      const sourceTd = this.doc.createElement("td");
      sourceTd.className = "col-source";
      const link = this.doc.createElement("a");
      link.href = safeGitHubUrl(row.source);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = shortGitHubPath(row.source);
      sourceTd.append(link);

      tr.append(idxTd, signalTd, statusTd, detailTd, sourceTd);
      this.tableBody.append(tr);
    });

    this.renderContract(result);
    this.syncPinButton();
  }

  makeStatusMarker(status, customLabel) {
    const wrap = this.doc.createElement("span");
    wrap.className = `status-marker status-${status}`;
    const dot = this.doc.createElement("span");
    dot.className = "status-dot";
    dot.setAttribute("aria-hidden", "true");
    const label = this.doc.createElement("span");
    label.textContent = customLabel || STATUS_LABELS[status] || status;
    wrap.append(dot, label);
    return wrap;
  }

  renderContract(result) {
    if (!this.contractPanel || !this.contractGates) return;
    this.contractPanel.hidden = false;
    this.contractGates.textContent = "";

    const byId = Object.fromEntries(result.rows.map((r) => [r.id, r]));
    const gates = [];
    if (byId.sign_off?.status === "found" && byId.sign_off.evidence) {
      gates.push({ label: "Sign-off / CLA gate", text: byId.sign_off.evidence, href: byId.sign_off.source, isGate: true });
    }
    if (byId.how_to_test?.status === "found" && byId.how_to_test.evidence) {
      gates.push({ label: "Documented test command", text: byId.how_to_test.evidence, href: byId.how_to_test.source });
    }
    if (byId.contrib_guide?.status === "found" && byId.contrib_guide.evidence) {
      gates.push({ label: "Contribution guide", text: byId.contrib_guide.evidence, href: byId.contrib_guide.source });
    }

    for (const g of gates) {
      const item = this.doc.createElement("div");
      item.className = "contract-row" + (g.isGate ? " is-gate" : "");
      const top = this.doc.createElement("div");
      top.className = "contract-row-top";
      const lbl = this.doc.createElement("span");
      lbl.className = "contract-label";
      lbl.textContent = g.label;
      const src = this.doc.createElement("a");
      src.className = "contract-src";
      src.href = safeGitHubUrl(g.href);
      src.target = "_blank";
      src.rel = "noopener noreferrer";
      src.textContent = shortGitHubPath(g.href);
      top.append(lbl, src);

      const val = this.doc.createElement("p");
      val.className = "contract-value";
      val.append(renderInlineMarkdown(this.doc, g.text));
      item.append(top, val);
      this.contractGates.append(item);
    }

    if (Array.isArray(result.pr_checklist_items) && result.pr_checklist_items.length > 0) {
      const items = result.pr_checklist_items.slice(0, 8);
      const box = this.doc.createElement("div");
      box.className = "checklist-box";
      const headRow = this.doc.createElement("div");
      headRow.className = "checklist-head-row";
      const heading = this.doc.createElement("p");
      heading.className = "checklist-heading";
      heading.textContent = `PR template checklist (${result.pr_checklist_items.length})`;
      const headMeta = this.doc.createElement("div");
      headMeta.className = "checklist-head-meta";
      const progress = this.doc.createElement("span");
      progress.className = "checklist-progress";
      const resetBtn = this.doc.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "checklist-reset";
      resetBtn.textContent = "Reset";
      const checkboxes = [];
      const updateProgress = () => {
        const validCount = items.reduce((acc, _, i) => acc + (this.checkedItems.has(i) ? 1 : 0), 0);
        progress.textContent = `${validCount}/${items.length} checked`;
        resetBtn.hidden = validCount === 0;
      };
      resetBtn.addEventListener("click", () => {
        this.checkedItems.clear();
        this.saveCheckedItems(result.slug);
        checkboxes.forEach(({ cb, label }) => {
          cb.checked = false;
          label.classList.remove("is-checked");
        });
        updateProgress();
        this.updateBriefPreviews(result);
      });
      headMeta.append(progress, resetBtn);
      headRow.append(heading, headMeta);

      const ul = this.doc.createElement("ul");
      ul.className = "checklist-items";
      items.forEach((raw, idx) => {
        const cleanText = raw.replace(/^[-*]\s*(?:\[[ xX]\]\s*)?/, "");
        const li = this.doc.createElement("li");
        const label = this.doc.createElement("label");
        label.className = "checklist-item-label";
        const cb = this.doc.createElement("input");
        cb.type = "checkbox";
        cb.checked = this.checkedItems.has(idx);
        label.classList.toggle("is-checked", cb.checked);
        checkboxes.push({ cb, label });
        cb.addEventListener("change", () => {
          if (cb.checked) this.checkedItems.add(idx);
          else this.checkedItems.delete(idx);
          this.saveCheckedItems(result.slug);
          label.classList.toggle("is-checked", cb.checked);
          updateProgress();
          this.updateBriefPreviews(result);
        });
        const span = this.doc.createElement("span");
        span.append(renderInlineMarkdown(this.doc, cleanText));
        label.append(cb, span);
        li.append(label);
        ul.append(li);
      });
      updateProgress();
      box.append(headRow, ul);
      this.contractGates.append(box);
    }

    if (this.contractGates.childElementCount === 0) {
      const empty = this.doc.createElement("p");
      empty.className = "panel-meta";
      empty.textContent = "No explicit CLA/DCO, test command, or PR template checklist gates found in checked docs.";
      this.contractGates.append(empty);
    }

    this.updateBriefPreviews(result);
  }

  checklistStorageKey(slug) {
    return `mergebrief.checklist.${String(slug || "").toLowerCase()}`;
  }

  loadCheckedItems(slug) {
    if (typeof window === "undefined" || !slug) return new Set();
    try {
      const raw = window.localStorage.getItem(this.checklistStorageKey(slug));
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter((n) => Number.isInteger(n) && n >= 0));
      }
    } catch {}
    return new Set();
  }

  saveCheckedItems(slug) {
    if (typeof window === "undefined" || !slug) return;
    try {
      const key = this.checklistStorageKey(slug);
      if (this.checkedItems.size === 0) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, JSON.stringify([...this.checkedItems].sort((a, b) => a - b)));
      }
    } catch {}
  }

  buildBriefWithChecklist(result) {
    return formatAgentBrief({
      ...result,
      pr_checklist_items: applyChecklistChecks(result.pr_checklist_items, this.checkedItems),
    });
  }

  updateBriefPreviews(result) {
    // 6C Syntax-tinted Markdown & JSON previews (safe DOM nodes, zero innerHTML)
    if (this.markdownPreview) {
      const md = this.buildBriefWithChecklist(result);
      this.markdownPreview.textContent = "";
      md.split("\n").forEach((line, idx, arr) => {
        const span = this.doc.createElement("span");
        if (line.startsWith("#")) span.className = "tok-h";
        else if (line.startsWith(">")) span.className = "tok-m";
        else if (line.startsWith("- [x]")) span.className = "tok-done";
        else if (line.startsWith("- **")) span.className = "tok-k";
        span.textContent = line + (idx < arr.length - 1 ? "\n" : "");
        this.markdownPreview.append(span);
      });
    }
    if (this.jsonPreview) {
      this.jsonPreview.textContent = JSON.stringify(this.buildJsonPayload(result), null, 2);
    }
  }

  buildJsonPayload(result) {
    return {
      tool: "MergeBrief",
      slug: result.slug,
      repo_url: result.repo_url,
      fetched_at: result.fetched_at,
      source_mode: result.source_mode,
      pr_checklist_items: result.pr_checklist_items || [],
      rows: result.rows,
    };
  }

  syncUrl(slug, sourceMode) {
    if (typeof window === "undefined" || !slug) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("repo", slug);
      if (sourceMode === "snapshot") url.searchParams.set("mode", "snapshot");
      else url.searchParams.delete("mode");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch {}
  }

  async copyTextWithFeedback(button, text, copiedLabel) {
    if (!button) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      const labelEl = button.querySelector(".copy-btn-label");
      const prev = labelEl ? labelEl.textContent : button.textContent;
      if (labelEl) labelEl.textContent = copiedLabel;
      else button.textContent = copiedLabel;
      button.classList.add("is-copied");
      this.showToast(copiedLabel);
      setTimeout(() => {
        if (!button) return;
        if (labelEl) labelEl.textContent = prev;
        else button.textContent = prev;
        button.classList.remove("is-copied");
      }, 1800);
    } catch {
      this.showToast("Copy unavailable");
    }
  }

  async copyAgentBrief(button = this.copyBriefBtn) {
    if (!this.lastResult) return;
    await this.copyTextWithFeedback(button, this.buildBriefWithChecklist(this.lastResult), "Brief copied");
  }

  async copyJsonBrief() {
    if (!this.lastResult) return;
    await this.copyTextWithFeedback(
      this.copyJsonBtn,
      JSON.stringify(this.buildJsonPayload(this.lastResult), null, 2) + "\n",
      "JSON copied"
    );
  }

  async copyShareLink() {
    if (!this.lastResult || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("repo", this.lastResult.slug);
    if (this.lastResult.source_mode === "snapshot") url.searchParams.set("mode", "snapshot");
    else url.searchParams.delete("mode");
    await this.copyTextWithFeedback(this.copyLinkBtn, url.href, "Link copied");
  }

  togglePinCurrent() {
    if (!this.lastResult) return;
    const key = this.lastResult.slug.toLowerCase();
    if (this.pinned.has(key)) {
      this.pinned.delete(key);
    } else {
      if (this.pinned.size >= MAX_PINNED_REPOS) {
        const oldest = this.pinned.keys().next().value;
        this.pinned.delete(oldest);
      }
      this.pinned.set(key, this.lastResult);
    }
    this.syncPinButton();
    this.renderComparison();
    if (this.pinned.size > 0) {
      this.compareSection?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  syncPinButton() {
    if (!this.pinCompareBtn || !this.lastResult) return;
    const isPinned = this.pinned.has(this.lastResult.slug.toLowerCase());
    this.pinCompareBtn.textContent = isPinned ? "Pinned in compare" : "Pin to compare";
    this.pinCompareBtn.setAttribute("aria-pressed", isPinned ? "true" : "false");
  }

  async compareAllSnapshots() {
    const results = await Promise.all(
      BUNDLED_SNAPSHOTS.map((s) => analyzeRepository(s.slug, { preferSnapshot: true }))
    );
    for (const res of results) {
      if (res.ok) this.pinned.set(res.slug.toLowerCase(), res);
    }
    this.syncPinButton();
    this.renderComparison();
    this.compareSection?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  renderComparison() {
    if (!this.compareSection || !this.compareHead || !this.compareBody) return;
    const entries = [...this.pinned.values()];
    if (entries.length === 0) {
      this.compareSection.hidden = true;
      return;
    }

    this.compareSection.hidden = false;
    this.compareHead.textContent = "";
    this.compareBody.textContent = "";

    const headRow = this.doc.createElement("tr");
    const cornerTh = this.doc.createElement("th");
    cornerTh.scope = "col";
    cornerTh.textContent = "Signal";
    headRow.append(cornerTh);

    for (const entry of entries) {
      const th = this.doc.createElement("th");
      th.scope = "col";
      th.className = "compare-repo-th";
      const wrap = this.doc.createElement("div");
      wrap.className = "compare-col-head";
      const link = this.doc.createElement("a");
      link.href = safeGitHubUrl(entry.repo_url);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = entry.slug;
      const removeBtn = this.doc.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "compare-remove";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => {
        const key = entry.slug.toLowerCase();
        const saved = this.pinned.get(key);
        this.pinned.delete(key);
        this.syncPinButton();
        this.renderComparison();
        this.showToast(`Removed ${entry.slug} from comparison`, {
          undo: () => {
            if (saved) this.pinned.set(key, saved);
            this.syncPinButton();
            this.renderComparison();
          },
        });
      });
      wrap.append(link, removeBtn);
      th.append(wrap);
      headRow.append(th);
    }
    this.compareHead.append(headRow);

    for (const templateRow of entries[0].rows) {
      const tr = this.doc.createElement("tr");
      const matchedRows = entries.map((e) => e.rows.find((r) => r.id === templateRow.id));
      const differs = isCompareRowDifferent(matchedRows);
      tr.className = differs ? "is-diff" : "is-same";

      const labelTh = this.doc.createElement("th");
      labelTh.scope = "row";
      labelTh.className = "compare-signal-th";
      labelTh.textContent = templateRow.label;
      tr.append(labelTh);

      for (const match of matchedRows) {
        const td = this.doc.createElement("td");
        td.className = "compare-cell";
        if (match) {
          const isGate = match.id === "sign_off" && match.status === "found";
          td.append(this.makeStatusMarker(isGate ? "gate" : match.status, isGate ? "Gate found" : undefined));
          const summary = compactMetric(match);
          if (summary) {
            const meta = this.doc.createElement("span");
            meta.className = "compare-metric";
            meta.textContent = summary;
            td.append(meta);
          }
        }
        tr.append(td);
      }
      this.compareBody.append(tr);
    }
    this.compareTable?.classList.toggle("is-diff-only", this.diffOnly);
  }

  getSnapshotList() {
    return {
      ...listSnapshots(),
      current_repo: this.lastResult?.slug || null,
      current_source_mode: this.lastResult?.source_mode || null,
      pinned_repos: [...this.pinned.values()].map((r) => r.slug),
    };
  }
}

export function applyChecklistChecks(items = [], checkedSet = new Set()) {
  if (!Array.isArray(items)) return [];
  return items.map((item, idx) =>
    checkedSet.has(idx) ? String(item).replace(/^([-*]\s*)\[\s\]/, "$1[x]") : item
  );
}

export function computeSignalSummary(rows = []) {
  const counts = { found: 0, not_found: 0, unknown: 0 };
  for (const r of rows) {
    if (r?.status === "found") counts.found++;
    else if (r?.status === "not_found") counts.not_found++;
    else counts.unknown++;
  }
  return counts;
}

export function isCompareRowDifferent(matchedRows = []) {
  const signatures = new Set(
    matchedRows.filter(Boolean).map((r) => `${r.status}|${compactMetric(r)}`)
  );
  return signatures.size > 1;
}

function compactMetric(row) {
  if (row.status === "unknown") return "Data unavailable";
  if (row.id === "merge_time" && row.status === "found") {
    const m = row.detail.match(/Median\s+((?:<\s*1|[\d.]+)\s+\w+).*?across\s+(\d+)/i);
    return m ? `${m[1]} (${m[2]} PRs)` : row.detail;
  }
  if (row.id === "external_prs") {
    const ext = row.detail.match(/(\d+\s+of\s+\d+)\s+merged PRs\s+\((\d+%)\)/i);
    const rate = row.detail.match(/(\d+%)\)\.$/);
    if (ext && rate) return `${ext[2]} ext (${ext[1]}) · ${rate[1]} merged`;
    return row.detail;
  }
  if (row.id === "pr_checklist" && row.status === "found") {
    const m = row.detail.match(/lists\s+(\d+)\s+checkbox/i);
    return m ? `${m[1]} checklist items` : "Template present";
  }
  if (row.id === "recent_activity" && row.status === "found") {
    const m = row.detail.match(/(#\d+).*?(\d{4}-\d{2}-\d{2})/);
    return m ? `${m[1]} · ${m[2]}` : row.detail;
  }
  if (row.id === "starter_issues") {
    const m = row.detail.match(/^(\d+)\s+open.*?and\s+(\d+)\s+labeled/i);
    return m ? `${m[1]} GFI · ${m[2]} help wanted` : row.detail;
  }
  if (row.status === "found" && row.evidence) {
    const plain = parseInlineMarkdown(row.evidence).map((t) => t.value).join("");
    return plain.length > 64 ? plain.slice(0, 64).trimEnd() + "…" : plain;
  }
  return "";
}

export function parseExternalSplit(row) {
  if (!row || row.id !== "external_prs" || row.status === "unknown") return null;
  const match = String(row.detail || "").match(/^(\d+)\s+of\s+(\d+)\s+merged PRs\s+\((\d+)%\)/i);
  if (!match) return null;
  const external = Number(match[1]);
  const total = Number(match[2]);
  const pct = Math.min(100, Math.max(0, Number(match[3])));
  if (!Number.isFinite(total) || total <= 0 || external > total) return null;
  return { external, internal: total - external, total, pct };
}

export function parseInlineMarkdown(raw) {
  const cleaned = String(raw || "")
    .replace(/^\s*(?:[-*+]\s+(?:\[[ xX]\]\s*)?|#+\s+)/, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
    .trim();

  const tokens = [];
  const pattern = /(\*{2}[^*]+\*{2}|`[^`]+`)/g;
  let lastIndex = 0;
  for (const match of cleaned.matchAll(pattern)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ type: "text", value: cleaned.slice(lastIndex, idx) });
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      tokens.push({ type: "bold", value: token.slice(2, -2) });
    } else if (token.startsWith("`") && token.endsWith("`")) {
      tokens.push({ type: "code", value: token.slice(1, -1) });
    }
    lastIndex = idx + token.length;
  }
  if (lastIndex < cleaned.length) {
    tokens.push({ type: "text", value: cleaned.slice(lastIndex) });
  }
  return tokens;
}

function renderInlineMarkdown(doc, raw) {
  const frag = doc.createDocumentFragment();
  for (const tok of parseInlineMarkdown(raw)) {
    if (tok.type === "bold") {
      const strong = doc.createElement("strong");
      strong.textContent = tok.value;
      frag.append(strong);
    } else if (tok.type === "code") {
      const code = doc.createElement("code");
      code.className = "inline-code";
      code.textContent = tok.value;
      frag.append(code);
    } else {
      frag.append(doc.createTextNode(tok.value));
    }
  }
  return frag;
}

export function safeGitHubUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ""));
    if (parsed.protocol === "https:" && parsed.hostname === "github.com") {
      return parsed.href;
    }
  } catch {}
  return "https://github.com/";
}

function shortGitHubPath(url) {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length >= 4 && segments[2] === "blob") return segments.slice(4).join("/");
    if (segments.length >= 4 && segments[2] === "pull") return `pull/${segments[3]}`;
    if (segments.length >= 3 && (segments[2] === "issues" || segments[2] === "pulls")) {
      return parsed.search ? `${segments[2]} (filtered)` : segments[2];
    }
    return segments.slice(0, 2).join("/") || parsed.host;
  } catch {
    return url;
  }
}

export class DeskApp {
  static page = null;
  static start() {
    if (typeof document === "undefined") return null;
    if (!DeskApp.page) {
      DeskApp.page = new DeskPage(document);
      const params = new URLSearchParams(window.location.search);
      const requestedRepo = params.get("repo");
      const requestedMode = params.get("mode");
      if (requestedRepo && requestedRepo.trim()) {
        DeskApp.page.analyze(requestedRepo.trim(), { preferSnapshot: requestedMode === "snapshot" });
      } else {
        DeskApp.page.analyze("apache/commons-lang", { preferSnapshot: true });
      }
    }
    return DeskApp.page;
  }
}

if (typeof window !== "undefined") {
  DeskApp.start();
}
