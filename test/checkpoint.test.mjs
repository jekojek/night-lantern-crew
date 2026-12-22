import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Checkpoint } from "../src/checkpoint.mjs";

test("checkpoint resume: completed steps survive a new process object", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lantern-ckpt-"));
  const first = new Checkpoint(dir, "run-1");
  first.complete("scout-1", { tests: 7 });
  first.setData("hunter-progress-1", { runs: [{ results: [] }] });
  const resumed = new Checkpoint(dir, "run-1");
  assert.equal(resumed.resumed, true);
  assert.equal(resumed.isDone("scout-1"), true);
  assert.deepEqual(resumed.result("scout-1"), { tests: 7 });
  assert.equal(resumed.getData("hunter-progress-1").runs.length, 1);
  assert.equal(resumed.isDone("fixer-1"), false);
});
