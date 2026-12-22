import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Pull-the-plug proof: start the crew, SIGKILL it mid-Hunter, restart with the
// same run id, and verify it resumes from checkpoint without repeating the
// finished Scout step, then completes with a Morning Report.
test("pull-the-plug: kill -9 mid-run, restart resumes and finishes", async () => {
  const runId = `pull-the-plug-${Date.now()}`;
  const runDir = path.join(process.cwd(), "runs", runId);
  const env = { ...process.env, RUN_ID: runId, RERUN_DELAY_MS: "700", OMEGA_MODEL: "echo" };
  const args = ["src/main.mjs", "--demo", "--reruns", "6"];

  const first = spawn(process.execPath, args, { env });
  // Wait until Hunter is mid-batch (checkpoint has partial progress), then kill.
  const deadline = Date.now() + 30_000;
  let killedMidHunter = false;
  while (Date.now() < deadline) {
    const ckptFile = path.join(runDir, "checkpoint.json");
    if (fs.existsSync(ckptFile)) {
      const ckpt = JSON.parse(fs.readFileSync(ckptFile, "utf8"));
      const progress = ckpt.data["hunter-progress-1"]?.runs?.length ?? 0;
      if (progress >= 2 && progress < 6) { killedMidHunter = true; break; }
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(killedMidHunter, true, "crew should reach mid-Hunter before kill");
  first.kill("SIGKILL");
  await new Promise((r) => first.on("close", r));

  const second = spawn(process.execPath, args, { env: { ...env, RERUN_DELAY_MS: "0" } });
  let out = "";
  second.stdout.on("data", (d) => { out += d; });
  second.stderr.on("data", (d) => { out += d; });
  const code = await new Promise((r) => second.on("close", r));
  assert.equal(code, 0, out);

  const log = fs.readFileSync(path.join(runDir, "log.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(log.filter((e) => e.event === "run_resumed").length, 1);
  assert.equal(log.filter((e) => e.event === "step_completed" && e.step === "scout-1").length, 1,
    "finished Scout step must not repeat after restart");
  assert.ok(log.some((e) => e.event === "step_skipped_checkpoint" && e.step === "scout-1"));
  assert.equal(log.filter((e) => e.event === "suite_rerun").length, 6,
    "Hunter reruns total exactly 6 across kill+restart (no repeats, none lost)");
  assert.ok(fs.existsSync(path.join(runDir, "morning-report.md")));
  assert.ok(fs.existsSync(path.join(runDir, "dashboard.html")));
  fs.rmSync(runDir, { recursive: true, force: true });
});
