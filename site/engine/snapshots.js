// Shared repository analysis service used by the manual UI, page actions, and action bridge.
// Runs pure analyzeRepo() over live GitHub fetches, localStorage cache, or bundled snapshots.

import { analyzeRepo, extractPrChecklist } from "./analyze.js";
import { fetchRepoSnapshot, parseRepoUrl } from "./github.js";

export const BUNDLED_SNAPSHOTS = [
  {
    slug: "apache/commons-lang",
    owner: "apache",
    repo: "commons-lang",
    repo_url: "https://github.com/apache/commons-lang",
    file: "apache__commons-lang.json",
    summary: "Apache Java utility library with CONTRIBUTING.md, CLA notice, and Maven build instructions.",
  },
  {
    slug: "TheAlgorithms/Java",
    owner: "TheAlgorithms",
    repo: "Java",
    repo_url: "https://github.com/TheAlgorithms/Java",
    file: "TheAlgorithms__Java.json",
    summary: "Community Java algorithms repository with CONTRIBUTING.md and PR template.",
  },
  {
    slug: "cognizant-ai-labs/agentic-web",
    owner: "cognizant-ai-labs",
    repo: "agentic-web",
    repo_url: "https://github.com/cognizant-ai-labs/agentic-web",
    file: "cognizant-ai-labs__agentic-web.json",
    summary: "Open Agentic Web specification, reference runtime, and conformance checker.",
  },
];

export const SITE_LIMITATIONS = [
  "Only public GitHub repositories are supported; private repositories and GitHub authentication tokens are not supported.",
  "Outputs factual evidence rows with source URLs only; never produces scores, grades, rankings, or verdicts.",
  "Read-only desk: cannot open pull requests, create issues, post comments, or modify any GitHub repository.",
  "Unauthenticated GitHub API requests are limited to 60 requests per hour per IP (at most 5 API calls per uncached repository; cached for 15 minutes in localStorage; saved snapshots work offline).",
];

export function findBundledMeta(owner, repo) {
  const target = `${owner}/${repo}`.toLowerCase();
  return BUNDLED_SNAPSHOTS.find((entry) => entry.slug.toLowerCase() === target) || null;
}

export async function loadBundledSnapshot(owner, repo, { fetchImpl = globalThis.fetch } = {}) {
  const meta = findBundledMeta(owner, repo);
  if (!meta) return null;
  const fixtureUrl = new URL(`./fixtures/${meta.file}`, import.meta.url);
  if (fixtureUrl.protocol === "file:") {
    const { readFile } = await import("node:fs/promises");
    return JSON.parse(await readFile(fixtureUrl, "utf8"));
  }
  const resp = await fetchImpl(fixtureUrl.href);
  if (!resp.ok) {
    throw new Error(`Could not load saved snapshot for ${meta.slug} (HTTP ${resp.status}).`);
  }
  return resp.json();
}

export const PARTNER_SITES = [
  {
    name: "Already Decided",
    url: "https://muratbhh222-hub.github.io/already-decided/",
    network_url: "https://muratbhh222-hub.github.io/already-decided/already_decided",
    purpose: "Checks a public GitHub repository's ADRs and closed-not-planned issues for prior maintainer decisions.",
  },
];

export function listSnapshots() {
  return {
    ok: true,
    site: "MergeBrief",
    snapshots: BUNDLED_SNAPSHOTS.map(({ slug, repo_url, summary }) => ({ slug, repo_url, summary })),
    partners: PARTNER_SITES,
    limitations: SITE_LIMITATIONS,
  };
}

export async function analyzeRepository(
  repoInput,
  { preferSnapshot = false, bypassCache = false, fetchImpl = globalThis.fetch, storage } = {}
) {
  let parsed;
  try {
    parsed = parseRepoUrl(repoInput);
  } catch (err) {
    return { ok: false, code: err.code || "invalid_url", reason: err.message };
  }

  const { owner, repo } = parsed;
  const bundledMeta = findBundledMeta(owner, repo);

  if (preferSnapshot) {
    if (!bundledMeta) {
      return {
        ok: false,
        code: "snapshot_not_found",
        reason: `No saved snapshot exists for ${owner}/${repo}. Saved snapshots are: ${BUNDLED_SNAPSHOTS.map((s) => s.slug).join(", ")}.`,
      };
    }
    const snapshot = await loadBundledSnapshot(owner, repo, { fetchImpl });
    return formatAnalysisResult(snapshot, { sourceMode: "snapshot", fallbackReason: null });
  }

  try {
    const opts = { fetchImpl, bypassCache };
    if (storage !== undefined) opts.storage = storage;
    const snapshot = await fetchRepoSnapshot(`${owner}/${repo}`, opts);
    return formatAnalysisResult(snapshot, { sourceMode: snapshot.source_mode || "live", fallbackReason: null });
  } catch (err) {
    if ((err?.code === "rate_limited" || err?.code === "network_error") && bundledMeta) {
      const snapshot = await loadBundledSnapshot(owner, repo, { fetchImpl });
      return formatAnalysisResult(snapshot, {
        sourceMode: "snapshot",
        fallbackReason: err.code,
        rateLimit: err.rate_limit || snapshot.rate_limit || null,
      });
    }
    return {
      ok: false,
      code: err?.code || "network_error",
      reason: err?.message || `Could not inspect ${owner}/${repo}.`,
      rate_limit: err?.rate_limit || null,
      available_snapshots: BUNDLED_SNAPSHOTS.map((s) => s.slug),
    };
  }
}

function formatAnalysisResult(snapshot, { sourceMode, fallbackReason, rateLimit = undefined }) {
  const rows = analyzeRepo(snapshot);
  return {
    ok: true,
    owner: snapshot.owner,
    repo: snapshot.repo,
    slug: `${snapshot.owner}/${snapshot.repo}`,
    repo_url: snapshot.repo_url,
    fetched_at: snapshot.fetched_at,
    source_mode: sourceMode,
    fallback_reason: fallbackReason,
    rate_limit: rateLimit !== undefined ? rateLimit : (snapshot.rate_limit || null),
    pr_checklist_items: extractPrChecklist(snapshot),
    rows,
  };
}
