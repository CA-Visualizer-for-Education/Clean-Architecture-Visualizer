// Runs the bundled engine as `cave start`, which analyses the project and
// serves the CAVE website on a free localhost port until it is stopped.
// No `vscode` import, so it can be unit tested with Jest.

import { type ChildProcess, spawn } from 'node:child_process';

// Built from a string because Biome disallows control characters in regex literals.
const ANSI_ESCAPES = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

/**
 * Find the website URL in the engine's startup output
 * ("Server running at http://localhost:PORT"). Returns undefined until it appears.
 */
export function parseServerUrl(output: string): string | undefined {
  const match = output
    .replace(ANSI_ESCAPES, '')
    .match(/Server running at (http:\/\/localhost:\d+)/);
  return match?.[1];
}

export type VisualizerOptions = {
  enginePath: string;
  projectRoot: string;
  nodePath?: string;
  /** Called with every chunk of engine output, for the log. */
  onOutput?: (text: string) => void;
  /** Called once if the server stops after it started (crash or stop()). */
  onExit?: (code: number | null) => void;
  timeoutMs?: number;
};

/** A running `cave start` server. */
export class Visualizer {
  private constructor(
    private readonly child: ChildProcess,
    readonly url: string,
    readonly projectRoot: string
  ) {}

  /** Start the server and resolve once it reports its URL. */
  static start(options: VisualizerOptions): Promise<Visualizer> {
    const {
      enginePath,
      projectRoot,
      nodePath = process.execPath,
      onOutput,
      onExit,
      timeoutMs = 120_000,
    } = options;

    return new Promise((resolve, reject) => {
      const child = spawn(nodePath, [enginePath, 'start'], {
        cwd: projectRoot,
        env: {
          ...process.env,
          // VSCode's process.execPath is Electron; this makes it plain Node.
          ELECTRON_RUN_AS_NODE: '1',
          // Serve the bundled website build, not the Vite dev server.
          NODE_ENV: 'production',
          FORCE_COLOR: '0',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let started = false;
      let output = '';
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error('The CAVE website did not start in time.'));
      }, timeoutMs);

      const onData = (chunk: Buffer) => {
        const text = chunk.toString('utf8');
        onOutput?.(text);
        if (started) return;
        output += text;
        const url = parseServerUrl(output);
        if (url) {
          started = true;
          clearTimeout(timer);
          resolve(new Visualizer(child, url, projectRoot));
        }
      };
      child.stdout?.on('data', onData);
      child.stderr?.on('data', onData);

      child.on('error', (err) => {
        clearTimeout(timer);
        if (!started) reject(err);
      });
      child.on('exit', (code) => {
        clearTimeout(timer);
        if (started) onExit?.(code);
        else
          reject(
            new Error(
              `The CAVE website stopped before starting (code ${code}).`
            )
          );
      });
    });
  }

  get running(): boolean {
    return this.child.exitCode === null && this.child.signalCode === null;
  }

  /** Stop the server (the engine shuts down cleanly on SIGTERM). */
  stop(): void {
    if (this.running) this.child.kill('SIGTERM');
  }
}
