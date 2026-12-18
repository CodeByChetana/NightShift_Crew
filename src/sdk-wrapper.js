import { spawnSync } from 'node:child_process';
import path from 'node:path';
import dotenv from 'dotenv';
dotenv.config();

export class OmegaSDKWrapper {
  constructor(apiKey) {
    this.apiKey = apiKey;
  }
  async callTirionPrompt(promptText, targetRepo = '../WSA-Internship-Project') {
    const tirionCmd = process.env.TIRION_PATH || '/home/chetana/.tirion/bin/tirion';
    console.log(`[OmegaSDK] Executing real tirion CLI in ${targetRepo} with prompt: "${promptText.substring(0, 60)}..."`);
    try {
      const result = spawnSync(tirionCmd, ['--prompt', promptText], {
        cwd: path.resolve(targetRepo),
        timeout: 180000,
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: '/usr/local/bin:/usr/bin:/bin',
          TIRION_NETWORK: '1',
          TIRION_BUILD_BASE_MODEL: 'gemini-3.5-flash-lite',
          GEMINI_API_KEY: process.env.GEMINI_API_KEY || ''
        }
      });

      if (result.error) {
        console.warn('[OmegaSDK error]:', result.error.message);
        return { success: false, output: result.error.message };
      }

      const output = (result.stdout || '') + (result.stderr || '');
      const success = result.status === 0;
      return { success, output };
    } catch (err) {
      console.warn('[OmegaSDK exception]:', err.message);
      return { success: false, output: err.message };
    }
  }
}
