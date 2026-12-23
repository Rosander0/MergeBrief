# Agent Brief: Open Agentic Web Challenge entry

You are helping one solo developer (the "owner") build an entry for the Open Agentic Web Challenge (Devpost, sponsor Cognizant). Read this whole file before doing anything. Work in phases. **Stop at the end of each phase and report** using the format in section 9. Do not start the next phase until the owner says go.

## 0. Rules of engagement

1. **Do not guess.** If something is not in the repo or in a command's real output, write `NOT FOUND` or `UNVERIFIED`. Quote file paths and line ranges for every claim about the repo.
2. **Show real output.** After running any command, paste the exact command and the last ~40 lines of its output. Never say "tests pass" without the output.
3. **Teach as you go.** The owner must understand every file shipped (they must narrate the demo video themselves and verify their role in creating the project to claim a prize). After each phase, add a "What this does / what to expect" paragraph in plain words.
4. **No npm dependencies** in anything you write. The repo convention is Node 22+ built-ins only (`node:test`, `node:http`, `fetch`).
5. **Never commit or print secrets.** No API keys in files, logs, URLs or screenshots.
6. **Windows is untested** for `conformance/check_site.mjs` (per `conformance/README.md`). Use WSL (Ubuntu) for all Node commands. If WSL is unavailable, say so and stop.
7. **Originality and licensing.** The repo is Apache-2.0. Keep license headers and attribution on anything copied from `skills/agentify-website/`. Do not copy other entrants' sites from `docs/agentic_websites.md`. Use only third-party APIs whose terms allow this use, and record each API's terms URL in `NOTICES.md`.
8. Ask the owner before any destructive command, any `git push`, any deploy, or any public posting.

## 1. Goal and hard constraints

**Product:** a public, static "contribution-readiness desk" site. The visitor pastes a public GitHub repo URL. The site returns **evidence rows with sources and no score or verdict**: what the maintainers say about contributing, what the repo's own signals show. A small assistant (agent network) explains the rows. It must work with **no AI key** (deterministic mode) and optionally with a visitor-supplied key.

**Second deliverable (shared tool):** one small upstream pull request to `cognizant-ai-labs/agentic-web` adding timeouts to partner fetches in the reference runtime (details in Phase 4).

**Hard constraints from the Official Rules and conformance docs:**

- Deadline: **Mon Jan 11, 2027, 8:00 am Pacific** (= 9:30 pm IST). Internal freeze: **Jan 9**.
- Stage 1 is pass/fail via `conformance/check_site.mjs`, run by judges on every submission. Stage 2 scores four equal criteria: Technological Implementation, Design, Potential Impact (including tools shared with the community), Quality of the Idea.
- The site must be public, free, and unrestricted for judges until Jan 18, 2027. Judges may not test it, so the video and text must stand alone.
- Submission requires: public URL; a conforming `agent-manifest.json` plus `<network>.network.json`; a runtime that runs the network in the browser; an interface to interact with it; optional LLM/key settings UI; text description; YouTube video under 2 minutes with the owner explaining it (own voice); screenshots.
- Production must be HTTPS. Public agent files must be CORS-enabled (`Access-Control-Allow-Origin: *`).

## 2. Ground truth already extracted (verify, do not trust blindly)

- Spec: `docs/worldwide_agentic_web_mvp_spec.md` (MVP Profile 0.3). Manifest lists networks with `name`, `front_man`, `hocon`; peers are resolved via `<site base>/agent-manifest.json`; a missing exact name match MUST fail.
- Tooling (run from repo root, Node 22+, Chrome/Chromium 120+):
  - `node skills/agentify-website/scripts/build_network.mjs <site>/<net>.hocon --manifest <site>/agent-manifest.json [--check]`
  - `node skills/agentify-website/scripts/serve_site.mjs <folder> --port 8080` (adds CORS headers)
  - `node skills/agentify-website/scripts/check_partner.mjs <partner network URL> --origin <this origin>`
  - `node conformance/check_site.mjs <url> [--files-only | --scripted-only | --local-site --show-browser | --json]`
  - `node --test "tests/**/*.test.mjs"`
- Best templates: `examples/guesthouse_agentified/` (multi-agent, 8 actions, bridge, peers) and `skills/agentify-website/templates/`. Skill instructions: `skills/agentify-website/SKILL.md` and `skills/agentify-website/references/`.
- Known gaps in the reference runtime: `write` actions run with no confirmation dialog; consent card shows only the first 140 characters of a partner request; partner fetches (`fetchManifest`, `fetchText`, `_loadPublishedLinks`) have no timeout (`references/linking.md`, around L44-48).
- Open upstream items to avoid duplicating: PR #200 (90-second deadline on LLM calls only, explicitly leaves partner/MCP/REST fetches for later), PR #99 and issue #32 (safety-check hooks), PR #107 / issue #17 (WebMCP), PR #165 (pin partner by SHA-256), PR #188, PR #187, PR #175, issue #63.
- Overlap warning: "Already Decided" (https://muratbhh222-hub.github.io/already-decided/) checks a repo's ADRs and closed-not-planned issues. Do not rebuild that. Our site is a different question (how to contribute), and may call it as a peer after a consent card.

## 3. Phase 0: Environment and baseline (report, then stop)

1. In WSL: `node --version` (need 22+), find Chrome/Chromium (`which chromium chromium-browser google-chrome`).
2. Run `node --test "tests/conformance/*.test.mjs"` and report pass/fail counts.
3. Serve `examples/guesthouse_agentified` with `serve_site.mjs` on port 8080 and run `node conformance/check_site.mjs http://localhost:8080/ --local-site --files-only`. Report every check ID with pass/fail and the reason for each failure.
4. Explain in plain words what each check family (S, M, L, N, F, R, P) tests, using `conformance/criteria.mjs`.

**Stop and report.** Do not proceed if Node < 22 or the checker does not run.

## 4. Phase 1: Read-only recon (report, then stop)

1. Read `skills/agentify-website/SKILL.md` fully and summarize the workflow in 10 lines or fewer.
2. List every file in `examples/guesthouse_agentified/` that a new site must have, and which can be copied unchanged from `skills/agentify-website/runtime/`.
3. Empirically test GitHub's REST API from a browser context: does `https://api.github.com/repos/<owner>/<repo>` return `Access-Control-Allow-Origin`? What are the unauthenticated rate limit headers (`x-ratelimit-limit`, `x-ratelimit-remaining`)? Report raw header values. Do not use any token.
4. Check whether `CONTRIBUTING.md` or contribution rules exist for the upstream repo (`cognizant-ai-labs/agentic-web`). Report what you find. This decides how the Phase 4 PR must be formatted.
5. Fetch the current open PR list again and confirm none already add timeouts to `remote.js`, `mcp.js` or `runner.js`. Re-read PR #200's description and note which files it touches.
6. Run `check_partner.mjs` against Already Decided's network URL (find it in `docs/agentic_websites.md`) from origin `http://localhost:8080`. Report whether its bridge allows our origin and which actions it shares.

## 5. Phase 2: Evidence engine (pure functions, tested)

Create `site/engine/` (new folder inside the agentified site directory you will create in Phase 3, but develop and test it first in isolation).

**Design:** a pure function `analyzeRepo(snapshot) -> EvidenceRow[]`. No network calls inside it. A separate thin layer fetches from GitHub and builds the `snapshot`. This split is what makes it testable without trusting any live API.

**EvidenceRow shape:**
```json
{ "id": "contrib_guide", "label": "Contribution guide",
  "status": "found" | "not_found" | "unknown",
  "detail": "short plain statement",
  "evidence": "verbatim excerpt of at most 200 characters, or null",
  "source": "https://github.com/...",
  "fetched_at": "ISO-8601" }
```

**Rows to implement (v1):**
1. `contrib_guide`: CONTRIBUTING file present (root, `.github/`, or `docs/`).
2. `sign_off`: DCO (`Signed-off-by`) or CLA requirement mentioned in the guide, PR template, or repo files.
3. `how_to_test`: test/run instructions present (guide or README mention of a test command).
4. `starter_issues`: counts of open issues labeled `good first issue` and `help wanted`.
5. `review_latency`: median hours from open to first non-author comment/review across the last up-to-20 merged PRs; say how many PRs were sampled. If fewer than 5, status `unknown`.
6. `recent_activity`: date of the last merged PR.

**Hard rules for the engine:** never output a score, grade, ranking or the words "good/bad/recommended". Missing data is `unknown`, never `not_found`. Every row cites a source URL.

**Tests (`node:test`):** write fixtures as JSON in `site/engine/fixtures/` for at least: a repo with everything, a repo with no guide, a repo with rate-limited/partial data, and an empty repo. Include `apache/commons-lang`, `TheAlgorithms/Java`, and `cognizant-ai-labs/agentic-web` as real snapshots (saved once, committed). **Write each test and watch it fail before writing the code that makes it pass**, and show the failing output.

**Stop and report** with test output.

## 6. Phase 3: Agentify the site

1. Use the `agentify-website` skill workflow. Create `site/` with a simple, accessible HTML/CSS/JS UI: URL input, results table of evidence rows, and the assistant chat.
2. Network (`.hocon` → `.network.json` via `build_network.mjs`): a front agent that explains rows in plain language using only tool results (copy the grounding rules from `examples/guesthouse_agentified/tidewhistle_guesthouse.network.json`), and registered site actions: `website_analyze_repo` (effect: read), `website_get_snapshot_list` (read). No write or irreversible actions in v1.
3. **Zero-key mode is mandatory:** the table must render from deterministic code with no model. The assistant is optional.
4. **Bundled snapshots** of the fixture repos so the demo works when GitHub rate-limits. Show clearly in the UI whether data is live or from a saved snapshot.
5. Optional peer: Already Decided, called only after the runtime's consent card. Only add this if Phase 1 step 6 showed the bridge accepts our origin.
6. Bridge: share two read-only actions so other sites can call ours. Check with `check_partner.mjs`.
7. Run `build_network.mjs ... --check` and `check_site.mjs ... --local-site --show-browser` until Stage 1 checks pass. Report every failure honestly.

**Stop and report.**

## 7. Phase 4: Upstream PR (fetch timeouts)

Work in a fork, on a branch. Before coding, confirm with the owner after Phase 1 findings.

1. Locate the partner-fetch code paths in `skills/agentify-website/runtime/` (expected `remote.js`; confirm names and line numbers, they may differ).
2. Write a failing test first: a fake partner server (`node:http`) that accepts a connection and never responds. The test asserts the runtime stops waiting and reports a clear failure after a configurable limit, rather than hanging. Show the failing run.
3. Implement the minimum change using `AbortSignal.timeout` or equivalent, default limit documented, configurable. Match existing code style. Do not touch LLM-call deadlines (that is PR #200's scope); reference #200 in the description and avoid overlapping lines.
4. Spec basis to cite in the PR: §3.1 (bounded execution) and §5 (fail closed: a remote timeout MUST be reported as a failure). Quote the section text from the spec file.
5. Run the existing runtime and linking tests (`node --test "tests/skills/agentify-website/runtime/*.test.mjs"` and `node --test "tests/linking/linking.test.mjs"`) before and after. Report both.
6. Draft the PR title and description for the owner to review. **Do not open the PR yourself.**

**Stop and report.**

## 8. Phase 5: Ship

1. Choose a static host that supports HTTPS and CORS on the public agent files (the owner decides; likely GitHub Pages, Cloudflare Pages or Netlify). Verify headers with `curl -I` on `agent-manifest.json` and the network file.
2. Run `node conformance/check_site.mjs https://<deployed-url>/` against the live site (no key first, then one run with `CONFORMANCE_OTARI_API_KEY` if the owner has one).
3. Produce `SUBMISSION.md` with: project description (features, which spec sections are used, what is new, how to test), the shared-tool section (the PR link and engine module), a 100-second video script outline for the owner to narrate in their own voice, and a screenshot checklist.
4. Produce `NOTICES.md` (Apache-2.0 attribution for copied runtime files, third-party API terms links).

## 9. Report format (after every phase)

```
PHASE: <n>
DONE: <bullets, each with file path>
COMMANDS RUN + OUTPUT: <exact commands, last ~40 lines each>
FAILED / BLOCKED: <anything not working, verbatim error>
UNVERIFIED: <claims you could not check>
PLAIN-WORDS EXPLANATION: <what this does, what to expect>
NEXT PHASE NEEDS FROM OWNER: <decisions or inputs>
```

## 10. Open questions for the owner (ask before Phase 3)

- Which static host and which domain/URL?
- Does the owner have an Otari key yet? (Not needed through Phase 3; deterministic mode must work without one.)
- Does the owner want Already Decided as a peer, or a fully standalone v1 first?
- Hours the owner can give per week (sets how much of Phase 3 and 4 is realistic before Jan 9).
