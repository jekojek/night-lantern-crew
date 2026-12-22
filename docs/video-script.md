# Demo video script (≤3 minutes)

1. **0:00–0:25 — The chore.** "Flaky tests: pass here, fail in CI, pass on
   retry. Proving which ones are flaky means rerunning the suite all night.
   So we built a crew that does it while we sleep." Show repo + README diagram.
2. **0:25–1:10 — Tirion builds / fixes.** Show Tirion in the project (once a
   model is configured): the Fixer's `tirion --prompt` handoff, the saved
   `tirion-prompt.md`, and the transcript. If Tirion is still unavailable at
   recording time, show the honest skip in the log + the prepared prompt —
   do not fake it.
3. **1:10–2:00 — Agents working.** `npm run demo` live: Scout, Hunter reruns
   with fail counts, flaky ranking, Fixer, Verifier 6/6 green, gate check,
   Morning Report + dashboard on screen.
4. **2:00–2:40 — Pull the plug.** Start a shift run, `kill -9` mid-Hunter,
   restart with the same `RUN_ID`, show `run_resumed` + `step_skipped_checkpoint`
   in the log and the run finishing. Mention `npm test` proves it automatically.
5. **2:40–3:00 — Morning.** Open the Morning Report: fixed / needs-a-human /
   gate before-after. "It never merges. It wakes you up with evidence."
