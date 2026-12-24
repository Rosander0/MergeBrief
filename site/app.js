// Deterministic, zero-key OSS Onboarding Desk page controller.
// Renders sourced contribution-readiness evidence rows with no scores or verdicts.

import { deriveNextSteps } from "./engine/analyze.js";
import { BUNDLED_SNAPSHOTS, analyzeRepository, listSnapshots } from "./engine/snapshots.js";

const STATUS_LABELS = {
  found: "Found",
  not_found: "Not found",
  unknown: "Unknown",
};

const SOURCE_MODE_LABELS = {
  live: "Live GitHub API",
  cache: "Browser cache",
  snapshot: "Saved snapshot",
};

class DeskPage {
  constructor(doc) {
    this.doc = doc;
    this.lastResult = null;
    this.chipButtons = new Map();
    this.form = doc.querySelector("#repo-form");
    this.input = doc.querySelector("#repo-input");
    this.submitBtn = doc.querySelector("#inspect-btn");
    this.statusBanner = doc.querySelector("#desk-status");
    this.metaBar = doc.querySelector("#repo-meta");
    this.repoLink = doc.querySelector("#repo-link");
    this.sourceBadge = doc.querySelector("#source-badge");
    this.rateLimitEl = doc.querySelector("#rate-limit");
    this.fetchedAtEl = doc.querySelector("#fetched-at");
    this.tableBody = doc.querySelector("#evidence-body");
    this.snapshotBar = doc.querySelector("#snapshot-buttons");
    this.nextStepsPanel = doc.querySelector("#next-steps-panel");
    this.nextStepsList = doc.querySelector("#next-steps-list");

    this.renderSnapshotButtons();
    this.form?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.analyze(this.input.value);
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
    const activeKey = sourceMode === "snapshot" && slug ? slug.toLowerCase() : "";
    for (const [key, btn] of this.chipButtons.entries()) {
      const active = key === activeKey;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    }
  }

  setBusy(busy, message = "") {
    if (this.submitBtn) this.submitBtn.disabled = busy;
    if (this.statusBanner) {
      this.statusBanner.textContent = message;
      this.statusBanner.dataset.state = busy ? "loading" : "idle";
    }
  }

  async analyze(repoInput, { preferSnapshot = false, bypassCache = false } = {}) {
    const trimmed = String(repoInput || "").trim();
    if (this.input && trimmed) this.input.value = trimmed;
    this.setBusy(true, preferSnapshot ? `Loading saved snapshot for ${trimmed}…` : `Inspecting ${trimmed}…`);

    const result = await analyzeRepository(trimmed, { preferSnapshot, bypassCache });
    this.setBusy(false);

    if (!result.ok) {
      this.renderError(result);
      return result;
    }

    this.lastResult = result;
    this.renderResult(result);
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

  renderResult(result) {
    this.syncActiveChip(result.slug, result.source_mode);
    if (this.metaBar) this.metaBar.hidden = false;

    if (this.repoLink) {
      this.repoLink.href = result.repo_url;
      this.repoLink.textContent = result.slug;
    }

    if (this.sourceBadge) {
      this.sourceBadge.textContent = SOURCE_MODE_LABELS[result.source_mode] || result.source_mode;
      this.sourceBadge.dataset.mode = result.source_mode;
    }

    if (this.fetchedAtEl) {
      const dateText = result.fetched_at ? result.fetched_at.slice(0, 16).replace("T", " ") + " UTC" : "";
      this.fetchedAtEl.textContent = dateText ? `Snapshot ${dateText}` : "";
      if (result.source_mode !== "snapshot" && dateText) {
        this.fetchedAtEl.textContent = `Fetched ${dateText}`;
      }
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
        this.statusBanner.textContent =
          `GitHub rate limit reached — showing saved snapshot for ${result.slug}`;
        this.statusBanner.dataset.state = "warning";
      } else if (result.fallback_reason === "network_error") {
        this.statusBanner.textContent =
          `Live GitHub request failed — showing saved snapshot for ${result.slug}`;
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
      const statusWrap = this.doc.createElement("span");
      statusWrap.className = `status-marker status-${row.status}`;
      const dot = this.doc.createElement("span");
      dot.className = "status-dot";
      dot.setAttribute("aria-hidden", "true");
      const labelText = this.doc.createElement("span");
      labelText.textContent = STATUS_LABELS[row.status] || row.status;
      statusWrap.append(dot, labelText);
      statusTd.append(statusWrap);

      const detailTd = this.doc.createElement("td");
      detailTd.className = "col-detail";
      const detailP = this.doc.createElement("p");
      detailP.className = "row-detail";
      detailP.textContent = row.detail;
      detailTd.append(detailP);
      if (row.evidence) {
        const quote = this.doc.createElement("blockquote");
        quote.className = "row-evidence";
        const code = this.doc.createElement("code");
        code.textContent = row.evidence;
        quote.append(code);
        detailTd.append(quote);
      }

      const sourceTd = this.doc.createElement("td");
      sourceTd.className = "col-source";
      const link = this.doc.createElement("a");
      link.href = row.source;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = shortGitHubPath(row.source);
      sourceTd.append(link);

      tr.append(idxTd, signalTd, statusTd, detailTd, sourceTd);
      this.tableBody.append(tr);
    });

    this.renderNextSteps(result);
  }

  renderNextSteps(result) {
    if (!this.nextStepsPanel || !this.nextStepsList) return;
    const steps = deriveNextSteps(result.rows, result.repo_url);
    this.nextStepsList.textContent = "";
    if (!steps.length) {
      this.nextStepsPanel.hidden = true;
      return;
    }
    this.nextStepsPanel.hidden = false;
    for (const step of steps) {
      const li = this.doc.createElement("li");
      li.className = "next-step-item";

      const textCol = this.doc.createElement("div");
      textCol.className = "next-step-text";
      const actionEl = this.doc.createElement("span");
      actionEl.className = "next-step-action";
      actionEl.textContent = step.action;
      const basisEl = this.doc.createElement("span");
      basisEl.className = "next-step-basis";
      basisEl.textContent = step.basis;
      textCol.append(actionEl, basisEl);

      const link = this.doc.createElement("a");
      link.className = "next-step-link";
      link.href = step.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = step.link_label;

      li.append(textCol, link);
      this.nextStepsList.append(li);
    }
  }

  getSnapshotList() {
    return {
      ...listSnapshots(),
      current_repo: this.lastResult?.slug || null,
      current_source_mode: this.lastResult?.source_mode || null,
    };
  }
}

function shortGitHubPath(url) {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments.length >= 4 && segments[2] === "blob") {
      return segments.slice(4).join("/");
    }
    if (segments.length >= 4 && segments[2] === "pull") {
      return `pull/${segments[3]}`;
    }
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
      DeskApp.page.analyze("cognizant-ai-labs/agentic-web", { preferSnapshot: true });
    }
    return DeskApp.page;
  }
}

if (typeof window !== "undefined") {
  DeskApp.start();
}
