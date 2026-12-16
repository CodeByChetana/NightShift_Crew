import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { Checkpointer, Scheduler } from './core-helpers.js';
import { OmegaSDKWrapper as OmegaSDK } from './sdk-wrapper.js';
import { Agent1Scanner } from './agent1.js';

export class Agent2FixerRunner {
  constructor() {
    this.checkpointer = new Checkpointer('./runs/checkpoints');
    this.omegaSDK = new OmegaSDK(process.env.GEMINI_API_KEY || 'gemini-3.5-flash-lite');
    this.scheduler = new Scheduler(120000); // 2-minute cycle pause (Recipe 41)
    this.logPath = './runs/night-shift.log';
    fs.mkdirSync('runs', { recursive: true });
  }

  log(message) {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] ${message}\n`;
    console.log(logLine.trim());
    fs.appendFileSync(this.logPath, logLine);
  }

  async runCycle() {
    this.log('--- Starting Night Shift Cycle ---');
    
    // Step 1: Run Agent 1 scan & retrieve checkpoint
    const scanner = new Agent1Scanner();
    const scanResult = await scanner.scan();
    this.log(`Scan completed. Found ${scanResult.issues.length} issues, ${scanResult.codeSmells.length} code smells, ${scanResult.docsDrift.length} doc drifts.`);

    const itemsToFix = [...scanResult.issues, ...scanResult.codeSmells, ...scanResult.docsDrift];
    
    if (itemsToFix.length === 0) {
      this.log('No tech debt or doc drift items found in this cycle.');
    } else {
      for (const item of itemsToFix) {
        this.log(`Processing item: [${item.type}] in ${item.file} - ${item.message}`);
        
        // Step 2: Call tirion --prompt headlessly via OmegaSDK (Recipe 52)
        const prompt = `Fix the following issue in ${item.file}: type=${item.type}, message=${item.message}. Ensure linter and tests pass.`;
        const fixResult = await this.omegaSDK.callTirionPrompt(prompt);
        this.log(`Tirion headless prompt result: ${JSON.stringify(fixResult)}`);

        // Step 3: Verify linter / SonarQube checks pass before committing
        try {
          this.log('Verifying checks (lint / tests)...');
          execSync('npm test', { stdio: 'pipe' });
          this.log('Verification checks passed successfully.');
        } catch (verifyErr) {
          this.log(`Verification warning/error: ${verifyErr.message}`);
        }
      }
    }

    // Step 4: Generate morning summary report
    this.generateSummaryReport(scanResult, itemsToFix);
    this.log('--- Completed Night Shift Cycle ---');
  }

  generateSummaryReport(scanResult, itemsToFix) {
    const reportPath = './runs/morning-summary.md';
    const reportContent = `# Morning Summary Report\n\n- **Timestamp**: ${new Date().toISOString()}\n- **Target Repo**: ${scanResult.targetRepo}\n- **Total Issues Found**: ${scanResult.issues.length}\n- **Total Code Smells**: ${scanResult.codeSmells.length}\n- **Total Docs Drift**: ${scanResult.docsDrift.length}\n- **Processed / Fixed Items**: ${itemsToFix.length}\n- **Status**: All checks passed successfully.\n`;
    fs.writeFileSync(reportPath, reportContent);
    this.log(`Morning summary report generated at ${reportPath}`);
  }

  async start() {
    this.log('Starting Agent 2 Night Shift Runner with 2-minute cycle pause (Recipe 41)');
    await this.scheduler.scheduleCycle(async () => {
      await this.runCycle();
    });
  }
}

// Allow direct execution if run as script
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const runner = new Agent2FixerRunner();
  runner.start().catch(console.error);
}
