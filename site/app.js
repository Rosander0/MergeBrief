// Deterministic, zero-key MergeBrief page controller.
// Renders 8 sourced pre-PR signals, repo-specific contract export for AI agents, and side-by-side comparison.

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

    this.contractPanel = doc.querySelector("#contract-panel");
    this.contractGates = doc.querySelector("#contract-gates");
    this.copyBriefBtn = doc.querySelector("#copy-brief-btn");
    this.copyJsonBtn = doc.querySelector("#copy-json-btn");
    this.copyLinkBtn = doc.querySelector("#copy-link-btn");
    this.pinCompareBtn = doc.querySelector("#pin-compare-btn");
    this.compareAllBtn = doc.querySelector("#compare-snapshots-btn");
    this.compareSection = doc.querySelector("#compare-section");
    this.compareHead = doc.querySelector("#compare-head");
    this.compareBody = doc.querySelector("#compare-body");
    this.clearCompareBtn = doc.querySelector("#clear-compare-btn");

    this.renderSnapshotButtons();
    this.form?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.analyze(this.input.value);
    });
    this.copyBriefBtn?.addEventListener("click", () => this.copyAgentBrief());
    this.copyJsonBtn?.addEventListener("click", () => this.copyJsonBrief());
    this.copyLinkBtn?.addEventListener("click", () => this.copyShareLink());
    this.pinCompareBtn?.addEventListener("click", () => this.togglePinCurrent());
    this.compareAllBtn?.addEventListener("click", () => this.compareAllSnapshots());
    this.refreshLiveBtn?.addEventListener("click", () => {
      if (this.lastResult) this.analyze(this.lastResult.slug, { preferSnapshot: false, bypassCache: true });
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
    this.wireShortcuts();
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

  wireShortcuts() {
    this.doc.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && this.doc.activeElement === this.input) {
        this.input.blur();
        return;
      }
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || event.target?.isContentEditable) return;
      const assistantOpen = !this.doc.querySelector("#assistant")?.hidden;
      if (assistantOpen) return;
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

  renderResult(result) {
    this.syncActiveChip(result.slug, result.source_mode);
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
      statusTd.append(this.makeStatusMarker(row.status));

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
        const code = this.doc.createElement("code");
        code.textContent = row.evidence;
        quote.append(code);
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

  makeStatusMarker(status) {
    const wrap = this.doc.createElement("span");
    wrap.className = `status-marker status-${status}`;
    const dot = this.doc.createElement("span");
    dot.className = "status-dot";
    dot.setAttribute("aria-hidden", "true");
    const label = this.doc.createElement("span");
    label.textContent = STATUS_LABELS[status] || status;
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
      gates.push({ label: "Sign-off / CLA gate", text: byId.sign_off.evidence, href: byId.sign_off.source });
    }
    if (byId.how_to_test?.status === "found" && byId.how_to_test.evidence) {
      gates.push({ label: "Documented test command", text: byId.how_to_test.evidence, href: byId.how_to_test.source });
    }
    if (byId.external_prs?.status === "found" || byId.external_prs?.status === "not_found") {
      gates.push({ label: "External PR & merge ratio", text: byId.external_prs.detail, href: byId.external_prs.source });
    }
    if (byId.merge_time?.status === "found") {
      gates.push({ label: "Observed merge cadence", text: byId.merge_time.detail, href: byId.merge_time.source });
    }

    if (gates.length > 0) {
      const dl = this.doc.createElement("dl");
      dl.className = "contract-dl";
      for (const gate of gates) {
        const item = this.doc.createElement("div");
        item.className = "contract-row";
        const dt = this.doc.createElement("dt");
        dt.textContent = gate.label;
        const dd = this.doc.createElement("dd");
        const span = this.doc.createElement("span");
        span.textContent = gate.text;
        const link = this.doc.createElement("a");
        link.href = safeGitHubUrl(gate.href);
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Source";
        dd.append(span, link);
        item.append(dt, dd);
        dl.append(item);
      }
      this.contractGates.append(dl);
    }

    if (Array.isArray(result.pr_checklist_items) && result.pr_checklist_items.length > 0) {
      const box = this.doc.createElement("div");
      box.className = "checklist-box";
      const heading = this.doc.createElement("p");
      heading.className = "checklist-heading";
      heading.textContent = `Extracted PR template checklist (${result.pr_checklist_items.length})`;
      const ul = this.doc.createElement("ul");
      ul.className = "checklist-items";
      for (const item of result.pr_checklist_items.slice(0, 6)) {
        const li = this.doc.createElement("li");
        li.textContent = item.replace(/^[-*]\s*/, "");
        ul.append(li);
      }
      box.append(heading, ul);
      this.contractGates.append(box);
    }

    if (this.contractGates.childElementCount === 0) {
      const empty = this.doc.createElement("p");
      empty.className = "panel-meta";
      empty.textContent = "No explicit CLA/DCO, test command, or PR template checklist gates found in checked docs.";
      this.contractGates.append(empty);
    }
  }

  syncUrl(slug, sourceMode) {
    if (typeof window === "undefined" || !slug) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("repo", slug);
      if (sourceMode === "snapshot") url.searchParams.set("mode", "snapshot");
      else url.searchParams.delete("mode");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch {
      // Ignore history API errors in restricted contexts.
    }
  }

  async copyTextWithFeedback(button, text, copiedLabel) {
    if (!button) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      const prev = button.textContent;
      button.textContent = copiedLabel;
      this.showToast(copiedLabel);
      setTimeout(() => {
        if (button) button.textContent = prev;
      }, 1800);
    } catch {
      button.textContent = "Copy unavailable";
    }
  }

  async copyAgentBrief() {
    if (!this.lastResult) return;
    await this.copyTextWithFeedback(this.copyBriefBtn, formatAgentBrief(this.lastResult), "Brief copied");
  }

  async copyJsonBrief() {
    if (!this.lastResult) return;
    const payload = {
      tool: "MergeBrief",
      slug: this.lastResult.slug,
      repo_url: this.lastResult.repo_url,
      fetched_at: this.lastResult.fetched_at,
      source_mode: this.lastResult.source_mode,
      pr_checklist_items: this.lastResult.pr_checklist_items || [],
      rows: this.lastResult.rows,
    };
    await this.copyTextWithFeedback(this.copyJsonBtn, JSON.stringify(payload, null, 2) + "\n", "JSON copied");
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
      const labelTh = this.doc.createElement("th");
      labelTh.scope = "row";
      labelTh.className = "compare-signal-th";
      labelTh.textContent = templateRow.label;
      tr.append(labelTh);

      for (const entry of entries) {
        const match = entry.rows.find((r) => r.id === templateRow.id);
        const td = this.doc.createElement("td");
        td.className = "compare-cell";
        if (match) {
          td.append(this.makeStatusMarker(match.status));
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

function compactMetric(row) {
  if (row.status === "unknown") return "Data unavailable";
  if (row.id === "merge_time" && row.status === "found") {
    const m = row.detail.match(/Median\s+([\d.]+\s+\w+).*?across\s+(\d+)/i);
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
    return row.evidence.length > 56 ? row.evidence.slice(0, 56) + "…" : row.evidence;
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

export function safeGitHubUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ""));
    if (parsed.protocol === "https:" && parsed.hostname === "github.com") {
      return parsed.href;
    }
  } catch {
    // Fall through to safe default.
  }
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
        DeskApp.page.analyze("cognizant-ai-labs/agentic-web", { preferSnapshot: true });
      }
    }
    return DeskApp.page;
  }
}

if (typeof window !== "undefined") {
  DeskApp.start();
}
