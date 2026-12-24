// Pure evidence-row analyzer for public GitHub repository snapshots.
// No network calls, no side effects, no scores or verdicts.

const MAX_EVIDENCE_LEN = 200;
const MIN_MERGED_PRS_FOR_MEDIAN = 5;

const SIGN_OFF_RE =
  /\b(signed-off-by|developer certificate of origin|dco|contributor license agreement|cla|icla|ccla)\b|--signoff|git\s+commit\s+-[a-z]*s\b/i;

const TEST_CMD_RE =
  /\b(npm\s+(?:run\s+)?test|yarn\s+test|pnpm\s+test|node\s+--test|pytest|mvn|mvnw|gradle\s+test|gradlew|cargo\s+test|go\s+test|make\s+test|dotnet\s+test|rspec|phpunit|ctest|check_site\.mjs)\b/i;
const TEST_HEADING_RE = /^#{1,4}\s+(?:running\s+)?tests?\b|^#{1,4}\s+testing\b/i;

function visibleLines(rawText) {
  if (typeof rawText !== 'string') return [];
  // Replace HTML comment blocks with newlines so every resulting line stays a verbatim substring of rawText.
  return rawText
    .replace(/<!--[\s\S]*?-->/g, '\n')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function findMatchingExcerpt(rawText, regexes) {
  const lines = visibleLines(rawText);
  const patterns = Array.isArray(regexes) ? regexes : [regexes];
  for (const regex of patterns) {
    for (const line of lines) {
      if (regex.test(line)) {
        return line.slice(0, MAX_EVIDENCE_LEN);
      }
    }
  }
  return null;
}

function firstReadableExcerpt(rawText) {
  const lines = visibleLines(rawText);
  if (lines.length === 0) return null;
  const nonHeading = lines.find((line) => !line.startsWith('#') && !line.startsWith('![')) || lines[0];
  return nonHeading.slice(0, MAX_EVIDENCE_LEN);
}

function plural(count, word) {
  return count === 1 ? word : `${word}s`;
}

function median(sortedNumbers) {
  const n = sortedNumbers.length;
  const mid = Math.floor(n / 2);
  return n % 2 === 1
    ? sortedNumbers[mid]
    : (sortedNumbers[mid - 1] + sortedNumbers[mid]) / 2;
}

function analyzeContribGuide(snapshot, repoUrl, fetchedAt) {
  const base = { id: 'contrib_guide', label: 'Contribution guide', fetched_at: fetchedAt };
  if (!snapshot.files) {
    return {
      ...base,
      status: 'unknown',
      detail: 'Repository community profile could not be fetched.',
      evidence: null,
      source: repoUrl,
    };
  }
  const guide = snapshot.files.contributing;
  if (!guide) {
    return {
      ...base,
      status: 'not_found',
      detail: 'No CONTRIBUTING file found in the repository.',
      evidence: null,
      source: repoUrl,
    };
  }
  return {
    ...base,
    status: 'found',
    detail: 'Repository includes a contribution guide.',
    evidence: firstReadableExcerpt(guide.text),
    source: guide.html_url || repoUrl,
  };
}

function analyzeDocSignal(snapshot, repoUrl, fetchedAt, { id, label, docKeys, regex, foundDetail, notFoundDetail, missingProfileDetail, missingTextDetail }) {
  const base = { id, label, fetched_at: fetchedAt };
  if (!snapshot.files) {
    return { ...base, status: 'unknown', detail: missingProfileDetail, evidence: null, source: repoUrl };
  }

  let anyMissingText = false;
  let firstCheckedUrl = null;

  for (const key of docKeys) {
    const doc = snapshot.files[key];
    if (!doc) continue;
    if (!firstCheckedUrl && doc.html_url) firstCheckedUrl = doc.html_url;
    if (typeof doc.text !== 'string') {
      anyMissingText = true;
      continue;
    }
    const excerpt = findMatchingExcerpt(doc.text, regex);
    if (excerpt) {
      return {
        ...base,
        status: 'found',
        detail: foundDetail,
        evidence: excerpt,
        source: doc.html_url || repoUrl,
      };
    }
  }

  if (anyMissingText) {
    return { ...base, status: 'unknown', detail: missingTextDetail, evidence: null, source: firstCheckedUrl || repoUrl };
  }

  return {
    ...base,
    status: 'not_found',
    detail: notFoundDetail,
    evidence: null,
    source: firstCheckedUrl || repoUrl,
  };
}

function analyzeStarterIssues(snapshot, repoUrl, fetchedAt) {
  const base = { id: 'starter_issues', label: 'Starter issues', fetched_at: fetchedAt };
  const issuesUrl = `${repoUrl}/issues`;
  const counts = snapshot.starter_issues;
  const gfi = typeof counts?.good_first_issue === 'number' ? counts.good_first_issue : null;
  const hw = typeof counts?.help_wanted === 'number' ? counts.help_wanted : null;

  if (gfi === null && hw === null) {
    return {
      ...base,
      status: 'unknown',
      detail: 'Open starter issue counts could not be fetched.',
      evidence: null,
      source: issuesUrl,
    };
  }

  if (gfi === null || hw === null) {
    const knownLabel = gfi !== null ? 'good first issue' : 'help wanted';
    const unknownLabel = gfi !== null ? 'help wanted' : 'good first issue';
    const knownCount = gfi !== null ? gfi : hw;
    const source = knownCount > 0
      ? `${issuesUrl}?q=is%3Aopen+label%3A%22${encodeURIComponent(knownLabel).replace(/%20/g, '+')}%22`
      : issuesUrl;
    return {
      ...base,
      status: knownCount > 0 ? 'found' : 'unknown',
      detail: `${knownCount} open ${plural(knownCount, 'issue')} labeled "${knownLabel}" (count for "${unknownLabel}" unavailable).`,
      evidence: null,
      source,
    };
  }

  const total = gfi + hw;
  const source = gfi > 0
    ? `${issuesUrl}?q=is%3Aopen+label%3A%22good+first+issue%22`
    : hw > 0
      ? `${issuesUrl}?q=is%3Aopen+label%3A%22help+wanted%22`
      : issuesUrl;

  return {
    ...base,
    status: total > 0 ? 'found' : 'not_found',
    detail: `${gfi} open ${plural(gfi, 'issue')} labeled "good first issue" and ${hw} labeled "help wanted".`,
    evidence: null,
    source,
  };
}

function getMergedPulls(closedPulls) {
  if (!Array.isArray(closedPulls)) return null;
  const merged = [];
  for (const pr of closedPulls) {
    if (!pr?.created_at || !pr?.merged_at) continue;
    const createdMs = Date.parse(pr.created_at);
    const mergedMs = Date.parse(pr.merged_at);
    if (Number.isNaN(createdMs) || Number.isNaN(mergedMs) || mergedMs < createdMs) continue;
    merged.push({ ...pr, createdMs, mergedMs, hours: (mergedMs - createdMs) / 3_600_000 });
  }
  return merged;
}

function analyzeMergeTime(snapshot, repoUrl, fetchedAt, mergedPulls) {
  const base = { id: 'merge_time', label: 'Pull request merge time', fetched_at: fetchedAt };
  const pullsUrl = `${repoUrl}/pulls?q=is%3Apr+is%3Amerged`;

  if (mergedPulls === null) {
    return {
      ...base,
      status: 'unknown',
      detail: 'Closed pull requests could not be fetched.',
      evidence: null,
      source: pullsUrl,
    };
  }

  const totalClosed = snapshot.closed_pulls.length;
  if (mergedPulls.length < MIN_MERGED_PRS_FOR_MEDIAN) {
    const detail = mergedPulls.length === 0
      ? `No merged pull requests found in the last ${totalClosed} closed PRs (at least ${MIN_MERGED_PRS_FOR_MEDIAN} required for median merge time).`
      : `Only ${mergedPulls.length} merged ${plural(mergedPulls.length, 'pull request')} found in the last ${totalClosed} closed PRs (at least ${MIN_MERGED_PRS_FOR_MEDIAN} required for median merge time).`;
    return { ...base, status: 'unknown', detail, evidence: null, source: pullsUrl };
  }

  const hours = mergedPulls.map((p) => p.hours).sort((a, b) => a - b);
  const med = Number(median(hours).toFixed(1));
  return {
    ...base,
    status: 'found',
    detail: `Median ${med} ${plural(med, 'hour')} from open to merge across ${mergedPulls.length} merged pull requests (from ${totalClosed} recent closed PRs).`,
    evidence: null,
    source: pullsUrl,
  };
}

function analyzeRecentActivity(repoUrl, fetchedAt, mergedPulls) {
  const base = { id: 'recent_activity', label: 'Recent merge activity', fetched_at: fetchedAt };
  const pullsUrl = `${repoUrl}/pulls?q=is%3Apr+is%3Amerged`;

  if (mergedPulls === null) {
    return {
      ...base,
      status: 'unknown',
      detail: 'Pull request history could not be fetched.',
      evidence: null,
      source: pullsUrl,
    };
  }

  if (mergedPulls.length === 0) {
    return {
      ...base,
      status: 'not_found',
      detail: 'No merged pull requests found in recent closed pull requests.',
      evidence: null,
      source: pullsUrl,
    };
  }

  let latest = mergedPulls[0];
  for (const pr of mergedPulls) {
    if (pr.mergedMs > latest.mergedMs) latest = pr;
  }
  const dateStr = new Date(latest.mergedMs).toISOString().slice(0, 10);
  return {
    ...base,
    status: 'found',
    detail: `Most recent merged pull request (#${latest.number}) was merged on ${dateStr}.`,
    evidence: null,
    source: latest.html_url || pullsUrl,
  };
}

export function analyzeRepo(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    throw new TypeError('snapshot must be an object');
  }
  const repoUrl =
    snapshot.repo_url ||
    (snapshot.owner && snapshot.repo ? `https://github.com/${snapshot.owner}/${snapshot.repo}` : 'https://github.com/');
  const fetchedAt = snapshot.fetched_at || new Date().toISOString();
  const mergedPulls = getMergedPulls(snapshot.closed_pulls);

  return [
    analyzeContribGuide(snapshot, repoUrl, fetchedAt),
    analyzeDocSignal(snapshot, repoUrl, fetchedAt, {
      id: 'sign_off',
      label: 'Sign-off / CLA',
      docKeys: ['contributing', 'pull_request_template', 'readme'],
      regex: SIGN_OFF_RE,
      foundDetail: 'Documentation mentions a DCO sign-off or CLA requirement.',
      notFoundDetail: 'No DCO sign-off or CLA requirement mentioned in checked repository documentation.',
      missingProfileDetail: 'Repository documentation could not be fetched to check for DCO or CLA requirements.',
      missingTextDetail: 'One or more documentation files could not be read to check for DCO or CLA requirements.',
    }),
    analyzeDocSignal(snapshot, repoUrl, fetchedAt, {
      id: 'how_to_test',
      label: 'How to test',
      docKeys: ['contributing', 'readme'],
      regex: [TEST_CMD_RE, TEST_HEADING_RE],
      foundDetail: 'Documentation includes instructions or commands for running tests.',
      notFoundDetail: 'No test-run commands or testing section found in checked repository documentation.',
      missingProfileDetail: 'Repository documentation could not be fetched to check for test instructions.',
      missingTextDetail: 'One or more documentation files could not be read to check for test instructions.',
    }),
    analyzeStarterIssues(snapshot, repoUrl, fetchedAt),
    analyzeMergeTime(snapshot, repoUrl, fetchedAt, mergedPulls),
    analyzeRecentActivity(repoUrl, fetchedAt, mergedPulls),
  ];
}

// Derive concrete, factual first-PR starting points strictly from the 6 evidence rows.
// Pure function: no network calls, no scores, grades, rankings, or evaluative language.
export function deriveNextSteps(rows, repoUrl) {
  if (!Array.isArray(rows)) return [];
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  const base = String(repoUrl || "https://github.com/").replace(/\/+$/, "");
  const steps = [];

  const guide = byId.contrib_guide;
  if (guide?.status === "found") {
    steps.push({
      id: "read_guide",
      action: "Read the contribution guide before writing code",
      basis: "Contribution guide found in repository",
      link_label: "Open CONTRIBUTING",
      href: guide.source,
    });
  } else if (guide?.status === "not_found") {
    steps.push({
      id: "check_readme",
      action: "Check the repository README and recent merged PRs for local conventions",
      basis: "No CONTRIBUTING file found",
      link_label: "Open repository",
      href: base,
    });
  }

  const signOff = byId.sign_off;
  if (signOff?.status === "found") {
    steps.push({
      id: "prepare_signoff",
      action: "Review the documented DCO sign-off or CLA requirement before submitting",
      basis: "Sign-off or CLA notice found in documentation",
      link_label: "Read requirement",
      href: signOff.source,
    });
  }

  const howToTest = byId.how_to_test;
  if (howToTest?.status === "found") {
    steps.push({
      id: "run_tests",
      action: "Run the documented local test command to confirm your environment works",
      basis: "Test instructions found in documentation",
      link_label: "View test instructions",
      href: howToTest.source,
    });
  } else if (howToTest?.status === "not_found") {
    steps.push({
      id: "check_ci",
      action: "Inspect GitHub Actions workflows to see how maintainers run tests",
      basis: "No test command found in CONTRIBUTING or README",
      link_label: "Open Actions",
      href: `${base}/actions`,
    });
  }

  const starter = byId.starter_issues;
  if (starter?.status === "found") {
    steps.push({
      id: "pick_starter_issue",
      action: "Pick an open issue with a starter label and confirm nobody is already working on it",
      basis: starter.detail,
      link_label: "Browse starter issues",
      href: starter.source,
    });
  } else if (starter?.status === "not_found") {
    steps.push({
      id: "browse_issues",
      action: "Browse open issues and comment with a short plan before opening a PR",
      basis: '0 open issues labeled "good first issue" or "help wanted"',
      link_label: "Open issues",
      href: `${base}/issues`,
    });
  }

  const recent = byId.recent_activity;
  if (recent?.status === "found") {
    steps.push({
      id: "inspect_recent_pr",
      action: "Read a recently merged PR to see expected scope, commit style, and review format",
      basis: recent.detail,
      link_label: "View latest merged PR",
      href: recent.source,
    });
  }

  if (rows.some((r) => r.status === "unknown")) {
    steps.push({
      id: "verify_unknowns",
      action: "Verify rows marked Unknown directly on GitHub before starting work",
      basis: "One or more signals could not be fetched or had fewer than 5 merged PRs",
      link_label: "Open repository",
      href: base,
    });
  }

  return steps;
}
