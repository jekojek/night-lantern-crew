You are fixing flaky tests in this Node.js target app (target/).
Rules: do not change application behaviour; make tests deterministic
(seed randomness, await async work instead of guessing sleeps, reset
shared state, never assert on wall-clock). Run the suite after each fix.

Flaky tests found by the Night Lantern Crew Hunter (fail rate over reruns):
- flaky random: pickWinner returns the first name: failed 8/12 (67%)
- flaky shared-state: events are recorded in call order: failed 6/12 (50%)
- flaky clock: suite starts in the first half of a second: failed 4/12 (33%)
- flaky timing: quote arrives within a guessed timeout: failed 4/12 (33%)

Leave a short summary of every change you made.