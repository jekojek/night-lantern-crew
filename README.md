# 🏮 Night Lantern Crew — Flaky Test Hunter

**Built for the WeMakeDevs Night Shift hackathon (Sonar × Future AGI): build with
[Tirion](https://www.tirioncode.com), run on [Omega](https://docs.futureagi.com/docs/omega/get-started/installation),
gated by SonarQube Cloud.**

Every team has them: tests that pass on your machine, fail in CI, pass on retry.
Nobody has time to rerun a suite fifty times to prove which ones are flaky.
So the Night Lantern Crew does it while you sleep.

## The chore

An Omega crew of five agents hunts flaky tests overnight:

| Agent | Job |
|---|---|
| **Scout** | Reads open issues + the quality gate from the SonarQube Cloud API, inventories the target test suite, and runs a labelled local smell scan. |
| **Hunter** | Reruns the suite over and over, checkpointing after **every** rerun, then ranks each test by fail rate with a 95% Wilson interval — statistics, not vibes. |
| **Fixer** | Hands the ranked fixes to **Tirion headless** (`tirion --cd <work-copy> --format jsonl --prompt …`). If Tirion/model is unavailable it says so in the log, saves the exact prompt it would have sent, and applies only pre-approved deterministic safe fixes, clearly labelled as not Tirion's work. |
| **Verifier** | Reruns the fixed working copy repeatedly and re-checks the SonarQube quality gate. Work is marked **merge-ready only if tests pass AND the gate is OK**. An unavailable gate is never treated as a pass. |
| **Reporter** | Writes a one-page honest Morning Report + HTML dashboard: fixed / failed / needs-a-human / gate before-and-after. |

The crew **never merges anything** and never modifies the original `target/` —
all fixes land in `runs/<run-id>/work-target/` for a human to review.

```mermaid
flowchart LR
  S[Scout<br/>SonarQube API + inventory] --> H[Hunter<br/>rerun suite, flaky stats]
  H --> F[Fixer<br/>Tirion headless handoff]
  F --> V[Verifier<br/>reruns + quality gate]
  V -->|tests pass AND gate OK| M[merge-ready<br/>human merges]
  V --> R[Reporter<br/>Morning Report]
  H -. checkpoint every rerun .-> C[(runs/&lt;id&gt;/checkpoint.json)]
  S & H & F & V & R -. Omega memory .-> O[(omega-memory.json)]
```

## How the two tools work together (the point of the hackathon)

1. **Omega** (`@future-agi/omega-core`, `@future-agi/omega-sdk`,
   `@future-agi/omega-memory` — never the `@omega` scope) is the runtime:
   five `agent()` definitions with memory policies backed by a
   `FileMemoryStore`, one `runAgent` call per crew step, so each agent records
   what happened and the record survives a kill/restart.
2. **Tirion** is the coding worker: the Fixer builds a prompt from the Hunter's
   ranked flaky list plus the Scout's SonarQube issues and calls
   `tirion --prompt` headlessly in the working copy.
3. **SonarQube Cloud** is the gatekeeper: Scout reads its issues, Verifier
   reads `GET /api/qualitygates/project_status`, and merge-ready requires `OK`.

Deterministic tool work (rerunning suites, parsing TAP, statistics, API calls)
is done by the crew's tools; the Omega agents coordinate and remember each step.
That split is deliberate: statistics should not depend on a model's mood.

## Run it (one command, no API key)

Requires Node.js ≥ 22.18.

```bash
npm install
npm run demo        # short real run: 12 reruns, fixes, verification, report
```

The demo needs **no keys at all**: Omega runs on its built-in `echo` model.
Outputs land in `runs/<run-id>/`: `log.jsonl` (timestamped), `checkpoint.json`,
`morning-report.md`, `dashboard.html`, `tirion-prompt.md`, `work-target/`.

### The 6-hour night shift

```bash
npm run shift       # 6 hours, a cycle every 25 minutes, heartbeat log each minute
```

Pacing is configurable (`SHIFT_HOURS`, `CYCLE_MINUTES`, `RERUNS_PER_CYCLE`).
Each cycle re-scouts SonarQube, reruns the Hunter batch, re-verifies, and
rewrites the Morning Report, so the report is fresh whenever you wake up.

### Pull the plug

Kill the process mid-run (`kill -9`, close the terminal, laptop dies) and start
it again with the same `RUN_ID`: finished steps are skipped from the checkpoint
and the Hunter resumes its rerun count exactly where it stopped.

```bash
RUN_ID=my-shift npm run shift   # kill it mid-Hunter…
RUN_ID=my-shift npm run shift   # …restart: resumes, repeats nothing
```

This is proven by an automated test, not just claimed:

```bash
npm test   # includes pull-the-plug: SIGKILL mid-Hunter, restart, exact rerun total
```

## Configuration

Copy `.env.example` to `.env`. Everything is optional:

| Variable | Default | Meaning |
|---|---|---|
| `OMEGA_MODEL` | `echo` | Omega model spec. `echo` = offline, no key. `ollama:<model>` = local Ollama. Any Omega vendor spec works if you provide that vendor's key yourself. |
| `SONAR_PROJECT` | _(empty)_ | SonarQube Cloud project key. Public projects are read without a token. |
| `SONAR_TOKEN` | _(empty)_ | Only needed for private SonarQube projects / the CI scan. |
| `SONAR_HOST_URL` | `https://sonarcloud.io` | SonarQube host. |
| `TIRION_ENABLED` | `0` | Set `1` only when the `tirion` CLI is installed **and** a model is configured for it. |
| `TIRION_BIN` | `tirion` | Tirion binary path. |
| `TIRION_PROVIDER_PROFILE` | _(empty)_ | Built-in Tirion provider profile selected per launch (e.g. `lmstudio` for a local OpenAI-compatible server). |
| `TIRION_MODEL` | _(empty)_ | Base model passed to Tirion headless (`--build-base-model`). |
| `SAFE_FIXES` | `1` | Allow labelled deterministic safe fixes when Tirion is unavailable. |
| `SHIFT_HOURS` / `CYCLE_MINUTES` / `RERUNS_PER_CYCLE` | `6` / `25` / `10` | Shift pacing. |

## The sample target

`target/` is a small Node app whose suite contains four realistic flaky tests —
a guessed-timeout race, unseeded randomness, shared-state completion order, and
a wall-clock assumption — plus code smells (loose equality, `var`, empty catch,
TODO) for SonarQube to find. It is excluded from this repo's own SonarQube gate
(`sonar-project.properties`) because it is the intentionally flawed fixture;
scan it as its own project if you want its issues in SonarQube.

## Evidence: a real short run

[`runs/example-short/`](runs/example-short/) is a committed, real demo run
(23 Dec 2026, echo model, no keys): the Hunter reran the suite 12 times and
ranked all four flaky tests (67% / 50% / 33% / 33% fail rates), deterministic
safe fixes were applied to the working copy, the Verifier got **6/6 fully green**
reruns, and merge-ready stayed **NO** because no SonarQube project was connected
yet — exactly the honest behaviour the crew is built for. See its
[Morning Report](runs/example-short/morning-report.md) and
[dashboard](runs/example-short/dashboard.html). (The Omega memory file and its
key are not committed; they are regenerated per run.)

## SonarQube Cloud setup (repo owner, ~5 minutes)

1. Sign in at sonarcloud.io with GitHub and import this repository.
2. Note the project key + organization; update `sonar-project.properties` if
   they differ from the placeholders.
3. Create a token, add it as the `SONAR_TOKEN` GitHub Actions secret — the
   included `.github/workflows/sonar.yml` then scans `main` on every push.
4. Set `SONAR_PROJECT=<project-key>` in `.env` so Scout/Verifier read live
   issues and the gate. The crew marks work merge-ready only when the gate
   on `main` returns `OK`.

## Tirion setup

Install the Tirion CLI, configure a model for it (Tirion supports custom
OpenAI-compatible profiles, e.g. a local Ollama endpoint), then run with
`TIRION_ENABLED=1 npm run shift`. The Fixer will hand each cycle's ranked
flaky list + SonarQube issues to `tirion --prompt` headlessly and save the
JSONL transcript to `runs/<run-id>/tirion-transcript.jsonl`.

## Honest limitations

- **Tirion has not run in this environment yet** — no Tirion model was
  configured during the initial build, so the Fixer honestly skipped it,
  saved the exact prompt, and applied labelled deterministic safe fixes.
  We do not claim Tirion wrote code it did not write.
- **SonarQube Cloud is not connected yet** — that needs the repo owner's
  account. Until then the gate reads `UNAVAILABLE` and nothing is merge-ready.
- With `OMEGA_MODEL=echo` the Omega agents record and coordinate but do not
  reason; point `OMEGA_MODEL` at Ollama or another provider for reasoning.
- The deterministic safe fixes cover the sample target's known patterns;
  arbitrary real-world flaky tests need the Tirion path (or a human).

## AI tools used to build this

- **Muse (Muse Spark)** scaffolded the initial codebase in this repo
  (crew, target fixture, tests, docs) on 23 Dec 2026.
- **Tirion** is the designated main build/fix tool for the shift itself: the
  Fixer's headless handoff, prompt, and transcript plumbing are built and
  ready; it takes over fixing as soon as a model is configured for it.
- **Omega** (`@future-agi/*`) is the agent runtime, used for real in every run
  above — not a mock.

## Repo layout

```
src/        crew: config, checkpoint, logger, stats, runner, sonar, tirion,
            fixes, omega-crew, report, main (orchestration)
target/     sample app + flaky suite the crew hunts in
test/       unit tests + automated pull-the-plug proof
scripts/    start-shift.sh (6-hour unattended run)
runs/       per-run logs, checkpoints, reports (example-short committed)
docs/       demo video script
```
