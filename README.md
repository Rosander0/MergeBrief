# OSS Onboarding Desk

**Live URL:** https://oss-onboarding-desk.vercel.app/  
**Upstream shared-tool PR:** https://github.com/cognizant-ai-labs/agentic-web/pull/368

A static, zero-dependency **Open Agentic Web** (MVP Profile 0.3) pre-PR intelligence desk for public GitHub repositories.

Paste any public GitHub repository URL to inspect **eight factual, sourced contribution signals** — with **no scores, grades, rankings, or verdicts**, no sign-in, and no AI key required.

## What It Checks (≤ 5 GitHub API Calls)

1. `contrib_guide` — Presence and first readable excerpt of `CONTRIBUTING` (skipping HTML license headers).
2. `sign_off` — DCO (`Signed-off-by`, `git commit -s`) or CLA requirements across `CONTRIBUTING`, PR template, and `README`.
3. `how_to_test` — Runnable test commands (`npm test`, `mvn`, `pytest`, `go test`, `node --test`, etc.) or testing sections.
4. `pr_checklist` — Verbatim markdown checkbox requirements extracted from `pull_request_template.md` (`0` API calls via `raw.githubusercontent.com`).
5. `starter_issues` — Counts of open issues labeled `"good first issue"` and `"help wanted"` via pagination `Link` headers.
6. `merge_time` — Median hours from `created_at` to `merged_at` across up to 30 recent closed PRs (`< 5` merged PRs → `unknown`).
7. `external_prs` — Share of merged PRs authored by external contributors (`author_association`) plus overall merge rate (`0` extra API calls).
8. `recent_activity` — Most recent merged PR number, date, and direct URL.

Also includes:
- **Pre-PR contract & agent export:** 1-click **Copy brief for AI agent** producing a compact, sourced, prompt-injection-safe Markdown brief for coding agents.
- **Side-by-side comparison:** Pin up to 4 inspected repositories (or click **Compare all 3** on bundled snapshots) for factual side-by-side comparison.
- **Optional 2-agent BYOK assistant:** Floating circular chat popup (`onboarding_desk_assistant` + `evidence_inspector`) wired to read-only `website_analyze_repo` and `website_get_snapshot_list` actions.
- **Read-only peer bridge:** Other agent websites can load `/oss_onboarding_desk` and call both read-only actions via `bridge/action-bridge.html`.

## Privacy & BYOK

- **No sign-in and no hosted API keys.** The deterministic desk runs entirely in your browser.
- When you optionally open the assistant and configure a BYOK provider key, your messages and tool outputs go directly from your browser to the LLM provider you choose.
- If testing locally on `127.0.0.1` / `localhost`, delete your saved setup under **Advanced settings (optional)** and close the tab when finished.

## Running Locally (Node 22+, Zero npm Dependencies)

```bash
# Run unit & action-parity tests (16 tests)
node --test "site/engine/*.test.mjs"

# Serve the static site with required CORS & worker CSP headers (from cognizant-ai-labs/agentic-web)
node ~/agentic-web/skills/agentify-website/scripts/serve_site.mjs ~/oss-onboarding-desk/site --port 8085

# Verify HOCON -> .network.json build
node ~/agentic-web/skills/agentify-website/scripts/build_network.mjs \
  ~/oss-onboarding-desk/site/oss_onboarding_desk.hocon \
  --manifest ~/oss-onboarding-desk/site/agent-manifest.json --check

# Run Stage 1 conformance check
node ~/agentic-web/conformance/check_site.mjs http://127.0.0.1:8085/ --local-site --scripted-only
```

## Project Layout

- `site/index.html`, `site/docs.html`, `site/styles.css`, `site/app.js`, `site/favicon.svg` — Zero-key static UI and documentation.
- `site/engine/analyze.js`, `github.js`, `snapshots.js`, `fixtures/*.json`, `*.test.mjs` — Pure evidence engine, 5-call GitHub fetcher, bundled real snapshots, and `node:test` suite.
- `site/oss_onboarding_desk.hocon`, `site/oss_onboarding_desk.network.json`, `site/agent-manifest.json`, `site/links.json`, `site/.well-known/*` — Open Agentic Web network bundle.
- `site/site.js`, `site/site-actions.js`, `site/bridge/*` — Browser runtime mount, same-page actions, and cross-origin read-only action bridge.
- `site/runtime/` — Unchanged Apache-2.0 reference runtime from `cognizant-ai-labs/agentic-web`.
- `site/vercel.json` — Static CORS & `sandbox-worker.js` CSP headers for Vercel hosting.
- `NOTICES.md`, `SUBMISSION.md` — Attribution, API terms, and hackathon submission notes.
