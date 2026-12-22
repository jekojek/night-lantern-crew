import { spawn, spawnSync } from "node:child_process";

// Tirion headless handoff. The Fixer only calls Tirion when it is explicitly
// enabled AND the binary exists. Otherwise it records an honest skip and the
// exact prompt it would have sent — it never pretends Tirion ran.
export function tirionAvailable(bin) {
  const r = spawnSync(bin, ["--version"], { encoding: "utf8", timeout: 10_000 });
  if (r.error) return { available: false, reason: `tirion binary not found (${r.error.code ?? r.error.message})` };
  return { available: true, version: (r.stdout || r.stderr || "").trim().split("\n")[0] };
}

export function buildTirionPrompt({ flaky, sonar }) {
  const lines = [
    "You are fixing flaky tests in this Node.js target app (target/).",
    "Rules: do not change application behaviour; make tests deterministic",
    "(seed randomness, await async work instead of guessing sleeps, reset",
    "shared state, never assert on wall-clock). Run the suite after each fix.",
    "",
    "Flaky tests found by the Night Lantern Crew Hunter (fail rate over reruns):",
    ...flaky.map((f) => `- ${f.name}: failed ${f.fails}/${f.runs} (${Math.round(f.failRate * 100)}%)`),
  ];
  if (sonar?.available && sonar.issues.length) {
    lines.push("", "Open SonarQube issues to also address if safe:");
    for (const i of sonar.issues.slice(0, 10)) lines.push(`- [${i.severity}] ${i.rule} ${i.component}:${i.line ?? "-"} ${i.message}`);
  }
  lines.push("", "Leave a short summary of every change you made.");
  return lines.join("\n");
}

export function runTirionHeadless({ bin, cwd, prompt, timeoutMs = 20 * 60_000,
  providerProfile = process.env.TIRION_PROVIDER_PROFILE ?? "",
  model = process.env.TIRION_MODEL ?? "" }) {
  return new Promise((resolve) => {
    const args = ["--cd", cwd, "--format", "jsonl"];
    if (model) args.push("--build-base-model", model);
    args.push("--prompt", prompt);
    const env = { ...process.env };
    // A built-in provider profile (e.g. a local OpenAI-compatible server)
    // is selected per launch through the environment.
    if (providerProfile) env.TIRION_BUILD_PROVIDER_PROFILE = providerProfile;
    const child = spawn(bin, args, { cwd, env });
    let stdout = "", stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", (err) => { clearTimeout(timer); resolve({ ok: false, error: err.message, stdout, stderr }); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ ok: code === 0, exitCode: code, stdout, stderr }); });
  });
}
