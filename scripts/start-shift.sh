#!/usr/bin/env bash
# Start the 6-hour unattended night shift. Safe to leave alone:
# every step is checkpointed to runs/<run-id>/, so even if this process is
# killed, restarting with the same RUN_ID resumes where it left off.
set -euo pipefail
cd "$(dirname "$0")/.."
export SHIFT_HOURS="${SHIFT_HOURS:-6}"
export CYCLE_MINUTES="${CYCLE_MINUTES:-25}"
export RERUNS_PER_CYCLE="${RERUNS_PER_CYCLE:-10}"
export OMEGA_MODEL="${OMEGA_MODEL:-echo}"
export RUN_ID="${RUN_ID:-shift-$(date -u +%Y-%m-%dT%H-%M-%SZ)}"
mkdir -p "runs/$RUN_ID"
echo "Night Lantern Crew shift starting: RUN_ID=$RUN_ID SHIFT_HOURS=$SHIFT_HOURS OMEGA_MODEL=$OMEGA_MODEL"
echo "Log: runs/$RUN_ID/log.jsonl   Report (updated each cycle): runs/$RUN_ID/morning-report.md"
echo "Resume after a kill with: RUN_ID=$RUN_ID npm run shift"
exec node src/main.mjs 2>&1 | tee -a "runs/$RUN_ID/console.log"
