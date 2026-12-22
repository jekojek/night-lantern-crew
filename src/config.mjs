import fs from "node:fs";
import path from "node:path";

// Minimal .env loader (no dependency). Real environment wins over .env.
export function loadDotEnv(file = ".env") {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    // Manual split instead of a regex: linear time, no backtracking (Sonar S8786).
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    if (!/^[A-Z0-9_]+$/i.test(key)) continue;
    const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

export function configFromEnv(env = process.env, argv = process.argv.slice(2)) {
  const demo = argv.includes("--demo");
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const hours = Number(arg("--hours") ?? env.SHIFT_HOURS ?? (demo ? 0 : 6));
  const minutes = Number(arg("--minutes") ?? env.SHIFT_MINUTES ?? 0);
  return {
    demo,
    durationMs: demo ? 0 : Math.round((hours * 60 + minutes) * 60_000),
    cycleMinutes: Number(env.CYCLE_MINUTES ?? 25),
    rerunsPerCycle: Number(arg("--reruns") ?? env.RERUNS_PER_CYCLE ?? (demo ? 12 : 10)),
    runId: arg("--run-id") ?? env.RUN_ID ?? null,
    model: env.OMEGA_MODEL ?? "echo",
    sonarHost: (env.SONAR_HOST_URL ?? "https://sonarcloud.io").replace(/\/$/, ""),
    sonarProject: env.SONAR_PROJECT ?? "",
    sonarToken: env.SONAR_TOKEN ?? "",
    tirionEnabled: env.TIRION_ENABLED === "1",
    tirionBin: env.TIRION_BIN ?? "tirion",
    safeFixes: env.SAFE_FIXES !== "0",
    rerunDelayMs: Number(env.RERUN_DELAY_MS ?? 0), // test hook for pull-the-plug
    root: process.cwd(),
    targetDir: path.join(process.cwd(), "target"),
  };
}
