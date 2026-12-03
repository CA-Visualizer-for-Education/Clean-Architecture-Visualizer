import type { CleanArchInfoAccessInterface } from '../../data_access/cleanArchInfoAccessInterface.js';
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
import type { GraphVerificationInputBoundary } from './graphVerificationInputBoundary.js';
import type { GraphVerificationInputData } from './graphVerificationInputData.js';
import type { GraphVerificationOutputBoundary } from './graphVerificationOutputBoundary.js';
import { GraphVerificationOutputData } from './graphVerificationOutputData.js';
import { ImportGraphBuilder } from './import-graph-builder.js';
import { SourceFileDiscovery } from './source-file-discovery.js';
import { UseCaseGraphBuilder } from './use-case-graph-builder.js';

export class GraphVerificationInteractor
  implements GraphVerificationInputBoundary
{
  // Paths are defined as <File Name, File Path>
  private readonly internalFilePaths = new Map<string, string>();
  private readonly externalFilePaths = new Map<string, string>();
  private readonly sourceFileDiscovery: SourceFileDiscovery;
  private readonly useCaseGraphBuilder: UseCaseGraphBuilder;
  private readonly importGraphBuilder: ImportGraphBuilder;

  private crossUseCaseEdges: [CleanNode, CleanNode][][] = [];
  private crossUseCaseFiles = new Set<string>();
  private outputData: GraphVerificationOutputData;

  constructor(
    private readonly fileAccess: FileAccessInterface,
    private readonly cleanArchInfoAccess: CleanArchInfoAccessInterface,
    private readonly db: SessionDbAccessInterface,
    private readonly presenter: GraphVerificationOutputBoundary,
    private readonly useCaseGraphList: UseCaseGraph[] = [],
    outputData: GraphVerificationOutputData = new GraphVerificationOutputData()
  ) {
    this.outputData = outputData;
    this.sourceFileDiscovery = new SourceFileDiscovery(fileAccess);
    this.useCaseGraphBuilder = new UseCaseGraphBuilder(fileAccess);
    this.importGraphBuilder = new ImportGraphBuilder(
      fileAccess,
      this.useCaseGraphBuilder
    );
  }

  async execute(inputData: GraphVerificationInputData): Promise<void> {
    // restart db
    this.db.resetDb();
    const formatForCli = inputData.isToCommandLine();

    // main use case logic
    await this.buildFilePaths();
    this.useCaseGraphList.push(
      ...(await this.useCaseGraphBuilder.build(this.internalFilePaths))
    );
    await this.developOutNeighbours();
    await this.verifyOutNeighbours();
    await this.populateDatabase();

    // Paths are defined as <File Name, File Path>
    if (formatForCli) {
      this.prepareOutput();
      this.presenter.prepareSuccessView();
    }
  }

  /**
   * Build the file paths for internal and external directories. With keys representing file names and
   * values being their respective file paths.
   */
  private async buildFilePaths(): Promise<void> {
    const discoveredFiles = await this.sourceFileDiscovery.discover();
    for (const [fileName, filePath] of discoveredFiles.internalFilePaths) {
      this.internalFilePaths.set(fileName, filePath);
    }
    for (const [fileName, filePath] of discoveredFiles.externalFilePaths) {
      this.externalFilePaths.set(fileName, filePath);
    }
  }

  /**
   * Delegates import traversal and retains cross-use-case diagnostics.
   */
  private async developOutNeighbours(): Promise<void> {
    const result = await this.importGraphBuilder.build(
      this.useCaseGraphList,
      this.internalFilePaths,
      this.externalFilePaths
    );
    this.crossUseCaseEdges = result.crossUseCaseEdges;
    this.crossUseCaseFiles = result.crossUseCaseFiles;
  }

  /**
   * Resolve a path to its Clean Architecture node for session projection.
   * @param importPath Path or import name to classify.
   * @returns The matching node, or null if the path does not identify one.
   */
  private resolveNode(importPath: string): CleanNode | null {
    return ImportGraphBuilder.resolveNode(importPath);
  }

  /**
   * Given an import path, decide which layer this directory belongs to.
   * @param importPath the path to a file.
   * @returns
   */
  private resolveLayer(importPath: string): CleanLayer | undefined {
    importPath = importPath.toLowerCase().replace(/_/g, '');
    if (importPath.includes('viewmodel') || importPath.includes('viewmanager'))
      return 'interfaceAdapters'; // must be verified before 'view'
    if (importPath.includes('view')) return 'frameworksAndDrivers';
    if (importPath.includes('database')) return 'frameworksAndDrivers';
    // if (importPath.includes('entities')) return 'enterpriseBusinessRules';
    if (importPath.includes('entity') || importPath.includes('entities'))
      return 'enterpriseBusinessRules';
    if (
      importPath.includes('accessinterface') ||
      importPath.includes('accessobject')
    )
      return 'applicationBusinessRules'; // must be verified before 'dataAccess'
    if (importPath.includes('access')) return 'frameworksAndDrivers';
    if (importPath.includes('controller')) return 'interfaceAdapters';
    if (importPath.includes('presenter')) return 'interfaceAdapters';
    if (importPath.includes('inputboundary')) return 'applicationBusinessRules';
    if (importPath.includes('inputdata')) return 'applicationBusinessRules';
    if (importPath.includes('outputboundary'))
      return 'applicationBusinessRules';
    if (importPath.includes('outputdata')) return 'applicationBusinessRules';
    if (importPath.includes('interactor')) return 'applicationBusinessRules';
  }

  /**
   * Verify that a usecase's outneighbours are allowed by Clean Architecture.
   */
  private async verifyOutNeighbours(): Promise<void> {
    const validMap = await this.cleanArchInfoAccess.getValidOutNeighbours();

    for (const graph of this.useCaseGraphList) {
      for (const node of Object.keys(validMap) as CleanNode[]) {
        const actualNeighbours = graph.getNodeNeighbours(node);
        const validNeighbours = validMap[node];

        for (const neighbour of actualNeighbours) {
          if (!validNeighbours.includes(neighbour)) {
            graph.setViolation([node, neighbour]);
          }
        }
      }
    }
  }

  /**
   * Build a list of FileStorage objects from a file path map.
   * @param fileMap a map of file name to file path.
   * @returns a list of FileStorage objects.
   */
  private buildFileStorageList(fileMap: Map<string, string>): FileStorage[] {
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

  /**
   * Helper function to return the fileType based on the filePath
   */
  private determineFileType(
    filePath: string
  ): 'java' | 'python' | 'javascript' | 'typescript' | 'unknown' {
    if (filePath.endsWith('.java')) return 'java';
    if (filePath.endsWith('.py')) return 'python';
    if (filePath.endsWith('.js') || filePath.endsWith('.jsx'))
      return 'javascript';
    if (filePath.endsWith('.ts') || filePath.endsWith('.tsx'))
      return 'typescript';
    return 'unknown';
  }

  private buildNodeStorageList(files: FileStorage[]): NodeStorage[] {
    const result: NodeStorage[] = [];
    const seenIds = new Set<string>();

    // Go over every use case graph and every one of its files
    // Add it to the list of nodes
    for (const uc of this.useCaseGraphList) {
      // Get all violation nodes
      // There shouldn't be any violation nodes missing since violation nodes are
      // derived from violation edges and violation edges come from edges between
      // nodes that exist in and belong to the graph
      const violationNodes = new Set<CleanNode>();
      for (const [from, to] of uc.getViolationEdges()) {
        violationNodes.add(from);
        violationNodes.add(to);
      }
      const nodeTypesSeen = new Set<CleanNode>();
      for (const filePath of uc.getFiles().values()) {
        const nodeType = this.resolveNode(filePath);
        nodeTypesSeen.add(nodeType as CleanNode);
        seenIds.add(filePath);
        // We get the file name and if it is an external file, we add it to list of files to add later
        // If it doesn't have the external file yet, set it and move on
        // If it does, we only change it if it doesn't have a violation yet
        // If an external file is a violation in at least one use case, we will make it a violation everywhere
        result.push({
          id: `${filePath}-${uc.getName()}`,
          filePath: filePath,
          type: nodeType as CleanNode,
          layer: this.resolveLayerFromNode(nodeType as CleanNode),
          status:
            violationNodes.has(nodeType as CleanNode) ||
            this.crossUseCaseFiles.has(filePath)
              ? 'VIOLATION'
              : 'VALID',
        });
      }

      // Make a node storage for all missing nodes
      // Missing nodes aren't imported and don't import anything
      // Is it missing if the file exists?
      // In this case, a missing node is one that just doesn't appear at all.
      // If a file has no imports/is not imported, it will appear, just have no edges
      // Consider the idea that if a node has no imports/is not imported, mark it as a violation
      for (const missingNode of uc.getMissingNodes()) {
        if (!nodeTypesSeen.has(missingNode)) {
          result.push({
            id: `missing-${missingNode}-${uc.getName()}`,
            type: missingNode,
            layer: this.resolveLayerFromNode(missingNode),
            status: 'MISSING',
          });
        }
      }
    }

    // This is what happens if a file exists, but is not linked to a use case
    // seenIds contain the file paths. If we have seen a filePath, it must belong
    // to a use case. If not, then it goes in this loop.
    for (const file of files) {
      const id = file.filePath;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      result.push({
        id,
        filePath: file.filePath,
        type: file.node,
        layer: file.layer,
        status: 'VALID',
      });
    }

    return result;
  }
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

  /**
   * Build a deduplicated list of EdgeStorage objects from all use case graphs.
   * Edges that appear in a use case's violationEdges are marked INCORRECT_DEPENDENCY,
   * all others are VALID.
   */
  private buildEdgeStorageList(): EdgeStorage[] {
    const result: EdgeStorage[] = [];
    const seenEdges = new Map<string, EdgeStorage>();

    for (const uc of this.useCaseGraphList) {
      const violationSet = new Set<string>(
        uc.getViolationEdges().map(([from, to]) => `${from}->${to}`)
      );

      const neighbourMap = uc.getNeighbourMap();
      for (const [fromNode, neighbours] of Object.entries(neighbourMap) as [
        CleanNode,
        CleanNode[],
      ][]) {
        for (const toNode of neighbours) {
          const id = `${fromNode}->${toNode}`;
          const type = this.relationshipTypeToEdgeType(
            uc.getEdgeType(fromNode, toNode)
          );

          // Edges are shared across use cases, so an implements relationship
          // found in any use case should not be hidden by a plain dependency
          // found in an earlier one.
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
            status: violationSet.has(id) ? 'INCORRECT_DEPENDENCY' : 'VALID',
          };
          seenEdges.set(id, edge);
          result.push(edge);
        }
      }
    }

    return result;
  }

  /**
   * Fallback layer resolution by node type, for missing nodes that have no matching file.
   */
  private resolveLayerFromNode(node: CleanNode): CleanLayer {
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

  private async populateDatabase(): Promise<void> {
    const totalUseCases = this.useCaseGraphList.length;
    let violationCount = 0;

    this.useCaseGraphList.forEach((useCase) => {
      violationCount += useCase.getViolationCount();
    });

    const files: FileStorage[] = [
      ...this.buildFileStorageList(this.internalFilePaths),
      ...this.buildFileStorageList(this.externalFilePaths),
    ];
    const nodes: NodeStorage[] = this.buildNodeStorageList(files);
    const edges: EdgeStorage[] = this.buildEdgeStorageList();

    this.db.setNumUseCases(totalUseCases);
    this.db.setNumViolations(violationCount);
    this.db.setUseCases(this.useCaseGraphList, files);
    this.db.setNodes(nodes);
    this.db.setEdges(edges);
    this.db.setProjectName(await this.fileAccess.getProjectName());
  }

  private prepareOutput(): void {
    const lines: string[] = [];
    const lineColours: boolean[] = [];

    let useCaseIndex = 0;
    for (const graph of this.useCaseGraphList) {
      const violations = graph.getViolationEdges();
      const hasViolations =
        violations.length > 0 ||
        this.crossUseCaseEdges[useCaseIndex].length > 0;
      const prefix = hasViolations ? '✗' : '✓';

      lines.push(`${prefix} ${graph.getName()}`);
      lineColours.push(!hasViolations);

      if (hasViolations) {
        for (const [from, to] of this.crossUseCaseEdges[useCaseIndex]) {
          lines.push(`    ${from} → ${to} (external)`);
          lineColours.push(false);
        }
        for (const [from, to] of violations) {
          lines.push(`    ${from} → ${to}`);
          lineColours.push(false);
        }
      }
      useCaseIndex++;
    }
    this.outputData.setOutputData(lines, lineColours);
  }
  getCrossUseCaseEdges(): [CleanNode, CleanNode][][] {
    return structuredClone(this.crossUseCaseEdges);
  }
}
