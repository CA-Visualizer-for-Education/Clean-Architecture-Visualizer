import type { Dirent } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  ProjectLayout,
  UseCaseLocation,
} from '../types/project-layout.js';
import type { Relationship, RelationshipType } from '../types/relationship.js';
import { globalDependencyRegistry } from './dependency-registry.js';
import type { FileAccessInterface } from './fileAccessInterface.js';

export class FileAccess implements FileAccessInterface {
  /**
   * Find the use case folder and collect the name of each use case.
   *  We first check if we are packaging by module by trying to find the features directory.
   *  If it exists, we assume we are packaging by module. Otherwise, we are packaging by layer.
   * @returns A list of the names of each use case.
   */
  async getUseCases(): Promise<string[]> {
    const srcPath = await this.getSourcePath();
    if (!srcPath) return [];

    const featuresPath = await this.bfsFindDir(srcPath, 'features');
    if (featuresPath) {
      // Extract all of the features in the features directory
      const allFeatures = await fs.readdir(featuresPath, {
        withFileTypes: true,
      });
      const allFeaturePaths = allFeatures
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .map((featureName) => path.join(featuresPath, featureName));
      const allFeatureContents = await Promise.all(
        allFeaturePaths.map(
          async (featurePath) =>
            await fs.readdir(featurePath, { withFileTypes: true })
        )
      );
      return allFeatureContents
        .flat()
        .filter((e) => e.isDirectory())
        .map((e) => e.name);
    }

    const useCasePath = await this.bfsFindDir(srcPath, 'use_case');
    if (!useCasePath) return [];

    const useCases = await fs.readdir(useCasePath, {
      withFileTypes: true,
    });

    return useCases.filter((e) => e.isDirectory()).map((e) => e.name);
  }

  /**
   * Work out how the project is packaged (see docs/use-case-layout-decisions.md, B5–B11).
   * Order: a features/ folder means module; otherwise a use_case/ folder that directly
   * contains files means by use case; otherwise layered.
   * Use cases and shared folders are only filled in for the by-use-case layout.
   */
  async detectLayout(): Promise<ProjectLayout> {
    const currPath = process.cwd();
    const empty = { useCases: [], externalDirs: [] };

    const srcPath = await this.bfsFindDir(currPath, 'src');
    if (!srcPath) return { kind: 'none', ...empty };

    if (await this.bfsFindDir(currPath, 'features')) {
      return { kind: 'module', srcPath, ...empty };
    }

    // Every folder (under src) that directly holds a use_case/ folder, and whether
    // any of those use_case/ folders holds source files directly.
    const parents: string[] = [];
    let useCaseHoldsFiles = false;
    const queue: string[] = [srcPath];
    for (let dir = queue.shift(); dir !== undefined; dir = queue.shift()) {
      const entries = await this.readDirSafe(dir);
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        if (FileAccess.ignoredDirNames.has(entry.name)) continue;
        if (entry.name.startsWith('.')) continue;
        if (FileAccess.testDirNames.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.name === 'use_case') {
          parents.push(dir);
          const inner = await this.readDirSafe(full);
          if (inner.some((e) => e.isFile())) useCaseHoldsFiles = true;
          continue; // don't search inside a use case's business rules
        }
        queue.push(full);
      }
    }

    if (!useCaseHoldsFiles) return { kind: 'layered', srcPath, ...empty };

    // A layered use_case/ at the source root is not a use case folder; mixed
    // layouts are not merged (B7).
    const sourceRoot = await this.findSourceRoot(srcPath);
    const useCaseDirs = parents.filter(
      (p) => p !== srcPath && p !== sourceRoot
    );

    const useCases = this.nameUseCases(useCaseDirs, sourceRoot);

    const externalDirs: string[] = [];
    for (const entry of await this.readDirSafe(sourceRoot)) {
      if (!entry.isDirectory() || entry.name === 'app') continue;
      if (entry.name.startsWith('.')) continue;
      const full = path.join(sourceRoot, entry.name);
      const holdsUseCase = useCaseDirs.some(
        (d) => d === full || d.startsWith(full + path.sep)
      );
      if (!holdsUseCase) externalDirs.push(full);
    }

    return { kind: 'byUseCase', srcPath, sourceRoot, useCases, externalDirs };
  }

  /**
   * Descend from src while a folder holds nothing but a single sub-folder
   * (src/main/java → java). That folder's children are the top-level groups.
   */
  private async findSourceRoot(srcPath: string): Promise<string> {
    let dir = srcPath;
    for (;;) {
      const entries = (await this.readDirSafe(dir)).filter(
        (e) =>
          !e.name.startsWith('.') &&
          !(e.isDirectory() && FileAccess.testDirNames.has(e.name))
      );
      const dirs = entries.filter((e) => e.isDirectory());
      if (dirs.length !== 1 || entries.length !== 1) return dir;
      if (dirs[0].name === 'use_case') return dir;
      dir = path.join(dir, dirs[0].name);
    }
  }

  /** Name each use case by its folder; add the group path only on a collision (B11). */
  private nameUseCases(dirs: string[], sourceRoot: string): UseCaseLocation[] {
    const counts = new Map<string, number>();
    for (const d of dirs) {
      const base = path.basename(d);
      counts.set(base, (counts.get(base) ?? 0) + 1);
    }
    return dirs
      .map((dir) => {
        const base = path.basename(dir);
        const name =
          (counts.get(base) ?? 0) > 1
            ? path.relative(sourceRoot, dir).split(path.sep).join('/')
            : base;
        return { name, dir };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private async readDirSafe(dir: string): Promise<Dirent[]> {
    try {
      return (await fs.readdir(dir, { withFileTypes: true })) ?? [];
    } catch {
      return [];
    }
  }

  /**
   * Collect every file under an absolute directory path into paths (<file name, path>).
   */
  async getFilePathsIn(dir: string, paths: Map<string, string>): Promise<void> {
    await this.collectFiles(dir, paths);
  }

  /**
   * Get the file paths of each file under the directory node.
   * @param node an expected directory type.
   * @param paths a map that takes file names to their relative paths.
   */
  async getFilePaths(node: string, paths: Map<string, string>): Promise<void> {
    const srcPath = await this.getSourcePath();

    if (!srcPath) {
      return;
    }

    const target = await this.bfsFindDir(srcPath, node); // was path.join + stat
    if (!target) {
      console.log(`Directory ${node} not found`);
      return;
    }

    await this.collectFiles(target, paths);
  }

  async getAllSourceFiles(curr: string = process.cwd()): Promise<string[]> {
    const srcPath = (await this.bfsFindDir(curr, 'src')) ?? curr;
    const result: string[] = [];
    const walk = async (dir: string): Promise<void> => {
      let entries: Dirent[];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (
          FileAccess.ignoredDirNames.has(entry.name) ||
          entry.name.startsWith('.')
        ) {
          continue;
        }
        const fullPath = path.join(dir, entry.name);
        if (entry.isFile()) {
          result.push(fullPath);
        } else if (entry.isDirectory()) {
          await walk(fullPath);
        }
      }
    };
    await walk(srcPath);
    return result;
  }

  /**
   * Recursively collect all files, on encountering a directory, enter it and continue
   * collecting files.
   * @param dir the path leading to the current directory.
   * @param paths a map that takes file names to their relative paths.
   */
  private async collectFiles(
    dir: string,
    paths: Map<string, string>
  ): Promise<void> {
    const files = await fs.readdir(dir, {
      withFileTypes: true,
    });

    for (const entry of files) {
      const fullPath = path.join(dir, entry.name);

      if (entry.isFile()) {
        paths.set(entry.name, fullPath);
      } else if (entry.isDirectory()) {
        await this.collectFiles(fullPath, paths);
      }
    }
  }

  /**
   * Find the highest target directory starting from the current directory.
   * @param curr is your current working directory path.
   * @returns the path to highest in depth src directory.
   */
  private static readonly ignoredDirNames = new Set(['node_modules', '.git']);
  // Test sources (src/test/java/...) mirror the main tree; they are not use cases.
  private static readonly testDirNames = new Set(['test', 'tests']);

  async bfsFindDir(curr: string, target: string): Promise<string | null> {
    const queue: string[] = [curr];
    const visited = new Set<string>();

    while (queue.length > 0) {
      const currentPath = queue.shift();
      if (currentPath === undefined) break;

      if (visited.has(currentPath)) continue;
      visited.add(currentPath);

      let entries: Dirent[];
      try {
        entries = await fs.readdir(currentPath, { withFileTypes: true });
      } catch {
        // Directory may be permission-restricted (e.g. ~/.Trash) or removed mid-scan; skip it.
        continue;
      }

      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        if (FileAccess.ignoredDirNames.has(entry.name)) continue;
        if (entry.name.startsWith('.')) continue;

        const fullPath = path.join(currentPath, entry.name);

        if (entry.name === target) {
          return fullPath;
        }

        queue.push(fullPath);
      }
    }

    return null;
  }

  /**
   * Find the path to the targeted directory.
   * @param curr the path to the current directory (starting location).
   * @param target the name of the target directory (ending location).
   * @returns A list of the directories found within the target directory.
   */
  async findDirectory(curr: string, target: string): Promise<string | null> {
    const entries = await fs.readdir(curr, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const fullPath = path.join(curr, entry.name);

      if (entry.name === target) {
        return fullPath;
      }

      const found = await this.findDirectory(fullPath, target);
      if (found) {
        return found;
      }
    }

    return null;
  }
  /**
   * Read the imports of the file that path points to and return a list of module names.
   * Collects normal imports first before collecting package imports.
   * @param filePath is a path to a valid file.
   */
  async getFileImports(filePath: string): Promise<Relationship[]> {
    const cached = globalDependencyRegistry.get(filePath);
    if (cached) {
      return [...cached];
    }
    try {
      const fileContent: string = await fs.readFile(filePath, {
        encoding: 'utf-8',
      });
      const fileLines = fileContent.split('\n');
      // Maps a name that can appear in the file body to the key it is reported under
      const knownNames = new Map<string, string>();

      // The package declaration is the first line of code (Java only). Every other
      // file in the same directory is implicitly imported.
      for (const line of fileLines) {
        const trimmedLine = line.trim();
        if (trimmedLine === '' || FileAccess.isCommentLine(trimmedLine)) {
          continue;
        }
        if (trimmedLine.startsWith('package ')) {
          const currentFileName = path.basename(filePath);
          const files = await fs.readdir(path.dirname(filePath));
          for (const file of files) {
            if (file !== currentFileName) {
              const name = file.replace(/\.[^.]+$/, ''); // Strips everything after .
              knownNames.set(name, name);
            }
          }
        }
        break;
      }

      // Record explicit imports as dependencies, then scan the body for known names,
      // upgrading them to implements/extends when they follow those keywords.
      const found = new Map<string, RelationshipType>();
      for (const line of fileLines) {
        const trimmedLine = line.trim();
        if (trimmedLine.startsWith('package ') || trimmedLine === '') {
          continue;
        }
        if (
          trimmedLine.startsWith('import ') ||
          trimmedLine.startsWith('from ') ||
          trimmedLine.startsWith('import{')
        ) {
          const wildcardMatch = trimmedLine.match(/^import\s+([\w.]+)\.\*;$/);
          if (wildcardMatch) {
            const packagePath = wildcardMatch[1];

            const dir = await this.getPackageDirectory(packagePath);

            if (dir) {
              const currFileName = path.basename(filePath);
              const files = await fs.readdir(dir);
              for (const file of files) {
                if (file !== currFileName) {
                  const name = file.replace(/\.[^.]+$/, '');
                  knownNames.set(name, name);
                }
              }
            }
            continue;
          }

          const lastSpace = trimmedLine.lastIndexOf(' ');
          const name = trimmedLine.substring(lastSpace + 1).replace(/;$/, '');
          if (!found.has(name)) found.set(name, 'dependency');

          // Java imports are fully qualified (e.g. use_case.login.LoginOutputBoundary)
          // but the body refers to the class by its simple name.
          if (/^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)+$/.test(name)) {
            knownNames.set(name.split('.').at(-1) as string, name);
          }

          // For TypeScript-style imports (e.g. import { Foo, Bar } from './module.js')
          const braceOpen = trimmedLine.indexOf('{');
          const braceClose = trimmedLine.indexOf('}');
          if (braceOpen !== -1 && braceClose !== -1 && braceClose > braceOpen) {
            const namedImports = trimmedLine
              .substring(braceOpen + 1, braceClose)
              .split(',')
              .map((s) =>
                (
                  s
                    .trim()
                    .replace(/^type\s+/, '')
                    .split(/\s+as\s+/)
                    .at(-1) ?? ''
                ).trim()
              )
              .filter((s) => s.length > 0);
            for (const namedImport of namedImports) {
              knownNames.set(namedImport, namedImport);
            }
          }
          continue;
        }
        // Separates line into list where each element is a word in the line
        const words: string[] = trimmedLine.match(/[A-Za-z0-9_$]+/g) ?? []; // strips punctuation
        const extendsIdx = words.indexOf('extends');
        const implementsIdx = words.indexOf('implements');
        // Class extends ... implements ...
        for (let i = 0; i < words.length; i++) {
          const key = knownNames.get(words[i]);
          if (!key) continue;
          let type: RelationshipType = 'dependency';
          if (implementsIdx !== -1 && i > implementsIdx) {
            type = 'implements';
          } else if (extendsIdx !== -1 && i > extendsIdx) {
            type = 'extends';
          }
          const current = found.get(key);
          if (
            current === undefined ||
            (current === 'dependency' && type !== 'dependency')
          ) {
            found.set(key, type);
          }
        }
      }

      // Only do this for Java files, since fully qualified names are a Java thing
      // A fully qualified name is the class's full name. (Skipping import and writing full every time)
      if (filePath.endsWith('.java')) {
        for (const fqn of this.getFullyQualifiedImportsJava(fileLines)) {
          if (!found.has(fqn)) {
            found.set(fqn, 'dependency');
          }
        }
      }
      return [...found].map(([fileName, relationshipType]) => ({
        fileName,
        relationshipType,
      }));
    } catch {
      console.log(`The file: ${filePath} could not be found`);
      return [];
    }
  }

  /**
   * Finds class names written in the code,
   * e.g. "entity.User", where there is no import line for them.
   */
  private getFullyQualifiedImportsJava(fileLines: string[]): string[] {
    const found = new Set<string>();

    // Pattern to spot a full class name in text. Ex: entity.User, use_case.login.LoginData
    // one or more lowercase words followed by a dot.
    // then any capitalized package folders followed by a dot, Ex: interface_adapter.EnrollStudent.
    // then a word that starts with a capital letter
    // makes sure at least one lowercase letter so this.CONST will not be allowed.
    const fqnPattern =
      /\b(?:[a-z_][a-z0-9_]*\.)+(?:[A-Z][A-Za-z0-9_]*\.)*[A-Z][A-Za-z0-9_]*[a-z][A-Za-z0-9_]*/g;

    for (const line of fileLines) {
      const trimmedLine = line.trim();

      // Skip import and package lines since they are already handled
      if (
        trimmedLine.startsWith('import ') ||
        trimmedLine.startsWith('package ')
      ) {
        continue;
      }
      // Accounts for comments.
      const code = trimmedLine.replace(/\/\/.*$/, '');
      for (const match of code.matchAll(fqnPattern)) {
        found.add(match[0]);
      }
    }
    return [...found];
  }

  private static isCommentLine(trimmedLine: string): boolean {
    return (
      trimmedLine.startsWith('//') ||
      trimmedLine.startsWith('/*') ||
      trimmedLine.startsWith('*')
    );
  }

  /**
   *Finds and returns the filepath of the directory of the provided package using bfsFindDir()
   * @param packagePath the filepath of the directory given in dot format (student.example.entities)
   * @returns the path of the directory that matches the path of the given package
   */
  private async getPackageDirectory(
    packagePath: string
  ): Promise<string | null> {
    const currPath = process.cwd();
    const srcPath = await this.bfsFindDir(currPath, 'src');
    if (!srcPath) return null;
    const pathSegments = packagePath.split('.');
    let currDir = srcPath;

    for (const seg of pathSegments) {
      const found = await this.bfsFindDir(currDir, seg);
      if (!found) return null;
      currDir = found;
    }

    return currDir;
  }

  /**
   * Get the project name, this is either the directory BEFORE "src", or if the
   * process is running in a directory ABOVE "src" we assume that we are in the
   * project directory.
   * @returns a string representing the project name.
   */
  async getProjectName(): Promise<string> {
    const currPath = process.cwd();
    const parts = currPath.split(path.sep);
    const srcIndex = parts.indexOf('src');
    if (srcIndex === -1) return parts[parts.length - 1]; // current dir
    return parts[srcIndex - 1];
  }

  /**
   * Get the file content of path as a single string.
   * @param filePath is a path to a valid file
   * @returns
   */
  async getFileContent(filePath: string): Promise<string> {
    try {
      const fileContent: string = await fs.readFile(filePath, {
        encoding: 'utf-8',
      });
      return fileContent;
    } catch {
      console.log(`The file: ${filePath} could not be found`);
      return '';
    }
  }

  /**
   * Find the first import line in a file that references the given target name,
   * and return it as a snippet string.
   * @param filePath is a path to a valid file.
   * @param target the name of the imported module to search for (e.g. "Database").
   * @returns the matching import line, or undefined if not found.
   */
  async getFileSnippet(
    filePath: string,
    target: string
  ): Promise<string | undefined> {
    const content = await this.getFileContent(filePath);
    if (!content) return undefined;

    const lines = content.split('\n');
    const importLines = lines.filter((line) =>
      line.trimStart().startsWith('import ')
    );

    if (!target) {
      // No target specified — return all import lines joined
      return importLines.length > 0 ? importLines.join('\n') : undefined;
    }

    // The getFileSnippet function is only called by the getViolationsInteractor which only ever passes in CleanNode
    // If the CleanNode is "entities", we will also allow for "entity"
    const match = importLines.find(
      (line) =>
        line.toLowerCase().includes(target.toLowerCase()) ||
        (target.toLowerCase() === 'entities' &&
          line.toLowerCase().includes('entity')) ||
        (target.toLowerCase() === 'usecaseinteractor' &&
          line.toLowerCase().includes('interactor'))
    );

    return match?.trim() ?? undefined;
  }

  /**
   * Find the 1-based line number of the first import line in a file that
   * references the given target name.
   * @param filePath is a path to a valid file.
   * @param target the name of the imported module to search for (e.g. "Database").
   * @returns the 1-based line number, or undefined if not found.
   */
  async getLineNumber(
    filePath: string,
    target: string
  ): Promise<number | undefined> {
    const content = await this.getFileContent(filePath);
    if (!content) return undefined;

    const lines = content.split('\n');

    // The getLineNumber function is only called by the getViolationsInteractor which only ever passes in CleanNode
    // If the CleanNode is "entities", we will also allow for "entity"
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (
        line.trimStart().startsWith('import ') &&
        (line.toLowerCase().includes(target.toLowerCase()) ||
          (target.toLowerCase() === 'entities' &&
            line.toLowerCase().includes('entity')) ||
          (target.toLowerCase() === 'usecaseinteractor' &&
            line.toLowerCase().includes('interactor')))
      ) {
        return i + 1; // 1-based line number
      }
    }

    return undefined;
  }

  /**
   * Check whether a file/directory at path exists or not.
   * @param path the path of the file to be checked
   */
  /** Names of the entries in a folder, or [] if it does not exist. */
  async listDirectory(dirPath: string): Promise<string[]> {
    try {
      return await fs.readdir(dirPath);
    } catch {
      return [];
    }
  }

  async exists(path: string): Promise<boolean> {
    try {
      await fs.access(path);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Create a directory and all nested parent directories if they don't exist.
   * @param dirPath the path of the directory (and any nested dirs) to create.
   */
  async createDirectory(dirPath: string): Promise<void> {
    try {
      await fs.mkdir(dirPath, { recursive: true });
    } catch (err) {
      console.log(`Failed to create directory at ${dirPath}: ${err}`);
    }
  }

  /**
   * Create a file.
   * @param dirPath the path of the directory (and any nested dirs) to create.
   */
  async createFile(filePath: string, content: string = ''): Promise<void> {
    try {
      await fs.writeFile(filePath, content, { encoding: 'utf-8', flag: 'wx' });
    } catch (err) {
      console.log(`Failed to create file at ${filePath}: ${err}`);
    }
  }

  /**
   * Get the current working directory path.
   * @returns a string representing the current working directory path.
   */
  async getCurrentPath(): Promise<string> {
    return process.cwd();
  }

  /**
   * Get the folder that holds the project's main source: `src/main` when it
   * exists, as in Maven and Gradle projects, otherwise `src`. Searching from
   * here skips build output such as `target/classes` and tests in `src/test`.
   * @returns the path of the folder, or null if the project has no src.
   */
  async getSourcePath(): Promise<string | null> {
    const srcPath = await this.bfsFindDir(process.cwd(), 'src');
    if (!srcPath) return null;
    const mainPath = path.join(srcPath, 'main');
    return (await this.exists(mainPath)) ? mainPath : srcPath;
  }
}
