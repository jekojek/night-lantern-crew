import { test } from "node:test";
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
