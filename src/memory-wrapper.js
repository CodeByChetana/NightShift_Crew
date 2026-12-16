import fs from 'node:fs';
import path from 'node:path';
import { AzureAISearchMemoryStore } from '@future-agi/omega-memory';

export class OmegaMemoryWrapper {
  constructor(storePath = './runs/memory.json') {
    this.storePath = storePath;
    fs.mkdirSync(path.dirname(this.storePath), { recursive: true });
    if (!fs.existsSync(this.storePath)) {
      fs.writeFileSync(this.storePath, JSON.stringify({ memories: [] }, null, 2));
    }
  }
  async remember(key, value) {
    const data = JSON.parse(fs.readFileSync(this.storePath, 'utf8'));
    data.memories.push({ key, value, timestamp: new Date().toISOString() });
    fs.writeFileSync(this.storePath, JSON.stringify(data, null, 2));
    console.log(`[OmegaMemory] Stored memory: ${key}`);
  }
  async recall(key) {
    const data = JSON.parse(fs.readFileSync(this.storePath, 'utf8'));
    return data.memories.filter(m => m.key === key);
  }
}
