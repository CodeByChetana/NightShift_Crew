import path from 'node:path';
import { Agent1Scanner } from './agent1.js';
import { Agent2FixerRunner } from './agent2.js';
import { AgentWorkflowRunner } from '@future-agi/omega-core';

async function main() {
  console.log('Initializing Tech Debt & Docs Drift Night Shift System...');
  const core = { initialize: async () => console.log('[AgentWorkflowRunner] Initialized') };

  const runner = new Agent2FixerRunner();
  if (process.argv.includes('--once')) {
    await runner.runCycle();
    console.log('Single night shift cycle executed successfully.');
  } else {
    await runner.start();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch(console.error);
}
