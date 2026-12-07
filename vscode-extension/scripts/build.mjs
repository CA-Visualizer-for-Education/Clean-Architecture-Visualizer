import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const engineDir = path.resolve(root, '../clean-architecture-visualizer');
const outDir = path.join(root, 'dist');

fs.rmSync(outDir, { recursive: true, force: true });

// 1. The extension
await esbuild.build({
  entryPoints: [path.join(root, 'src/extension.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  external: ['vscode'],
  outfile: path.join(outDir, 'extension.js'),
  sourcemap: true,
});

// 2. The engine CLI
await esbuild.build({
  entryPoints: [path.join(engineDir, 'src/app/index.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  outfile: path.join(outDir, 'engine/src/app/index.mjs'),
  external: ['vite'],
  banner: {
    js: [
      "import { createRequire as __caveCreateRequire } from 'node:module';",
      "import { fileURLToPath as __caveFileURLToPath } from 'node:url';",
      "import { dirname as __caveDirname } from 'node:path';",
      'const require = __caveCreateRequire(import.meta.url);',
      'globalThis.__filename ??= __caveFileURLToPath(import.meta.url);',
      'globalThis.__dirname ??= __caveDirname(globalThis.__filename);',
    ].join(' '),
  },
  logOverride: { 'empty-import-meta': 'silent' },
});

fs.cpSync(
  path.join(engineDir, 'assets/wasm'),
  path.join(outDir, 'assets/wasm'),
  { recursive: true }
);

const enginePkg = JSON.parse(
  fs.readFileSync(path.join(engineDir, 'package.json'), 'utf8')
);
fs.writeFileSync(
  path.join(outDir, 'engine/package.json'),
  `${JSON.stringify({ name: enginePkg.name, version: enginePkg.version, type: 'module' }, null, 2)}\n`
);

// 3. The website
const frontendDist = path.join(engineDir, 'frontend/dist');
if (!fs.existsSync(path.join(frontendDist, 'index.html'))) {
  console.error(
    'Missing the CAVE website build (clean-architecture-visualizer/frontend/dist).\n' +
      'Build it first: cd clean-architecture-visualizer && npm run build_frontend'
  );
  process.exit(1);
}
fs.cpSync(frontendDist, path.join(outDir, 'engine/frontend/dist'), {
  recursive: true,
});

console.log(`Built extension + CAVE engine ${enginePkg.version} into dist/`);
