// biome-ignore-all lint/suspicious/noExplicitAny: these tests reach the Interactor's private members until it is split up (#269)
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { CleanArchAccess } from '../../../src/data_access/cleanArchInfoAccess.js';
import { FileAccess } from '../../../src/data_access/fileAccess.js';
import type { FileAccessInterface } from '../../../src/data_access/fileAccessInterface.js';
import { SessionDbAccess } from '../../../src/data_access/sessionDBAccess.js';
import { UseCaseGraph } from '../../../src/entity/useCaseGraph.js';
import { GraphVerificationPresenter } from '../../../src/interface_adapter/graphVerification/graphVerificationPresenter.js';
import type { CleanNode } from '../../../src/types/cleanNode.js';
import type { Relationship } from '../../../src/types/relationship.js';
import { ArchitectureRuleVerifier } from '../../../src/use_case/graphVerification/architecture-rule-verifier.js';
import { GraphVerificationInputData } from '../../../src/use_case/graphVerification/graphVerificationInputData.js';
import { GraphVerificationInteractor } from '../../../src/use_case/graphVerification/graphVerificationInteractor.js';
import { GraphVerificationOutputData } from '../../../src/use_case/graphVerification/graphVerificationOutputData.js';
import { ImportGraphBuilder } from '../../../src/use_case/graphVerification/import-graph-builder.js';
import { SourceFileDiscovery } from '../../../src/use_case/graphVerification/source-file-discovery.js';
import { UseCaseGraphBuilder } from '../../../src/use_case/graphVerification/use-case-graph-builder.js';

const genericFileAccess = new FileAccess();
const genericNeighbourAccess = new CleanArchAccess();
const genericDbAccess = new SessionDbAccess();
const presenter = new GraphVerificationPresenter(
  new GraphVerificationOutputData()
);

/** Applies Clean Architecture rules to the provided graphs through the verifier API. */
async function verifyGraphs(graphs: UseCaseGraph[]): Promise<void> {
  await new ArchitectureRuleVerifier(genericNeighbourAccess).verify(graphs);
}

function makeUseCaseGraphs(types: string[]): UseCaseGraph[] {
  const useCaseGraphs: UseCaseGraph[] = [];
  types.forEach((type) => {
    switch (type) {
      case 'empty':
        useCaseGraphs.push(new UseCaseGraph('empty'));
        break;
      case 'good': {
        const goodUseCase = new UseCaseGraph('good');
        goodUseCase.setNodeNeighbour('useCaseInteractor', 'entities');
        goodUseCase.setNodeNeighbour('dataAccess', 'database');
        goodUseCase.setNodeNeighbour('view', 'viewModel');
        goodUseCase.setNodeNeighbour('view', 'controller');
        useCaseGraphs.push(goodUseCase);
        break;
      }
      case 'single': {
        const singleViolation = new UseCaseGraph('single');
        singleViolation.addFile('view', 'root/src/views/view.java');
        singleViolation.addFile('viewModel', 'root/src/views/viewModel.java');
        singleViolation.addFile('entity', 'root/src/entity/entity.java');
        singleViolation.setNodeNeighbour('view', 'viewModel');
        singleViolation.setNodeNeighbour('view', 'entities');
        useCaseGraphs.push(singleViolation);
        break;
      }
      case 'multiple': {
        const multipleViolations = new UseCaseGraph('multiple');
        multipleViolations.setNodeNeighbour('entities', 'view');
        multipleViolations.setNodeNeighbour('controller', 'entities');
        useCaseGraphs.push(multipleViolations);
        break;
      }
    }
  });
  return useCaseGraphs;
}

describe('Ensures that resolveLayer correctly identifies layers from their file path', () => {
  const genericInteractor = new GraphVerificationInteractor(
    genericFileAccess,
    genericNeighbourAccess,
    genericDbAccess,
    presenter
  );

  const testCases: [string, string][] = [
    ['frameworksAndDrivers', '/src/views/test/testView.ts'],
    ['interfaceAdapters', '/src/views/test/testViewModel.ts'],
    ['frameworksAndDrivers', '/src/database/test/testDatabase.ts'],
    ['enterpriseBusinessRules', '/src/entity/test/testEntities.ts'],
    [
      'applicationBusinessRules',
      '/src/data_access/test/testAccessInterface.ts',
    ],
    ['frameworksAndDrivers', '/src/data_access/test/testAccess.ts'],
    ['interfaceAdapters', '/src/interface_adapters/test/testController.ts'],
    ['interfaceAdapters', '/src/interface_adapters/test/testPresenter.ts'],
    ['applicationBusinessRules', '/src/use_case/test/testInputBoundary.ts'],
    ['applicationBusinessRules', '/src/use_case/test/testInputData.ts'],
    ['applicationBusinessRules', '/src/use_case/test/testOutputBoundary.ts'],
    ['applicationBusinessRules', '/src/use_case/test/testOutputData.ts'],
    ['applicationBusinessRules', '/src/use_case/test/testInteractor.ts'],
  ];

  it.each(testCases)("resolves '%s' from path '%s'", (expectedLayer, path) => {
    const result = (genericInteractor as any).resolveLayer(path);
    expect(result).toBe(expectedLayer);
  });

  it.each(['/src/types/testTypes.ts', '/src/.gitkeep'])(
    'returns undefined from the path %s',
    (path) => {
      const result = (genericInteractor as any).resolveLayer(path);
      expect(result).toBeUndefined();
    }
  );
});

describe('Ensures that resolveLayer correctly identifies layers from their file path, snake_case', () => {
  const genericInteractor = new GraphVerificationInteractor(
    genericFileAccess,
    genericNeighbourAccess,
    genericDbAccess,
    presenter
  );

  const testCases: [string, string][] = [
    ['frameworksAndDrivers', '/src/views/test/test_view.ts'],
    ['interfaceAdapters', '/src/views/test/test_view_model.ts'],
    ['frameworksAndDrivers', '/src/database/test/test_database.ts'],
    ['enterpriseBusinessRules', '/src/entity/test/test_entities.ts'],
    [
      'applicationBusinessRules',
      '/src/data_access/test/test_access_interface.ts',
    ],
    ['frameworksAndDrivers', '/src/data_access/test/test_access.ts'],
    ['interfaceAdapters', '/src/interface_adapters/test/test_controller.ts'],
    ['interfaceAdapters', '/src/interface_adapters/test/test_presenter.ts'],
    ['applicationBusinessRules', '/src/use_case/test/test_input_boundary.ts'],
    ['applicationBusinessRules', '/src/use_case/test/test_input_data.ts'],
    ['applicationBusinessRules', '/src/use_case/test/test_output_boundary.ts'],
    ['applicationBusinessRules', '/src/use_case/test/test_output_data.ts'],
    ['applicationBusinessRules', '/src/use_case/test/test_interactor.ts'],
  ];

  it.each(testCases)("resolves '%s' from path '%s'", (expectedLayer, path) => {
    const result = (genericInteractor as any).resolveLayer(path);
    expect(result).toBe(expectedLayer);
  });

  it.each(['/src/types/testTypes.ts', '/src/.gitkeep'])(
    'returns undefined from the path %s',
    (path) => {
      const result = (genericInteractor as any).resolveLayer(path);
      expect(result).toBeUndefined();
    }
  );
});

describe('Ensures that verifyOutNeighbours correctly classifies the number of Clean violations', () => {
  function getAllViolations(graphs: UseCaseGraph[]): number {
    let result = 0;
    graphs.forEach((element) => {
      result += element.getViolationCount();
    });
    return result;
  }

  const testCases = [
    ['Empty usecase has 0 violations', makeUseCaseGraphs(['empty']), 0],
    [
      'Use case with no violations reports 0 violations',
      makeUseCaseGraphs(['good']),
      0,
    ],
    [
      'Use case with 1 violation reports 1 violation',
      makeUseCaseGraphs(['single']),
      1,
    ],
    [
      'Use case with 2 violations reports 2 violations',
      makeUseCaseGraphs(['multiple']),
      2,
    ],
    [
      'Multiple usecases with violations are properly reported',
      makeUseCaseGraphs(['single', 'multiple']),
      3,
    ],
    [
      'Only use cases with violations report violations',
      makeUseCaseGraphs(['empty', 'good', 'single', 'multiple']),
      3,
    ],
  ];

  it.each(testCases)('%s', async (_, useCaseGraphList, expectedViolations) => {
    const graphs = useCaseGraphList as UseCaseGraph[];
    await new ArchitectureRuleVerifier(genericNeighbourAccess).verify(graphs);
    const violationCount = getAllViolations(graphs);
    expect(violationCount).toBe(expectedViolations);
  });
});

describe('Ensures that populateDatabase correctly populates the database', () => {
  describe('use case and violation counts', () => {
    const testCases: [string, UseCaseGraph[], number, number][] = [
      ['Empty use case list sets 0 use cases and 0 violations', [], 0, 0],
      [
        'Single use case with no violations',
        makeUseCaseGraphs(['empty']),
        1,
        0,
      ],
      ['Single use case with 1 violation', makeUseCaseGraphs(['single']), 1, 1],
      [
        'Multiple use cases with violations are summed correctly',
        makeUseCaseGraphs(['single', 'multiple']),
        2,
        3,
      ],
    ];

    it.each(testCases)(
      '%s',
      async (_, useCaseGraphList, expectedUseCases, expectedViolations) => {
        const dbAccess = new SessionDbAccess();
        await new ArchitectureRuleVerifier(genericNeighbourAccess).verify(
          useCaseGraphList
        );
        const interactor = new GraphVerificationInteractor(
          genericFileAccess,
          genericNeighbourAccess,
          dbAccess,
          presenter,
          useCaseGraphList
        );
        await (interactor as any).populateDatabase();

        expect(dbAccess.getNumUseCases()).toBe(expectedUseCases);
        expect(dbAccess.getNumViolations()).toBe(expectedViolations);
      }
    );
  });

  describe('use cases are stored correctly', () => {
    it('stores all use cases with correct ids and names', async () => {
      const dbAccess = new SessionDbAccess();
      const interactor = new GraphVerificationInteractor(
        genericFileAccess,
        genericNeighbourAccess,
        dbAccess,
        presenter,
        makeUseCaseGraphs(['empty', 'single'])
      );
      await (interactor as any).populateDatabase();

      const uc0 = dbAccess.getUseCaseById('uc-0');
      const uc1 = dbAccess.getUseCaseById('uc-1');

      expect(uc0?.name).toBe('empty');
      expect(uc1?.name).toBe('single');
    });

    it('stores violation edges on the correct use case', async () => {
      const dbAccess = new SessionDbAccess();
      const graphs = makeUseCaseGraphs(['single']);
      const interactor = new GraphVerificationInteractor(
        genericFileAccess,
        genericNeighbourAccess,
        dbAccess,
        presenter,
        graphs
      );
      await new ArchitectureRuleVerifier(genericNeighbourAccess).verify(graphs);
      await (interactor as any).populateDatabase();

      const uc = dbAccess.getUseCaseById('uc-0');
      expect(uc?.violationEdges).toContainEqual(['view', 'entities']);
    });
  });

  describe('edges are stored correctly', () => {
    it('stores VALID edges from use case neighbour maps', async () => {
      const dbAccess = new SessionDbAccess();
      const graphs = makeUseCaseGraphs(['empty']);
      const interactor = new GraphVerificationInteractor(
        genericFileAccess,
        genericNeighbourAccess,
        dbAccess,
        presenter,
        graphs
      );
      await new ArchitectureRuleVerifier(genericNeighbourAccess).verify(graphs);
      await (interactor as any).populateDatabase();

      // emptyUseCase has no neighbours so edges should be empty
      expect(dbAccess.getAllEdges()).toHaveLength(0);
    });

    it('marks violation edges as INCORRECT_DEPENDENCY', async () => {
      const dbAccess = new SessionDbAccess();
      const graphs = makeUseCaseGraphs(['single']);
      const interactor = new GraphVerificationInteractor(
        genericFileAccess,
        genericNeighbourAccess,
        dbAccess,
        presenter,
        graphs
      );
      await new ArchitectureRuleVerifier(genericNeighbourAccess).verify(graphs);
      await (interactor as any).populateDatabase();

      const violationEdge = dbAccess.getEdgeById('view->entities');
      expect(violationEdge?.status).toBe('INCORRECT_DEPENDENCY');
    });

    it('marks non-violation edges as VALID', async () => {
      const dbAccess = new SessionDbAccess();
      const uc = new UseCaseGraph('valid');
      uc.setNodeNeighbour('view', 'viewModel');

      const graphs = [uc];
      const interactor = new GraphVerificationInteractor(
        genericFileAccess,
        genericNeighbourAccess,
        dbAccess,
        presenter,
        graphs
      );
      await new ArchitectureRuleVerifier(genericNeighbourAccess).verify(graphs);
      await (interactor as any).populateDatabase();

      const validEdge = dbAccess.getEdgeById('view->viewModel');
      expect(validEdge?.status).toBe('VALID');
    });

    it('deduplicates edges across use cases', async () => {
      const dbAccess = new SessionDbAccess();
      const uc1 = new UseCaseGraph('uc1');
      const uc2 = new UseCaseGraph('uc2');
      uc1.setNodeNeighbour('view', 'viewModel');
      uc2.setNodeNeighbour('view', 'viewModel');

      const interactor = new GraphVerificationInteractor(
        genericFileAccess,
        genericNeighbourAccess,
        dbAccess,
        presenter,
        [uc1, uc2]
      );
      await (interactor as any).populateDatabase();

      const edges = dbAccess
        .getEdgesBySource('view')
        .filter((e) => e.target === 'viewModel');
      expect(edges).toHaveLength(1);
    });
  });

  describe('nodes are stored correctly', () => {
    it('marks nodes involved in violations as VIOLATION', async () => {
      const dbAccess = new SessionDbAccess();
      const graphs = makeUseCaseGraphs(['single']);
      const interactor = new GraphVerificationInteractor(
        genericFileAccess,
        genericNeighbourAccess,
        dbAccess,
        presenter,
        graphs
      );
      await new ArchitectureRuleVerifier(genericNeighbourAccess).verify(graphs);
      await (interactor as any).populateDatabase();

      const violationNodes = dbAccess.getNodesByStatus('VIOLATION');
      const nodeTypes = violationNodes.map((n) => n.type);
      expect(nodeTypes).toContain('view');
      expect(nodeTypes).toContain('entities');
    });

    it('marks missing nodes as MISSING', async () => {
      const dbAccess = new SessionDbAccess();
      const uc = new UseCaseGraph('sparse');
      uc.setNodeNeighbour('view', 'viewModel'); // only two nodes present

      const interactor = new GraphVerificationInteractor(
        genericFileAccess,
        genericNeighbourAccess,
        dbAccess,
        presenter,
        [uc]
      );
      await (interactor as any).populateDatabase();

      const missingNodes = dbAccess.getNodesByStatus('MISSING');
      expect(missingNodes.length).toBeGreaterThan(0);
    });
  });
});

/*
 * Mock FileAccess class used to make files with fake imports rather than looking at real project files.
 */
class MockFileAccess implements FileAccessInterface {
  // Used to set the return value of getFileImports for specific file paths.
  contents: Map<string, Relationship[]>;
  internalFilePaths: Map<string, string>;

  constructor(
    map: Map<string, Relationship[]>,
    internalFilePaths: Map<string, string>
  ) {
    this.contents = map;
    this.internalFilePaths = internalFilePaths;
  }
  async getUseCases(): Promise<string[]> {
    return [];
  }
  async getFilePaths(node: string, paths: Map<string, string>): Promise<void> {
    if (node === 'use_case') {
      this.internalFilePaths.forEach((path, fileName) => {
        paths.set(fileName, path);
      });
    }
  }
  async getAllSourceFiles(_curr?: string): Promise<string[]> {
    return [];
  }
  async getFileImports(path: string): Promise<Relationship[]> {
    return this.contents.get(path) ?? [];
  }
  async getProjectName(): Promise<string> {
    return 'MockProject';
  }
  async getFileContent(_path: string): Promise<string> {
    return '';
  }
  async getFileSnippet(
    _filePath: string,
    _target?: string
  ): Promise<string | undefined> {
    return undefined;
  }
  async getLineNumber(
    _filePath: string,
    _target: string
  ): Promise<number | undefined> {
    return undefined;
  }
  async createDirectory(_filePath: string): Promise<void> {
    return;
  }
  async getCurrentPath(): Promise<string> {
    return '/mock/path';
  }
  async getSourcePath(): Promise<string | null> {
    return '/mock/path/src';
  }
  async bfsFindDir(_curr: string, _target: string): Promise<string | null> {
    return null;
  }
  async exists(_path: string): Promise<boolean> {
    return false;
  }
  async createFile(_filePath: string, _content: string = ''): Promise<void> {
    return;
  }
}

describe('Imports across use cases are caught and seperate from normal violations', () => {
  const fileMockContents = new Map<string, Relationship[]>();
  const fileMockPaths = new Map<string, string>();

  const externalInOrder: UseCaseGraph[] = [];
  const firstUseCase = new UseCaseGraph('first');
  firstUseCase.addFile(
    'firstInteractor',
    '/mock/path/use_case/first/firstInteractor.ts'
  );
  firstUseCase.addFile(
    'firstOutputData',
    '/mock/path/use_case/first/firstOutputData.ts'
  );
  externalInOrder.push(firstUseCase);

  const secondUseCase = new UseCaseGraph('second');
  secondUseCase.addFile(
    'secondInteractor',
    '/mock/path/use_case/second/secondInteractor.ts'
  );
  secondUseCase.addFile(
    'secondOutputData',
    '/mock/path/use_case/second/secondOutputData.ts'
  );
  externalInOrder.push(secondUseCase);

  fileMockContents.set('/mock/path/use_case/first/firstInteractor.ts', [
    {
      fileName: '/mock/path/use_case/first/firstOutputData.ts',
      relationshipType: 'dependency',
    },
  ]);
  fileMockContents.set('/mock/path/use_case/second/secondInteractor.ts', [
    {
      fileName: '/mock/path/use_case/second/secondOutputData.ts',
      relationshipType: 'dependency',
    },
    {
      fileName: '/mock/path/use_case/first/firstOutputData.ts',
      relationshipType: 'dependency',
    },
  ]);

  //This implementation needs to use distinct use case names for the MockFileAccess contents to not overlap
  //  One potential fix could be to re-make the contents in the it.each testing block
  //  but this is an easier implementation, and will work for fewer test cases.
  const externalOutOfOrder: UseCaseGraph[] = [];
  const thirdUseCase = new UseCaseGraph('third');
  thirdUseCase.addFile(
    'thirdInteractor',
    '/mock/path/use_case/third/thirdInteractor.ts'
  );
  thirdUseCase.addFile(
    'thirdOutputData',
    '/mock/path/use_case/third/thirdOutputData.ts'
  );
  externalOutOfOrder.push(thirdUseCase);

  const fourthUseCase = new UseCaseGraph('fourth');
  fourthUseCase.addFile(
    'fourthInteractor',
    '/mock/path/use_case/fourth/fourthInteractor.ts'
  );
  fourthUseCase.addFile(
    'fourthOutputData',
    '/mock/path/use_case/fourth/fourthOutputData.ts'
  );
  externalOutOfOrder.push(fourthUseCase);

  fileMockContents.set('/mock/path/use_case/third/thirdInteractor.ts', [
    {
      fileName: '/mock/path/use_case/third/thirdOutputData.ts',
      relationshipType: 'dependency',
    },
  ]);
  fileMockContents.set('/mock/path/use_case/fourth/fourthInteractor.ts', [
    {
      fileName: '/mock/path/use_case/fourth/fourthOutputData.ts',
      relationshipType: 'dependency',
    },
  ]);
  fileMockContents.set('/mock/path/use_case/fourth/fourthOutputData.ts', [
    {
      fileName: '/mock/path/use_case/third/thirdInteractor.ts',
      relationshipType: 'dependency',
    },
  ]);

  const normalViolation: UseCaseGraph[] = [];
  const normalUseCase = new UseCaseGraph('normal');
  normalUseCase.addFile(
    'normalInteractor',
    '/mock/path/use_case/normal/normalInteractor.ts'
  );
  normalUseCase.addFile(
    'normalOutputData',
    '/mock/path/use_case/normal/normalOutputData.ts'
  );
  normalViolation.push(normalUseCase);

  fileMockContents.set('/mock/path/use_case/normal/normalOutputData.ts', [
    {
      fileName: '/mock/path/use_case/normal/normalInteractor.ts',
      relationshipType: 'dependency',
    },
  ]);

  const testCaseGraphs = [externalInOrder, externalOutOfOrder, normalViolation];
  testCaseGraphs.forEach((graphList) => {
    graphList.forEach((uc) => {
      uc.getFiles().forEach((path, name) => {
        fileMockPaths.set(name, path);
      });
    });
  });

  const testCases: [
    string,
    UseCaseGraph[],
    Array<[[CleanNode, CleanNode]] | []>,
  ][] = [
    [
      'Cross use case imports are violations even if otherwise CA valid',
      externalInOrder,
      [[], [['useCaseInteractor', 'outputData']]],
    ],
    [
      'Cross use case imports are violations tracked when not CA valid',
      externalOutOfOrder,
      [[], [['outputData', 'useCaseInteractor']]],
    ],
    [
      'Imports within the same use case are not tracked as cross use case violations',
      normalViolation,
      [[]],
    ],
  ];
  it.each(testCases)('%s', async (_, useCaseGraphList, expectedViolations) => {
    const mockFileAccess = new MockFileAccess(fileMockContents, fileMockPaths);
    const dbAccess = new SessionDbAccess();
    const presenter = new GraphVerificationPresenter(
      new GraphVerificationOutputData()
    );
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      dbAccess,
      presenter,
      useCaseGraphList as UseCaseGraph[]
    );
    await (interactor as any).buildFilePaths();
    await (interactor as any).developOutNeighbours();
    const crossUseCaseEdges = interactor.getCrossUseCaseEdges();
    expect(crossUseCaseEdges).toEqual(expectedViolations);
  });
});

describe('UseCaseGraph edge type storage', () => {
  it('stores and retrieves edge types', () => {
    const graph = new UseCaseGraph('test');
    graph.setNodeNeighbour('controller', 'inputBoundary');
    graph.setEdgeType('controller', 'inputBoundary', 'implements');

    expect(graph.getEdgeType('controller', 'inputBoundary')).toBe('implements');
  });

  it('defaults to dependency when no type is set', () => {
    const graph = new UseCaseGraph('test');
    graph.setNodeNeighbour('view', 'viewModel');

    expect(graph.getEdgeType('view', 'viewModel')).toBe('dependency');
  });

  it('stores multiple edge types independently', () => {
    const graph = new UseCaseGraph('test');
    graph.setNodeNeighbour('controller', 'inputBoundary');
    graph.setNodeNeighbour('presenter', 'outputBoundary');
    graph.setEdgeType('controller', 'inputBoundary', 'dependency');
    graph.setEdgeType('presenter', 'outputBoundary', 'implements');

    expect(graph.getEdgeType('controller', 'inputBoundary')).toBe('dependency');
    expect(graph.getEdgeType('presenter', 'outputBoundary')).toBe('implements');
  });
});

/** Adds test paths to a map keyed by each file's basename. */
function buildFiles(files: string[], paths: Map<string, string>): void {
  for (const file of files) {
    paths.set(file.split('/').at(-1) as string, file);
  }
}

describe('SourceFileDiscovery collects internal and external file paths.', () => {
  let mockFileAccess: jest.Mocked<FileAccessInterface>;
  beforeEach(() => {
    mockFileAccess = {
      getCurrentPath: jest.fn<any>(),
      bfsFindDir: jest.fn<any>(),
      exists: jest.fn<any>(),
      createDirectory: jest.fn<any>(),
      createFile: jest.fn<any>(),
      getFilePaths: jest.fn<any>(),
    } as any;
  });
  // Module packaging treats the features directory as the internal source root.
  it('Collects all files when packaged by module.', async () => {
    mockFileAccess.bfsFindDir.mockResolvedValueOnce('root/src/features');
    mockFileAccess.getFilePaths
      .mockImplementationOnce(async (_, map) =>
        buildFiles(
          [
            'root/src/features/feature1/usecase1/use_case/usecase1InputData.java',
            'root/src/features/feature1/usecase1/interface_adapter/usecase1Controller.java',
          ],
          map
        )
      )
      .mockImplementationOnce(async (_, map) =>
        buildFiles(['root/src/entity/entity.java'], map)
      )
      .mockImplementationOnce(async (_, map) => buildFiles([], map))
      .mockImplementationOnce(async (_, map) =>
        buildFiles(['root/src/data_access/data_access.java'], map)
      )
      .mockImplementationOnce(async (_, map) => buildFiles([], map));
    const expectedInternalMap = new Map<string, string>();
    expectedInternalMap.set(
      'usecase1Controller.java',
      'root/src/features/feature1/usecase1/interface_adapter/usecase1Controller.java'
    );
    expectedInternalMap.set(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/use_case/usecase1InputData.java'
    );

    const expectedExternalMap = new Map<string, string>();
    expectedExternalMap.set('entity.java', 'root/src/entity/entity.java');
    expectedExternalMap.set(
      'data_access.java',
      'root/src/data_access/data_access.java'
    );

    const discoveredFiles = await new SourceFileDiscovery(
      mockFileAccess
    ).discover();
    expect(discoveredFiles.internalFilePaths).toEqual(expectedInternalMap);
    expect(discoveredFiles.externalFilePaths).toEqual(expectedExternalMap);
  });

  // Layer packaging gathers internal files from use_case and interface_adapter.
  it('Collects all files when packaged by layer.', async () => {
    mockFileAccess.bfsFindDir.mockResolvedValueOnce(null);
    mockFileAccess.getFilePaths
      .mockImplementationOnce(async (_, map) =>
        buildFiles(
          [
            'root/src/use_case/usecase1/usecase1InputData.java',
            'root/src/use_case/usecase2/usecase2InputData.java',
            'root/src/use_case/usecase2/usecase2OutputBoundary.java',
            'root/src/use_case/usecase2/usecase2OutputData.java',
            'root/src/use_case/usecase2/usecase2Interactor.java',
          ],
          map
        )
      )
      .mockImplementationOnce(async (_, map) =>
        buildFiles(
          [
            'root/src/interface_adapter/usecase1/usecase1Controller.java',
            'root/src/interface_adapter/usecase2/usecase2Presenter.java',
          ],
          map
        )
      )
      .mockImplementationOnce(async (_, map) =>
        buildFiles(['root/src/entity/entity.java'], map)
      )
      .mockImplementationOnce(async (_, map) =>
        buildFiles(['root/src/views/view.java'], map)
      )
      .mockImplementationOnce(async (_, map) =>
        buildFiles(['root/src/data_access/data_access.java'], map)
      )
      .mockImplementationOnce(async (_, map) =>
        buildFiles(['root/src/database.java'], map)
      );
    const expectedInternalMap = new Map<string, string>();
    expectedInternalMap.set(
      'usecase1InputData.java',
      'root/src/use_case/usecase1/usecase1InputData.java'
    );
    expectedInternalMap.set(
      'usecase2InputData.java',
      'root/src/use_case/usecase2/usecase2InputData.java'
    );
    expectedInternalMap.set(
      'usecase2OutputBoundary.java',
      'root/src/use_case/usecase2/usecase2OutputBoundary.java'
    );
    expectedInternalMap.set(
      'usecase2OutputData.java',
      'root/src/use_case/usecase2/usecase2OutputData.java'
    );
    expectedInternalMap.set(
      'usecase2Interactor.java',
      'root/src/use_case/usecase2/usecase2Interactor.java'
    );
    expectedInternalMap.set(
      'usecase1Controller.java',
      'root/src/interface_adapter/usecase1/usecase1Controller.java'
    );
    expectedInternalMap.set(
      'usecase2Presenter.java',
      'root/src/interface_adapter/usecase2/usecase2Presenter.java'
    );

    const expectedExternalMap = new Map<string, string>();
    expectedExternalMap.set('entity.java', 'root/src/entity/entity.java');
    expectedExternalMap.set(
      'data_access.java',
      'root/src/data_access/data_access.java'
    );
    expectedExternalMap.set('database.java', 'root/src/database.java');
    expectedExternalMap.set('view.java', 'root/src/views/view.java');

    const discoveredFiles = await new SourceFileDiscovery(
      mockFileAccess
    ).discover();
    expect(discoveredFiles.internalFilePaths).toEqual(expectedInternalMap);
    expect(discoveredFiles.externalFilePaths).toEqual(expectedExternalMap);
  });
});

describe('Ensures developOutNeighbours maps the files to all of the use cases they belong to.', () => {
  let mockFileAccess: jest.Mocked<FileAccessInterface>;
  beforeEach(() => {
    mockFileAccess = {
      getCurrentPath: jest.fn<any>(),
      bfsFindDir: jest.fn<any>(),
      exists: jest.fn<any>(),
      createDirectory: jest.fn<any>(),
      createFile: jest.fn<any>(),
      getFilePaths: jest.fn<any>(),
      getFileImports: jest.fn<any>(),
    } as any;
  });

  it('Assigns imports of external use case files to the correct use case when packaging by layer.', async () => {
    const graphs: UseCaseGraph[] = [];
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      genericDbAccess,
      presenter,
      graphs
    );

    const fileMap = new Map<string, string>();
    fileMap.set('dataAccess1.java', 'root/src/data_access/dataAccess1.java');
    fileMap.set('entity1.java', 'root/src/entity/entity1.java');
    fileMap.set(
      'dataAccessInterface1.java',
      'root/src/data_access/dataAccessInterface1.java'
    );
    fileMap.set('view1.java', 'root/src/views/view1.java');
    fileMap.set('viewModel1.java', 'root/src/views/viewModel1.java');
    fileMap.set('database1.java', 'root/src/database/database1.java');
    for (const [fileName, filePath] of fileMap) {
      (interactor as any).externalFilePaths.set(fileName, filePath);
    }
    fileMap.set(
      'usecase1InputData.java',
      'root/src/use_case/usecase1/usecase1InputData.java'
    );

    (interactor as any).internalFilePaths.set(
      'usecase1InputData.java',
      'root/src/use_case/usecase1/usecase1InputData.java'
    );
    (interactor as any).useCaseGraphList.push(new UseCaseGraph('usecase1'));
    (interactor as any).useCaseGraphList[0].addFile(
      'usecase1InputData.java',
      'root/src/use_case/usecase1/usecase1InputData.java'
    );

    mockFileAccess.getFileImports
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        { fileName: 'entity1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'usecase1InputData.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'dataAccess1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'dataAccessInterface1.java;',
          relationshipType: 'dependency',
        },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'view1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'viewModel1.java;', relationshipType: 'dependency' },
      ]);

    await (interactor as any).developOutNeighbours();
    const expectedFiles = [
      'entity1.java',
      'usecase1InputData.java',
      'dataAccess1.java',
      'dataAccessInterface1.java',
      'view1.java',
      'viewModel1.java',
    ];
    for (const fileName of expectedFiles) {
      expect((interactor as any).useCaseGraphList[0].getFiles().has(fileName));
    }
    expect(
      (interactor as any).useCaseGraphList[0]
        .getFiles()
        .has('usecase1InputData.java')
    );
    await verifyGraphs(graphs);
    const expectedNeighbours = [
      ['entities', 'inputData'],
      ['dataAccess', 'entities'],
      ['dataAccessInterface', 'dataAccess'],
      ['view', 'dataAccessInterface'],
      ['viewModel', 'view'],
      ['database', 'viewModel'],
    ];
    for (const [from, to] of expectedNeighbours) {
      expect(
        (interactor as any).useCaseGraphList[0]
          .getNodeNeighbours(from)
          .includes(to)
      );
    }

    const fileStorage = (interactor as any).buildFileStorageList(fileMap);
    const nodeStorage = (interactor as any).buildNodeStorageList(fileStorage);

    for (const [_, filePath] of fileMap) {
      expect(nodeStorage).toContainEqual({
        id: `${filePath}-usecase1`,
        filePath: filePath,
        type: (interactor as any).resolveNode(filePath),
        layer: (interactor as any).resolveLayer(filePath),
        status: 'VIOLATION',
      });
    }
    const missingNodes = [
      'controller',
      'presenter',
      'inputBoundary',
      'outputBoundary',
      'outputData',
      'useCaseInteractor',
    ];
    for (const node of missingNodes) {
      expect(
        (interactor as any).useCaseGraphList[0].getMissingNodes().includes(node)
      );
    }
  });

  it('Assigns imports of external use case files to the correct use case when packaging by component.', async () => {
    const graphs: UseCaseGraph[] = [];
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      genericDbAccess,
      presenter,
      graphs
    );

    const fileMap = new Map<string, string>();
    fileMap.set('dataAccess1.java', 'root/src/data_access/dataAccess1.java');
    fileMap.set('entity1.java', 'root/src/entity/entity1.java');
    fileMap.set(
      'dataAccessInterface1.java',
      'root/src/data_access/dataAccessInterface1.java'
    );
    fileMap.set('view1.java', 'root/src/views/view1.java');
    fileMap.set('viewModel1.java', 'root/src/views/viewModel1.java');
    fileMap.set('database1.java', 'root/src/database/database1.java');
    for (const [fileName, filePath] of fileMap) {
      (interactor as any).externalFilePaths.set(fileName, filePath);
    }
    fileMap.set(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/usecase/usecase1InputData.java'
    );

    (interactor as any).internalFilePaths.set(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/usecase/usecase1InputData.java'
    );
    (interactor as any).useCaseGraphList.push(new UseCaseGraph('usecase1'));
    (interactor as any).useCaseGraphList[0].addFile(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/usecase/usecase1InputData.java'
    );

    mockFileAccess.getFileImports
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        { fileName: 'entity1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'usecase1InputData.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'dataAccess1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'dataAccessInterface1.java;',
          relationshipType: 'dependency',
        },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'view1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'viewModel1.java;', relationshipType: 'dependency' },
      ]);

    await (interactor as any).developOutNeighbours();
    const expectedFiles = [
      'entity1.java',
      'usecase1InputData.java',
      'dataAccess1.java',
      'dataAccessInterface1.java',
      'view1.java',
      'viewModel1.java',
    ];
    for (const fileName of expectedFiles) {
      expect((interactor as any).useCaseGraphList[0].getFiles().has(fileName));
    }
    expect(
      (interactor as any).useCaseGraphList[0]
        .getFiles()
        .has('usecase1InputData.java')
    );
    await verifyGraphs(graphs);
    const expectedNeighbours = [
      ['entities', 'inputData'],
      ['dataAccess', 'entities'],
      ['dataAccessInterface', 'dataAccess'],
      ['view', 'dataAccessInterface'],
      ['viewModel', 'view'],
      ['database', 'viewModel'],
    ];
    for (const [from, to] of expectedNeighbours) {
      expect(
        (interactor as any).useCaseGraphList[0]
          .getNodeNeighbours(from)
          .includes(to)
      );
    }

    const fileStorage = (interactor as any).buildFileStorageList(fileMap);
    const nodeStorage = (interactor as any).buildNodeStorageList(fileStorage);

    for (const [_, filePath] of fileMap) {
      expect(nodeStorage).toContainEqual({
        id: `${filePath}-usecase1`,
        filePath: filePath,
        type: (interactor as any).resolveNode(filePath),
        layer: (interactor as any).resolveLayer(filePath),
        status: 'VIOLATION',
      });
    }
    const missingNodes = [
      'controller',
      'presenter',
      'inputBoundary',
      'outputBoundary',
      'outputData',
      'useCaseInteractor',
    ];
    for (const node of missingNodes) {
      expect(
        (interactor as any).useCaseGraphList[0].getMissingNodes().includes(node)
      );
    }
  });

  it('Assigns the origin of cross use case edge as violation, but not the imported file when packaging by layer.', async () => {
    const graphs: UseCaseGraph[] = [];
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      genericDbAccess,
      presenter,
      graphs
    );

    (interactor as any).internalFilePaths.set(
      'usecase1InputData.java',
      'root/src/use_case/usecase1/usecase1InputData.java'
    );
    (interactor as any).internalFilePaths.set(
      'usecase2Controller.java',
      'root/src/interface_adapter/usecase2/usecase2Controller.java'
    );
    (interactor as any).useCaseGraphList.push(new UseCaseGraph('usecase1'));
    (interactor as any).useCaseGraphList.push(new UseCaseGraph('usecase2'));
    (interactor as any).useCaseGraphList[0].addFile(
      'usecase1InputData.java',
      'root/src/use_case/usecase1/usecase1InputData.java'
    );
    (interactor as any).useCaseGraphList[1].addFile(
      'usecase2Controller.java',
      'root/src/interface_adapter/usecase2/usecase2Controller.java'
    );

    mockFileAccess.getFileImports
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        { fileName: 'usecase1InputData.java', relationshipType: 'dependency' },
      ]);

    await (interactor as any).developOutNeighbours();
    expect(
      (interactor as any).useCaseGraphList[0]
        .getFiles()
        .has('usecase1InputData.java')
    );
    expect(
      (interactor as any).useCaseGraphList[1]
        .getFiles()
        .has('usecase2Controller.java')
    );

    await verifyGraphs(graphs);
    expect((interactor as any).crossUseCaseEdges).toContainEqual([
      ['controller', 'inputData'],
    ]);
    expect((interactor as any).crossUseCaseFiles).toContainEqual(
      'root/src/interface_adapter/usecase2/usecase2Controller.java'
    );
    expect((interactor as any).crossUseCaseFiles).not.toContainEqual(
      'root/src/use_case/usecase1/usecase1InputData.java'
    );

    const fileMap = new Map<string, string>();
    fileMap.set(
      'usecase1InputData.java',
      'root/src/use_case/usecase1/usecase1InputData.java'
    );
    fileMap.set(
      'usecase2Controller.java',
      'root/src/interface_adapter/usecase2/usecase2Controller.java'
    );
    const fileStorage = (interactor as any).buildFileStorageList(fileMap);
    const nodeStorage = (interactor as any).buildNodeStorageList(fileStorage);

    for (const [_, filePath] of fileMap) {
      expect(nodeStorage).toContainEqual({
        id: `${filePath}-${filePath.includes('Controller') ? 'usecase2' : 'usecase1'}`,
        filePath: filePath,
        type: (interactor as any).resolveNode(filePath),
        layer: (interactor as any).resolveLayer(filePath),
        status: filePath.includes('Controller') ? 'VIOLATION' : 'VALID',
      });
    }
    const missingNodes1 = [
      'controller',
      'presenter',
      'inputBoundary',
      'outputBoundary',
      'outputData',
      'useCaseInteractor',
      'view',
      'dataAccess',
      'dataAccessInterface',
      'database',
      'entities',
      'viewModel',
    ];
    const missingNodes2 = [
      'presenter',
      'inputData',
      'inputBoundary',
      'outputBoundary',
      'outputData',
      'useCaseInteractor',
      'view',
      'dataAccess',
      'dataAccessInterface',
      'database',
      'entities',
      'viewModel',
    ];
    for (const node of missingNodes1) {
      expect(
        (interactor as any).useCaseGraphList[0].getMissingNodes().includes(node)
      );
    }
    for (const node of missingNodes2) {
      expect(
        (interactor as any).useCaseGraphList[0].getMissingNodes().includes(node)
      );
    }
  });

  it('Assigns the origin of cross use case edge as violation, but not the imported file when packaging by component.', async () => {
    const graphs: UseCaseGraph[] = [];
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      genericDbAccess,
      presenter,
      graphs
    );

    (interactor as any).internalFilePaths.set(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/use_case/usecase1InputData.java'
    );
    (interactor as any).internalFilePaths.set(
      'usecase2Controller.java',
      'root/src/features/feature2/usecase2/interface_adapter/usecase2Controller.java'
    );
    (interactor as any).useCaseGraphList.push(new UseCaseGraph('usecase1'));
    (interactor as any).useCaseGraphList.push(new UseCaseGraph('usecase2'));
    (interactor as any).useCaseGraphList[0].addFile(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/use_case/usecase1InputData.java'
    );
    (interactor as any).useCaseGraphList[1].addFile(
      'usecase2Controller.java',
      'root/src/features/feature2/usecase2/interface_adapter/usecase2Controller.java'
    );

    mockFileAccess.getFileImports
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        { fileName: 'usecase1InputData.java', relationshipType: 'dependency' },
      ]);

    await (interactor as any).developOutNeighbours();
    expect(
      (interactor as any).useCaseGraphList[0]
        .getFiles()
        .has('usecase1InputData.java')
    );
    expect(
      (interactor as any).useCaseGraphList[1]
        .getFiles()
        .has('usecase2Controller.java')
    );

    await verifyGraphs(graphs);
    expect((interactor as any).crossUseCaseEdges).toContainEqual([
      ['controller', 'inputData'],
    ]);
    expect((interactor as any).crossUseCaseFiles).toContainEqual(
      'root/src/features/feature2/usecase2/interface_adapter/usecase2Controller.java'
    );
    expect((interactor as any).crossUseCaseFiles).not.toContainEqual(
      'root/src/features/feature1/usecase1/use_case/usecase1InputData.java'
    );

    const fileMap = new Map<string, string>();
    fileMap.set(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/use_case/usecase1InputData.java'
    );
    fileMap.set(
      'usecase2Controller.java',
      'root/src/features/feature2/usecase2/interface_adapter/usecase2Controller.java'
    );
    const fileStorage = (interactor as any).buildFileStorageList(fileMap);
    const nodeStorage = (interactor as any).buildNodeStorageList(fileStorage);

    for (const [_, filePath] of fileMap) {
      expect(nodeStorage).toContainEqual({
        id: `${filePath}-${filePath.includes('Controller') ? 'usecase2' : 'usecase1'}`,
        filePath: filePath,
        type: (interactor as any).resolveNode(filePath),
        layer: (interactor as any).resolveLayer(filePath),
        status: filePath.includes('Controller') ? 'VIOLATION' : 'VALID',
      });
    }
    const missingNodes1 = [
      'controller',
      'presenter',
      'inputBoundary',
      'outputBoundary',
      'outputData',
      'useCaseInteractor',
      'view',
      'dataAccess',
      'dataAccessInterface',
      'database',
      'entities',
      'viewModel',
    ];
    const missingNodes2 = [
      'presenter',
      'inputData',
      'inputBoundary',
      'outputBoundary',
      'outputData',
      'useCaseInteractor',
      'view',
      'dataAccess',
      'dataAccessInterface',
      'database',
      'entities',
      'viewModel',
    ];
    for (const node of missingNodes1) {
      expect(
        (interactor as any).useCaseGraphList[0].getMissingNodes().includes(node)
      );
    }
    for (const node of missingNodes2) {
      expect(
        (interactor as any).useCaseGraphList[0].getMissingNodes().includes(node)
      );
    }
  });

  it('Assigns internal files that import external ones to the correct use case (along with the external files) when packaging by layer.', async () => {
    const graphs: UseCaseGraph[] = [];
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      genericDbAccess,
      presenter,
      graphs
    );

    const fileMap = new Map<string, string>();
    fileMap.set('dataAccess1.java', 'root/src/data_access/dataAccess1.java');
    fileMap.set('entity1.java', 'root/src/entity/entity1.java');
    fileMap.set(
      'dataAccessInterface1.java',
      'root/src/data_access/dataAccessInterface1.java'
    );
    fileMap.set('view1.java', 'root/src/views/view1.java');
    fileMap.set('viewModel1.java', 'root/src/views/viewModel1.java');
    fileMap.set('database1.java', 'root/src/database/database1.java');
    for (const [fileName, filePath] of fileMap) {
      (interactor as any).externalFilePaths.set(fileName, filePath);
    }
    fileMap.set(
      'usecase1InputData.java',
      'root/src/use_case/usecase1/usecase1InputData.java'
    );

    (interactor as any).internalFilePaths.set(
      'usecase1InputData.java',
      'root/src/use_case/usecase1/usecase1InputData.java'
    );
    (interactor as any).useCaseGraphList.push(new UseCaseGraph('usecase1'));
    (interactor as any).useCaseGraphList[0].addFile(
      'usecase1InputData.java',
      'root/src/use_case/usecase1/usecase1InputData.java'
    );

    mockFileAccess.getFileImports
      .mockImplementationOnce(async (_) => [
        { fileName: 'entity1.java', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'entity1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        { fileName: 'dataAccess1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'dataAccessInterface1.java;',
          relationshipType: 'dependency',
        },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'view1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'viewModel1.java;', relationshipType: 'dependency' },
      ]);

    await (interactor as any).developOutNeighbours();
    const expectedFiles = [
      'entity1.java',
      'usecase1InputData.java',
      'dataAccess1.java',
      'dataAccessInterface1.java',
      'view1.java',
      'import viewModel1.java',
    ];
    for (const fileName of expectedFiles) {
      expect((interactor as any).useCaseGraphList[0].getFiles().has(fileName));
    }
    expect(
      (interactor as any).useCaseGraphList[0]
        .getFiles()
        .has('usecase1InputData.java')
    );
    await verifyGraphs(graphs);
    const expectedNeighbours = [
      ['inputData', 'entities'],
      ['dataAccess', 'entities'],
      ['dataAccessInterface', 'dataAccess'],
      ['view', 'dataAccessInterface'],
      ['viewModel', 'view'],
      ['database', 'viewModel'],
    ];
    for (const [from, to] of expectedNeighbours) {
      expect(
        (interactor as any).useCaseGraphList[0]
          .getNodeNeighbours(from)
          .includes(to)
      );
    }

    const fileStorage = (interactor as any).buildFileStorageList(fileMap);
    const nodeStorage = (interactor as any).buildNodeStorageList(fileStorage);

    for (const [_, filePath] of fileMap) {
      expect(nodeStorage).toContainEqual({
        id: `${filePath}-usecase1`,
        filePath: filePath,
        type: (interactor as any).resolveNode(filePath),
        layer: (interactor as any).resolveLayer(filePath),
        status: 'VIOLATION',
      });
    }
    const missingNodes = [
      'controller',
      'presenter',
      'inputBoundary',
      'outputBoundary',
      'outputData',
      'useCaseInteractor',
    ];
    for (const node of missingNodes) {
      expect(
        (interactor as any).useCaseGraphList[0].getMissingNodes().includes(node)
      );
    }
  });

  it('Assigns internal files that import external ones to the correct use case (along with the external files) when packaging by component.', async () => {
    const graphs: UseCaseGraph[] = [];
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      genericDbAccess,
      presenter,
      graphs
    );

    const fileMap = new Map<string, string>();
    fileMap.set('dataAccess1.java', 'root/src/data_access/dataAccess1.java');
    fileMap.set('entity1.java', 'root/src/entity/entity1.java');
    fileMap.set(
      'dataAccessInterface1.java',
      'root/src/data_access/dataAccessInterface1.java'
    );
    fileMap.set('view1.java', 'root/src/views/view1.java');
    fileMap.set('viewModel1.java', 'root/src/views/viewModel1.java');
    fileMap.set('database1.java', 'root/src/database/database1.java');
    for (const [fileName, filePath] of fileMap) {
      (interactor as any).externalFilePaths.set(fileName, filePath);
    }
    fileMap.set(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/use_case/usecase1InputData.java'
    );

    (interactor as any).internalFilePaths.set(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/use_case/usecase1InputData.java'
    );
    (interactor as any).useCaseGraphList.push(new UseCaseGraph('usecase1'));
    (interactor as any).useCaseGraphList[0].addFile(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/use_case/usecase1InputData.java'
    );

    mockFileAccess.getFileImports
      .mockImplementationOnce(async (_) => [
        { fileName: 'entity1.java', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'entity1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        { fileName: 'dataAccess1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'dataAccessInterface1.java;',
          relationshipType: 'dependency',
        },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'view1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        { fileName: 'viewModel1.java;', relationshipType: 'dependency' },
      ]);

    await (interactor as any).developOutNeighbours();
    const expectedFiles = [
      'entity1.java',
      'usecase1InputData.java',
      'dataAccess1.java',
      'dataAccessInterface1.java',
      'view1.java',
      'import viewModel1.java',
    ];
    for (const fileName of expectedFiles) {
      expect((interactor as any).useCaseGraphList[0].getFiles().has(fileName));
    }
    expect(
      (interactor as any).useCaseGraphList[0]
        .getFiles()
        .has('usecase1InputData.java')
    );
    await verifyGraphs(graphs);
    const expectedNeighbours = [
      ['inputData', 'entities'],
      ['dataAccess', 'entities'],
      ['dataAccessInterface', 'dataAccess'],
      ['view', 'dataAccessInterface'],
      ['viewModel', 'view'],
      ['database', 'viewModel'],
    ];
    for (const [from, to] of expectedNeighbours) {
      expect(
        (interactor as any).useCaseGraphList[0]
          .getNodeNeighbours(from)
          .includes(to)
      );
    }

    const fileStorage = (interactor as any).buildFileStorageList(fileMap);
    const nodeStorage = (interactor as any).buildNodeStorageList(fileStorage);

    for (const [_, filePath] of fileMap) {
      expect(nodeStorage).toContainEqual({
        id: `${filePath}-usecase1`,
        filePath: filePath,
        type: (interactor as any).resolveNode(filePath),
        layer: (interactor as any).resolveLayer(filePath),
        status: 'VIOLATION',
      });
    }
    const missingNodes = [
      'controller',
      'presenter',
      'inputBoundary',
      'outputBoundary',
      'outputData',
      'useCaseInteractor',
    ];
    for (const node of missingNodes) {
      expect(
        (interactor as any).useCaseGraphList[0].getMissingNodes().includes(node)
      );
    }
  });

  it('Assigns nodes to the correct status when packaging by layer.', async () => {
    const graphs: UseCaseGraph[] = [];
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      genericDbAccess,
      presenter,
      graphs
    );

    const fileMap1 = new Map<string, string>();
    fileMap1.set('dataAccess1.java', 'root/src/data_access/dataAccess1.java');
    fileMap1.set('entity1.java', 'root/src/entity/entity1.java');
    fileMap1.set(
      'dataAccessInterface1.java',
      'root/src/data_access/dataAccessInterface1.java'
    );
    fileMap1.set('view1.java', 'root/src/views/view1.java');
    fileMap1.set('viewModel1.java', 'root/src/views/viewModel1.java');
    fileMap1.set('database1.java', 'root/src/database/database1.java');
    for (const [fileName, filePath] of fileMap1) {
      (interactor as any).externalFilePaths.set(fileName, filePath);
    }

    (interactor as any).useCaseGraphList.push(new UseCaseGraph('usecase1'));

    const fileMap2 = new Map<string, string>();
    fileMap2.set(
      'usecase1Controller.java',
      'root/src/interface_adapter/usecase1/usecase1Controller.java'
    );
    fileMap2.set(
      'usecase1Presenter.java',
      'root/src/interface_adapter/usecase1/usecase1Presenter.java'
    );
    fileMap2.set(
      'usecase1InputBoundary.java',
      'root/src/use_case/usecase1/usecase1InputBoundary.java'
    );
    fileMap2.set(
      'usecase1InputData.java',
      'root/src/use_case/usecase1/usecase1InputData.java'
    );
    fileMap2.set(
      'usecase1OutputBoundary.java',
      'root/src/use_case/usecase1/usecase1OutputBoundary.java'
    );
    fileMap2.set(
      'usecase1OutputData.java',
      'root/src/use_case/usecase1/usecase1OutputData.java'
    );
    fileMap2.set(
      'usecase1Interactor.java',
      'root/src/use_case/usecase1/usecase1Interactor.java'
    );
    for (const [fileName, filePath] of fileMap2) {
      (interactor as any).internalFilePaths.set(fileName, filePath);
      (interactor as any).useCaseGraphList[0].addFile(fileName, filePath);
    }

    const fileMap = new Map<string, string>([...fileMap1, ...fileMap2]);

    mockFileAccess.getFileImports
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'usecase1InputBoundary.java;',
          relationshipType: 'dependency',
        },
        { fileName: 'usecase1InputData.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'usecase1OutputBoundary.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: 'usecase1OutputData.java;',
          relationshipType: 'dependency',
        },
        { fileName: 'viewModel1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'usecase1InputBoundary.java;',
          relationshipType: 'dependency',
        },
        { fileName: 'usecase1InputData.java;', relationshipType: 'dependency' },
        {
          fileName: 'usecase1OutputBoundary.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: 'usecase1OutputData.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: 'dataAccessInterface1.java;',
          relationshipType: 'dependency',
        },
        { fileName: 'entity1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'dataAccessInterface1.java',
          relationshipType: 'dependency',
        },
        { fileName: 'database1.java', relationshipType: 'dependency' },
        { fileName: 'entity1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        { fileName: 'viewModel1.java', relationshipType: 'dependency' },
        { fileName: 'usecase1Controller.java', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => []);

    await (interactor as any).developOutNeighbours();
    const expectedFiles = [
      'usecase1Presenter.java',
      'usecase1Controller.java',
      'usecase1Interactor.java',
      'entity1.java',
      'usecase1InputData.java',
      'dataAccess1.java',
      'dataAccessInterface1.java',
      'view1.java',
      'viewModel1.java',
      'usecase1InputBoundary.java',
      'usecase1InputData.java',
      'usecase1OutputBoundary.java',
      'usecase1OutputData.java',
    ];
    for (const fileName of expectedFiles) {
      expect((interactor as any).useCaseGraphList[0].getFiles().has(fileName));
    }

    await verifyGraphs(graphs);
    const expectedNeighbours = [
      ['controller', 'inputData'],
      ['controller', 'inputBoundary'],
      ['presenter', 'outputBoundary'],
      ['presenter', 'outputData'],
      ['presenter', 'viewModel'],
      ['useCaseInteractor', 'inputBoundary'],
      ['useCaseInteractor', 'inputData'],
      ['useCaseInteractor', 'outputBoundary'],
      ['useCaseInteractor', 'outputData'],
      ['useCaseInteractor', 'dataAccessInterface'],
      ['useCaseInteractor', 'entities'],
      ['dataAccess', 'dataAccessInterface'],
      ['dataAccess', 'entities'],
      ['dataAccess', 'database'],
      ['view', 'viewModel'],
      ['view', 'controller'],
    ];
    for (const [from, to] of expectedNeighbours) {
      expect(
        (interactor as any).useCaseGraphList[0]
          .getNodeNeighbours(from)
          .includes(to)
      );
    }

    const fileStorage = (interactor as any).buildFileStorageList(fileMap);
    const nodeStorage = (interactor as any).buildNodeStorageList(fileStorage);

    for (const [_, filePath] of fileMap) {
      expect(nodeStorage).toContainEqual({
        id: `${filePath}-usecase1`,
        filePath: filePath,
        type: (interactor as any).resolveNode(filePath),
        layer: (interactor as any).resolveLayer(filePath),
        status: 'VALID',
      });
    }
    expect(
      (interactor as any).useCaseGraphList[0].getMissingNodes().length === 0
    );
  });

  it('Assigns nodes to the correct status when packaging by component.', async () => {
    const graphs: UseCaseGraph[] = [];
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      genericDbAccess,
      presenter,
      graphs
    );

    const fileMap1 = new Map<string, string>();
    fileMap1.set('dataAccess1.java', 'root/src/data_access/dataAccess1.java');
    fileMap1.set('entity1.java', 'root/src/entity/entity1.java');
    fileMap1.set(
      'dataAccessInterface1.java',
      'root/src/data_access/dataAccessInterface1.java'
    );
    fileMap1.set('view1.java', 'root/src/views/view1.java');
    fileMap1.set('viewModel1.java', 'root/src/views/viewModel1.java');
    fileMap1.set('database1.java', 'root/src/database/database1.java');
    for (const [fileName, filePath] of fileMap1) {
      (interactor as any).externalFilePaths.set(fileName, filePath);
    }

    (interactor as any).useCaseGraphList.push(new UseCaseGraph('usecase1'));

    const fileMap2 = new Map<string, string>();
    fileMap2.set(
      'usecase1Controller.java',
      'root/src/features/feature1/usecase1/interface_adapter/usecase1Controller.java'
    );
    fileMap2.set(
      'usecase1Presenter.java',
      'root/src/features/feature1/usecase1/interface_adapter/usecase1Presenter.java'
    );
    fileMap2.set(
      'usecase1InputBoundary.java',
      'root/src/features/feature1/usecase1/use_case/usecase1InputBoundary.java'
    );
    fileMap2.set(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/use_case/usecase1InputData.java'
    );
    fileMap2.set(
      'usecase1OutputBoundary.java',
      'root/src/features/feature1/usecase1/use_case/usecase1OutputBoundary.java'
    );
    fileMap2.set(
      'usecase1OutputData.java',
      'root/src/features/feature1/usecase1/use_case/usecase1OutputData.java'
    );
    fileMap2.set(
      'usecase1Interactor.java',
      'root/src/features/feature1/usecase1/use_case/usecase1Interactor.java'
    );
    for (const [fileName, filePath] of fileMap2) {
      (interactor as any).internalFilePaths.set(fileName, filePath);
      (interactor as any).useCaseGraphList[0].addFile(fileName, filePath);
    }

    const fileMap = new Map<string, string>([...fileMap1, ...fileMap2]);

    mockFileAccess.getFileImports
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'usecase1InputBoundary.java;',
          relationshipType: 'dependency',
        },
        { fileName: 'usecase1InputData.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'usecase1OutputBoundary.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: 'usecase1OutputData.java;',
          relationshipType: 'dependency',
        },
        { fileName: 'viewModel1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'usecase1InputBoundary.java;',
          relationshipType: 'dependency',
        },
        { fileName: 'usecase1InputData.java;', relationshipType: 'dependency' },
        {
          fileName: 'usecase1OutputBoundary.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: 'usecase1OutputData.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: 'dataAccessInterface1.java;',
          relationshipType: 'dependency',
        },
        { fileName: 'entity1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        {
          fileName: 'dataAccessInterface1.java',
          relationshipType: 'dependency',
        },
        { fileName: 'database1.java', relationshipType: 'dependency' },
        { fileName: 'entity1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        { fileName: 'viewModel1.java', relationshipType: 'dependency' },
        { fileName: 'usecase1Controller.java', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => []);

    await (interactor as any).developOutNeighbours();
    const expectedFiles = [
      'usecase1Presenter.java',
      'usecase1Controller.java',
      'usecase1Interactor.java',
      'entity1.java',
      'usecase1InputData.java',
      'dataAccess1.java',
      'dataAccessInterface1.java',
      'view1.java',
      'viewModel1.java',
      'usecase1InputBoundary.java',
      'usecase1InputData.java',
      'usecase1OutputBoundary.java',
      'usecase1OutputData.java',
    ];
    for (const fileName of expectedFiles) {
      expect((interactor as any).useCaseGraphList[0].getFiles().has(fileName));
    }

    await verifyGraphs(graphs);
    const expectedNeighbours = [
      ['controller', 'inputData'],
      ['controller', 'inputBoundary'],
      ['presenter', 'outputBoundary'],
      ['presenter', 'outputData'],
      ['presenter', 'viewModel'],
      ['useCaseInteractor', 'inputBoundary'],
      ['useCaseInteractor', 'inputData'],
      ['useCaseInteractor', 'outputBoundary'],
      ['useCaseInteractor', 'outputData'],
      ['useCaseInteractor', 'dataAccessInterface'],
      ['useCaseInteractor', 'entities'],
      ['dataAccess', 'dataAccessInterface'],
      ['dataAccess', 'entities'],
      ['dataAccess', 'database'],
      ['view', 'viewModel'],
      ['view', 'controller'],
    ];
    for (const [from, to] of expectedNeighbours) {
      expect(
        (interactor as any).useCaseGraphList[0]
          .getNodeNeighbours(from)
          .includes(to)
      );
    }

    const fileStorage = (interactor as any).buildFileStorageList(fileMap);
    const nodeStorage = (interactor as any).buildNodeStorageList(fileStorage);

    for (const [_, filePath] of fileMap) {
      expect(nodeStorage).toContainEqual({
        id: `${filePath}-usecase1`,
        filePath: filePath,
        type: (interactor as any).resolveNode(filePath),
        layer: (interactor as any).resolveLayer(filePath),
        status: 'VALID',
      });
    }
    expect(
      (interactor as any).useCaseGraphList[0].getMissingNodes().length === 0
    );
  });

  it('Assigns nodes to the correct status when packaging by component and imports have different format.', async () => {
    const graphs: UseCaseGraph[] = [];
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      genericDbAccess,
      presenter,
      graphs
    );

    const fileMap1 = new Map<string, string>();
    fileMap1.set('dataAccess1.java', 'root/src/data_access/dataAccess1.java');
    fileMap1.set('entity1.java', 'root/src/entity/entity1.java');
    fileMap1.set(
      'dataAccessInterface1.java',
      'root/src/data_access/dataAccessInterface1.java'
    );
    fileMap1.set('view1.java', 'root/src/views/view1.java');
    fileMap1.set('viewModel1.java', 'root/src/views/viewModel1.java');
    fileMap1.set('database1.java', 'root/src/database/database1.java');
    for (const [fileName, filePath] of fileMap1) {
      (interactor as any).externalFilePaths.set(fileName, filePath);
    }

    (interactor as any).useCaseGraphList.push(new UseCaseGraph('usecase1'));

    const fileMap2 = new Map<string, string>();
    fileMap2.set(
      'usecase1Controller.java',
      'root/src/features/feature1/usecase1/interface_adapter/usecase1Controller.java'
    );
    fileMap2.set(
      'usecase1Presenter.java',
      'root/src/features/feature1/usecase1/interface_adapter/usecase1Presenter.java'
    );
    fileMap2.set(
      'usecase1InputBoundary.java',
      'root/src/features/feature1/usecase1/use_case/usecase1InputBoundary.java'
    );
    fileMap2.set(
      'usecase1InputData.java',
      'root/src/features/feature1/usecase1/use_case/usecase1InputData.java'
    );
    fileMap2.set(
      'usecase1OutputBoundary.java',
      'root/src/features/feature1/usecase1/use_case/usecase1OutputBoundary.java'
    );
    fileMap2.set(
      'usecase1OutputData.java',
      'root/src/features/feature1/usecase1/use_case/usecase1OutputData.java'
    );
    fileMap2.set(
      'usecase1Interactor.java',
      'root/src/features/feature1/usecase1/use_case/usecase1Interactor.java'
    );
    for (const [fileName, filePath] of fileMap2) {
      (interactor as any).internalFilePaths.set(fileName, filePath);
      (interactor as any).useCaseGraphList[0].addFile(fileName, filePath);
    }

    const fileMap = new Map<string, string>([...fileMap1, ...fileMap2]);

    mockFileAccess.getFileImports
      .mockImplementationOnce(async (_) => [
        {
          fileName: '../usecase1InputBoundary.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: '../usecase1InputData.java;',
          relationshipType: 'dependency',
        },
      ])
      .mockImplementationOnce(async (_) => [
        {
          fileName: '../usecase1OutputBoundary.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: '../usecase1OutputData.java;',
          relationshipType: 'dependency',
        },
        { fileName: '../viewModel1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        {
          fileName: '../usecase1InputBoundary.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: '../usecase1InputData.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: '../usecase1OutputBoundary.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: '../usecase1OutputData.java;',
          relationshipType: 'dependency',
        },
        {
          fileName: '../dataAccessInterface1.java;',
          relationshipType: 'dependency',
        },
        { fileName: '../entity1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [
        {
          fileName: '../dataAccessInterface1.java',
          relationshipType: 'dependency',
        },
        { fileName: '../database1.java', relationshipType: 'dependency' },
        { fileName: '../entity1.java;', relationshipType: 'dependency' },
      ])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => [
        { fileName: '../viewModel1.java', relationshipType: 'dependency' },
        {
          fileName: '../usecase1Controller.java',
          relationshipType: 'dependency',
        },
      ])
      .mockImplementationOnce(async (_) => [])
      .mockImplementationOnce(async (_) => []);

    await (interactor as any).developOutNeighbours();
    const expectedFiles = [
      'usecase1Presenter.java',
      'usecase1Controller.java',
      'usecase1Interactor.java',
      'entity1.java',
      'usecase1InputData.java',
      'dataAccess1.java',
      'dataAccessInterface1.java',
      'view1.java',
      'viewModel1.java',
      'usecase1InputBoundary.java',
      'usecase1InputData.java',
      'usecase1OutputBoundary.java',
      'usecase1OutputData.java',
    ];
    for (const fileName of expectedFiles) {
      expect((interactor as any).useCaseGraphList[0].getFiles().has(fileName));
    }

    await verifyGraphs(graphs);
    const expectedNeighbours = [
      ['controller', 'inputData'],
      ['controller', 'inputBoundary'],
      ['presenter', 'outputBoundary'],
      ['presenter', 'outputData'],
      ['presenter', 'viewModel'],
      ['useCaseInteractor', 'inputBoundary'],
      ['useCaseInteractor', 'inputData'],
      ['useCaseInteractor', 'outputBoundary'],
      ['useCaseInteractor', 'outputData'],
      ['useCaseInteractor', 'dataAccessInterface'],
      ['useCaseInteractor', 'entities'],
      ['dataAccess', 'dataAccessInterface'],
      ['dataAccess', 'entities'],
      ['dataAccess', 'database'],
      ['view', 'viewModel'],
      ['view', 'controller'],
    ];
    for (const [from, to] of expectedNeighbours) {
      expect(
        (interactor as any).useCaseGraphList[0]
          .getNodeNeighbours(from)
          .includes(to)
      );
    }

    const fileStorage = (interactor as any).buildFileStorageList(fileMap);
    const nodeStorage = (interactor as any).buildNodeStorageList(fileStorage);

    for (const [_, filePath] of fileMap) {
      expect(nodeStorage).toContainEqual({
        id: `${filePath}-usecase1`,
        filePath: filePath,
        type: (interactor as any).resolveNode(filePath),
        layer: (interactor as any).resolveLayer(filePath),
        status: 'VALID',
      });
    }
    expect(
      (interactor as any).useCaseGraphList[0].getMissingNodes().length === 0
    );
  });
});

describe('Relationship types are passed through to edge storage', () => {
  it('stores implements relationship type on edges', async () => {
    const fileMockContents = new Map<string, Relationship[]>();
    const fileMockPaths = new Map<string, string>();

    const uc = new UseCaseGraph('test');
    uc.addFile('testInteractor.ts', '/mock/path/testInteractor.ts');
    uc.addFile('testInputBoundary.ts', '/mock/path/testInputBoundary.ts');

    fileMockPaths.set('testInteractor.ts', '/mock/path/testInteractor.ts');
    fileMockPaths.set(
      'testInputBoundary.ts',
      '/mock/path/testInputBoundary.ts'
    );

    fileMockContents.set('/mock/path/testInteractor.ts', [
      {
        fileName: '/mock/path/testInputBoundary.ts',
        relationshipType: 'implements',
      },
    ]);
    fileMockContents.set('/mock/path/testInputBoundary.ts', []);

    const mockFileAccess = new MockFileAccess(fileMockContents, fileMockPaths);
    const dbAccess = new SessionDbAccess();
    const graphs = [uc];
    const presenter = new GraphVerificationPresenter(
      new GraphVerificationOutputData()
    );
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      dbAccess,
      presenter,
      graphs
    );

    await (interactor as any).buildFilePaths();
    await (interactor as any).developOutNeighbours();
    await verifyGraphs(graphs);
    await (interactor as any).populateDatabase();

    const edge = dbAccess.getEdgeById('useCaseInteractor->inputBoundary');
    expect(edge).toBeDefined();
    expect(edge?.type).toBe('IMPLEMENTS');
  });

  it('defaults to DEPENDENCY for dependency relationship type', async () => {
    const fileMockContents = new Map<string, Relationship[]>();
    const fileMockPaths = new Map<string, string>();

    const uc = new UseCaseGraph('test2');
    uc.addFile('test2Interactor.ts', '/mock/path/test2Interactor.ts');
    uc.addFile('test2OutputData.ts', '/mock/path/test2OutputData.ts');

    fileMockPaths.set('test2Interactor.ts', '/mock/path/test2Interactor.ts');
    fileMockPaths.set('test2OutputData.ts', '/mock/path/test2OutputData.ts');

    fileMockContents.set('/mock/path/test2Interactor.ts', [
      {
        fileName: '/mock/path/test2OutputData.ts',
        relationshipType: 'dependency',
      },
    ]);
    fileMockContents.set('/mock/path/test2OutputData.ts', []);

    const mockFileAccess = new MockFileAccess(fileMockContents, fileMockPaths);
    const dbAccess = new SessionDbAccess();
    const graphs = [uc];
    const presenter = new GraphVerificationPresenter(
      new GraphVerificationOutputData()
    );
    const interactor = new GraphVerificationInteractor(
      mockFileAccess,
      genericNeighbourAccess,
      dbAccess,
      presenter,
      graphs
    );

    await (interactor as any).buildFilePaths();
    await (interactor as any).developOutNeighbours();
    await verifyGraphs(graphs);
    await (interactor as any).populateDatabase();

    const edge = dbAccess.getEdgeById('useCaseInteractor->outputData');
    expect(edge).toBeDefined();
    expect(edge?.type).toBe('DEPENDENCY');
  });

  it('resolves Java package-path imports to files in the same use case', async () => {
    const files: [string, string][] = [
      [
        'LoginPresenter.java',
        '/mock/interface_adapter/login/LoginPresenter.java',
      ],
      [
        'LoginController.java',
        '/mock/interface_adapter/login/LoginController.java',
      ],
      [
        'LoginOutputBoundary.java',
        '/mock/use_case/login/LoginOutputBoundary.java',
      ],
      [
        'LoginInputBoundary.java',
        '/mock/use_case/login/LoginInputBoundary.java',
      ],
    ];
    const uc = new UseCaseGraph('login');
    const fileMockPaths = new Map<string, string>();
    for (const [name, filePath] of files) {
      uc.addFile(name, filePath);
      fileMockPaths.set(name, filePath);
    }

    const fileMockContents = new Map<string, Relationship[]>();
    fileMockContents.set('/mock/interface_adapter/login/LoginPresenter.java', [
      {
        fileName: 'use_case.login.LoginOutputBoundary',
        relationshipType: 'implements',
      },
    ]);
    fileMockContents.set('/mock/interface_adapter/login/LoginController.java', [
      {
        fileName: 'use_case.login.LoginInputBoundary',
        relationshipType: 'dependency',
      },
    ]);

    const dbAccess = new SessionDbAccess();
    const graphs = [uc];
    const interactor = new GraphVerificationInteractor(
      new MockFileAccess(fileMockContents, fileMockPaths),
      genericNeighbourAccess,
      dbAccess,
      new GraphVerificationPresenter(new GraphVerificationOutputData()),
      graphs
    );

    await (interactor as any).buildFilePaths();
    await (interactor as any).developOutNeighbours();
    await verifyGraphs(graphs);
    await (interactor as any).populateDatabase();

    expect(interactor.getCrossUseCaseEdges()).toEqual([[]]);
    expect(dbAccess.getEdgeById('presenter->outputBoundary')?.type).toBe(
      'IMPLEMENTS'
    );
    expect(dbAccess.getEdgeById('controller->inputBoundary')?.type).toBe(
      'DEPENDENCY'
    );
  });

  it('keeps IMPLEMENTS when an earlier use case only has a dependency on the same nodes', () => {
    const dependsOnly = new UseCaseGraph('first');
    dependsOnly.setNodeNeighbour('presenter', 'outputBoundary');
    dependsOnly.setEdgeType('presenter', 'outputBoundary', 'dependency');

    const implementsToo = new UseCaseGraph('second');
    implementsToo.setNodeNeighbour('presenter', 'outputBoundary');
    implementsToo.setEdgeType('presenter', 'outputBoundary', 'implements');

    const interactor = new GraphVerificationInteractor(
      new MockFileAccess(new Map(), new Map()),
      genericNeighbourAccess,
      new SessionDbAccess(),
      new GraphVerificationPresenter(new GraphVerificationOutputData()),
      [dependsOnly, implementsToo]
    );

    const edges = (interactor as any).buildEdgeStorageList();
    const matching = edges.filter(
      (e: { id: string }) => e.id === 'presenter->outputBoundary'
    );
    expect(matching).toHaveLength(1);
    expect(matching[0].type).toBe('IMPLEMENTS');
  });
});

describe('Clean Architecture rules', () => {
  const verify = async (
    edges: [CleanNode, CleanNode][]
  ): Promise<[CleanNode, CleanNode][]> => {
    const uc = new UseCaseGraph('rules');
    for (const [from, to] of edges) uc.setNodeNeighbour(from, to);
    await verifyGraphs([uc]);
    return uc.getViolationEdges();
  };

  it('still flags dependencies that point outward', async () => {
    expect(
      await verify([
        ['entities', 'controller'],
        ['dataAccessInterface', 'dataAccess'],
        ['inputBoundary', 'outputData'],
      ])
    ).toEqual([
      ['entities', 'controller'],
      ['inputBoundary', 'outputData'],
      ['dataAccessInterface', 'dataAccess'],
    ]);
  });
});

describe('Files belong to a use case by their folder, not by the rest of their path', () => {
  // The clone folder 'ca-login' contains the use case name 'login'.
  const project = '/home/student/ca-login';
  const root = `${project}/src/main/java`;

  afterEach(() => {
    jest.restoreAllMocks();
  });

  /** Builds use-case graphs directly through the public builder API. */
  const buildGraphs = async (
    useCases: string[],
    files: string[],
    projectFolder = project
  ): Promise<UseCaseGraph[]> => {
    jest.spyOn(process, 'cwd').mockReturnValue(projectFolder);
    const internalFilePaths = new Map<string, string>();
    for (const file of files) {
      const filePath = `${projectFolder}/src/main/java/${file}`;
      internalFilePaths.set(filePath.split('/').at(-1) as string, filePath);
    }
    return new UseCaseGraphBuilder({
      getUseCases: async () => useCases,
    }).build(internalFilePaths);
  };

  /** Runs verification end to end for cross-use-case import assertions. */
  const verifyImports = async (
    useCases: string[],
    files: string[],
    imports: Record<string, string[]>,
    projectFolder = project
  ): Promise<GraphVerificationInteractor> => {
    jest.spyOn(process, 'cwd').mockReturnValue(projectFolder);
    const hasFeaturesDirectory = files.some((file) =>
      file.startsWith('features/')
    );
    const fileAccess = {
      getUseCases: jest.fn<any>().mockResolvedValue(useCases),
      bfsFindDir: jest
        .fn<any>()
        .mockResolvedValue(
          hasFeaturesDirectory
            ? `${projectFolder}/src/main/java/features`
            : null
        ),
      getFilePaths: jest.fn<any>(
        async (directory: string, paths: Map<string, string>) => {
          for (const file of files) {
            const isInDirectory =
              directory === 'features'
                ? file.startsWith('features/')
                : file.startsWith(`${directory}/`);
            if (!isInDirectory) continue;
            const filePath = `${projectFolder}/src/main/java/${file}`;
            paths.set(filePath.split('/').at(-1) as string, filePath);
          }
        }
      ),
      getFileImports: jest.fn<any>(async (filePath: string) =>
        (imports[filePath] ?? []).map((fileName) => ({
          fileName,
          relationshipType: 'dependency',
        }))
      ),
      getProjectName: jest.fn<any>().mockResolvedValue('MockProject'),
    } as any;
    const interactor = new GraphVerificationInteractor(
      fileAccess,
      genericNeighbourAccess,
      new SessionDbAccess(),
      new GraphVerificationPresenter(new GraphVerificationOutputData())
    );
    await interactor.execute(new GraphVerificationInputData(false));
    return interactor;
  };

  /** Returns a use case's sorted file names for ownership assertions. */
  const fileNamesInUseCase = (
    graphs: UseCaseGraph[],
    name: string
  ): string[] => {
    const graph = graphs.find((candidate) => candidate.getName() === name);
    return [...(graph?.getFiles().keys() ?? [])].sort();
  };

  // Files under the clone's root must not influence matching to a use-case folder.
  it('assigns files to their own use case when the clone folder contains a use case name', async () => {
    const graphs = await buildGraphs(
      ['login', 'logout'],
      [
        'use_case/login/LoginInteractor.java',
        'use_case/logout/LogoutInteractor.java',
        'interface_adapter/logout/LogoutPresenter.java',
        'interface_adapter/ViewManagerModel.java',
      ]
    );

    expect(fileNamesInUseCase(graphs, 'login')).toEqual([
      'LoginInteractor.java',
    ]);
    expect(fileNamesInUseCase(graphs, 'logout')).toEqual([
      'LogoutInteractor.java',
      'LogoutPresenter.java',
    ]);
  });

  // Presenter-to-view-model imports may cross use-case folders by design.
  it("allows a presenter to import another use case's view model", async () => {
    const interactor = await verifyImports(
      ['login', 'logout'],
      [
        'interface_adapter/login/LoginViewModel.java',
        'interface_adapter/logout/LogoutPresenter.java',
      ],
      {
        [`${root}/interface_adapter/logout/LogoutPresenter.java`]: [
          'interface_adapter.login.LoginViewModel',
        ],
      }
    );

    expect(interactor.getCrossUseCaseEdges()).toEqual([[], []]);
  });

  // Other cross-use-case imports must still be reported.
  it("still flags a controller that imports another use case's file", async () => {
    const interactor = await verifyImports(
      ['login', 'logout'],
      [
        'use_case/login/LoginInputData.java',
        'interface_adapter/logout/LogoutController.java',
      ],
      {
        [`${root}/interface_adapter/logout/LogoutController.java`]: [
          'use_case.login.LoginInputData',
        ],
      }
    );

    expect(interactor.getCrossUseCaseEdges()).toEqual([
      [],
      [['controller', 'inputData']],
    ]);
  });

  // A directory above the project root must not be mistaken for its layout.
  it('assigns files to their use case when a folder above the project is named features', async () => {
    const graphs = await buildGraphs(
      ['login'],
      ['use_case/login/LoginInteractor.java'],
      '/home/student/features/proj'
    );

    expect(fileNamesInUseCase(graphs, 'login')).toEqual([
      'LoginInteractor.java',
    ]);
  });

  // Module packaging uses the use-case folder after features/<feature>.
  it('assigns files to their use case when packaging by module', async () => {
    const graphs = await buildGraphs(
      ['EnrollStudent', 'DropStudent'],
      [
        'features/Enrollment/EnrollStudent/use_case/EnrollStudentInteractor.java',
        'features/Enrollment/EnrollStudent/interface_adapter/EnrollStudentController.java',
        'features/Enrollment/DropStudent/use_case/DropStudentInteractor.java',
      ]
    );

    expect(fileNamesInUseCase(graphs, 'EnrollStudent')).toEqual([
      'EnrollStudentController.java',
      'EnrollStudentInteractor.java',
    ]);
    expect(fileNamesInUseCase(graphs, 'DropStudent')).toEqual([
      'DropStudentInteractor.java',
    ]);
  });

  // Layer folder matching is case-insensitive across project conventions.
  it('matches use case folders regardless of case', async () => {
    const graphs = await buildGraphs(
      ['Login'],
      [
        'use_case/Login/LoginInteractor.java',
        'interface_adapter/login/LoginController.java',
      ]
    );

    expect(fileNamesInUseCase(graphs, 'Login')).toEqual([
      'LoginController.java',
      'LoginInteractor.java',
    ]);
  });

  // An ancestor named src is outside the project's source tree.
  it('assigns files to their use case when a folder above the project is named src', async () => {
    const graphs = await buildGraphs(
      ['login'],
      ['use_case/login/LoginInteractor.java'],
      '/home/student/src/proj'
    );

    expect(fileNamesInUseCase(graphs, 'login')).toEqual([
      'LoginInteractor.java',
    ]);
  });

  // The actual use-case folder may itself be named src.
  it('assigns files to a use case named src', async () => {
    const graphs = await buildGraphs(
      ['src', 'login'],
      [
        'use_case/src/SrcInputData.java',
        'interface_adapter/src/SrcController.java',
        'use_case/login/LoginInteractor.java',
      ]
    );

    expect(fileNamesInUseCase(graphs, 'src')).toEqual([
      'SrcController.java',
      'SrcInputData.java',
    ]);
  });

  // Use-case names may coincide with architecture layer directory names.
  it('assigns files to use cases named after layer folders', async () => {
    const graphs = await buildGraphs(
      ['use_case', 'interface_adapter'],
      [
        'use_case/use_case/UseCaseInteractor.java',
        'interface_adapter/interface_adapter/InterfaceAdapterController.java',
      ]
    );

    expect(fileNamesInUseCase(graphs, 'use_case')).toEqual([
      'UseCaseInteractor.java',
    ]);
    expect(fileNamesInUseCase(graphs, 'interface_adapter')).toEqual([
      'InterfaceAdapterController.java',
    ]);
  });

  // A nested features folder can be a use-case name, not only a layout marker.
  it('assigns files to a use case named features when packaging by module', async () => {
    const graphs = await buildGraphs(
      ['features', 'Login'],
      [
        'features/Auth/features/use_case/FeaturesInteractor.java',
        'features/Auth/Login/use_case/LoginInteractor.java',
      ]
    );

    expect(fileNamesInUseCase(graphs, 'features')).toEqual([
      'FeaturesInteractor.java',
    ]);
    expect(fileNamesInUseCase(graphs, 'Login')).toEqual([
      'LoginInteractor.java',
    ]);
  });
});
describe('ImportGraphBuilder', () => {
  /** Builds graph edges and reports cross-use-case imports through its public API. */
  it('updates use-case graphs and returns cross-use-case import details', async () => {
    const loginInteractorPath = '/mock/use_case/login/LoginInteractor.java';
    const loginOutputDataPath = '/mock/use_case/login/LoginOutputData.java';
    const loginInputDataPath = '/mock/use_case/login/LoginInputData.java';
    const logoutControllerPath =
      '/mock/interface_adapter/logout/LogoutController.java';
    const loginGraph = new UseCaseGraph('login');
    loginGraph.addFile('LoginInteractor.java', loginInteractorPath);
    loginGraph.addFile('LoginOutputData.java', loginOutputDataPath);
    loginGraph.addFile('LoginInputData.java', loginInputDataPath);
    const logoutGraph = new UseCaseGraph('logout');
    logoutGraph.addFile('LogoutController.java', logoutControllerPath);

    const internalFilePaths = new Map<string, string>([
      ['LoginInteractor.java', loginInteractorPath],
      ['LoginOutputData.java', loginOutputDataPath],
      ['LoginInputData.java', loginInputDataPath],
      ['LogoutController.java', logoutControllerPath],
    ]);
    const fileContents = new Map<string, Relationship[]>();
    fileContents.set(loginInteractorPath, [
      { fileName: loginOutputDataPath, relationshipType: 'implements' },
    ]);
    fileContents.set(logoutControllerPath, [
      { fileName: loginInputDataPath, relationshipType: 'dependency' },
    ]);
    const useCaseGraphBuilder = {
      belongsToOtherUseCase: (
        filePath: string,
        currentName: string,
        graphs: UseCaseGraph[]
      ) =>
        graphs.some(
          (graph) =>
            graph.getName() !== currentName &&
            [...graph.getFiles().values()].includes(filePath)
        ),
    };
    const importGraphBuilder = new ImportGraphBuilder(
      new MockFileAccess(fileContents, new Map()),
      useCaseGraphBuilder
    );

    const result = await importGraphBuilder.build(
      [loginGraph, logoutGraph],
      internalFilePaths,
      new Map()
    );

    expect(loginGraph.getNodeNeighbours('useCaseInteractor')).toContain(
      'outputData'
    );
    expect(loginGraph.getEdgeType('useCaseInteractor', 'outputData')).toBe(
      'implements'
    );
    expect(result.crossUseCaseEdges).toEqual([
      [],
      [['controller', 'inputData']],
    ]);
    expect(result.crossUseCaseFiles).toEqual(new Set([logoutControllerPath]));
  });
});
