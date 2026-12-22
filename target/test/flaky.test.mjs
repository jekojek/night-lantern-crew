import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchQuote, pickWinner, recordEvent } from "../src/cart.mjs";

// FLAKY 1 — timing race: races a variable-latency call against a guessed
// 20ms timeout. Passes only when the "network" happens to be fast.
test("flaky timing: quote arrives within a guessed timeout", async () => {
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("too slow")), 20));
  const quote = await Promise.race([fetchQuote(), timeout]);
  assert.equal(quote.price, 42);
});

// FLAKY 2 — unseeded randomness: asserts on a random draw.
test("flaky random: pickWinner returns the first name", () => {
  const winner = pickWinner(["ana", "bima", "citra"]);
  assert.equal(winner, "ana");
});

// FLAKY 3 — shared state + completion order: assumes async writes into a
// shared array land in call order. They land in latency order instead.
test("flaky shared-state: events are recorded in call order", async () => {
  const events = [];
  recordEvent(events, "first");
  recordEvent(events, "second");
  await new Promise((r) => setTimeout(r, 45));
  assert.equal(events[0], "first");
});

// FLAKY 4 — wall-clock assumption: expects the suite to start early in a
// second, as if CI always schedules it that way.
test("flaky clock: suite starts in the first half of a second", () => {
  assert.ok(new Date().getMilliseconds() < 650, "started too late in the second");
});
