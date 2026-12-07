import { spawn } from 'node:child_process';
import * as path from 'node:path';

export type RunResult = {
  stdout: string;
  stderr: string;
  exitCode: number | null;
};

export type RunOptions = {
  enginePath: string;
  projectRoot: string;
  args?: string[];
  nodePath?: string;
  timeoutMs?: number;
};

export function resolveProjectRoot(
  workspaceRoot: string,
  setting: string | undefined
): string {
  const trimmed = setting?.trim();
  if (!trimmed) return workspaceRoot;
  return path.resolve(workspaceRoot, trimmed);
}

export function runEngine(options: RunOptions): Promise<RunResult> {
  const {
    enginePath,
    projectRoot,
    args = ['verify', '--json'],
    nodePath = process.execPath,
    timeoutMs = 120_000,
  } = options;

  return new Promise((resolve, reject) => {
    const child = spawn(nodePath, [enginePath, ...args], {
      cwd: projectRoot,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });

    const timer = setTimeout(() => {
      child.kill();
      reject(
        new Error(
          `The CAVE engine timed out after ${Math.round(timeoutMs / 1000)}s.`
        )
      );
    }, timeoutMs);

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (exitCode) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode });
    });
  });
}
