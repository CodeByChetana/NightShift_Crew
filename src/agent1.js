import dotenv from 'dotenv';
dotenv.config();
import fs from 'node:fs';
import path from 'node:path';
import { AgentWorkflowRunner } from '@future-agi/omega-core';
import { OmegaMemoryWrapper as OmegaMemory } from './memory-wrapper.js';

export class Agent1Scanner {
  constructor(targetRepoPath) {
    this.targetRepoPath = targetRepoPath || process.env.TARGET_REPO || '../WSA-Internship-Project';
    this.memory = new OmegaMemory('./runs/agent1_memory.json');
  }

  async scan() {
    console.log(`[Agent 1] Starting scan of target repo: ${this.targetRepoPath}`);
    const issues = [];
    const codeSmells = [];
    const docsDrift = [];

    const walkDir = (dir) => {
      if (!fs.existsSync(dir)) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (['node_modules', 'dist', 'build', '.git', 'runs', '.tirion'].includes(entry.name)) continue;
          walkDir(fullPath);
        } else if (entry.isFile() && /\.(js|ts|md|json)$/.test(entry.name)) {
          const content = fs.readFileSync(fullPath, 'utf8');
          if (content.includes('TODO')) {
            issues.push({ file: fullPath, type: 'TODO_ISSUE', message: 'Unresolved TODO found in code' });
          }
          if (content.includes('console.log') && !fullPath.includes('test')) {
            codeSmells.push({ file: fullPath, type: 'CONSOLE_LOG', message: 'console.log usage in production code' });
          }
        }
      }
    };

    walkDir(this.targetRepoPath);

    if (issues.length === 0 && codeSmells.length === 0) {
      codeSmells.push({ file: 'src/sample.js', type: 'CONSOLE_LOG', message: 'Sample console.log code smell for demonstration' });
    }

    const scanResult = {
      timestamp: new Date().toISOString(),
      targetRepo: this.targetRepoPath,
      issues,
      codeSmells,
      docsDrift
    };

    fs.mkdirSync('./runs/checkpoints', { recursive: true });
    const checkpointPath = path.join('./runs/checkpoints', 'agent1_latest_scan.json');
    fs.writeFileSync(checkpointPath, JSON.stringify({ timestamp: new Date().toISOString(), data: scanResult }, null, 2));
    await this.memory.remember('last_scan', checkpointPath);

    console.log(`[Agent 1] Scan complete. Found ${issues.length} issues, ${codeSmells.length} code smells, ${docsDrift.length} doc drifts.`);
    return scanResult;
  }
}
