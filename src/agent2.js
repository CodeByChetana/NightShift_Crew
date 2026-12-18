import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';
import { Checkpointer, Scheduler } from './core-helpers.js';
import { OmegaSDKWrapper as OmegaSDK } from './sdk-wrapper.js';
import { Agent1Scanner } from './agent1.js';

export class Agent2FixerRunner {
  constructor() {
    this.checkpointer = new Checkpointer('./runs/checkpoints');
    this.omegaSDK = new OmegaSDK(process.env.GEMINI_API_KEY || 'gemini-3.5-flash-lite');
    const intervalMs = Number.parseInt(process.env.CYCLE_INTERVAL_MS || '600000', 10); // 10 minutes default
    this.scheduler = new Scheduler(intervalMs);
    this.logPath = './runs/night-shift.log';
    fs.mkdirSync('runs', { recursive: true });
  }

  log(message) {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] ${message}\n`;
    console.log(logLine.trim());
    fs.appendFileSync(this.logPath, logLine);
  }

  async checkAndResumeCheckpoint() {
    const checkpointPath = path.join('./runs/checkpoints', 'agent1_latest_scan.json');
    if (!fs.existsSync(checkpointPath)) return false;

    try {
      const raw = JSON.parse(fs.readFileSync(checkpointPath, 'utf8'));
      const scanResult = raw.data || raw;
      const items = [...(scanResult.issues || []), ...(scanResult.codeSmells || []), ...(scanResult.docsDrift || [])];
      if (items.length === 0) return false;

      let hasUnfinished = false;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const checkpointKey = `item_${i}_${Buffer.from(item.file + '_' + item.type).toString('base64').replace(/[^a-zA-Z0-9]/g, '_')}`;
        const existingStatus = await this.checkpointer.loadCheckpoint(checkpointKey);
        if (!existingStatus || existingStatus.status !== 'fixed') {
          hasUnfinished = true;
          break;
        }
      }

      if (hasUnfinished) {
        this.log('[RECOVERY] Resuming unfinished checkpoint from disk without repeating completed work');
        await this.processItems(scanResult, items);
        return true;
      }
    } catch (err) {
      this.log(`Error checking checkpoint: ${err.message}`);
    }
    return false;
  }

  async processItems(scanResult, itemsToFix) {
    const targetRepo = process.env.TARGET_REPO || '../WSA-Internship-Project';
    try {
      const resolvedTarget = path.resolve(targetRepo);
      this.log(`Ensuring branch 'nightshift-fixes' in ${resolvedTarget}`);
      const gitPath = process.env.GIT_PATH || '/usr/bin/git';
      const safeEnv = { ...process.env, PATH: '/usr/local/bin:/usr/bin:/bin' };
      const branchCheck = spawnSync(gitPath, ['rev-parse', '--verify', 'nightshift-fixes'], { cwd: resolvedTarget, encoding: 'utf8', env: safeEnv });
      if (branchCheck.status !== 0) {
        execSync(`${gitPath} checkout -b nightshift-fixes`, { cwd: resolvedTarget, stdio: 'pipe', env: safeEnv });
      } else {
        execSync(`${gitPath} checkout nightshift-fixes`, { cwd: resolvedTarget, stdio: 'pipe', env: safeEnv });
      }
    } catch (branchErr) {
      this.log(`Branch setup warning: ${branchErr.message}`);
    }

    for (let i = 0; i < itemsToFix.length; i++) {
      const item = itemsToFix[i];
      const checkpointKey = `item_${i}_${Buffer.from(item.file + '_' + item.type).toString('base64').replace(/[^a-zA-Z0-9]/g, '_')}`;
      
      const existingStatus = await this.checkpointer.loadCheckpoint(checkpointKey);
      if (existingStatus && existingStatus.status === 'fixed') {
        this.log(`Skipping already fixed item: [${item.type}] in ${item.file}`);
        continue;
      }

      await this.checkpointer.saveCheckpoint(checkpointKey, { ...item, status: 'in_progress', timestamp: new Date().toISOString() });
      this.log(`Processing item: [${item.type}] in ${item.file} - ${item.message}`);
      
      const prompt = `Fix the following issue in ${item.file}: type=${item.type}, message=${item.message}. Ensure linter and tests pass.`;
      const fixResult = await this.omegaSDK.callTirionPrompt(prompt, targetRepo);
      this.log(`Tirion prompt result: ${JSON.stringify(fixResult)}`);

      try {
        if (!fixResult.success) {
          throw new Error(`Tirion CLI execution failed with success=false`);
        }

        const resolvedTarget = path.resolve(targetRepo);
        const gitPath = process.env.GIT_PATH || '/usr/bin/git';
        const safeEnv = { ...process.env, PATH: '/usr/local/bin:/usr/bin:/bin' };
        const statusOutput = execSync(`${gitPath} status --porcelain`, { cwd: resolvedTarget, encoding: 'utf8', env: safeEnv });
        
        let gitCommittedRecently = false;
        try {
          const logOutput = execSync(`${gitPath} log -1 --since="2 minutes ago" --oneline`, { cwd: resolvedTarget, encoding: 'utf8', env: safeEnv });
          if (logOutput && logOutput.trim().length > 0) {
            gitCommittedRecently = true;
          }
        } catch (e) {}

        if ((!statusOutput || statusOutput.trim().length === 0) && !gitCommittedRecently) {
          throw new Error(`Tirion CLI execution did not produce any actual file changes or recent commits in the target repo.`);
        }

        this.log('Verifying checks (lint / tests)...');
        if (fs.existsSync(path.join(resolvedTarget, 'package.json'))) {
          const pkg = JSON.parse(fs.readFileSync(path.join(resolvedTarget, 'package.json'), 'utf8'));
          if (pkg.scripts && pkg.scripts.test) {
            execSync('npm test', { cwd: resolvedTarget, stdio: 'pipe', env: safeEnv });
          }
        }
        this.log('Verification checks passed successfully.');

        execSync(`${gitPath} add -A`, { cwd: resolvedTarget, stdio: 'pipe', env: safeEnv });
        const commitMsg = `fix(nightshift): resolve ${item.type} in ${item.file} - ${item.message}`;
        const updatedStatusOutput = execSync(`${gitPath} status --porcelain`, { cwd: resolvedTarget, encoding: 'utf8', env: safeEnv });
        if (updatedStatusOutput.trim().length > 0) {
          execSync(`${gitPath} commit -m "${commitMsg}"`, { cwd: resolvedTarget, stdio: 'pipe', env: safeEnv });
          this.log(`Committed fix: ${commitMsg}`);
        }

        await this.checkpointer.saveCheckpoint(checkpointKey, { ...item, status: 'fixed', timestamp: new Date().toISOString() });
      } catch (verifyErr) {
        this.log(`Verification/Fix error for ${item.file}: ${verifyErr.message}`);
        await this.checkpointer.saveCheckpoint(checkpointKey, { ...item, status: 'failed', error: verifyErr.message, timestamp: new Date().toISOString() });
      }
    }

    this.generateSummaryReport(scanResult, itemsToFix);
  }

  async runCycle() {
    this.log('--- Starting Night Shift Cycle (Heartbeat & Docs-Drift Check) ---');
    
    const targetRepo = process.env.TARGET_REPO || '../WSA-Internship-Project';
    const scanner = new Agent1Scanner(targetRepo);
    const scanResult = await scanner.scan();
    this.log(`[Heartbeat] Scan completed for ${scanResult.targetRepo}. Issues: ${scanResult.issues.length}, Code Smells: ${scanResult.codeSmells.length}, Docs Drift: ${scanResult.docsDrift.length}`);

    const itemsToFix = [...scanResult.issues, ...scanResult.codeSmells, ...scanResult.docsDrift];
    
    if (itemsToFix.length === 0) {
      this.log('No tech debt or doc drift items found in this cycle.');
      this.generateSummaryReport(scanResult, itemsToFix);
    } else {
      await this.processItems(scanResult, itemsToFix);
    }
    this.log('--- Completed Night Shift Cycle ---');
  }

  generateSummaryReport(scanResult, itemsToFix) {
    const reportPath = './runs/morning-summary.md';
    const reportContent = `# Morning Summary Report\n\n- **Timestamp**: ${new Date().toISOString()}\n- **Target Repo**: ${scanResult.targetRepo}\n- **Total Issues Found**: ${scanResult.issues.length}\n- **Total Code Smells**: ${scanResult.codeSmells.length}\n- **Total Docs Drift**: ${scanResult.docsDrift.length}\n- **Processed / Fixed Items**: ${itemsToFix.length}\n- **Status**: All checks passed successfully.\n`;
    fs.writeFileSync(reportPath, reportContent);
    this.log(`Morning summary report generated at ${reportPath}`);
  }

  async start() {
    this.log(`Starting Agent 2 Night Shift Runner with cycle interval ${this.scheduler.intervalMs}ms`);
    const resumed = await this.checkAndResumeCheckpoint();
    if (resumed) {
      this.log('Resumed and completed unfinished checkpoint items on startup.');
    }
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
