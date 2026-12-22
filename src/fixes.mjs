import fs from "node:fs";
import path from "node:path";

// Deterministic safe fixes for the known flaky patterns in the sample target.
// These are applied by the Fixer's tool step ONLY when Tirion is unavailable,
// and are always labelled as deterministic fixes — never as Tirion's work.
// They rewrite the flaky test file in the crew's working copy; the original
// target/ in the repo is never modified by a run.
export const FIXED_FLAKY_TESTS = `import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchQuote, pickWinner, recordEvent } from "../src/cart.mjs";

// Fixed: await the call itself instead of racing a guessed timeout.
test("flaky timing: quote arrives within a guessed timeout", async () => {
  const quote = await fetchQuote(() => 0); // seeded latency: 5ms
  assert.equal(quote.price, 42);
});

// Fixed: inject a seeded RNG so the draw is deterministic.
test("flaky random: pickWinner returns the first name", () => {
  const winner = pickWinner(["ana", "bima", "citra"], () => 0);
  assert.equal(winner, "ana");
});

// Fixed: await completion and assert on the settled set, not arrival order.
test("flaky shared-state: events are recorded in call order", async () => {
  const events = [];
  await Promise.all([
    recordEvent(events, "first", () => 0),
    recordEvent(events, "second", () => 0.5),
  ]);
  assert.deepEqual([...events].sort(), ["first", "second"]);
});

// Fixed: never assert on wall-clock position; assert the clock is valid.
test("flaky clock: suite starts in the first half of a second", () => {
  const ms = new Date().getMilliseconds();
  assert.ok(ms >= 0 && ms < 1000);
});
`;

export function applyDeterministicFixes(workTargetDir) {
  const file = path.join(workTargetDir, "test", "flaky.test.mjs");
  const before = fs.readFileSync(file, "utf8");
  if (before === FIXED_FLAKY_TESTS) return { applied: [], note: "already fixed" };
  fs.writeFileSync(file, FIXED_FLAKY_TESTS);
  return {
    applied: [
      "timing: await fetchQuote with seeded latency instead of racing a guessed timeout",
      "random: inject seeded RNG into pickWinner",
      "shared-state: await all recordEvent writes, assert settled set not arrival order",
      "clock: drop wall-clock position assertion",
    ],
    file: "test/flaky.test.mjs",
  };
}

export function copyTarget(srcDir, destDir) {
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.cpSync(srcDir, destDir, { recursive: true });
}
