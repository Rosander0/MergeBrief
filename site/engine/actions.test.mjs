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

import { safeGitHubUrl } from "../app.js";

test("safeGitHubUrl rejects javascript: and non-GitHub URLs", () => {
  assert.equal(safeGitHubUrl("https://github.com/apache/commons-lang"), "https://github.com/apache/commons-lang");
  assert.equal(safeGitHubUrl("javascript:alert(1)"), "https://github.com/");
  assert.equal(safeGitHubUrl("http://github.com/apache/commons-lang"), "https://github.com/");
  assert.equal(safeGitHubUrl("https://evil.example/phish"), "https://github.com/");
});
