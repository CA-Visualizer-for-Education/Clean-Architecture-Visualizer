import * as path from 'node:path';
import {
  type DirEntry,
  detectProjectLayout,
  parseFeatureResult,
  parseModuleUseCaseResult,
} from '../src/feature';
import { validateFeatureName } from '../src/useCase';

describe('validateFeatureName', () => {
  it('accepts letters and digits', () => {
    expect(validateFeatureName('Account')).toBeUndefined();
  });

  it('rejects empty names, spaces and other characters', () => {
    expect(validateFeatureName(' ')).toMatch(/name for the feature/);
    expect(validateFeatureName('user account')).toMatch(/Feature names/);
    expect(validateFeatureName('user_account')).toMatch(/letters and digits/);
  });
});

describe('parseFeatureResult', () => {
  it('parses success and failure', () => {
    expect(parseFeatureResult('{"ok":true,"feature":"Account"}\n')).toEqual({
      ok: true,
      feature: 'Account',
    });
    expect(
      parseFeatureResult('{"ok":false,"error":"This feature already exists."}')
    ).toEqual({ ok: false, error: 'This feature already exists.' });
  });

  it('throws on anything else', () => {
    expect(() => parseFeatureResult('not json')).toThrow(/valid result/);
    expect(() => parseFeatureResult('{"ok":true}')).toThrow(/valid result/);
  });
});

describe('parseModuleUseCaseResult', () => {
  it('parses success with the created files', () => {
    expect(
      parseModuleUseCaseResult(
        '{"ok":true,"feature":"Account","useCase":"Login","files":["/a/LoginController.java"]}'
      )
    ).toEqual({
      ok: true,
      feature: 'Account',
      useCase: 'Login',
      files: ['/a/LoginController.java'],
    });
  });

  it('throws when files are missing', () => {
    expect(() =>
      parseModuleUseCaseResult(
        '{"ok":true,"feature":"Account","useCase":"Login"}'
      )
    ).toThrow(/valid result/);
  });
});

describe('detectProjectLayout', () => {
  // A fake file tree: folder path -> its entries; names ending in .java are files.
  function tree(folders: Record<string, string[]>) {
    return (dir: string): DirEntry[] =>
      (folders[dir] ?? []).map((name) => ({
        name,
        isDirectory: !name.endsWith('.java'),
      }));
  }
  const r = path.join('/', 'proj');
  const j = (...parts: string[]) => path.join(r, ...parts);

  it('finds a module project and lists its features, sorted', () => {
    const list = tree({
      [r]: ['.git', 'src'],
      [j('src')]: ['main', 'test'],
      [j('src', 'main')]: ['java'],
      [j('src', 'test')]: ['java'],
      [j('src', 'test', 'java')]: ['features'],
      [j('src', 'test', 'java', 'features')]: ['Wrong'],
      [j('src', 'main', 'java')]: ['features', 'app'],
      [j('src', 'main', 'java', 'features')]: ['Enrollment', 'Account'],
    });
    expect(detectProjectLayout(r, list)).toEqual({
      kind: 'module',
      features: ['Account', 'Enrollment'],
    });
  });

  it('finds a layered project: use_case holds one folder per use case', () => {
    const list = tree({
      [r]: ['src'],
      [j('src')]: ['use_case', 'interface_adapter'],
      [j('src', 'use_case')]: ['Login'],
    });
    expect(detectProjectLayout(r, list)).toEqual({ kind: 'layered' });
  });

  it('finds a by-use-case project: use_case holds files (CAWithBuilder)', () => {
    const list = tree({
      [r]: ['src'],
      [j('src')]: ['login'],
      [j('src', 'login')]: ['LoginController.java', 'use_case'],
      [j('src', 'login', 'use_case')]: ['LoginInteractor.java'],
    });
    expect(detectProjectLayout(r, list)).toEqual({
      kind: 'byUseCase',
      groups: [],
    });
  });

  it('reports none without use_case or features folders', () => {
    expect(detectProjectLayout(r, tree({ [r]: ['src'] }))).toEqual({
      kind: 'none',
    });
  });

  it('skips build output', () => {
    const list = tree({
      [r]: ['target'],
      [j('target')]: ['features'],
      [j('target', 'features')]: ['Copied'],
    });
    expect(detectProjectLayout(r, list)).toEqual({ kind: 'none' });
  });
});

describe('detectProjectLayout groups', () => {
  it('lists the folders that hold by-use-case use cases, relative to src/main/java', () => {
    const r = path.join('/', 'p');
    const j = (...p: string[]) => path.join(r, ...p);
    const folders: Record<string, string[]> = {
      [r]: ['src'],
      [j('src')]: ['main'],
      [j('src', 'main')]: ['java'],
      [j('src', 'main', 'java')]: ['account', 'logout', 'entity'],
      [j('src', 'main', 'java', 'account')]: ['login'],
      [j('src', 'main', 'java', 'account', 'login')]: ['A.java', 'use_case'],
      [j('src', 'main', 'java', 'account', 'login', 'use_case')]: ['B.java'],
      [j('src', 'main', 'java', 'logout')]: ['use_case'],
      [j('src', 'main', 'java', 'logout', 'use_case')]: ['C.java'],
    };
    const list = (d: string): DirEntry[] =>
      (folders[d] ?? []).map((name) => ({
        name,
        isDirectory: !name.endsWith('.java'),
      }));
    expect(detectProjectLayout(r, list)).toEqual({
      kind: 'byUseCase',
      groups: ['account'],
    });
  });
});
