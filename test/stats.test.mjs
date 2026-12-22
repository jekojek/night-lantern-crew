import { test } from "node:test";
import assert from "node:assert/strict";
import { flakyStats, wilsonInterval } from "../src/stats.mjs";
import { parseTap } from "../src/runner.mjs";
import { mergeReady } from "../src/sonar.mjs";

test("flaky stats: counts, rates, ranking", () => {
  const runs = [
    { results: [{ name: "a", ok: true }, { name: "b", ok: false }, { name: "c", ok: true }] },
    { results: [{ name: "a", ok: false }, { name: "b", ok: false }, { name: "c", ok: true }] },
    { results: [{ name: "a", ok: true }, { name: "b", ok: false }, { name: "c", ok: true }] },
    { results: [{ name: "a", ok: false }, { name: "b", ok: false }, { name: "c", ok: true }] },
  ];
  const stats = flakyStats(runs);
  assert.equal(stats[0].name, "b"); // 100% fail ranks first
  assert.equal(stats[0].alwaysFailing, true);
  const a = stats.find((s) => s.name === "a");
  assert.equal(a.failRate, 0.5);
  assert.equal(a.flaky, true);
  assert.equal(stats.find((s) => s.name === "c").flaky, false);
});

test("wilson interval brackets the observed rate", () => {
  const [lo, hi] = wilsonInterval(5, 10);
  assert.ok(lo < 0.5 && hi > 0.5 && lo >= 0 && hi <= 1);
});

test("parseTap extracts per-test results", () => {
  const tap = "ok 1 - first\nnot ok 2 - second\n# pass 1\n";
  assert.deepEqual(parseTap(tap), [{ name: "first", ok: true }, { name: "second", ok: false }]);
});

test("merge-ready requires tests AND an OK gate; unavailable is not a pass", () => {
  assert.equal(mergeReady({ testsPass: true, gate: { available: true, status: "OK" } }).ready, true);
  assert.equal(mergeReady({ testsPass: true, gate: { available: true, status: "ERROR" } }).ready, false);
  assert.equal(mergeReady({ testsPass: true, gate: { available: false, status: "UNAVAILABLE", reason: "no project" } }).ready, false);
  assert.equal(mergeReady({ testsPass: false, gate: { available: true, status: "OK" } }).ready, false);
});
