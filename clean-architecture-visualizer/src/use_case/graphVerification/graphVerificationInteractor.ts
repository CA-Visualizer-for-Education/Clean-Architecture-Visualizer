import type { CleanArchInfoAccessInterface } from '../../data_access/cleanArchInfoAccessInterface.js';
import type { FileAccessInterface } from '../../data_access/fileAccessInterface.js';
import type { SessionDbAccessInterface } from '../../data_access/sessionDBAccessInterface.js';
import type { UseCaseGraph } from '../../entity/useCaseGraph.js';
import type { CleanLayer } from '../../types/clean-layer.js';
import type { CleanNode } from '../../types/cleanNode.js';
import type {
  EdgeStorage,
  FileStorage,
  NodeStorage,
} from '../../types/sessionData.js';
import { ArchitectureRuleVerifier } from './architecture-rule-verifier.js';
import type { GraphVerificationInputBoundary } from './graphVerificationInputBoundary.js';
import type { GraphVerificationInputData } from './graphVerificationInputData.js';
import type { GraphVerificationOutputBoundary } from './graphVerificationOutputBoundary.js';
import { GraphVerificationOutputData } from './graphVerificationOutputData.js';
import { ImportGraphBuilder } from './import-graph-builder.js';
import { SessionDataProjector } from './session-data-projector.js';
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
  private readonly architectureRuleVerifier: ArchitectureRuleVerifier;
  private readonly sessionDataProjector: SessionDataProjector;

  private crossUseCaseEdges: [CleanNode, CleanNode][][] = [];
  private crossUseCaseFiles = new Set<string>();
  private outputData: GraphVerificationOutputData;

  constructor(
    private readonly fileAccess: FileAccessInterface,
    cleanArchInfoAccess: CleanArchInfoAccessInterface,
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
    this.architectureRuleVerifier = new ArchitectureRuleVerifier(
      cleanArchInfoAccess
    );
    this.sessionDataProjector = new SessionDataProjector(fileAccess, db);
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
    await this.architectureRuleVerifier.verify(this.useCaseGraphList);
    await this.sessionDataProjector.project(
      this.useCaseGraphList,
      this.internalFilePaths,
      this.externalFilePaths,
      this.crossUseCaseFiles
    );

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

  resolveLayer(importPath: string): CleanLayer | undefined {
    return this.sessionDataProjector.resolveLayer(importPath);
  }

  resolveNode(importPath: string): CleanNode | null {
    return this.sessionDataProjector.resolveNode(importPath);
  }

  buildFileStorageList(fileMap: Map<string, string>): FileStorage[] {
    return this.sessionDataProjector.buildFileStorageList(fileMap);
  }

  buildNodeStorageList(files: FileStorage[]): NodeStorage[] {
    return this.sessionDataProjector.buildNodeStorageList(
      files,
      this.useCaseGraphList,
      this.crossUseCaseFiles
    );
  }

  buildEdgeStorageList(): EdgeStorage[] {
    return this.sessionDataProjector.buildEdgeStorageList(this.useCaseGraphList);
  }

  async populateDatabase(): Promise<void> {
    await this.projectSessionData();
  }

  async projectSessionData(): Promise<void> {
    await this.sessionDataProjector.project(
      this.useCaseGraphList,
      this.internalFilePaths,
      this.externalFilePaths,
      this.crossUseCaseFiles
    );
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
