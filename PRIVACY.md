# Privacy & Data Handling — MergeBrief

**Last updated:** January 1, 2027

MergeBrief is a static, client-side web application hosted on Vercel (`https://mergebrief.vercel.app/`). It has **no user accounts, no backend database, no analytics scripts, and no tracking cookies**.

## 1. Data Stored Only in Your Browser

MergeBrief uses standard browser storage exclusively on your device:

- **`localStorage`:**
  - `mergebrief.theme` — your Dark (Phosphor Oscilloscope) or Light (Daylight Instrument) theme preference.
  - `mergebrief.checklist.<owner/repo>` — per-repository checkboxes you tick in the Pre-PR Contract dock so progress survives page refreshes and offline drops.
  - Cached public GitHub repository responses (15-minute TTL) to stay within GitHub's unauthenticated rate limit.
  - Optional BYOK AI model settings and API key — **only** if you explicitly enter or connect a provider key inside the AI Model Patch-Bay modal.
- **`sessionStorage`:**
  - `mergebrief.booted` — remembers that the initial boot preloader has already played in the current browser tab.

None of this browser storage is ever transmitted to MergeBrief's servers. Cross-origin partner calls through `bridge/action-bridge.html` run with `storage: null` isolation.

## 2. Direct Third-Party Requests Made by Your Browser

Because MergeBrief runs entirely in your browser, certain actions make direct HTTPS requests to third-party services:

- **GitHub (`api.github.com`, `raw.githubusercontent.com`):** Unauthenticated read-only requests for public repository metadata, `CONTRIBUTING`, `README`, `pull_request_template.md`, open starter-issue counts, and recent closed pull requests.
- **Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`):** Optional webfont loading (`Space Mono`, `Inter`, `JetBrains Mono`) with system-font fallbacks.
- **Your Chosen AI Provider (Optional BYOK):** If you enter an API key or connect via Otari / OpenRouter in **AI Model Settings**, chat prompts and tool results are sent directly from your browser to that provider under their terms and privacy policy.
- **Partner Agentic Site (`Already Decided`, Optional):** Only invoked if you explicitly approve a partner consent card in the assistant chat.

## 3. Deleting Your Data

You can remove all locally stored MergeBrief data at any time by clicking **Reset** on a checklist, clearing saved setups in **AI Model Settings**, or clearing site data for `mergebrief.vercel.app` in your browser settings.

## 4. Source & License

MergeBrief is open source under the [Apache License 2.0](LICENSE): https://github.com/Rosander0/MergeBrief
