// Flaky statistics per test across repeated suite runs.
export function flakyStats(runs) {
  // runs: array of { results: [{ name, ok }] }
  const byName = new Map();
  for (const run of runs) {
    for (const r of run.results) {
      const s = byName.get(r.name) ?? { name: r.name, runs: 0, passes: 0, fails: 0 };
      s.runs += 1;
      if (r.ok) s.passes += 1; else s.fails += 1;
      byName.set(r.name, s);
    }
  }
  return [...byName.values()]
    .map((s) => ({
      ...s,
      failRate: s.runs ? s.fails / s.runs : 0,
      flaky: s.passes > 0 && s.fails > 0,
      alwaysFailing: s.passes === 0 && s.fails > 0,
      wilson95: wilsonInterval(s.fails, s.runs),
    }))
    .sort((a, b) => b.failRate - a.failRate || b.fails - a.fails || a.name.localeCompare(b.name));
}

// Wilson score interval for the true fail rate (honest uncertainty at small n).
export function wilsonInterval(successes, n, z = 1.96) {
  if (n === 0) return [0, 0];
  const p = successes / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / denom;
  return [Math.max(0, centre - margin), Math.min(1, centre + margin)];
}
