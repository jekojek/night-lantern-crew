import fs from "node:fs";
import path from "node:path";

// Timestamped JSONL log in runs/<run-id>/log.jsonl plus a human line on stdout.
export class Logger {
  constructor(dir) {
    this.file = path.join(dir, "log.jsonl");
    fs.mkdirSync(dir, { recursive: true });
  }
  log(agent, event, detail = {}) {
    const entry = { ts: new Date().toISOString(), agent, event, ...detail };
    fs.appendFileSync(this.file, JSON.stringify(entry) + "\n");
    console.log(`[${entry.ts}] [${agent}] ${event} ${summarize(detail)}`.trimEnd());
    return entry;
  }
}
function summarize(detail) {
  const parts = Object.entries(detail)
    .filter(([, v]) => ["string", "number", "boolean"].includes(typeof v))
    .map(([k, v]) => `${k}=${v}`);
  return parts.join(" ");
}
