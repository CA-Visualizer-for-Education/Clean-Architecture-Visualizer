import type { FileAccessInterface } from '../../data_access/fileAccessInterface.js';
import type { SessionDbAccessInterface } from '../../data_access/sessionDBAccessInterface.js';
import type { UseCaseGraph } from '../../entity/useCaseGraph.js';
import type { CleanLayer } from '../../types/clean-layer.js';
import type { CleanNode } from '../../types/cleanNode.js';
import type { RelationshipType } from '../../types/relationship.js';
import type {
  EdgeStorage,
  FileStorage,
  NodeStorage,
} from '../../types/sessionData.js';

/** Resolves graph state and file paths into the session database projection. */
export class SessionDataProjector {
  constructor(
    private readonly fileAccess: Pick<FileAccessInterface, 'getProjectName'>,
    private readonly db: Pick<
      SessionDbAccessInterface,
      | 'setNumUseCases'
      | 'setNumViolations'
      | 'setUseCases'
      | 'setNodes'
      | 'setEdges'
      | 'setProjectName'
    >
  ) {}

  async project(
    graphs: UseCaseGraph[],
    internalFilePaths: Map<string, string> = new Map(),
    externalFilePaths: Map<string, string> = new Map(),
    crossUseCaseFiles: Set<string> = new Set()
  ): Promise<void> {
    let violationCount = 0;
    for (const graph of graphs) {
      violationCount += graph.getViolationCount();
    }

    const files: FileStorage[] = [
      ...this.buildFileStorageList(internalFilePaths),
      ...this.buildFileStorageList(externalFilePaths),
    ];

    this.db.setNumUseCases(graphs.length);
    this.db.setNumViolations(violationCount);
    this.db.setUseCases(graphs, files);
    this.db.setNodes(this.buildNodeStorageList(files, graphs, crossUseCaseFiles));
    this.db.setEdges(this.buildEdgeStorageList(graphs));
    this.db.setProjectName(await this.fileAccess.getProjectName());
  }

  buildFileStorageList(fileMap: Map<string, string>): FileStorage[] {
    const result: FileStorage[] = [];

    for (const [, filePath] of fileMap) {
      const node = this.resolveNode(filePath);
      const layer = this.resolveLayer(filePath);
      if (!node || !layer) continue;

      result.push({
        filePath,
        fileType: this.determineFileType(filePath),
        layer,
        node,
      });
    }

    return result;
  }

  buildNodeStorageList(
    files: FileStorage[],
    graphs: UseCaseGraph[],
    crossUseCaseFiles: Set<string> = new Set()
  ): NodeStorage[] {
    const result: NodeStorage[] = [];
    const seenIds = new Set<string>();

    for (const graph of graphs) {
      const violationNodes = new Set<CleanNode>();
      for (const [from, to] of graph.getViolationEdges()) {
        violationNodes.add(from);
        violationNodes.add(to);
      }

      const nodeTypesSeen = new Set<CleanNode>();
      for (const filePath of graph.getFiles().values()) {
        const nodeType = this.resolveNode(filePath);
        if (!nodeType) continue;

        nodeTypesSeen.add(nodeType);
        seenIds.add(filePath);

        // If a file is in violation or is a cross-use-case file, mark it as such.
        result.push({
          id: `${filePath}-${graph.getName()}`,
          filePath,
          type: nodeType,
          layer: this.resolveLayerFromNode(nodeType),
          status:
            violationNodes.has(nodeType) || crossUseCaseFiles.has(filePath)
              ? 'VIOLATION'
              : 'VALID',
        });
      }

      for (const missingNode of graph.getMissingNodes()) {
        if (!nodeTypesSeen.has(missingNode)) {
          result.push({
            id: `missing-${missingNode}-${graph.getName()}`,
            type: missingNode,
            layer: this.resolveLayerFromNode(missingNode),
            status: 'MISSING',
          });
        }
      }
    }

    for (const file of files) {
      if (seenIds.has(file.filePath)) continue;
      seenIds.add(file.filePath);

      result.push({
        id: file.filePath,
        filePath: file.filePath,
        type: file.node,
        layer: file.layer,
        status: 'VALID',
      });
    }

    return result;
  }

  /**
   * Build a de-duplicated list of edges from the use-case graphs, 
   * marking violations and cross-use-case edges.
   * @param graphs 
   * @returns 
   */
  buildEdgeStorageList(graphs: UseCaseGraph[]): EdgeStorage[] {
    const result: EdgeStorage[] = [];
    const seenEdges = new Map<string, EdgeStorage>();

    for (const graph of graphs) {
      const violationSet = new Set<string>(
        graph.getViolationEdges().map(([from, to]) => `${from}->${to}`)
      );

      for (const [fromNode, neighbours] of Object.entries(
        graph.getNeighbourMap()
      ) as [CleanNode, CleanNode[]][]) {
        for (const toNode of neighbours) {
          const id = `${fromNode}->${toNode}`;
          const type = this.relationshipTypeToEdgeType(
            graph.getEdgeType(fromNode, toNode)
          );

          // If an edge has already been seen, we only update its type if the new type is IMPLEMENTS.
          const seen = seenEdges.get(id);
          if (seen) {
            if (type === 'IMPLEMENTS') seen.type = 'IMPLEMENTS';
            continue;
          }

          const edge: EdgeStorage = {
            id,
            source: fromNode,
            target: toNode,
            type,
            status: violationSet.has(id)
              ? 'INCORRECT_DEPENDENCY'
              : 'VALID',
          };
          seenEdges.set(id, edge);
          result.push(edge);
        }
      }
    }

    return result;
  }

  /**
   * Resolve a path to its Clean Architecture node for session projection.
   * @param importPath Path or import name to classify.
   * @returns The matching node, or null if the path does not match any known node.
   */
  resolveNode(importPath: string): CleanNode | null {
    const lowerPath = importPath.toLowerCase().replace(/\\/g, '/');
    if (lowerPath.includes('viewmodel')) return 'viewModel';
    if (lowerPath.includes('presenter')) return 'presenter';
    if (lowerPath.includes('view')) return 'view';
    if (lowerPath.includes('database')) return 'database';
    if (lowerPath.includes('controller')) return 'controller';
    if (
      lowerPath.includes('inputboundary') ||
      lowerPath.includes('inputdataboundary')
    ) {
      return 'inputBoundary';
    }
    if (lowerPath.includes('inputdata')) return 'inputData';
    if (
      lowerPath.includes('outputboundary') ||
      lowerPath.includes('outputdataboundary')
    ) {
      return 'outputBoundary';
    }
    if (lowerPath.includes('outputdata')) return 'outputData';
    if (lowerPath.includes('interactor')) return 'useCaseInteractor';
    if (
      lowerPath.includes('accessinterface') ||
      lowerPath.includes('accessobject')
    ) {
      return 'dataAccessInterface';
    }
    if (lowerPath.includes('access')) return 'dataAccess';
    if (lowerPath.includes('entities') || lowerPath.includes('entity')) {
      return 'entities';
    }
    return null;
  }

  /**
   * Decide which layer this directory belongs to given an imported path. 
   * This is a best-effort guess based on the path's name and may not be accurate.
   * @param importPath The path of the imported file to classify.
   * @returns The Clean Architecture layer that the path belongs to, or undefined if it cannot be determined.
   */
  resolveLayer(importPath: string): CleanLayer | undefined {
    const lowerPath = importPath.toLowerCase().replace(/_/g, '');
    if (lowerPath.includes('viewmodel') || lowerPath.includes('viewmanager')) {
      return 'interfaceAdapters';
    }
    if (lowerPath.includes('view')) return 'frameworksAndDrivers';
    if (lowerPath.includes('database')) return 'frameworksAndDrivers';
    if (lowerPath.includes('entity') || lowerPath.includes('entities')) {
      return 'enterpriseBusinessRules';
    }
    if (
      lowerPath.includes('accessinterface') ||
      lowerPath.includes('accessobject')
    ) {
      return 'applicationBusinessRules';
    }
    if (lowerPath.includes('access')) return 'frameworksAndDrivers';
    if (lowerPath.includes('controller')) return 'interfaceAdapters';
    if (lowerPath.includes('presenter')) return 'interfaceAdapters';
    if (
      lowerPath.includes('inputboundary') ||
      lowerPath.includes('inputdataboundary')
    ) {
      return 'applicationBusinessRules';
    }
    if (lowerPath.includes('inputdata')) return 'applicationBusinessRules';
    if (
      lowerPath.includes('outputboundary') ||
      lowerPath.includes('outputdataboundary')
    ) {
      return 'applicationBusinessRules';
    }
    if (lowerPath.includes('outputdata')) return 'applicationBusinessRules';
    if (lowerPath.includes('interactor')) return 'applicationBusinessRules';
  }

  /**
   * Resolve a Clean Architecture layer for missing nodes that cannot be determined by their path.
   * @param node The node type to resolve a layer for.
   * @returns The Clean Architecture layer that the node belongs to, or undefined if it cannot be determined.
   */
  resolveLayerFromNode(node: CleanNode): CleanLayer {
    switch (node) {
      case 'controller':
      case 'presenter':
      case 'viewModel':
        return 'interfaceAdapters';
      case 'view':
      case 'database':
      case 'dataAccess':
        return 'frameworksAndDrivers';
      case 'inputBoundary':
      case 'inputData':
      case 'outputBoundary':
      case 'outputData':
      case 'useCaseInteractor':
      case 'dataAccessInterface':
        return 'applicationBusinessRules';
      case 'entities':
        return 'enterpriseBusinessRules';
    }
  }

  /**
   * Determine the type of a file based on its path.
   * @param filePath The path of the file to determine the type of.
   * @returns The type of the file, or 'unknown' if it cannot be determined.
   */
  private determineFileType(
    filePath: string
  ): 'java' | 'python' | 'javascript' | 'typescript' | 'unknown' {
    if (filePath.endsWith('.java')) return 'java';
    if (filePath.endsWith('.py')) return 'python';
    if (filePath.endsWith('.js') || filePath.endsWith('.jsx')) {
      return 'javascript';
    }
    if (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) {
      return 'typescript';
    }
    return 'unknown';
  }

  /**
   * Convert a relationship type to an edge type.
   */
  private relationshipTypeToEdgeType(
    relationshipType: RelationshipType
  ): 'DEPENDENCY' | 'IMPLEMENTS' {
    switch (relationshipType) {
      case 'implements':
      case 'extends':
        return 'IMPLEMENTS';
      case 'dependency':
        return 'DEPENDENCY';
    }
  }
}
