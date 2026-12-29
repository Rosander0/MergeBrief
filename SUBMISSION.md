# Open Agentic Web Challenge — Submission Kit

- **Live URL:** https://oss-onboarding-desk.vercel.app/
- **Source Repository:** https://github.com/Rosander0/oss-onboarding-desk
- **Published Network URL (peer-callable):** https://oss-onboarding-desk.vercel.app/mergebrief
- **Documentation & Machine-Readable Endpoints:** https://oss-onboarding-desk.vercel.app/docs.html
- **Shared Community Tool (Upstream PR):** https://github.com/cognizant-ai-labs/agentic-web/pull/368
- **Deadline:** Mon Jan 11, 2027, 8:00 am PT (9:30 pm IST) — internal freeze Jan 9, 2027

---

## 1. Devpost Project Description (Copy-Ready)

### Elevator Pitch
MergeBrief is a zero-dependency, browser-native Open Agentic Web site that inspects any public GitHub repository for eight sourced pre-PR signals — external PR acceptance, merge speed, CLA/DCO gates, runnable test commands, and extracted PR template checklists — with no scores, sign-in, or AI key required, plus an optional two-agent BYOK assistant and a peer-callable read-only action bridge.

### Problem
Before opening a pull request on an unfamiliar open-source repository, developers — and their AI coding agents — have to manually inspect `CONTRIBUTING.md`, `README.md`, `.github/pull_request_template.md`, issue labels, and closed pull requests across multiple tabs to answer basic pre-flight questions: *Do external PRs actually get merged here? How fast? Is there a CLA, DCO sign-off, or AI-disclosure requirement? What exact test command do maintainers expect?* General LLM chats frequently hallucinate outdated rules from training data or burn a dozen tool calls scraping untrusted markdown.

### What MergeBrief Does
- **Eight deterministic, sourced pre-PR signals (≤ 5 unauthenticated `api.github.com` calls):**
  1. `contrib_guide` — Contribution guide presence and verbatim excerpt (skipping HTML license boilerplate).
  2. `sign_off` — DCO (`Signed-off-by`, `git commit -s`) and CLA requirements across `CONTRIBUTING`, PR template, and `README`.
  3. `how_to_test` — Documented test commands (`mvn`, `npm test`, `pytest`, `node --test`, `go test`, etc.) or testing sections.
  4. `pr_checklist` — Verbatim markdown checkbox requirements extracted from `pull_request_template.md` (`0` API calls via `raw.githubusercontent.com`).
  5. `starter_issues` — Counts of open `"good first issue"` and `"help wanted"` issues via pagination `Link` headers.
  6. `merge_time` — Median hours from `created_at` to `merged_at` across up to 30 recent closed PRs (`< 5` merged PRs reported strictly as `unknown`).
  7. `external_prs` — Share of merged PRs authored by external contributors (`author_association`) plus overall merge rate (`0` extra API calls).
  8. `recent_activity` — Most recently merged PR number, date, and direct GitHub link.
- **No scores, grades, or verdicts:** Every row cites a direct GitHub URL, quotes verbatim excerpts (≤ 200 chars), and strictly separates missing data (`unknown`) from confirmed absence (`not_found`).
- **Pre-PR Contract, Agent Export & Shareable Deep-Links:** One-click **Copy brief for AI agent** (Markdown), **Copy JSON** (structured payload), and **Copy link** (`?repo=owner/repo` deep-links) produces a compact Markdown brief (explicitly marking excerpts as untrusted data, not instructions) ready to hand to any coding agent before writing code.
- **Side-by-Side Comparison & Offline Resilience:** Pin up to 4 inspected repos (or click **Compare all 3** on bundled snapshots of `apache/commons-lang`, `TheAlgorithms/Java`, and `cognizant-ai-labs/agentic-web`). Browser `localStorage` caching (15-min TTL), live `X-RateLimit-Remaining` telemetry, and automatic fallback to saved snapshots keep the site usable under GitHub's 60 req/hr unauthenticated limit.
- **Minimal UI with Floating Two-Agent BYOK Assistant:** High-contrast Swiss-style layout with a sticky floating pill navbar, separated Inspector and Evidence Ledger panels, a floating bottom-right circular assistant launcher (`mergebrief_assistant` delegating repository analysis to `evidence_inspector`), and a dedicated **AI model settings** button that opens BYOK configuration in a clean centered modal popup.
- **Client-Side Security Hardening:** Strict `Content-Security-Policy` (`script-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `textContent`-only DOM rendering, `safeGitHubUrl` (`https://github.com/`-only) link validation, and `storage: null` isolation on cross-origin bridge calls.

### Open Agentic Web MVP Spec (Profile 0.3) Sections Implemented
- **§2.1 & §2.2 Portable Data Profile:** Declarative two-agent HOCON source (`mergebrief.hocon`) compiled to resolved data (`mergebrief.network.json`) via `build_network.mjs`, with deny-by-default `sly_data` and prompt-injection grounding rules.
- **§3.1 Minimum Runtime Behavior & §6 Interoperability:** Browser-native execution via the untouched Apache-2.0 reference runtime, two-agent delegation (`mergebrief_assistant` → `evidence_inspector`), two grounded read-only site actions, and verified Stage 1 conformance (`S1–S2`, `M1–M5`, `L1`, `N1–N12`, `F1`, `R1`, `P1`, `P3`, `P5`, `P6`).
- **§3.2 & §3.3 Discovery, CORS & Peer Bridge:** Static HTTPS hosting on Vercel with `Access-Control-Allow-Origin: *` on `agent-manifest.json`, `mergebrief.network.json`, `links.json`, `agent-mcp.json`, and `.well-known/nsdeploy*.json`; strict `Content-Security-Policy` on HTML pages and `runtime/sandbox-worker.js`; a cross-origin read-only `bridge/action-bridge.html` verified via `check_partner.mjs`, AND live outbound peer composition calling **Already Decided** (`https://muratbhh222-hub.github.io/already-decided/already_decided`) after visitor approval on a consent card (verified under Stage 1 `P5`).
- **§4 BYOK Inference:** Standard BYOK manifest (`mock: false`, no hosted/embedded keys); full deterministic site usability without any AI key; restrictive CSP protecting browser-local BYOK storage.
- **§5 Fail Closed & Untrusted Instructions:** Missing data never masquerades as `not_found`; untrusted repository excerpts are XSS-safe (`textContent` only) and fenced as data in both agent instructions and exported briefs.

### Shared Tools Contributed to the Community
1. **Upstream Runtime Pull Request (`cognizant-ai-labs/agentic-web#368`):**
   - **URL:** https://github.com/cognizant-ai-labs/agentic-web/pull/368
   - **What it fixes:** Closes the documented gap in `skills/agentify-website/references/linking.md` where partner file fetches (`fetchManifest`, `fetchText`, and `Engine._loadPublishedLinks`) had no timeout and could freeze a visitor's chat indefinitely if a partner server hung. Adds a configurable 15 s default timeout (`DEFAULT_FETCH_TIMEOUT_MS`, `Engine({ fetchTimeoutMs })`) using `AbortController` + `setTimeout` (no `AbortSignal.any`), failing closed with `REMOTE_FETCH_TIMEOUT` per MVP spec §3.1 and §5. Synced across all 4 runtime copies with 5 new real loopback hanging-server tests (`tests/skills/agentify-website/runtime/remote-fetch-timeout.test.mjs`) and 1,375/1,375 full-suite passes.
2. **Zero-Dependency Pure Evidence Engine (`site/engine/`):**
   - Reusable, pure ESM modules (`analyze.js`, `github.js`, `snapshots.js`) with zero npm dependencies and 17 `node:test` unit, security, and action-parity tests against 4 synthetic and 3 real repository snapshots.

### How to Test
- **Live zero-key walkthrough:** Visit https://oss-onboarding-desk.vercel.app/, click **`apache/commons-lang`** (0 API calls), inspect the 8 rows + extracted Apache CLA & AI-disclosure checklist, click **`Copy brief for AI agent`**, then click **`Compare all 3`**. Paste any public GitHub URL (e.g. `https://github.com/vitejs/vite`) to run a live 5-call check.
- **Optional BYOK assistant:** Click the circular chat button at bottom-right, click **AI model settings** in the assistant header to open the centered settings modal, connect Otari/OpenRouter or enter your own Gemini/Groq/OpenAI key, and ask *"Compare the documented contribution signals of TheAlgorithms/Java and apache/commons-lang using their saved snapshots."*
- **Automated Stage 1 conformance check:**
  ```bash
  node conformance/check_site.mjs https://oss-onboarding-desk.vercel.app/ --scripted-only
  # Or with a real provider key (e.g. CONFORMANCE_GEMINI_API_KEY / CONFORMANCE_GROQ_API_KEY / CONFORMANCE_OTARI_API_KEY):
  node conformance/check_site.mjs https://oss-onboarding-desk.vercel.app/
  ```
- **Peer bridge check:**
  ```bash
  node skills/agentify-website/scripts/check_partner.mjs \
    https://oss-onboarding-desk.vercel.app/mergebrief --origin https://example.com
  ```

---

## 2. 100-Second Demo Video Script (Narrate in Your Own Voice — Strictly Under 2 Minutes)

- **[0:00–0:15] Hook (on `https://oss-onboarding-desk.vercel.app/`):**
  *"Before you or your AI coding agent spend three hours writing a pull request for an unfamiliar GitHub repo, you want hard facts: do external PRs actually get merged here, how fast, is there a CLA or AI-disclosure gate, and what test command do maintainers expect? I built MergeBrief — a static, zero-key Open Agentic Web site."*
- **[0:15–0:35] Zero-Key Ledger & Pre-PR Contract (click `apache/commons-lang`):**
  *"With no sign-in and no AI key, clicking `apache/commons-lang` — or pasting any public GitHub URL, using at most five unauthenticated API calls — returns eight factual rows with direct GitHub links and zero scores or verdicts. Row 2 quotes Apache's CLA requirement, row 3 quotes the exact `mvn` command, row 4 extracts all seven checkboxes from the PR template including Apache's AI-usage disclosure, and row 7 shows 58% of merged PRs came from external contributors."*
- **[0:35–0:55] Agent Export & Side-by-Side Comparison (click `Copy brief for AI agent`, then `Compare all 3`):**
  *"Clicking 'Copy brief for AI agent' copies a compact, sourced, prompt-injection-safe Markdown brief you can drop straight into your coding agent. Clicking 'Compare all 3' lays out `apache/commons-lang`, `TheAlgorithms/Java`, and `cognizant-ai-labs/agentic-web` side by side across all eight signals."*
- **[0:55–1:20] Two-Agent BYOK Assistant, Settings Modal & Docs (click bottom-right circle → click `AI model settings` briefly → close → click `Docs`):**
  *"When you want conversational analysis, the bottom-right button opens a browser-native two-agent network — `mergebrief_assistant` delegating to `evidence_inspector` — calling only read-only actions. Clicking 'AI model settings' opens a separate BYOK modal where keys stay in your browser and go only to your chosen provider. In Docs, you can inspect the published `agent-manifest.json`, compiled `.network.json`, `.well-known` discovery, and our read-only cross-origin bridge so other agentic sites can call us directly."*
- **[1:20–1:40] Conformance, Security & Community PR (show terminal `check_site.mjs` PASS + PR #368):**
  *"The live Vercel site enforces strict CSP headers and passes Stage 1 conformance (`check_site.mjs`) and `check_partner.mjs`. And for the community, I opened PR #368 on `cognizant-ai-labs/agentic-web` adding configurable timeouts to partner file fetches in the reference runtime — backed by real hanging-server tests and 1,375 passing suite tests. Thanks for watching."*

---

## 3. Screenshot Checklist (for Devpost Gallery)

1. **Hero + Floating Pill Header + 8-Row Ledger (`apache/commons-lang`):** Full top view showing the floating pill navbar, Inspector bar, saved snapshot chips, telemetry strip, and rows `01`–`08` with verbatim excerpts.
2. **Pre-PR Contract + Side-by-Side Comparison:** Scrolled view showing the extracted Apache PR template checklist, `Copy brief for AI agent` button, and the 3-repo comparison matrix.
3. **Floating Assistant Drawer & Centered `AI model settings` Modal:** Show either the clean chat drawer (with `⚙ Developer` toggled to show `mergebrief_assistant` + `evidence_inspector`) or the centered **AI model settings** modal (with NO real API key visible!).
4. **Documentation Page (`docs.html`):** Showing the 8-signal table, security/BYOK notes, and the 4 machine-readable Open Agentic Web file cards.
5. **Verification Proof (Optional 5th image):** Terminal screenshot showing `check_site.mjs https://oss-onboarding-desk.vercel.app/` returning `Result: PASS` + GitHub PR #368 page.
