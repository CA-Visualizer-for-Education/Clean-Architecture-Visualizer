import path from 'node:path';
import type { FileAccessInterface } from '../../data_access/fileAccessInterface.js';
import { UseCaseGraph } from '../../entity/useCaseGraph.js';
import {
  FEATURES_DIRECTORY,
  INTERNAL_DIRECTORIES,
} from './source-file-discovery.js';

/** Builds use-case graphs and determines use-case ownership from file paths. */
export class UseCaseGraphBuilder {
  constructor(
    private readonly fileAccess: Pick<FileAccessInterface, 'getUseCases'>
  ) {}

  /**
   * Creates one graph per use case and assigns each internal file to its graph.
   * @param internalFilePaths Map of internal file names to their paths.
   * @returns Graphs populated with the files belonging to each use case.
   */
  async build(internalFilePaths: Map<string, string>): Promise<UseCaseGraph[]> {
    const useCases = await this.fileAccess.getUseCases();
    return useCases.map((useCase) => {
      const graph = new UseCaseGraph(useCase);
      for (const [fileName, filePath] of internalFilePaths) {
        if (this.isInUseCase(filePath, useCase)) {
          graph.addFile(fileName, filePath);
        }
      }
      return graph;
    });
  }

  /**
   * Checks whether a path belongs to a use case other than the current one.
   * @param filePath Path of the imported file.
   * @param currentName Name of the use case importing the file.
   * @param graphs Graphs representing the project's use cases.
   * @returns Whether the path is assigned to another use case.
   */
  belongsToOtherUseCase(
    filePath: string,
    currentName: string,
    graphs: UseCaseGraph[]
  ): boolean {
    return graphs.some(
      (graph) =>
        graph.getName() !== currentName &&
        this.isInUseCase(filePath, graph.getName())
    );
  }

  /**
   * Checks whether a file's use-case folder matches the given name.
   * @param filePath Path of the file to check.
   * @param useCase Name of the use case to check against.
   * @returns true if the file belongs to the specified use case.
   */
  private isInUseCase(filePath: string, useCase: string): boolean {
    return (
      this.useCaseFolderOf(filePath)?.toLowerCase() === useCase.toLowerCase()
    );
  }

  /**
   * Finds the use-case folder after `features/<feature>/`, or after a layer
   * folder in layer-packaged projects. Paths above the project are ignored.
   * @param filePath Path of the file to check.
   * @returns Name of the use-case folder, or undefined if not found.
   */
  private useCaseFolderOf(filePath: string): string | undefined {
    const fromProject = path.relative(process.cwd(), filePath);
    const projectPath =
      fromProject.startsWith('..') || path.isAbsolute(fromProject)
        ? filePath
        : fromProject;
    const allFolders = projectPath.split(/[\\/]/).slice(0, -1);
    const folders = allFolders.slice(allFolders.indexOf('src') + 1);
    const featuresIndex = folders.indexOf(FEATURES_DIRECTORY);
    if (featuresIndex !== -1) return folders[featuresIndex + 2];
    const layerFolderIndex = folders.findIndex((folder) =>
      INTERNAL_DIRECTORIES.includes(folder)
    );
    return layerFolderIndex === -1 ? undefined : folders[layerFolderIndex + 1];
  }
}
