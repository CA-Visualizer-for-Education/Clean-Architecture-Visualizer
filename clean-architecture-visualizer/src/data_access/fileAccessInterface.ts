import type { ProjectLayout } from '../types/project-layout.js';
import type { Relationship } from '../types/relationship.js';

export interface FileAccessInterface {
  getUseCases(): Promise<string[]>;
  detectLayout(): Promise<ProjectLayout>;
  getFilePathsIn(dir: string, paths: Map<string, string>): Promise<void>;
  getFilePaths(node: string, paths: Map<string, string>): Promise<void>;
  getAllSourceFiles(curr?: string): Promise<string[]>;
  getFileImports(path: string): Promise<Relationship[]>;
  getProjectName(): Promise<string>;
  getFileContent(path: string): Promise<string>;
  getFileSnippet(
    filePath: string,
    target?: string
  ): Promise<string | undefined>;
  getLineNumber(filePath: string, target: string): Promise<number | undefined>;
  createDirectory(filePath: string): Promise<void>;
  getCurrentPath(): Promise<string>;
  getSourcePath(): Promise<string | null>;
  bfsFindDir(curr: string, target: string): Promise<string | null>;
  exists(path: string): Promise<boolean>;
  listDirectory(dirPath: string): Promise<string[]>;
  createFile(filePath: string, content?: string): Promise<void>;
}
