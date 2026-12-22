// Morning Report: one honest page. Fixed / failed / needs-a-human / gate
// before-and-after. Nothing is dressed up: unavailable is unavailable.
export function morningReportMarkdown(d) {
  const pct = (x) => `${Math.round(x * 100)}%`;
  const flakyRows = d.stats.filter((s) => s.fails > 0)
    .map((s) => `| ${s.name} | ${s.fails}/${s.runs} | ${pct(s.failRate)} | ${pct(s.wilson95[0])}–${pct(s.wilson95[1])} | ${s.flaky ? "flaky" : "always failing"} |`)
    .join("\n") || "| (none) | | | | |";
  const stable = d.stats.filter((s) => s.fails === 0).length;
  return `# 🌙 Morning Report — Night Lantern Crew

**Run:** \`${d.runId}\` · **Started:** ${d.startedAt} · **Finished:** ${d.finishedAt}
**Mode:** ${d.mode} · **Omega model:** \`${d.model}\` · **Cycles completed:** ${d.cycles}
${d.resumed ? "**Note:** this run was resumed from a checkpoint after a restart (pull-the-plug safe).\n" : ""}
## What the Hunter found
Reran the target suite **${d.totalReruns} times**. ${stable} test(s) never failed.

| Test | Fails | Fail rate | 95% Wilson interval | Verdict |
|---|---|---|---|---|
${flakyRows}

## SonarQube
- Issues (Scout): ${d.sonar.available ? `${d.sonar.total} open issue(s) read from the SonarQube API` : `unavailable — ${d.sonar.reason}`}
- Local static scan of the sample target (not SonarQube): ${d.localSmells.length} smell(s) — ${[...new Set(d.localSmells.map((s) => s.rule))].join(", ") || "none"}
- Quality gate before: **${d.gateBefore.status}**${d.gateBefore.available ? "" : ` (${d.gateBefore.reason})`}
- Quality gate after: **${d.gateAfter.status}**${d.gateAfter.available ? "" : ` (${d.gateAfter.reason})`}

## Fixes
- Fixer path: **${d.fixer.path}** — ${d.fixer.detail}
${d.fixer.applied?.length ? d.fixer.applied.map((a) => `- ✅ ${a}`).join("\n") : "- (no fixes applied)"}

## Verification
- Fixed working copy rerun: **${d.verification.reruns} run(s), ${d.verification.allPassRuns} fully green**
- Merge-ready: **${d.merge.ready ? "YES" : "NO"}** — ${d.merge.reason}
- The crew never merges anything itself. A human merges, only after the gate passes.

## Needs a human
${d.needsHuman.length ? d.needsHuman.map((n) => `- ${n}`).join("\n") : "- Nothing. Sleep well."}

## Evidence
- Timestamped log: \`runs/${d.runId}/log.jsonl\`
- Checkpoint (resume proof): \`runs/${d.runId}/checkpoint.json\`
- Omega agent memory: \`runs/${d.runId}/omega-memory.json\`
- Dashboard: \`runs/${d.runId}/dashboard.html\`
${d.fixer.promptFile ? `- Exact Tirion prompt prepared: \`runs/${d.runId}/${d.fixer.promptFile}\`\n` : ""}`;
}

export function dashboardHtml(d) {
  const pct = (x) => Math.round(x * 100);
  const rows = d.stats.map((s) => `
    <tr><td>${escapeHtml(s.name)}</td><td>${s.fails}/${s.runs}</td>
    <td><div class="bar"><span style="width:${pct(s.failRate)}%"></span></div></td>
    <td>${pct(s.failRate)}%</td><td>${s.flaky ? "🟠 flaky" : s.alwaysFailing ? "🔴 always failing" : "🟢 stable"}</td></tr>`).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Night Lantern Crew — Morning Dashboard</title>
<style>
body{margin:0;font-family:system-ui,sans-serif;background:#0b1020;color:#e8ecf8}
main{max-width:900px;margin:0 auto;padding:32px 20px}
h1{font-size:32px;font-weight:750} .sub{color:#BBC8E5}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin:22px 0}
.card{background:#192442;border:1px solid #40547D;border-radius:14px;padding:18px}
.card b{font-size:40px;font-weight:800;font-variant-numeric:tabular-nums;display:block;overflow-wrap:anywhere} .card span{color:#BBC8E5;font-size:13px}
table{width:100%;border-collapse:collapse;background:#121936;border-radius:14px;overflow:hidden}
th,td{padding:10px 12px;text-align:left;border-bottom:1px solid #26315c;font-size:14px}
.bar{background:#26315c;border-radius:6px;height:12px;min-width:90px}.bar span{display:block;height:100%;background:#f5a623;border-radius:6px}
.note{background:#151c36;border-left:4px solid #f5a623;padding:14px 16px;border-radius:8px;margin-top:20px}
</style></head><body><main>
<h1>🏮 Night Lantern Crew — Morning Dashboard</h1>
<p class="sub">Run <code>${escapeHtml(d.runId)}</code> · ${escapeHtml(d.startedAt)} → ${escapeHtml(d.finishedAt)} · Omega model <code>${escapeHtml(d.model)}</code>${d.resumed ? " · resumed from checkpoint" : ""}</p>
<div class="cards">
<div class="card"><b>${d.totalReruns}</b><span>suite reruns by Hunter</span></div>
<div class="card"><b>${d.stats.filter((s) => s.flaky).length}</b><span>flaky tests found</span></div>
<div class="card"><b>${d.verification.allPassRuns}/${d.verification.reruns}</b><span>green runs after fixes</span></div>
<div class="card"><b>${d.merge.ready ? "YES" : "NO"}</b><span>merge-ready (${escapeHtml(d.merge.reason)})</span></div>
<div class="card"><b>${escapeHtml(d.gateBefore.status)} → ${escapeHtml(d.gateAfter.status)}</b><span>SonarQube quality gate</span></div>
<div class="card"><b>${escapeHtml(d.fixer.path)}</b><span>fixer path</span></div>
</div>
<h2>Flaky ranking</h2>
<table><tr><th>Test</th><th>Fails</th><th></th><th>Fail rate</th><th>Verdict</th></tr>${rows}</table>
<div class="note"><strong>Needs a human:</strong><ul>${d.needsHuman.map((n) => `<li>${escapeHtml(n)}</li>`).join("") || "<li>Nothing.</li>"}</ul>
<p>The crew never merges. Merge only after tests pass <em>and</em> the SonarQube quality gate is OK.</p></div>
</main></body></html>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
