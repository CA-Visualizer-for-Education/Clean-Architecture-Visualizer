import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseServerUrl, Visualizer } from '../src/visualizer';

describe('parseServerUrl', () => {
  it('finds the URL, ignoring colour codes', () => {
    expect(
      parseServerUrl(
        '\x1b[32mServer running at http://localhost:51234\x1b[39m\n'
      )
    ).toBe('http://localhost:51234');
  });

  it('returns undefined before the server has started', () => {
    expect(parseServerUrl('Directory views not found\n')).toBeUndefined();
  });
});

describe('Visualizer', () => {
  let dir: string;
  const script = (name: string, body: string) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, body);
    return file;
  };

  beforeAll(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cave-vis-')));
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('runs `start` in the project root, reports the URL, and stops', async () => {
    const engine = script(
      'server.js',
      `if (process.argv[2] !== 'start') process.exit(9);
       console.log('Server running at http://localhost:4321 cwd=' + process.cwd());
       setInterval(() => {}, 1000);`
    );
    const exits: (number | null)[] = [];
    const v = await Visualizer.start({
      enginePath: engine,
      projectRoot: dir,
      onExit: (code) => exits.push(code),
    });
    expect(v.url).toBe('http://localhost:4321');
    expect(v.running).toBe(true);

    const exited = new Promise((r) => setTimeout(r, 300));
    v.stop();
    await exited;
    expect(v.running).toBe(false);
    expect(exits).toHaveLength(1);
  });

  it('rejects if the engine exits before starting', async () => {
    const engine = script(
      'crash.js',
      `console.error('boom'); process.exit(2);`
    );
    await expect(
      Visualizer.start({ enginePath: engine, projectRoot: dir })
    ).rejects.toThrow('stopped before starting (code 2)');
  });

  it('rejects on timeout', async () => {
    const engine = script('slow.js', 'setInterval(() => {}, 1000);');
    await expect(
      Visualizer.start({ enginePath: engine, projectRoot: dir, timeoutMs: 200 })
    ).rejects.toThrow('did not start in time');
  });
});
