// Pure helpers for "CAVE: Add Use Case" in projects packaged by module
// (`cave feature <name> --json`, `cave module_usecase <feature> <name> --json`)
// and for working out a project's layout. No `vscode` import, so it can be
// unit tested with Jest.
import * as path from 'node:path';

export type CreateFeatureResult =
  | { ok: true; feature: string }
  | { ok: false; error: string };

export type CreateModuleUseCaseResult =
  | { ok: true; feature: string; useCase: string; files: string[] }
  | { ok: false; error: string };

const INVALID = 'The CAVE engine did not return a valid result.';

function parseJsonObject(stdout: string): Record<string, unknown> {
  let data: unknown;
  try {
    data = JSON.parse(stdout.trim());
  } catch {
    throw new Error(INVALID);
  }
  if (typeof data !== 'object' || data === null) throw new Error(INVALID);
  return data as Record<string, unknown>;
}

/** Parse the engine's `feature --json` output; throws if it is not a valid result. */
export function parseFeatureResult(stdout: string): CreateFeatureResult {
  const d = parseJsonObject(stdout);
  if (d.ok === true && typeof d.feature === 'string') {
    return { ok: true, feature: d.feature };
  }
  if (d.ok === false && typeof d.error === 'string') {
    return { ok: false, error: d.error };
  }
  throw new Error(INVALID);
}

/** Parse the engine's `module_usecase --json` output; throws if it is not a valid result. */
export function parseModuleUseCaseResult(
  stdout: string
): CreateModuleUseCaseResult {
  const d = parseJsonObject(stdout);
  if (
    d.ok === true &&
    typeof d.feature === 'string' &&
    typeof d.useCase === 'string' &&
    Array.isArray(d.files) &&
    d.files.every((f) => typeof f === 'string')
  ) {
    return {
      ok: true,
      feature: d.feature,
      useCase: d.useCase,
      files: d.files as string[],
    };
  }
  if (d.ok === false && typeof d.error === 'string') {
    return { ok: false, error: d.error };
  }
  throw new Error(INVALID);
}

/** One entry of a folder; injected so tests need no real files. */
export type DirEntry = { name: string; isDirectory: boolean };
export type ListEntries = (dir: string) => DirEntry[];

/**
 * How the project is packaged, decided like the engine's detectLayout():
 * - module: there is a `features` folder (its sub-folders are the features);
 * - byUseCase: a `use_case` folder holds source files directly (CAWithBuilder);
 *   `groups` are the folders (relative to the source root, `/`-separated) that
 *   hold use cases, e.g. `account`; the top level is not listed;
 * - layered: there are `use_case` folders, holding one folder per use case;
 * - none: no `use_case` or `features` folder was found.
 */
export type ProjectLayout =
  | { kind: 'module'; features: string[] }
  | { kind: 'byUseCase'; groups: string[] }
  | { kind: 'layered' }
  | { kind: 'none' };

// Folders that never hold the project's own code.
const SKIPPED = new Set(['node_modules', 'target', 'build', 'dist', 'out']);

/**
 * Work out the project's layout by searching breadth-first from its root.
 * Hidden folders, build output and src/test (which mirrors src/main) are skipped.
 */
export function detectProjectLayout(
  projectRoot: string,
  listEntries: ListEntries
): ProjectLayout {
  let sawUseCase = false;
  let srcPath: string | undefined;
  // Folders holding a use_case/ folder that holds files (by-use-case use cases).
  const useCaseDirs: string[] = [];
  const queue = [projectRoot];
  for (let dir = queue.shift(); dir !== undefined; dir = queue.shift()) {
    for (const entry of listEntries(dir)) {
      const { name } = entry;
      if (!entry.isDirectory || name.startsWith('.') || SKIPPED.has(name)) {
        continue;
      }
      if (name === 'test' && path.basename(dir) === 'src') continue;
      const full = path.join(dir, name);
      if (name === 'src' && srcPath === undefined) srcPath = full;
      if (name === 'features') {
        const features = listEntries(full)
          .filter((e) => e.isDirectory && !e.name.startsWith('.'))
          .map((e) => e.name)
          .sort((a, b) => a.localeCompare(b));
        return { kind: 'module', features };
      }
      if (name === 'use_case') {
        sawUseCase = true;
        if (listEntries(full).some((e) => !e.isDirectory)) {
          useCaseDirs.push(dir);
        }
        continue; // a use_case folder never holds another layout's folders
      }
      queue.push(full);
    }
  }
  if (useCaseDirs.length > 0) {
    const sourceRoot = findSourceRoot(srcPath ?? projectRoot, listEntries);
    const groups = new Set<string>();
    for (const dir of useCaseDirs) {
      const group = path.relative(sourceRoot, path.dirname(dir));
      if (group && !group.startsWith('..')) {
        groups.add(group.split(path.sep).join('/'));
      }
    }
    return {
      kind: 'byUseCase',
      groups: [...groups].sort((a, b) => a.localeCompare(b)),
    };
  }
  return sawUseCase ? { kind: 'layered' } : { kind: 'none' };
}

/**
 * The folder whose children are the top-level groups, found like the engine's
 * findSourceRoot(): go down from src while a folder holds nothing but a single
 * sub-folder (src/main/java -> java). src/test is ignored.
 */
function findSourceRoot(srcPath: string, listEntries: ListEntries): string {
  let dir = srcPath;
  for (;;) {
    const entries = listEntries(dir).filter(
      (e) =>
        !e.name.startsWith('.') &&
        !(e.isDirectory && (e.name === 'test' || e.name === 'tests'))
    );
    const only = entries[0];
    if (entries.length !== 1 || !only.isDirectory || only.name === 'use_case') {
      return dir;
    }
    dir = path.join(dir, only.name);
  }
}
