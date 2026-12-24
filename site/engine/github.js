// Thin unauthenticated GitHub REST + raw.githubusercontent.com snapshot fetcher.
// Budget: at most 5 api.github.com calls per uncached analysis (<= 6 limit).

const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 15_000;
const CACHE_PREFIX = 'oss-onboarding-desk:snapshot:v1:';
const SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

export class GitHubFetchError extends Error {
  constructor(code, message, { status = null, rate_limit = null } = {}) {
    super(message);
    this.name = 'GitHubFetchError';
    this.code = code;
    this.status = status;
    this.rate_limit = rate_limit;
  }
}

export function parseRepoUrl(input) {
  if (typeof input !== 'string' || !input.trim()) {
    throw new GitHubFetchError('invalid_url', 'Please enter a public GitHub repository URL or owner/repo.');
  }
  const trimmed = input.trim().replace(/\/+$/, '');

  let owner = null;
  let repo = null;

  if (/^https?:\/\//i.test(trimmed)) {
    let url;
    try {
      url = new URL(trimmed);
    } catch {
      throw new GitHubFetchError('invalid_url', 'Malformed repository URL.');
    }
    if (url.hostname.toLowerCase() !== 'github.com' && url.hostname.toLowerCase() !== 'www.github.com') {
      throw new GitHubFetchError('invalid_url', 'Only public github.com repositories are supported.');
    }
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length < 2) {
      throw new GitHubFetchError('invalid_url', 'URL must include both owner and repository name.');
    }
    [owner, repo] = parts;
  } else {
    const parts = trimmed.split('/').filter(Boolean);
    if (parts.length !== 2) {
      throw new GitHubFetchError('invalid_url', 'Expected https://github.com/owner/repo or owner/repo.');
    }
    [owner, repo] = parts;
  }

  repo = repo.replace(/\.git$/i, '');
  if (!SEGMENT_RE.test(owner) || !SEGMENT_RE.test(repo) || owner === '.' || owner === '..' || repo === '.' || repo === '..') {
    throw new GitHubFetchError('invalid_url', 'Invalid GitHub owner or repository name.');
  }
  return { owner, repo };
}

export function blobUrlToRawUrl(htmlUrl) {
  if (typeof htmlUrl !== 'string') return null;
  const m = htmlUrl.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
  return m ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}` : null;
}

export function parseLastPage(linkHeader) {
  if (typeof linkHeader !== 'string') return null;
  const m = linkHeader.match(/[?&]page=(\d+)>;\s*rel="last"/);
  return m ? Number(m[1]) : null;
}

function readRateLimit(headers) {
  const num = (name) => {
    const raw = headers?.get?.(name);
    if (raw === null || raw === undefined || raw === '') return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const limit = num('x-ratelimit-limit');
  const remaining = num('x-ratelimit-remaining');
  const reset = num('x-ratelimit-reset');
  if (limit === null && remaining === null && reset === null) return null;
  return { limit, remaining, reset };
}

function readCache(storage, key, ttlMs, nowMs) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.saved_at || nowMs - parsed.saved_at > ttlMs) return null;
    return { ...parsed.snapshot, source_mode: 'cache' };
  } catch {
    return null;
  }
}

function writeCache(storage, key, snapshot, nowMs) {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify({ saved_at: nowMs, snapshot }));
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

async function fetchJson(fetchImpl, url, timeoutMs) {
  let res;
  try {
    res = await fetchImpl(url, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined,
    });
  } catch (err) {
    throw new GitHubFetchError('network_error', `Network request failed for ${url}: ${err.message}`);
  }

  const rate_limit = readRateLimit(res.headers);
  if (res.status === 403 || res.status === 429) {
    if (rate_limit?.remaining === 0 || res.status === 429) {
      throw new GitHubFetchError('rate_limited', 'GitHub unauthenticated API rate limit reached.', {
        status: res.status,
        rate_limit,
      });
    }
  }
  if (res.status === 404) {
    return { ok: false, status: 404, data: null, link: null, rate_limit };
  }
  if (!res.ok) {
    throw new GitHubFetchError('network_error', `GitHub API returned HTTP ${res.status} for ${url}`, {
      status: res.status,
      rate_limit,
    });
  }
  return {
    ok: true,
    status: res.status,
    data: await res.json(),
    link: res.headers?.get?.('link') ?? null,
    rate_limit,
  };
}

async function fetchRawText(fetchImpl, htmlUrl, timeoutMs) {
  const rawUrl = blobUrlToRawUrl(htmlUrl);
  if (!rawUrl) return null;
  try {
    const res = await fetchImpl(rawUrl, {
      signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined,
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export async function fetchRepoSnapshot(
  repoInput,
  {
    fetchImpl = globalThis.fetch,
    storage = typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null,
    cacheTtlMs = DEFAULT_CACHE_TTL_MS,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    now = () => Date.now(),
    bypassCache = false,
  } = {}
) {
  const { owner, repo } = parseRepoUrl(repoInput);
  const cacheKey = `${CACHE_PREFIX}${owner.toLowerCase()}/${repo.toLowerCase()}`;
  const nowMs = now();

  if (!bypassCache) {
    const cached = readCache(storage, cacheKey, cacheTtlMs, nowMs);
    if (cached) return cached;
  }

  const base = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  let latestRateLimit = null;
  const track = (res) => {
    if (res?.rate_limit) latestRateLimit = res.rate_limit;
    return res;
  };

  // Call 1/5: repo metadata (canonical owner/name and 404 check)
  const repoRes = track(await fetchJson(fetchImpl, base, timeoutMs));
  if (!repoRes.ok && repoRes.status === 404) {
    throw new GitHubFetchError('not_found', `Repository ${owner}/${repo} was not found or is private.`, {
      status: 404,
      rate_limit: latestRateLimit,
    });
  }
  if (latestRateLimit?.remaining === 0) {
    throw new GitHubFetchError('rate_limited', 'GitHub unauthenticated API rate limit reached.', {
      status: 403,
      rate_limit: latestRateLimit,
    });
  }

  // Calls 2-5/5: community profile, 30 recent closed PRs, and two starter-issue counts
  const [profileRes, pullsRes, gfiRes, hwRes] = await Promise.all([
    fetchJson(fetchImpl, `${base}/community/profile`, timeoutMs).then(track),
    fetchJson(fetchImpl, `${base}/pulls?state=closed&sort=updated&direction=desc&per_page=30`, timeoutMs).then(track),
    fetchJson(fetchImpl, `${base}/issues?state=open&labels=${encodeURIComponent('good first issue')}&per_page=1`, timeoutMs).then(track),
    fetchJson(fetchImpl, `${base}/issues?state=open&labels=${encodeURIComponent('help wanted')}&per_page=1`, timeoutMs).then(track),
  ]);

  // Raw file text fetches (0 api.github.com calls)
  let files = null;
  if (profileRes.ok && profileRes.data?.files) {
    const f = profileRes.data.files;
    const [contribText, prTplText, readmeText] = await Promise.all([
      f.contributing?.html_url ? fetchRawText(fetchImpl, f.contributing.html_url, timeoutMs) : Promise.resolve(null),
      f.pull_request_template?.html_url ? fetchRawText(fetchImpl, f.pull_request_template.html_url, timeoutMs) : Promise.resolve(null),
      f.readme?.html_url ? fetchRawText(fetchImpl, f.readme.html_url, timeoutMs) : Promise.resolve(null),
    ]);
    files = {
      contributing: f.contributing ? { html_url: f.contributing.html_url, text: contribText } : null,
      pull_request_template: f.pull_request_template ? { html_url: f.pull_request_template.html_url, text: prTplText } : null,
      readme: f.readme ? { html_url: f.readme.html_url, text: readmeText } : null,
      license: f.license ? { spdx_id: f.license.spdx_id || null, html_url: f.license.html_url || null } : null,
    };
  }

  const issueCount = (res) => (res.ok && Array.isArray(res.data) ? (parseLastPage(res.link) ?? res.data.length) : null);

  const snapshot = {
    owner: repoRes.data.owner?.login || owner,
    repo: repoRes.data.name || repo,
    repo_url: repoRes.data.html_url || `https://github.com/${owner}/${repo}`,
    fetched_at: new Date(nowMs).toISOString(),
    source_mode: 'live',
    rate_limit: latestRateLimit,
    files,
    starter_issues: {
      good_first_issue: issueCount(gfiRes),
      help_wanted: issueCount(hwRes),
    },
    closed_pulls: pullsRes.ok && Array.isArray(pullsRes.data)
      ? pullsRes.data.map((p) => ({
          number: p.number,
          created_at: p.created_at,
          merged_at: p.merged_at,
          author_association: p.author_association || null,
          html_url: p.html_url,
        }))
      : null,
  };

  writeCache(storage, cacheKey, snapshot, nowMs);
  return snapshot;
}
