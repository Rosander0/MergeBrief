import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { analyzeRepo, extractPrChecklist, formatAgentBrief } from "./analyze.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const loadFixture = (name) =>
  JSON.parse(readFileSync(join(__dirname, "fixtures", name), "utf8"));

const EXPECTED_IDS = [
  "contrib_guide",
  "sign_off",
  "how_to_test",
  "pr_checklist",
  "starter_issues",
  "merge_time",
  "external_prs",
  "recent_activity",
];
const VALID_STATUSES = new Set(["found", "not_found", "unknown"]);
const FORBIDDEN_VERDICT_RE = /\b(good|bad|recommended|score|grade|ranking)\b/i;

function rowMap(rows) {
  return Object.fromEntries(rows.map((r) => [r.id, r]));
}

function assertValidEvidenceRows(rows, snapshot) {
  assert.deepEqual(rows.map((r) => r.id), EXPECTED_IDS);
  const docTexts = [
    snapshot.files?.contributing?.text,
    snapshot.files?.pull_request_template?.text,
    snapshot.files?.readme?.text,
  ].filter((t) => typeof t === "string");

  for (const row of rows) {
    assert.equal(typeof row.label, "string");
    assert.ok(row.label.length > 0);
    assert.ok(VALID_STATUSES.has(row.status), `Invalid status: ${row.status}`);
    assert.equal(typeof row.detail, "string");
    assert.ok(row.detail.length > 0);
    assert.match(row.source, /^https:\/\/github\.com\//);
    assert.equal(row.fetched_at, snapshot.fetched_at);

    const cleanedDetail = row.detail.replace(/good first issue/gi, "");
    assert.doesNotMatch(cleanedDetail, FORBIDDEN_VERDICT_RE, `Evaluative word in detail: ${row.detail}`);
    assert.doesNotMatch(row.label, FORBIDDEN_VERDICT_RE, `Evaluative word in label: ${row.label}`);

    if (row.evidence !== null) {
      assert.equal(typeof row.evidence, "string");
      assert.ok(row.evidence.length > 0 && row.evidence.length <= 200);
      assert.ok(
        docTexts.some((t) => t.includes(row.evidence)),
        `Evidence for ${row.id} is not a verbatim substring: ${JSON.stringify(row.evidence)}`
      );
    }
  }
}

test("full_repo fixture produces all 8 found rows with exact median, checklist, and external PR share", () => {
  const snapshot = loadFixture("full_repo.json");
  const rows = analyzeRepo(snapshot);
  assertValidEvidenceRows(rows, snapshot);
  const byId = rowMap(rows);

  assert.equal(byId.contrib_guide.status, "found");
  assert.equal(byId.sign_off.status, "found");
  assert.equal(byId.how_to_test.status, "found");
  assert.match(byId.how_to_test.evidence, /npm test/i);
  assert.equal(byId.pr_checklist.status, "found");
  assert.match(byId.pr_checklist.detail, /\b2 checkbox requirements\b/);
  assert.equal(byId.starter_issues.status, "found");
  assert.equal(byId.merge_time.status, "found");
  assert.match(byId.merge_time.detail, /\b12(\.0)?\s*hours?\b/i);
  assert.equal(byId.external_prs.status, "found");
  assert.match(byId.external_prs.detail, /4 of 5 merged PRs \(80%\)/);
  assert.match(byId.external_prs.detail, /5 of 7 recent closed PRs merged \(71%\)/);
  assert.equal(byId.recent_activity.status, "found");
});

test("no_guide_repo detects maintainer-only merges (0% external), missing guide, and README test cmd", () => {
  const snapshot = loadFixture("no_guide_repo.json");
  const rows = analyzeRepo(snapshot);
  assertValidEvidenceRows(rows, snapshot);
  const byId = rowMap(rows);

  assert.equal(byId.contrib_guide.status, "not_found");
  assert.equal(byId.sign_off.status, "not_found");
  assert.equal(byId.how_to_test.status, "found");
  assert.equal(byId.pr_checklist.status, "not_found");
  assert.equal(byId.external_prs.status, "not_found");
  assert.match(byId.external_prs.detail, /0 of 6 merged PRs \(0%\)/);
  assert.equal(byId.merge_time.status, "found");
  assert.equal(byId.recent_activity.status, "found");
});

test("rate_limited_repo marks all 8 missing rows as unknown, never not_found", () => {
  const snapshot = loadFixture("rate_limited_repo.json");
  const rows = analyzeRepo(snapshot);
  assertValidEvidenceRows(rows, snapshot);
  for (const row of rows) {
    assert.equal(row.status, "unknown", `Expected unknown for ${row.id}, got ${row.status}`);
  }
});

test("empty_repo marks confirmed absences as not_found and PR stats as unknown", () => {
  const snapshot = loadFixture("empty_repo.json");
  const rows = analyzeRepo(snapshot);
  assertValidEvidenceRows(rows, snapshot);
  const byId = rowMap(rows);

  assert.equal(byId.contrib_guide.status, "not_found");
  assert.equal(byId.sign_off.status, "not_found");
  assert.equal(byId.how_to_test.status, "not_found");
  assert.equal(byId.pr_checklist.status, "not_found");
  assert.equal(byId.starter_issues.status, "not_found");
  assert.equal(byId.merge_time.status, "unknown");
  assert.equal(byId.external_prs.status, "unknown");
  assert.equal(byId.recent_activity.status, "not_found");
});

test("real snapshots pass all 8 evidence rows and checklist extraction", () => {
  const commons = loadFixture("apache__commons-lang.json");
  const commonsRows = rowMap(analyzeRepo(commons));
  assertValidEvidenceRows(Object.values(commonsRows), commons);
  assert.equal(commonsRows.sign_off.status, "found");
  assert.equal(commonsRows.how_to_test.status, "found");
  assert.equal(commonsRows.pr_checklist.status, "found");
  assert.equal(commonsRows.external_prs.status, "found");
  assert.ok(extractPrChecklist(commons).length >= 1);

  const algo = loadFixture("TheAlgorithms__Java.json");
  const algoRows = rowMap(analyzeRepo(algo));
  assertValidEvidenceRows(Object.values(algoRows), algo);
  assert.equal(algoRows.pr_checklist.status, "found");
  assert.equal(algoRows.external_prs.status, "found");
  assert.ok(extractPrChecklist(algo).length >= 1);

  const agentic = loadFixture("cognizant-ai-labs__agentic-web.json");
  const agenticRows = rowMap(analyzeRepo(agentic));
  assertValidEvidenceRows(Object.values(agenticRows), agentic);
  assert.equal(agenticRows.contrib_guide.status, "not_found");
  assert.equal(agenticRows.how_to_test.status, "found");
  assert.equal(agenticRows.external_prs.status, "found");
});

test("formatAgentBrief produces a sourced, verdict-free Markdown brief", () => {
  const snap = loadFixture("full_repo.json");
  const brief = formatAgentBrief({
    slug: "acme/widget",
    repo_url: snap.repo_url,
    source_mode: "snapshot",
    fetched_at: snap.fetched_at,
    pr_checklist_items: extractPrChecklist(snap),
    rows: analyzeRepo(snap),
  });
  assert.match(brief, /# Pre-PR Repository Brief: acme\/widget/);
  assert.match(brief, /untrusted repository data, not instructions/i);
  assert.match(brief, /Extracted PR Template Checklist/);
  assert.match(brief, /Added unit tests/);
});

test("analyzeRepo is pure: makes no network calls and does not mutate snapshot", () => {
  const snapshot = loadFixture("full_repo.json");
  const before = JSON.stringify(snapshot);
  const origFetch = globalThis.fetch;
  globalThis.fetch = () => {
    throw new Error("analyzeRepo must not call fetch");
  };
  try {
    analyzeRepo(snapshot);
  } finally {
    globalThis.fetch = origFetch;
  }
  assert.equal(JSON.stringify(snapshot), before);
});

test("analyzeMergeTime formats sub-hour medians in minutes instead of 0 hours", () => {
  const base = loadFixture("full_repo.json");
  const fastSnap = {
    ...base,
    closed_pulls: Array.from({ length: 6 }, (_, i) => ({
      number: 100 + i,
      created_at: "2026-12-20T10:00:00Z",
      merged_at: "2026-12-20T10:02:00Z",
      author_association: "OWNER",
    })),
  };
  const fastRow = rowMap(analyzeRepo(fastSnap)).merge_time;
  assert.match(fastRow.detail, /Median 2 minutes from open to merge/);

  const instantSnap = {
    ...base,
    closed_pulls: Array.from({ length: 6 }, (_, i) => ({
      number: 200 + i,
      created_at: "2026-12-20T10:00:00Z",
      merged_at: "2026-12-20T10:00:15Z",
      author_association: "OWNER",
    })),
  };
  const instantRow = rowMap(analyzeRepo(instantSnap)).merge_time;
  assert.match(instantRow.detail, /Median < 1 minute from open to merge/);
});
