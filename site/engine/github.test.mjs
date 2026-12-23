import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRepoUrl, parseLastPage, fetchRepoSnapshot } from './github.js';

function makeResponse(body, { status = 200, headers = {} } = {}) {
  const h = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]));
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => h.get(k.toLowerCase()) ?? null },
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

function makeMemoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

test('parseRepoUrl accepts GitHub URLs and owner/repo shorthand and rejects invalid input', () => {
  assert.deepEqual(parseRepoUrl('https://github.com/apache/commons-lang'), { owner: 'apache', repo: 'commons-lang' });
  assert.deepEqual(parseRepoUrl('https://github.com/apache/commons-lang.git/'), { owner: 'apache', repo: 'commons-lang' });
  assert.deepEqual(parseRepoUrl('https://github.com/apache/commons-lang/tree/master'), { owner: 'apache', repo: 'commons-lang' });
  assert.deepEqual(parseRepoUrl('cognizant-ai-labs/agentic-web'), { owner: 'cognizant-ai-labs', repo: 'agentic-web' });

  assert.throws(() => parseRepoUrl('https://gitlab.com/foo/bar'), (err) => err.code === 'invalid_url');
  assert.throws(() => parseRepoUrl('not a url'), (err) => err.code === 'invalid_url');
});

test('parseLastPage extracts count from GitHub Link header', () => {
  assert.equal(
    parseLastPage('<https://api.github.com/repositories/1/issues?state=open&per_page=1&page=2>; rel="next", <https://api.github.com/repositories/1/issues?state=open&per_page=1&page=42>; rel="last"'),
    42
  );
  assert.equal(parseLastPage(null), null);
});

test('fetchRepoSnapshot stays within <= 6 API calls, reads rate limit & Link header, and caches in storage', async () => {
  const apiCalls = [];
  const rawCalls = [];
  let remaining = 55;

  const mockFetch = async (url) => {
    if (url.startsWith('https://api.github.com/')) {
      apiCalls.push(url);
      remaining -= 1;
      const rl = {
        'x-ratelimit-limit': '60',
        'x-ratelimit-remaining': String(remaining),
        'x-ratelimit-reset': '1798007757',
      };
      if (url.endsWith('/repos/acme/widget')) {
        return makeResponse({ owner: { login: 'acme' }, name: 'widget', html_url: 'https://github.com/acme/widget' }, { headers: rl });
      }
      if (url.endsWith('/community/profile')) {
        return makeResponse({
          files: {
            contributing: { html_url: 'https://github.com/acme/widget/blob/main/CONTRIBUTING.md' },
            pull_request_template: null,
            readme: { html_url: 'https://github.com/acme/widget/blob/main/README.md' },
            license: { spdx_id: 'MIT', html_url: 'https://github.com/acme/widget/blob/main/LICENSE' },
          },
        }, { headers: rl });
      }
      if (url.includes('/pulls?')) {
        return makeResponse([
          { number: 1, created_at: '2026-12-01T00:00:00Z', merged_at: '2026-12-01T05:00:00Z', html_url: 'https://github.com/acme/widget/pull/1' },
        ], { headers: rl });
      }
      if (url.includes('good%20first%20issue')) {
        return makeResponse([{}], {
          headers: { ...rl, link: '<https://api.github.com/repos/acme/widget/issues?per_page=1&page=14>; rel="last"' },
        });
      }
      if (url.includes('help%20wanted')) {
        return makeResponse([], { headers: rl });
      }
    }
    if (url.startsWith('https://raw.githubusercontent.com/')) {
      rawCalls.push(url);
      return makeResponse('# Doc\nRun `npm test`.\n');
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const storage = makeMemoryStorage();
  const snap = await fetchRepoSnapshot('https://github.com/acme/widget', { fetchImpl: mockFetch, storage });

  assert.ok(apiCalls.length <= 6, `Exceeded 6 API calls: ${apiCalls.length}`);
  assert.equal(apiCalls.length, 5);
  assert.equal(rawCalls.length, 2);
  assert.equal(snap.starter_issues.good_first_issue, 14);
  assert.equal(snap.starter_issues.help_wanted, 0);
  assert.equal(snap.rate_limit.remaining, 50);
  assert.equal(snap.source_mode, 'live');

  // Second call hits cache with zero new fetches
  const cached = await fetchRepoSnapshot('https://github.com/acme/widget', { fetchImpl: mockFetch, storage });
  assert.equal(apiCalls.length, 5);
  assert.equal(cached.source_mode, 'cache');
});

test('fetchRepoSnapshot throws typed rate_limited error when remaining hits 0 or 403/429 returned', async () => {
  const mockFetch = async () =>
    makeResponse(
      { message: 'API rate limit exceeded' },
      {
        status: 403,
        headers: {
          'x-ratelimit-limit': '60',
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': '1798007757',
        },
      }
    );

  await assert.rejects(
    () => fetchRepoSnapshot('https://github.com/acme/widget', { fetchImpl: mockFetch, storage: null }),
    (err) => err.code === 'rate_limited' && err.rate_limit?.remaining === 0
  );
});
