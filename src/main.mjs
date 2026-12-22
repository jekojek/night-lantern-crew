import fs from "node:fs";
import path from "node:path";
import { configFromEnv, loadDotEnv } from "./config.mjs";
import { Checkpoint } from "./checkpoint.mjs";
import { Logger } from "./logger.mjs";
import { flakyStats } from "./stats.mjs";
import { runSuiteOnce, inventoryTests, localSmellScan } from "./runner.mjs";
import { sonarIssues, sonarQualityGate, mergeReady } from "./sonar.mjs";
import { tirionAvailable, buildTirionPrompt, runTirionHeadless } from "./tirion.mjs";
import { applyDeterministicFixes, copyTarget } from "./fixes.mjs";
import { createOmegaCrew } from "./omega-crew.mjs";
import { morningReportMarkdown, dashboardHtml } from "./report.mjs";

loadDotEnv();
const cfg = configFromEnv();
const runId = cfg.runId ?? new Date().toISOString().replace(/[:.]/g, "-");
const runDir = path.join(cfg.root, "runs", runId);
fs.mkdirSync(runDir, { recursive: true });
const logger = new Logger(runDir);
const checkpoint = new Checkpoint(runDir, runId);
const workTarget = path.join(runDir, "work-target");

if (!checkpoint.state.deadline) {
  checkpoint.state.deadline = new Date(Date.now() + cfg.durationMs).toISOString();
  checkpoint.save();
}
const deadline = new Date(checkpoint.state.deadline).getTime();
logger.log("crew", checkpoint.resumed ? "run_resumed" : "run_started", {
  runId, mode: cfg.demo ? "demo" : "shift", model: cfg.model,
  deadline: checkpoint.state.deadline,
  completedSteps: Object.keys(checkpoint.state.completed).length,
});

const crew = await createOmegaCrew({ model: cfg.model, runDir, logger });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Run a checkpointed step: finished steps are never repeated after a restart.
async function step(name, agent, message, fn) {
  if (checkpoint.isDone(name)) {
    logger.log(agent, "step_skipped_checkpoint", { step: name });
    return checkpoint.result(name);
  }
  logger.log(agent, "step_started", { step: name });
  const result = await fn();
  checkpoint.complete(name, result);
  logger.log(agent, "step_completed", { step: name });
  await crew.announce(agent, `${message} Result: ${JSON.stringify(result).slice(0, 400)}`, runId);
  return result;
}

async function hunterBatch(cycle) {
  const key = `hunter-progress-${cycle}`;
  const progress = checkpoint.getData(key) ?? { runs: [] };
  while (progress.runs.length < cfg.rerunsPerCycle) {
    const { results, exitCode } = await runSuiteOnce(cfg.targetDir);
    progress.runs.push({ at: new Date().toISOString(), exitCode, results });
    checkpoint.setData(key, progress); // checkpoint after EVERY rerun
    logger.log("Hunter", "suite_rerun", {
      cycle, rerun: progress.runs.length, of: cfg.rerunsPerCycle,
      failed: results.filter((r) => !r.ok).length,
    });
    if (cfg.rerunDelayMs) await sleep(cfg.rerunDelayMs);
  }
  return progress.runs;
}

let cycle = 0;
let lastReportData = null;
while (true) {
  cycle += 1;
  const replayingCompletedCycle = checkpoint.isDone(`reporter-${cycle}`); // Nadia #5
  const scout = await step(`scout-${cycle}`, "Scout",
    "Scout: read SonarQube issues and inventory the target test suite.",
    async () => {
      const sonar = await sonarIssues(cfg);
      const gate = await sonarQualityGate(cfg);
      const inventory = inventoryTests(cfg.targetDir);
      const smells = localSmellScan(cfg.targetDir);
      logger.log("Scout", "scout_done", {
        tests: inventory.length, localSmells: smells.length,
        sonar: sonar.available ? `${sonar.total} issues` : sonar.reason, gate: gate.status,
      });
      return { sonar, gate, inventory, localSmells: smells };
    });

  const runs = await step(`hunter-${cycle}`, "Hunter",
    `Hunter: rerun the suite ${cfg.rerunsPerCycle} times and rank flaky tests.`,
    async () => {
      const batch = await hunterBatch(cycle);
      const stats = flakyStats(batch);
      for (const s of stats.filter((x) => x.fails > 0)) {
        logger.log("Hunter", "flaky_found", { test: s.name, fails: `${s.fails}/${s.runs}` });
      }
      return { reruns: batch.length, stats };
    });

  const fixer = await step(`fixer-${cycle}`, "Fixer",
    "Fixer: hand the flaky fixes to Tirion headless if available.",
    async () => {
      const flaky = runs.stats.filter((s) => s.fails > 0);
      copyTarget(cfg.targetDir, workTarget);
      const prompt = buildTirionPrompt({ flaky, sonar: scout.sonar });
      fs.writeFileSync(path.join(runDir, "tirion-prompt.md"), prompt);
      if (cfg.tirionEnabled) {
        const probe = tirionAvailable(cfg.tirionBin);
        if (probe.available) {
          logger.log("Fixer", "tirion_handoff", { version: probe.version ?? "unknown" });
          const res = await runTirionHeadless({ bin: cfg.tirionBin, cwd: workTarget, prompt });
          fs.writeFileSync(path.join(runDir, "tirion-transcript.jsonl"), res.stdout ?? "");
          logger.log("Fixer", "tirion_finished", { ok: res.ok, exitCode: res.exitCode ?? -1 });
          if (res.ok) {
            return { path: "tirion", detail: `Tirion headless ran (exit ${res.exitCode ?? "error"})`, applied: flaky.map((f) => `handed to Tirion: ${f.name}`), promptFile: "tirion-prompt.md" };
          }
          // Tirion failed (e.g. model quota): fall through to the labelled
          // deterministic safe fixes instead of claiming Tirion's work.
          logger.log("Fixer", "tirion_failed_fallback", { exitCode: res.exitCode ?? -1 });
          copyTarget(cfg.targetDir, workTarget); // Nadia #4: drop partial Tirion edits before fallback
        }
        logger.log("Fixer", "tirion_skipped", { reason: probe.reason });
      } else {
        logger.log("Fixer", "tirion_skipped", { reason: "TIRION_ENABLED is not 1 (no Tirion model configured in this environment)" });
      }
      if (cfg.safeFixes) {
        const fix = applyDeterministicFixes(workTarget);
        logger.log("Fixer", "deterministic_safe_fixes_applied", { count: fix.applied.length });
        return {
          path: "deterministic-safe-fixes",
          detail: "Tirion unavailable, so only pre-approved deterministic safe fixes were applied to the working copy (labelled, not Tirion's work). The exact Tirion prompt is saved for when a model is configured.",
          applied: fix.applied, promptFile: "tirion-prompt.md",
        };
      }
      return { path: "none", detail: "Tirion unavailable and SAFE_FIXES=0; nothing applied.", applied: [], promptFile: "tirion-prompt.md" };
    });

  const verification = await step(`verifier-${cycle}`, "Verifier",
    "Verifier: rerun the fixed copy and check the SonarQube quality gate.",
    async () => {
      if (!fs.existsSync(workTarget)) copyTarget(cfg.targetDir, workTarget);
      const reruns = Math.max(5, Math.floor(cfg.rerunsPerCycle / 2));
      let allPassRuns = 0;
      for (let i = 0; i < reruns; i += 1) {
        const { exitCode, results } = await runSuiteOnce(workTarget);
        // Nadia audit #1: a timed-out/crashed suite yields [] and
        // [].every() is true — never count that as green.
        if (exitCode === 0 && results.length > 0 && results.every((r) => r.ok)) allPassRuns += 1;
        logger.log("Verifier", "verify_rerun", { cycle, rerun: i + 1, of: reruns, failed: results.filter((r) => !r.ok).length });
      }
      const gateAfter = await sonarQualityGate(cfg);
      const merge = mergeReady({ testsPass: allPassRuns === reruns, gate: gateAfter });
      logger.log("Verifier", "verdict", { allPassRuns, reruns, gate: gateAfter.status, mergeReady: merge.ready, reason: merge.reason });
      return { reruns, allPassRuns, gateAfter, merge };
    });

  const needsHuman = [];
  if (!scout.sonar.available) needsHuman.push(`Connect SonarQube Cloud (set SONAR_PROJECT) — currently: ${scout.sonar.reason}. Until the gate is OK the crew will not mark anything merge-ready.`);
  if (fixer.path !== "tirion") needsHuman.push("Configure a model for Tirion and set TIRION_ENABLED=1 so the Fixer hands work to Tirion headless (prompt already prepared in tirion-prompt.md).");
  if (!verification.merge.ready) needsHuman.push(`Review the working copy in runs/${runId}/work-target — not merge-ready yet: ${verification.merge.reason}.`);

  const allRuns = Object.entries(checkpoint.state.data)
    .filter(([k]) => k.startsWith("hunter-progress-"))
    .flatMap(([, v]) => v.runs);
  lastReportData = {
    runId, startedAt: checkpoint.state.startedAt, finishedAt: new Date().toISOString(),
    mode: cfg.demo ? "demo (short)" : `shift until ${checkpoint.state.deadline}`,
    model: cfg.model, cycles: cycle, resumed: checkpoint.resumed,
    totalReruns: allRuns.length, stats: flakyStats(allRuns),
    sonar: scout.sonar, localSmells: scout.localSmells,
    gateBefore: scout.gate, gateAfter: verification.gateAfter,
    fixer, verification, merge: verification.merge, needsHuman,
  };

  await step(`reporter-${cycle}`, "Reporter",
    "Reporter: write the honest Morning Report and dashboard.",
    async () => {
      fs.writeFileSync(path.join(runDir, "morning-report.md"), morningReportMarkdown(lastReportData));
      fs.writeFileSync(path.join(runDir, "dashboard.html"), dashboardHtml(lastReportData));
      logger.log("Reporter", "morning_report_written", { file: `runs/${runId}/morning-report.md` });
      return { report: "morning-report.md", dashboard: "dashboard.html" };
    });

  if (cfg.demo || Date.now() >= deadline) break;
  if (replayingCompletedCycle) continue; // Nadia #5: no pacing sleep on resume replay
  // Pace the shift: heartbeat every minute until the next cycle or deadline.
  const nextCycleAt = Math.min(deadline, Date.now() + cfg.cycleMinutes * 60_000);
  logger.log("crew", "cycle_sleep", { cycle, nextCycleAt: new Date(nextCycleAt).toISOString() });
  while (Date.now() < nextCycleAt) {
    await sleep(Math.min(60_000, nextCycleAt - Date.now()));
    if (Date.now() < nextCycleAt) logger.log("crew", "heartbeat", { cycle, deadline: checkpoint.state.deadline });
  }
  if (Date.now() >= deadline) break;
}

logger.log("crew", "run_finished", {
  runId, cycles: cycle, mergeReady: lastReportData?.merge.ready ?? false,
  report: `runs/${runId}/morning-report.md`,
});
console.log(`\nMorning Report: runs/${runId}/morning-report.md`);
console.log(`Dashboard:      runs/${runId}/dashboard.html`);
console.log(`Log:            runs/${runId}/log.jsonl`);
