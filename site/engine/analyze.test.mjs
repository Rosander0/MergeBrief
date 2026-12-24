import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { analyzeRepo } from './analyze.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const loadFixture = (name) =>
  JSON.parse(readFileSync(join(__dirname, 'fixtures', name), 'utf8'));

const EXPECTED_IDS = [
  'contrib_guide',
  'sign_off',
  'how_to_test',
  'starter_issues',
  'merge_time',
  'recent_activity',
];
const VALID_STATUSES = new Set(['found', 'not_found', 'unknown']);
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
  ].filter((t) => typeof t === 'string');

  for (const row of rows) {
    assert.equal(typeof row.label, 'string');
    assert.ok(row.label.length > 0);
    assert.ok(VALID_STATUSES.has(row.status), `Invalid status: ${row.status}`);
    assert.equal(typeof row.detail, 'string');
    assert.ok(row.detail.length > 0);
    assert.match(row.source, /^https:\/\/github\.com\//);
    assert.equal(row.fetched_at, snapshot.fetched_at);

    // Anti-verdict rule: strip literal GitHub label name "good first issue" before checking
    const cleanedDetail = row.detail.replace(/good first issue/gi, '');
    assert.doesNotMatch(cleanedDetail, FORBIDDEN_VERDICT_RE, `Evaluative word in detail: ${row.detail}`);
    assert.doesNotMatch(row.label, FORBIDDEN_VERDICT_RE, `Evaluative word in label: ${row.label}`);

    if (row.evidence !== null) {
      assert.equal(typeof row.evidence, 'string');
      assert.ok(row.evidence.length > 0 && row.evidence.length <= 200, `Evidence length out of bounds: ${row.evidence.length}`);
      assert.ok(
        docTexts.some((t) => t.includes(row.evidence)),
        `Evidence for ${row.id} is not a verbatim substring of fetched docs: ${JSON.stringify(row.evidence)}`
      );
    }
  }
}

test('full_repo fixture produces all 6 found rows with exact median and sources', () => {
  const snapshot = loadFixture('full_repo.json');
  const rows = analyzeRepo(snapshot);
  assertValidEvidenceRows(rows, snapshot);
  const byId = rowMap(rows);

  assert.equal(byId.contrib_guide.status, 'found');
  assert.equal(byId.contrib_guide.source, 'https://github.com/acme/widget/blob/main/CONTRIBUTING.md');
  assert.ok(byId.contrib_guide.evidence);

  assert.equal(byId.sign_off.status, 'found');
  assert.match(byId.sign_off.evidence, /Signed-off-by|DCO/i);

  assert.equal(byId.how_to_test.status, 'found');
  assert.match(byId.how_to_test.evidence, /npm test/i);

  assert.equal(byId.starter_issues.status, 'found');
  assert.match(byId.starter_issues.detail, /\b8\b/);
  assert.match(byId.starter_issues.detail, /\b3\b/);

  assert.equal(byId.merge_time.status, 'found');
  assert.match(byId.merge_time.detail, /\b12(\.0)?\s*hours?\b/i);
  assert.match(byId.merge_time.detail, /\b5\b/);

  assert.equal(byId.recent_activity.status, 'found');
  assert.match(byId.recent_activity.detail, /2026-12-20/);
  assert.equal(byId.recent_activity.source, 'https://github.com/acme/widget/pull/105');
});

test('no_guide_repo fixture detects missing guide, README test command, and even-count median', () => {
  const snapshot = loadFixture('no_guide_repo.json');
  const rows = analyzeRepo(snapshot);
  assertValidEvidenceRows(rows, snapshot);
  const byId = rowMap(rows);

  assert.equal(byId.contrib_guide.status, 'not_found');
  assert.equal(byId.sign_off.status, 'not_found');
  assert.equal(byId.how_to_test.status, 'found');
  assert.match(byId.how_to_test.evidence, /pytest/i);
  assert.equal(byId.how_to_test.source, 'https://github.com/acme/minimal-py/blob/main/README.md');
  assert.equal(byId.starter_issues.status, 'found');
  assert.match(byId.starter_issues.detail, /\b2\b/);
  assert.equal(byId.merge_time.status, 'found');
  assert.match(byId.merge_time.detail, /\b12(\.0)?\s*hours?\b/i);
  assert.match(byId.merge_time.detail, /\b6\b/);
  assert.equal(byId.recent_activity.status, 'found');
  assert.match(byId.recent_activity.detail, /2026-12-07/);
});

test('rate_limited_repo fixture marks all missing data as unknown, never not_found', () => {
  const snapshot = loadFixture('rate_limited_repo.json');
  const rows = analyzeRepo(snapshot);
  assertValidEvidenceRows(rows, snapshot);
  for (const row of rows) {
    assert.equal(row.status, 'unknown', `Expected unknown for ${row.id}, got ${row.status}`);
  }
});

test('empty_repo fixture marks confirmed absences as not_found and merge_time as unknown', () => {
  const snapshot = loadFixture('empty_repo.json');
  const rows = analyzeRepo(snapshot);
  assertValidEvidenceRows(rows, snapshot);
  const byId = rowMap(rows);

  assert.equal(byId.contrib_guide.status, 'not_found');
  assert.equal(byId.sign_off.status, 'not_found');
  assert.equal(byId.how_to_test.status, 'not_found');
  assert.equal(byId.starter_issues.status, 'not_found');
  assert.equal(byId.merge_time.status, 'unknown');
  assert.equal(byId.recent_activity.status, 'not_found');
});

test('fewer than 5 merged PRs produces merge_time unknown while recent_activity is found', () => {
  const snapshot = loadFixture('full_repo.json');
  snapshot.closed_pulls = snapshot.closed_pulls.slice(0, 4);
  const byId = rowMap(analyzeRepo(snapshot));
  assert.equal(byId.merge_time.status, 'unknown');
  assert.match(byId.merge_time.detail, /\b4\b/);
  assert.equal(byId.recent_activity.status, 'found');
});

test('unfetched file text produces unknown for sign_off and how_to_test', () => {
  const snapshot = loadFixture('full_repo.json');
  snapshot.files.contributing.text = null;
  snapshot.files.pull_request_template.text = null;
  snapshot.files.readme.text = null;
  const byId = rowMap(analyzeRepo(snapshot));
  assert.equal(byId.contrib_guide.status, 'found');
  assert.equal(byId.contrib_guide.evidence, null);
  assert.equal(byId.sign_off.status, 'unknown');
  assert.equal(byId.how_to_test.status, 'unknown');
});

test('real snapshot: apache/commons-lang', () => {
  const snapshot = loadFixture('apache__commons-lang.json');
  const rows = analyzeRepo(snapshot);
  assertValidEvidenceRows(rows, snapshot);
  const byId = rowMap(rows);

  assert.equal(byId.contrib_guide.status, 'found');
  assert.equal(byId.sign_off.status, 'found');
  assert.match(byId.sign_off.evidence, /Contributor License Agreement|\bCLA\b/i);
  assert.doesNotMatch(byId.sign_off.evidence, /NOTICE file distributed/i);
  assert.equal(byId.how_to_test.status, 'found');
  assert.match(byId.how_to_test.evidence, /mvn/i);
  assert.equal(byId.merge_time.status, 'found');
  assert.equal(byId.recent_activity.status, 'found');
});

test('real snapshot: TheAlgorithms/Java', () => {
  const snapshot = loadFixture('TheAlgorithms__Java.json');
  const rows = analyzeRepo(snapshot);
  assertValidEvidenceRows(rows, snapshot);
  const byId = rowMap(rows);

  assert.equal(byId.contrib_guide.status, 'found');
  assert.equal(byId.sign_off.status, 'not_found');
  assert.equal(byId.how_to_test.status, 'not_found');
  assert.equal(byId.merge_time.status, 'found');
  assert.equal(byId.recent_activity.status, 'found');
});

test('real snapshot: cognizant-ai-labs/agentic-web', () => {
  const snapshot = loadFixture('cognizant-ai-labs__agentic-web.json');
  const rows = analyzeRepo(snapshot);
  assertValidEvidenceRows(rows, snapshot);
  const byId = rowMap(rows);

  assert.equal(byId.contrib_guide.status, 'not_found');
  assert.equal(byId.sign_off.status, 'not_found');
  assert.equal(byId.how_to_test.status, 'found');
  assert.equal(byId.merge_time.status, 'found');
  assert.equal(byId.recent_activity.status, 'found');
});

test('analyzeRepo is pure: makes no network calls and does not mutate snapshot', () => {
  const snapshot = loadFixture('full_repo.json');
  const before = JSON.stringify(snapshot);
  const origFetch = globalThis.fetch;
  globalThis.fetch = () => {
    throw new Error('analyzeRepo must not call fetch');
  };
  try {
    analyzeRepo(snapshot);
  } finally {
    globalThis.fetch = origFetch;
  }
  assert.equal(JSON.stringify(snapshot), before);
});

import { deriveNextSteps } from './analyze.js';

test('deriveNextSteps produces concrete, verdict-free links for every fixture', () => {
  for (const name of ['full_repo.json', 'no_guide_repo.json', 'rate_limited_repo.json', 'empty_repo.json', 'apache__commons-lang.json', 'cognizant-ai-labs__agentic-web.json']) {
    const snap = loadFixture(name);
    const rows = analyzeRepo(snap);
    const steps = deriveNextSteps(rows, snap.repo_url);
    assert.ok(steps.length >= 1, `Expected at least 1 next step for ${name}`);
    for (const step of steps) {
      assert.match(step.href, /^https:\/\/github\.com\//);
      const cleaned = `${step.action} ${step.basis}`.replace(/good first issue/gi, '');
      assert.doesNotMatch(cleaned, FORBIDDEN_VERDICT_RE, `Evaluative word in next step: ${cleaned}`);
    }
  }
});
