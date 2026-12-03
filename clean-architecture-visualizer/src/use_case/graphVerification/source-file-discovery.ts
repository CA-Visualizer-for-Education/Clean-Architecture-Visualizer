import type { FileAccessInterface } from '../../data_access/fileAccessInterface.js';

export const INTERNAL_DIRECTORIES: string[] = ['use_case', 'interface_adapter'];
export const FEATURES_DIRECTORY = 'features';

export interface DiscoveredSourceFiles {
  internalFilePaths: Map<string, string>;
  externalFilePaths: Map<string, string>;
}

/** Finds source files for either module-packaged or layer-packaged projects. */
export class SourceFileDiscovery {
  // Both singular and plural spellings are listed because projects differ
  // (e.g. `view` vs `views`, `entity` vs `entities`). A directory that does
  // not exist simply contributes no files.
  private readonly externalDirectories = [
    'entity',
    'entities',
    'view',
    'views',
    'data_access',
    'database',
  ];

  constructor(private readonly fileAccess: FileAccessInterface) {}

  /**
   * Finds internal and external source files using the project's packaging layout.
   * @returns Maps of file names to paths, separated by architecture role.
   */
  async discover(): Promise<DiscoveredSourceFiles> {
    const internalFilePaths = new Map<string, string>();
    const externalFilePaths = new Map<string, string>();
    const currentPath = process.cwd();

    if (await this.fileAccess.bfsFindDir(currentPath, FEATURES_DIRECTORY)) {
      await Promise.all([
        this.fileAccess.getFilePaths(FEATURES_DIRECTORY, internalFilePaths),
        ...this.externalDirectories.map((directory) =>
          this.fileAccess.getFilePaths(directory, externalFilePaths)
        ),
      ]);
    } else {
      await Promise.all([
        ...INTERNAL_DIRECTORIES.map((directory) =>
          this.fileAccess.getFilePaths(directory, internalFilePaths)
        ),
        ...this.externalDirectories.map((directory) =>
          this.fileAccess.getFilePaths(directory, externalFilePaths)
        ),
      ]);
    }

    return { internalFilePaths, externalFilePaths };
  }
}
