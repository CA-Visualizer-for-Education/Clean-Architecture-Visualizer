import type { FileAccessInterface } from '../../data_access/fileAccessInterface.js';
import type { UseCaseGraph } from '../../entity/useCaseGraph.js';
import type { CleanNode } from '../../types/cleanNode.js';
import type { RelationshipType } from '../../types/relationship.js';
import type { UseCaseGraphBuilder } from './use-case-graph-builder.js';

type ResolvedImport = {
  fileName: string;
  filePath: string;
  node: CleanNode;
};

export interface ImportGraphResult {
  crossUseCaseEdges: [CleanNode, CleanNode][][];
  crossUseCaseFiles: Set<string>;
}

/** Adds import relationships and connected external files to use-case graphs. */
export class ImportGraphBuilder {
  constructor(
    private readonly fileAccess: Pick<FileAccessInterface, 'getFileImports'>,
    private readonly useCaseGraphBuilder: Pick<
      UseCaseGraphBuilder,
      'belongsToOtherUseCase'
    >
  ) {}

  /**
   * Builds import edges for the provided graphs and tracks cross-use-case imports.
   * @param graphs Use-case graphs to enrich with import relationships.
   * @param internalFilePaths Internal file names and paths.
   * @param externalFilePaths External file names and paths.
   * @returns Cross-use-case edges and the paths of importing files.
   */
  async build(
    graphs: UseCaseGraph[],
    internalFilePaths: Map<string, string>,
    externalFilePaths: Map<string, string>
  ): Promise<ImportGraphResult> {
    const externalFileNames = [...externalFilePaths.keys()].map((name) =>
      (name.split('.').at(0) ?? '').toLowerCase()
    );
    const crossUseCaseEdges: [CleanNode, CleanNode][][] = [];
    const crossUseCaseFiles = new Set<string>();
    const externalFilesToUseCaseGraphs = new Map<string, Set<string>>();
    const externalFileRepresentative = new Map<string, string>();
    for (const filePath of externalFilePaths.values()) {
      externalFileRepresentative.set(filePath, filePath);
      externalFilesToUseCaseGraphs.set(filePath, new Set<string>());
    }
    const allEdges: [string, string, RelationshipType][] = [];
    const useCaseGraphNamesToGraph = new Map<string, UseCaseGraph>();
    for (const graph of graphs) {
      useCaseGraphNamesToGraph.set(graph.getName(), graph);
    }

    for (const graph of graphs) {
      crossUseCaseEdges.push([]);
      const useCaseFiles = [...graph.getFiles().keys()].map((name) =>
        (name.split('.').at(0) ?? '').toLowerCase()
      );

      // Snapshot the initial files so external files added below are not traversed here.
      for (const [, filePath] of [...graph.getFiles()]) {
        const fromNode = ImportGraphBuilder.resolveNode(filePath);
        if (!fromNode) continue;
        const imports = await this.fileAccess.getFileImports(filePath);
        for (const importPath of imports) {
          const target = this.resolveImportTarget(
            importPath.fileName,
            internalFilePaths,
            externalFilePaths
          );
          if (!target) continue;
          const toNode = target.node;
          const importFileNameLower = target.fileName
            .replace(/\.[^.]+$/, '')
            .toLowerCase();
          const targetIsShared =
            (fromNode === 'presenter' && toNode === 'viewModel') ||
            !this.useCaseGraphBuilder.belongsToOtherUseCase(
              target.filePath,
              graph.getName(),
              graphs
            );

          if (
            !targetIsShared &&
            !useCaseFiles.includes(importFileNameLower) &&
            !externalFileNames.includes(importFileNameLower)
          ) {
            crossUseCaseEdges[crossUseCaseEdges.length - 1].push([
              fromNode,
              toNode,
            ]);
            crossUseCaseFiles.add(filePath);
          } else {
            graph.setNodeNeighbour(fromNode, toNode);
            graph.setEdgeType(fromNode, toNode, importPath.relationshipType);
            if (externalFilePaths.get(target.fileName) === target.filePath) {
              graph.addFile(target.fileName, target.filePath);
              externalFilesToUseCaseGraphs
                .get(target.filePath)
                ?.add(graph.getName());
            }
          }
        }
      }
    }

    for (const [fileName, filePath] of externalFilePaths) {
      const fromNode = ImportGraphBuilder.resolveNode(filePath);
      if (!fromNode) continue;
      const imports = await this.fileAccess.getFileImports(filePath);

      // External files join only graphs they connect to, directly or transitively.
      for (const graph of graphs) {
        for (const importPath of imports) {
          for (const targetFileName of [...graph.getFiles().keys()]) {
            if (!internalFilePaths.has(targetFileName)) continue;
            const base = targetFileName.toLowerCase().replace(/\.[^.]+$/, '');
            if (!importPath.fileName.toLowerCase().includes(base)) continue;
            const importNode = ImportGraphBuilder.resolveNode(
              importPath.fileName
            );
            if (!importNode) continue;
            graph.setNodeNeighbour(fromNode, importNode);
            graph.setEdgeType(
              fromNode,
              importNode,
              importPath.relationshipType
            );
            graph.addFile(fileName, filePath);
            externalFilesToUseCaseGraphs.get(filePath)?.add(graph.getName());
          }
        }
      }

      for (const importPath of imports) {
        if (!ImportGraphBuilder.resolveNode(importPath.fileName)) continue;
        if (
          this.resolveImportToFileName(internalFilePaths, importPath.fileName)
        ) {
          continue;
        }
        const targetFileName = this.resolveImportToFileName(
          externalFilePaths,
          importPath.fileName
        );
        if (!targetFileName) continue;
        const toFilePath = externalFilePaths.get(targetFileName);
        if (!toFilePath) continue;
        allEdges.push([filePath, toFilePath, importPath.relationshipType]);
        this.unite(
          filePath,
          toFilePath,
          externalFileRepresentative,
          externalFilesToUseCaseGraphs
        );
      }
    }

    for (const [fromNodePath, toNodePath, relationshipType] of allEdges) {
      const representative = this.findRep(
        fromNodePath,
        externalFileRepresentative,
        externalFilesToUseCaseGraphs
      );
      const fromNode = ImportGraphBuilder.resolveNode(fromNodePath);
      const toNode = ImportGraphBuilder.resolveNode(toNodePath);
      if (!fromNode || !toNode) continue;
      for (const graphName of externalFilesToUseCaseGraphs.get(
        representative
      ) ?? []) {
        const graph = useCaseGraphNamesToGraph.get(graphName);
        graph?.addFile(fromNodePath.split('/').at(-1) ?? '', fromNodePath);
        graph?.addFile(toNodePath.split('/').at(-1) ?? '', toNodePath);
        graph?.setNodeNeighbour(fromNode, toNode);
        graph?.setEdgeType(fromNode, toNode, relationshipType);
      }
    }

    return { crossUseCaseEdges, crossUseCaseFiles };
  }

  /** Resolves a source path or import name to its Clean Architecture node. */
  static resolveNode(importPath: string): CleanNode | null {
    if (!importPath) {
      console.warn('resolveNode called with undefined/empty importPath');
      return null;
    }
    const normalizedPath = importPath.toLowerCase().replace(/_/g, '');
    if (
      normalizedPath.includes('viewmodel') ||
      normalizedPath.includes('viewmanager')
    )
      return 'viewModel';
    if (normalizedPath.includes('view')) return 'view';
    if (normalizedPath.includes('database')) return 'database';
    if (
      normalizedPath.includes('entity') ||
      normalizedPath.includes('entities')
    )
      return 'entities';
    if (
      normalizedPath.includes('accessinterface') ||
      normalizedPath.includes('accessobject')
    )
      return 'dataAccessInterface';
    if (normalizedPath.includes('access')) return 'dataAccess';
    if (normalizedPath.includes('controller')) return 'controller';
    if (normalizedPath.includes('presenter')) return 'presenter';
    if (
      normalizedPath.includes('inputboundary') ||
      normalizedPath.includes('inputdataboundary')
    )
      return 'inputBoundary';
    if (normalizedPath.includes('inputdata')) return 'inputData';
    if (
      normalizedPath.includes('outputboundary') ||
      normalizedPath.includes('outputdataboundary')
    )
      return 'outputBoundary';
    if (normalizedPath.includes('outputdata')) return 'outputData';
    if (normalizedPath.includes('interactor')) return 'useCaseInteractor';
    return null;
  }

  /** Finds the longest matching file basename in a file-path map. */
  private resolveImportToFileName(
    filePaths: Map<string, string>,
    importPath: string
  ): string | undefined {
    const entries = [...filePaths.entries()].sort(
      (a, b) => b[0].length - a[0].length
    );
    for (const [fileName] of entries) {
      const baseName = fileName.toLowerCase().replace(/\.[^.]+$/, '');
      if (baseName && importPath.toLowerCase().includes(baseName)) {
        return fileName;
      }
    }
    return undefined;
  }

  /** Resolves an import against internal files first, then external files. */
  private resolveImportTarget(
    importPath: string,
    internalFilePaths: Map<string, string>,
    externalFilePaths: Map<string, string>
  ): ResolvedImport | null {
    for (const filePaths of [internalFilePaths, externalFilePaths]) {
      const fileName = this.resolveImportToFileName(filePaths, importPath);
      if (!fileName) continue;
      const filePath = filePaths.get(fileName);
      if (!filePath) continue;
      const node = ImportGraphBuilder.resolveNode(filePath);
      if (node) return { fileName, filePath, node };
    }
    return null;
  }

  /** Finds the representative path for an external-file component. */
  private findRep(
    filePath: string,
    representatives: Map<string, string>,
    fileUseCases: Map<string, Set<string>>
  ): string {
    const representative = representatives.get(filePath);
    if (!representative || representative === filePath) return filePath;
    const representativeUseCases =
      fileUseCases.get(representative) ?? new Set();
    const fileUseCasesSet = fileUseCases.get(filePath) ?? new Set();
    fileUseCases.set(
      representative,
      new Set([...representativeUseCases, ...fileUseCasesSet])
    );
    return this.findRep(representative, representatives, fileUseCases);
  }

  /** Joins two connected external files and merges their associated use cases. */
  private unite(
    firstPath: string,
    secondPath: string,
    representatives: Map<string, string>,
    fileUseCases: Map<string, Set<string>>
  ): void {
    const firstRepresentative = this.findRep(
      firstPath,
      representatives,
      fileUseCases
    );
    const secondRepresentative = this.findRep(
      secondPath,
      representatives,
      fileUseCases
    );
    if (firstRepresentative === secondRepresentative) return;
    representatives.set(firstRepresentative, secondRepresentative);
    const firstUseCases = fileUseCases.get(firstRepresentative) ?? new Set();
    const secondUseCases = fileUseCases.get(secondRepresentative) ?? new Set();
    fileUseCases.set(
      secondRepresentative,
      new Set([...firstUseCases, ...secondUseCases])
    );
  }
}
