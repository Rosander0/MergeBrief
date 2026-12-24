// Deterministic, zero-key OSS Onboarding Desk page controller.
// Renders sourced contribution-readiness evidence rows with no scores or verdicts.

import { BUNDLED_SNAPSHOTS, analyzeRepository, listSnapshots } from "./engine/snapshots.js";

const STATUS_LABELS = {
  found: "Found",
  not_found: "Not found",
  unknown: "Unknown",
};

const SOURCE_MODE_LABELS = {
  live: "Live GitHub API",
  cache: "Browser cache (15m TTL)",
  snapshot: "Saved snapshot",
};

class DeskPage {
  constructor(doc) {
    this.doc = doc;
    this.lastResult = null;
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

    this.renderSnapshotButtons();
    this.form?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.analyze(this.input.value);
    });
  }

  renderSnapshotButtons() {
    if (!this.snapshotBar) return;
    this.snapshotBar.textContent = "";
    for (const snap of BUNDLED_SNAPSHOTS) {
      const btn = this.doc.createElement("button");
      btn.type = "button";
      btn.className = "snapshot-chip";
      btn.textContent = snap.slug;
      btn.title = `Load saved snapshot for ${snap.slug} without using GitHub API quota`;
      btn.addEventListener("click", () => {
        if (this.input) this.input.value = snap.repo_url;
        this.analyze(snap.slug, { preferSnapshot: true });
      });
      this.snapshotBar.append(btn);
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
      let msg = result.reason || "Could not inspect that repository.";
      if (result.code === "rate_limited") {
        msg += " Select one of the saved snapshots above to inspect offline.";
      }
      this.statusBanner.textContent = msg;
      this.statusBanner.dataset.state = "error";
    }
  }

  renderResult(result) {
    if (this.metaBar) this.metaBar.hidden = false;

    if (this.repoLink) {
      this.repoLink.href = result.repo_url;
      this.repoLink.textContent = result.slug;
    }

    if (this.sourceBadge) {
      const label = SOURCE_MODE_LABELS[result.source_mode] || result.source_mode;
      this.sourceBadge.textContent = label;
      this.sourceBadge.dataset.mode = result.source_mode;
    }

    if (this.fetchedAtEl) {
      const dateText = result.fetched_at ? result.fetched_at.replace("T", " ").replace(/\.\d+Z$/, " UTC") : "";
      this.fetchedAtEl.textContent = dateText ? `Fetched: ${dateText}` : "";
    }

    if (this.rateLimitEl) {
      const rl = result.rate_limit;
      if (rl && typeof rl.remaining === "number" && typeof rl.limit === "number") {
        this.rateLimitEl.textContent = `GitHub API remaining: ${rl.remaining} / ${rl.limit}`;
      } else {
        this.rateLimitEl.textContent = "GitHub API remaining: n/a (snapshot)";
      }
    }

    if (this.statusBanner) {
      if (result.fallback_reason === "rate_limited") {
        this.statusBanner.textContent =
          `GitHub unauthenticated rate limit reached — showing the bundled saved snapshot for ${result.slug}.`;
        this.statusBanner.dataset.state = "warning";
      } else if (result.fallback_reason === "network_error") {
        this.statusBanner.textContent =
          `Live GitHub request failed — showing the bundled saved snapshot for ${result.slug}.`;
        this.statusBanner.dataset.state = "warning";
      } else if (result.source_mode === "snapshot") {
        this.statusBanner.textContent = `Showing saved snapshot for ${result.slug} (0 GitHub API calls used).`;
        this.statusBanner.dataset.state = "ok";
      } else if (result.source_mode === "cache") {
        this.statusBanner.textContent = `Showing cached browser data for ${result.slug} (0 GitHub API calls used).`;
        this.statusBanner.dataset.state = "ok";
      } else {
        this.statusBanner.textContent = `Inspected live data for ${result.slug} (5 GitHub API calls max).`;
        this.statusBanner.dataset.state = "ok";
      }
    }

    if (!this.tableBody) return;
    this.tableBody.textContent = "";

    for (const row of result.rows) {
      const tr = this.doc.createElement("tr");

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
      const pill = this.doc.createElement("span");
      pill.className = `status-pill status-${row.status}`;
      pill.textContent = STATUS_LABELS[row.status] || row.status;
      statusTd.append(pill);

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

      tr.append(signalTd, statusTd, detailTd, sourceTd);
      this.tableBody.append(tr);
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
    const path = parsed.pathname.replace(/^\/+/, "");
    return parsed.search ? `${path}${parsed.search}` : path || parsed.host;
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
      // Populate immediately from bundled snapshot (zero API calls, works offline).
      DeskApp.page.analyze("cognizant-ai-labs/agentic-web", { preferSnapshot: true });
    }
    return DeskApp.page;
  }
}

if (typeof window !== "undefined") {
  DeskApp.start();
}
