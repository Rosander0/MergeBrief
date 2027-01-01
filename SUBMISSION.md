# Open Agentic Web Challenge — Submission Kit

- **Live URL:** https://mergebrief.vercel.app/
- **Source Repository:** https://github.com/Rosander0/MergeBrief
- **Published Network URL (peer-callable):** https://mergebrief.vercel.app/mergebrief
- **Documentation & Machine-Readable Endpoints:** https://mergebrief.vercel.app/docs.html
- **Privacy Notice:** https://mergebrief.vercel.app/docs.html#privacy (source: `PRIVACY.md`)
- **License:** Apache-2.0 (`LICENSE`)
- **Official Directory Listing (Merged):** https://github.com/cognizant-ai-labs/agentic-web/pull/480
- **Shared Community Tool (Upstream PR):** https://github.com/cognizant-ai-labs/agentic-web/pull/368
- **Deadline:** Mon Jan 11, 2027, 8:00 am PT (9:30 pm IST) — internal freeze Jan 9, 2027

---

## 1. Devpost Project Description (Copy-Ready)

### Elevator Pitch
MergeBrief is a zero-dependency, browser-native Open Agentic Web site that inspects any public GitHub repository for eight sourced pre-PR signals — external PR acceptance, merge speed, CLA/DCO gates, runnable test commands, and extracted PR template checklists — with no scores, sign-in, or AI key required, plus an optional two-agent BYOK assistant, consent-gated peer composition, and a peer-callable read-only action bridge.

### Problem
Before opening a pull request on an unfamiliar open-source repository, developers — and their AI coding agents — have to manually inspect `CONTRIBUTING.md`, `README.md`, `.github/pull_request_template.md`, issue labels, and closed pull requests across multiple tabs to answer basic pre-flight questions: *Do external PRs actually get merged here? How fast? Is there a CLA, DCO sign-off, or AI-disclosure requirement? What exact test command do maintainers expect?* General LLM chats frequently hallucinate outdated rules from training data or burn a dozen tool calls scraping untrusted markdown.

### What MergeBrief Does
- **Eight deterministic, sourced pre-PR signals (≤ 5 unauthenticated `api.github.com` calls):**
  1. `contrib_guide` — Contribution guide presence and verbatim excerpt (skipping HTML license boilerplate).
  2. `sign_off` — DCO (`Signed-off-by`, `git commit -s`) and CLA requirements across `CONTRIBUTING`, PR template, and `README`.
  3. `how_to_test` — Documented test commands (`mvn`, `npm test`, `pytest`, `node --test`, `go test`, etc.) or testing sections.
  4. `pr_checklist` — Verbatim markdown checkbox requirements extracted from `pull_request_template.md` (`0` API calls via `raw.githubusercontent.com`).
  5. `starter_issues` — Counts of open `"good first issue"` and `"help wanted"` issues via pagination `Link` headers.
  6. `merge_time` — Median time from `created_at` to `merged_at` (in minutes for sub-hour repos, hours otherwise) across up to 30 recent closed PRs (`< 5` merged PRs reported strictly as `unknown`).
  7. `external_prs` — Share of merged PRs authored by external contributors (`author_association`) plus overall merge rate (`0` extra API calls).
  8. `recent_activity` — Most recently merged PR number, date, and direct GitHub link.
- **No scores, grades, or verdicts:** Every row cites a direct GitHub URL, quotes verbatim excerpts (≤ 200 chars), and strictly separates missing data (`unknown`) from confirmed absence (`not_found`).
- **Interactive Pre-PR Contract Dock & Agent Export:** Check off PR template requirements right in the sticky **Checklist** tab (persisted per repo in `localStorage` with one-click `Reset`) and watch ticked items sync live as `- [x]` in the **Markdown** preview and exported brief. One-click **Copy brief for AI agent** (Markdown, explicitly fencing excerpts as untrusted data), **Copy JSON**, and **Copy link** (`?repo=owner/repo` deep-links).
- **Side-by-Side Comparison & Offline Resilience:** Pin up to 4 inspected repos (or click **Compare all 3** on bundled snapshots of `apache/commons-lang`, `TheAlgorithms/Java`, and `cognizant-ai-labs/agentic-web`) with a **Highlight differences** switch and Undo toast. Browser `localStorage` caching (15-min TTL), live `X-RateLimit-Remaining` telemetry, and automatic fallback to saved snapshots keep the site usable under GitHub's 60 req/hr unauthenticated limit.
- **Dual-Theme Instrument UI & Tabbed Two-Agent BYOK Modal:** Adaptive Dark (*Phosphor Oscilloscope*) and Light (*Daylight Instrument*) themes with a circular View-Transition toggle, live SVG Merge Hub, 4-card Bento KPI strip, `⌘K` / `Ctrl+K` Command Palette, floating bottom-right circular launcher opening a centered tabbed assistant modal (`Chat` | `Agents (2)` | `Dev Trace` + clickable starter chips) powered by `mergebrief_assistant` → `evidence_inspector`, and a dedicated **API Key** button opening the **AI Model Patch-Bay** BYOK modal.
- **Client-Side Security & Privacy Hardening:** Strict `Content-Security-Policy` (`script-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, pure DOM rendering (zero `innerHTML` on untrusted repository text), `safeGitHubUrl` (`https://github.com/`-only) link validation, `storage: null` isolation on cross-origin bridge calls, and a published browser-local privacy notice (`PRIVACY.md` & `docs.html#privacy`).

### Open Agentic Web MVP Spec (Profile 0.3) Sections Implemented
- **§2.1 & §2.2 Portable Data Profile:** Declarative two-agent HOCON source (`mergebrief.hocon`) compiled to resolved data (`mergebrief.network.json`) via `build_network.mjs`, with deny-by-default `sly_data` and prompt-injection grounding rules.
- **§3.1 Minimum Runtime Behavior & §6 Interoperability:** Browser-native execution via the untouched Apache-2.0 reference runtime, two-agent delegation (`mergebrief_assistant` → `evidence_inspector`), two grounded read-only site actions, and verified Stage 1 conformance (`S1–S2`, `M1–M5`, `L1`, `N1–N12`, `F1`, `R1`, `P1`, `P3`, `P5`, `P6`).
- **§3.2 & §3.3 Discovery, CORS & Peer Bridge:** Static HTTPS hosting on Vercel with `Access-Control-Allow-Origin: *` on `agent-manifest.json`, `mergebrief.network.json`, `links.json`, `agent-mcp.json`, and `.well-known/nsdeploy*.json`; strict `Content-Security-Policy` on HTML pages and `runtime/sandbox-worker.js`; a cross-origin read-only `bridge/action-bridge.html` verified via `check_partner.mjs`; live outbound peer composition calling **Already Decided** (`https://muratbhh222-hub.github.io/already-decided/already_decided`) after visitor approval on a consent card (verified under Stage 1 `P5`); and listed in the official directory (`cognizant-ai-labs/agentic-web#480`).
- **§4 BYOK Inference:** Standard BYOK manifest (`mock: false`, no hosted/embedded keys); full deterministic site usability without any AI key; restrictive CSP protecting browser-local BYOK storage.
- **§5 Fail Closed & Untrusted Instructions:** Missing data never masquerades as `not_found`; untrusted repository excerpts are rendered via pure DOM nodes (no `innerHTML`) and fenced as data in both agent instructions and exported briefs.

### Shared Tools Contributed to the Community
1. **Upstream Runtime Pull Request (`cognizant-ai-labs/agentic-web#368`):**
   - **URL:** https://github.com/cognizant-ai-labs/agentic-web/pull/368
   - **What it fixes:** Closes the documented gap in `skills/agentify-website/references/linking.md` where partner file fetches (`fetchManifest`, `fetchText`, and `Engine._loadPublishedLinks`) had no timeout and could freeze a visitor's chat indefinitely if a partner server hung. Adds a configurable 15 s default timeout (`DEFAULT_FETCH_TIMEOUT_MS`, `Engine({ fetchTimeoutMs })`) using `AbortController` + `setTimeout` (no `AbortSignal.any`), failing closed with `REMOTE_FETCH_TIMEOUT` per MVP spec §3.1 and §5. Synced across all 4 runtime copies with 5 new real loopback hanging-server tests (`tests/skills/agentify-website/runtime/remote-fetch-timeout.test.mjs`) and 1,375/1,375 full-suite passes.
2. **Zero-Dependency Pure Evidence Engine (`site/engine/`):**
   - Reusable, Apache-2.0 pure ESM modules (`analyze.js`, `github.js`, `snapshots.js`) with zero npm dependencies and 22 passing `node:test` unit, security, Markdown formatting, checklist-sync, and action-parity tests against 4 synthetic and 3 real repository snapshots.

### How to Test
- **Live zero-key walkthrough:** Visit https://mergebrief.vercel.app/, inspect **`apache/commons-lang`** (0 API calls), check off an item in the sticky **Checklist** tab, switch to **Markdown** to see `- [x]` live sync, click **`Copy brief for AI agent`**, then click **`Compare all 3`** and toggle **Highlight differences**. Paste any public GitHub URL (e.g. `https://github.com/vitejs/vite`) to run a live ≤ 5-call check, or press `⌘K` / `Ctrl+K` for the Command Palette.
- **Optional BYOK assistant:** Click the circular chat button at bottom-right, view the `Agents (2)` tab (`MergeBrief Assistant` + `Already Decided`), click **API Key** to open the **AI Model Patch-Bay** modal, connect Otari/OpenRouter or enter your own Gemini/Groq/OpenAI key, and click a starter chip or ask *"Compare the documented contribution signals of TheAlgorithms/Java and apache/commons-lang using their saved snapshots."*
- **Automated Stage 1 conformance check:**
  ```bash
  node conformance/check_site.mjs https://mergebrief.vercel.app/ --scripted-only
  # Or with a real provider key (e.g. CONFORMANCE_GEMINI_API_KEY / CONFORMANCE_GROQ_API_KEY / CONFORMANCE_OTARI_API_KEY):
  node conformance/check_site.mjs https://mergebrief.vercel.app/
  ```
- **Peer bridge check:**
  ```bash
  node skills/agentify-website/scripts/check_partner.mjs \
    https://mergebrief.vercel.app/mergebrief --origin https://example.com
  ```

---

## 2. 105-Second Demo Video Script (Narrate in Your Own Voice — Strictly Under 2 Minutes)

- **[0:00–0:15] Beat 1 — Hook & Opening Reveal (fresh load of `https://mergebrief.vercel.app/` in Dark Mode):**
  *On screen:* Split-curtain `00→100%` boot splash opens onto `apache/commons-lang`; hover over the Hero Merge Hub SVG showing the 4 colored rails flowing into `BRIEF OUT · 58%`.
  *"Before you or your AI coding agent spend hours writing a pull request for an unfamiliar GitHub repo, you want hard facts: do external PRs actually get merged here, how fast, is there a CLA or AI-disclosure gate, and what exact test command do maintainers expect? I built MergeBrief — a zero-dependency, browser-native Open Agentic Web site that answers all of that in seconds."*
- **[0:15–0:38] Beat 2 — Zero-Key Bento Telemetry & Sourced Ledger:**
  *On screen:* Sweep across the 4 Bento KPI cards (`58%`, `3.5 hours`, `CLA required`, `7 items`), scroll into rows `01–08`, click `TheAlgorithms/Java` chip (rails & KPIs animate with zero shift), then click back to `apache/commons-lang`.
  *"With zero sign-in and zero AI key, MergeBrief pulls eight deterministic, sourced signals using at most five unauthenticated GitHub API calls — or zero calls on bundled snapshots. Every row cites a direct GitHub link with strictly no scores or verdicts: missing data is always marked Unknown, never Not found. For `apache/commons-lang`, it immediately surfaces Apache's CLA gate, the bare `mvn` build command, all seven PR template checkboxes including Apache's AI-disclosure rule, and a 58% external PR share."*
- **[0:38–0:55] Beat 3 — Pre-PR Contract Dock, Agent Export & Diff Compare:**
  *On screen:* Tick 1 checkbox in **Checklist**, click **Markdown** briefly (shows `- [x]` synced), click **Copy brief for AI agent** (checkmark morph + toast), click **Compare all 3**, scroll to the table, and toggle **Highlight differences** ON.
  *"In the sticky Pre-PR Contract dock, you can check off requirements interactively, preview the prompt-injection-fenced Markdown brief or JSON, and copy it in one click to paste straight into Cursor, Claude, or any coding agent. Clicking Compare all 3 compares repositories side by side, and Highlight differences isolates where their gates and merge speeds diverge."*
- **[0:55–1:18] Beat 4 — Dual Theme Sweep, `⌘K`, Two-Agent Modal & Patch-Bay:**
  *On screen:* Click navbar Sun/Moon toggle (`850ms` circular Daylight reveal), press `Ctrl+K` briefly, click bottom-right chat launcher, click **Agents (2)** tab (`MergeBrief Assistant` + `Already Decided`), click **API Key** to briefly show **AI MODEL PATCH-BAY** (empty key field!), then `Esc` twice.
  *"Everything is keyboard-accessible via Command-K, with an adaptive Dark and Daylight theme. When you want conversational help, the floating button opens our browser-native two-agent network — `mergebrief_assistant` delegating to `evidence_inspector` — calling strictly read-only site actions, plus outbound peer composition to Already Decided for ADR checks behind a visitor consent card. And in the AI Model Patch-Bay, visitors can connect Otari, OpenRouter, or their own BYOK key, stored strictly in their browser."*
- **[1:18–1:45] Beat 5 — Docs, Stage 1 Conformance PASS & Community PR #368:**
  *On screen:* Click **Docs** (manifest, network JSON, `.well-known`, read-only bridge, Privacy), switch to Terminal showing `check_site.mjs` → `Result: PASS` + `22/22` tests, switch to GitHub PR `#368`.
  *"In Docs, all machine-readable Open Agentic Web endpoints and our cross-origin read-only bridge are published with strict CSP and CORS headers. The live site passes Stage 1 conformance (`check_site.mjs`) and `check_partner.mjs`, is listed in the official directory via merged PR #480, and is licensed under Apache-2.0. Finally, for the community, I contributed PR #368 to `cognizant-ai-labs/agentic-web` adding configurable timeouts to partner file fetches in the reference runtime, backed by real hanging-server tests and 1,375 passing suite tests. That's MergeBrief — thanks for watching."*

---

## 3. Screenshot Checklist (for Devpost Gallery)

1. **Hero + Live Merge Hub + 4-Card Bento KPI Strip (`apache/commons-lang`, Dark Mode):** Top view showing the MergeBrief keycap logo, floating pill navbar, Hero SVG Merge Hub, Inspector bar, and 4 Bento KPI cards.
2. **Evidence Ledger + Sticky Pre-PR Contract Dock (Daylight Mode):** Scrolled view showing rows `01`–`08` alongside the interactive checked PR template checklist, `Copy brief for AI agent` button, and **Side-by-Side Comparison** with **Highlight differences** enabled.
3. **Centered Tabbed Assistant Modal & AI Model Patch-Bay:** Show **Ask MergeBrief** (`Chat` / `Agents (2)` tab showing `MergeBrief Assistant` + `Already Decided`) and/or the **AI Model Patch-Bay** modal (with **NO** real API key visible!).
4. **Documentation & Privacy Page (`docs.html`):** Showing the 8-signal table, Privacy & BYOK notice, and the 4 machine-readable Open Agentic Web file cards.
5. **Verification Proof (Optional 5th image):** Terminal screenshot showing `check_site.mjs https://mergebrief.vercel.app/ --scripted-only` returning `Result: PASS` + `22/22` unit tests + GitHub PR #368 / merged PR #480.
