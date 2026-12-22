// SonarQube Cloud public API: issues + quality gate.
// Public projects need no token. When no project is configured (or the API is
// unreachable) this returns an honest "unavailable" result — never a fake pass.
async function getJson(url, token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function sonarIssues(cfg) {
  if (!cfg.sonarProject) return { available: false, reason: "SONAR_PROJECT not configured" };
  try {
    const url = `${cfg.sonarHost}/api/issues/search?componentKeys=${encodeURIComponent(cfg.sonarProject)}&resolved=false&ps=50`;
    const data = await getJson(url, cfg.sonarToken);
    return {
      available: true,
      total: data.total ?? (data.issues?.length ?? 0),
      issues: (data.issues ?? []).map((i) => ({
        key: i.key, rule: i.rule, severity: i.severity, type: i.type,
        component: i.component, line: i.line ?? null, message: i.message,
      })),
    };
  } catch (err) {
    return { available: false, reason: `SonarQube API error: ${err.message}` };
  }
}

export async function sonarQualityGate(cfg, branch = "main") {
  if (!cfg.sonarProject) return { available: false, status: "UNAVAILABLE", reason: "SONAR_PROJECT not configured" };
  try {
    const url = `${cfg.sonarHost}/api/qualitygates/project_status?projectKey=${encodeURIComponent(cfg.sonarProject)}&branch=${encodeURIComponent(branch)}`;
    const data = await getJson(url, cfg.sonarToken);
    const ps = data.projectStatus ?? {};
    return {
      available: true,
      status: ps.status ?? "NONE", // OK | WARN | ERROR | NONE
      conditions: (ps.conditions ?? []).map((c) => ({
        metric: c.metricKey, status: c.status, actual: c.actualValue, threshold: c.errorThreshold,
      })),
    };
  } catch (err) {
    return { available: false, status: "UNAVAILABLE", reason: `SonarQube API error: ${err.message}` };
  }
}

// Merge-ready rule: tests pass AND the quality gate is OK.
// An unavailable gate is NOT a pass.
export function mergeReady({ testsPass, gate }) {
  if (!testsPass) return { ready: false, reason: "verification tests did not all pass" };
  if (!gate?.available) return { ready: false, reason: `quality gate unavailable (${gate?.reason ?? "unknown"}) — awaiting gate` };
  if (gate.status !== "OK") return { ready: false, reason: `quality gate is ${gate.status}, not OK` };
  return { ready: true, reason: "tests pass and SonarQube quality gate is OK" };
}
