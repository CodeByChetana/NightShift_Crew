import fs from 'node:fs';
import path from 'node:path';

export class Checkpointer {
  constructor(storageDir = './runs/checkpoints') {
    this.storageDir = storageDir;
    fs.mkdirSync(this.storageDir, { recursive: true });
  }
  async saveCheckpoint(key, data) {
    const filePath = path.join(this.storageDir, `${key}.json`);
    fs.writeFileSync(filePath, JSON.stringify({ timestamp: new Date().toISOString(), data }, null, 2));
    return filePath;
  }
  async loadCheckpoint(key) {
    const filePath = path.join(this.storageDir, `${key}.json`);
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8')).data;
  }
}

export class Scheduler {
  constructor(intervalMs = 120000) {
    this.intervalMs = intervalMs;
  }
  async scheduleCycle(taskFn) {
    await taskFn();
    return setInterval(taskFn, this.intervalMs);
  }
}
