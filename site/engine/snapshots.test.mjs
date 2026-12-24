import test from "node:test";
import assert from "node:assert/strict";
import { analyzeRepository, listSnapshots } from "./snapshots.js";

test("listSnapshots returns all 3 bundled public snapshots and limitations", () => {
  const res = listSnapshots();
  assert.equal(res.ok, true);
  assert.deepEqual(
    res.snapshots.map((s) => s.slug),
    ["apache/commons-lang", "TheAlgorithms/Java", "cognizant-ai-labs/agentic-web"]
  );
  assert.ok(res.limitations.length >= 3);
});

test("analyzeRepository with preferSnapshot loads bundled snapshot without calling fetch", async () => {
  const failingFetch = () => {
    throw new Error("fetch must not be called when preferSnapshot is true");
  };
  const res = await analyzeRepository("apache/commons-lang", { preferSnapshot: true, fetchImpl: failingFetch });
  assert.equal(res.ok, true);
  assert.equal(res.source_mode, "snapshot");
  assert.equal(res.rows.length, 8);
  assert.equal(res.rows[0].id, "contrib_guide");
  assert.equal(res.rows[0].status, "found");
});

test("analyzeRepository falls back to bundled snapshot when GitHub returns 403 rate limit", async () => {
  const rateLimitedFetch = async () => ({
    ok: false,
    status: 403,
    headers: {
      get: (k) => ({ "x-ratelimit-limit": "60", "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1798007757" })[k.toLowerCase()] ?? null,
    },
    json: async () => ({ message: "API rate limit exceeded" }),
  });

  const res = await analyzeRepository("https://github.com/cognizant-ai-labs/agentic-web", {
    fetchImpl: rateLimitedFetch,
    storage: null,
  });
  assert.equal(res.ok, true);
  assert.equal(res.source_mode, "snapshot");
  assert.equal(res.fallback_reason, "rate_limited");
  assert.equal(res.rows.length, 8);
});

test("analyzeRepository returns ok false for invalid URLs instead of throwing", async () => {
  const res = await analyzeRepository("https://example.com/not-github");
  assert.equal(res.ok, false);
  assert.equal(res.code, "invalid_url");
});
