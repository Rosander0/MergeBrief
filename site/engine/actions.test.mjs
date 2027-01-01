import test from "node:test";
import assert from "node:assert/strict";
import { registerActions as registerPageActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";

function collect(register) {
  const map = new Map();
  register({ register: (def) => map.set(def.name, def) });
  return map;
}

test("site-actions.js and bridge/bridge-actions.js register identical read-only action names and schemas", async () => {
  const page = collect(registerPageActions);
  const bridge = collect(registerBridgeActions);

  assert.deepEqual([...page.keys()].sort(), ["analyze_repo", "get_snapshot_list"]);
  assert.deepEqual([...bridge.keys()].sort(), ["analyze_repo", "get_snapshot_list"]);

  for (const name of ["analyze_repo", "get_snapshot_list"]) {
    assert.equal(page.get(name).effect, "read");
    assert.equal(bridge.get(name).effect, "read");
    assert.equal(bridge.get(name).availability, "bridge");
    assert.deepEqual(bridge.get(name).callerOrigins, ["*"]);
    assert.deepEqual(page.get(name).inputSchema, bridge.get(name).inputSchema);
  }

  const snapList = await bridge.get("get_snapshot_list").execute({});
  assert.equal(snapList.ok, true);
  assert.equal(snapList.snapshots.length, 3);

  const analyzed = await bridge.get("analyze_repo").execute({
    repo: "apache/commons-lang",
    preferSnapshot: true,
  });
  assert.equal(analyzed.ok, true);
  assert.equal(analyzed.source_mode, "snapshot");
  assert.equal(analyzed.rows.length, 8);
});

import { safeGitHubUrl, parseExternalSplit, computeSignalSummary, isCompareRowDifferent, parseInlineMarkdown, applyChecklistChecks } from "../app.js";

test("safeGitHubUrl rejects javascript: and non-GitHub URLs", () => {
  assert.equal(safeGitHubUrl("https://github.com/apache/commons-lang"), "https://github.com/apache/commons-lang");
  assert.equal(safeGitHubUrl("javascript:alert(1)"), "https://github.com/");
  assert.equal(safeGitHubUrl("http://github.com/apache/commons-lang"), "https://github.com/");
  assert.equal(safeGitHubUrl("https://evil.example/phish"), "https://github.com/");
});

test("parseExternalSplit extracts factual external vs maintainer split", () => {
  assert.deepEqual(
    parseExternalSplit({
      id: "external_prs",
      status: "found",
      detail: "18 of 31 merged PRs (58%) came from external contributors; 31 of 34 recent closed PRs merged (91%).",
    }),
    { external: 18, internal: 13, total: 31, pct: 58 }
  );
  assert.deepEqual(
    parseExternalSplit({
      id: "external_prs",
      status: "not_found",
      detail: "0 of 20 merged PRs (0%) came from external contributors; 20 of 22 recent closed PRs merged (91%).",
    }),
    { external: 0, internal: 20, total: 20, pct: 0 }
  );
  assert.equal(parseExternalSplit({ id: "external_prs", status: "unknown", detail: "Closed pull requests could not be fetched." }), null);
  assert.equal(parseExternalSplit({ id: "merge_time", status: "found", detail: "Median 3.5h" }), null);
});

test("computeSignalSummary and isCompareRowDifferent summarize and diff signals cleanly", () => {
  assert.deepEqual(
    computeSignalSummary([
      { status: "found" },
      { status: "found" },
      { status: "not_found" },
      { status: "unknown" },
    ]),
    { found: 2, not_found: 1, unknown: 1 }
  );
  assert.equal(
    isCompareRowDifferent([
      { id: "sign_off", status: "found", evidence: "Apache CLA" },
      { id: "sign_off", status: "not_found", evidence: null },
    ]),
    true
  );
  assert.equal(
    isCompareRowDifferent([
      { id: "contrib_guide", status: "not_found", evidence: null },
      { id: "contrib_guide", status: "not_found", evidence: null },
    ]),
    false
  );
});

test("parseInlineMarkdown strips list markers and raw links while preserving bold and inline code", () => {
  assert.deepEqual(
    parseInlineMarkdown("- **Local verification**: Run `ruff` and see [AGENTS.md](AGENTS.md)."),
    [
      { type: "bold", value: "Local verification" },
      { type: "text", value: ": Run " },
      { type: "code", value: "ruff" },
      { type: "text", value: " and see AGENTS.md." },
    ]
  );
  assert.deepEqual(
    parseInlineMarkdown("+ Sign the [Apache CLA][cla]"),
    [{ type: "text", value: "Sign the Apache CLA" }]
  );
});

test("applyChecklistChecks marks only checked PR template items as [x]", () => {
  const input = ["- [ ] Read contributing guide", "- [ ] Run tests", "* [ ] Sign CLA"];
  assert.deepEqual(applyChecklistChecks(input, new Set([0, 2])), [
    "- [x] Read contributing guide",
    "- [ ] Run tests",
    "* [x] Sign CLA",
  ]);
});
