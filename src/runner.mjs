import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Run the target suite once with the TAP reporter and parse per-test results.
export function runSuiteOnce(targetDir, timeoutMs = 60_000) {
  const testDir = path.join(targetDir, "test");
  const files = fs.readdirSync(testDir).filter((f) => f.endsWith(".test.mjs")).sort()
    .map((f) => path.join(testDir, f));
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--test", "--test-reporter=tap", ...files], {
      cwd: targetDir, env: { PATH: process.env.PATH, HOME: process.env.HOME, OMEGA_TELEMETRY: "0" } // Nadia #3: no secrets to target tests,
    });
    let out = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ exitCode: code, results: parseTap(out), raw: out });
    });
  });
}

export function parseTap(tap) {
  const results = [];
  for (const line of tap.split("\n")) {
    const m = line.match(/^(ok|not ok) \d+ - (.+)$/);
    if (m) results.push({ name: m[2].trim(), ok: m[1] === "ok" });
  }
  return results;
}

export function inventoryTests(targetDir) {
  const testDir = path.join(targetDir, "test");
  const names = [];
  for (const f of fs.readdirSync(testDir).filter((x) => x.endsWith(".test.mjs")).sort()) {
    const text = fs.readFileSync(path.join(testDir, f), "utf8");
    for (const m of text.matchAll(/test\(\s*"([^"]+)"/g)) names.push({ file: f, name: m[1] });
  }
  return names;
}

// Local static scan for the smells SonarQube would flag. This is NOT SonarQube;
// it is labelled as a local scan wherever it is reported.
export function localSmellScan(targetDir) {
  const patterns = [
    ["loose-equality", /[^=!<>]==[^=]/],
    ["var-declaration", /\bvar\s+/],
    ["empty-catch", /catch\s*\([^)]*\)\s*\{\s*\}/],
    ["todo-comment", /TODO/],
    ["unused-variable-hint", /unused[A-Z]/],
  ];
  const findings = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".mjs")) {
        const lines = fs.readFileSync(p, "utf8").split("\n");
        lines.forEach((line, i) => {
          for (const [rule, re] of patterns) {
            if (re.test(line)) findings.push({ rule, file: path.relative(targetDir, p), line: i + 1 });
          }
        });
      }
    }
  };
  walk(targetDir);
  return findings;
}
