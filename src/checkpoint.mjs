import fs from "node:fs";
import path from "node:path";

// Crash-safe checkpoint: every completed step is persisted atomically
// (write temp + rename) before the next step starts. A killed process
// resumes from the last saved step and never repeats finished work.
export class Checkpoint {
  constructor(dir, runId) {
    this.file = path.join(dir, "checkpoint.json");
    if (fs.existsSync(this.file)) {
      this.state = JSON.parse(fs.readFileSync(this.file, "utf8"));
      this.resumed = true;
    } else {
      this.state = { runId, startedAt: new Date().toISOString(), deadline: null, completed: {}, data: {} };
      this.resumed = false;
      this.save();
    }
  }
  save() {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2));
    fs.renameSync(tmp, this.file);
  }
  isDone(step) { return Object.hasOwn(this.state.completed, step); }
  result(step) { return this.state.completed[step]; }
  complete(step, result) {
    this.state.completed[step] = result;
    this.save();
  }
  setData(key, value) { this.state.data[key] = value; this.save(); }
  getData(key) { return this.state.data[key]; }
}
