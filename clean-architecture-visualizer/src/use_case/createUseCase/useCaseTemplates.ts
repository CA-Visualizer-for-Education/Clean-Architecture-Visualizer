import path from 'node:path';

/**
 * Starter code for the files of a new use case.
 *
 * Kept independent of the folder layout: the caller says which folder each
 * layer goes in (`dirs`), and imports/packages are derived from those folders.
 * Supporting another layout (e.g. by use case: `<name>/` + `<name>/use_case/`)
 * only needs different `dirs`, not new templates.
 *
 * Comments in the templates must not name classes from other layers: CAVE scans
 * file bodies for class names, so a mention would count as a dependency.
 */

export type UseCaseLanguage = 'java' | 'python' | 'javascript' | 'typescript';

export type UseCaseLayer = 'useCase' | 'interfaceAdapter';

export type UseCaseFileKind =
  | 'InputBoundary'
  | 'InputData'
  | 'UseCaseInteractor'
  | 'OutputData'
  | 'OutputBoundary'
  | 'Controller'
  | 'Presenter';

/** The files of a use case, in creation order, and the layer each belongs to. */
export const USE_CASE_FILES: ReadonlyArray<{
  kind: UseCaseFileKind;
  layer: UseCaseLayer;
}> = [
  { kind: 'InputBoundary', layer: 'useCase' },
  { kind: 'InputData', layer: 'useCase' },
  { kind: 'UseCaseInteractor', layer: 'useCase' },
  { kind: 'OutputData', layer: 'useCase' },
  { kind: 'OutputBoundary', layer: 'useCase' },
  { kind: 'Controller', layer: 'interfaceAdapter' },
  { kind: 'Presenter', layer: 'interfaceAdapter' },
];

const LAYER_OF = Object.fromEntries(
  USE_CASE_FILES.map((f) => [f.kind, f.layer])
) as Record<UseCaseFileKind, UseCaseLayer>;

export const LANGUAGE_EXTENSIONS: Record<UseCaseLanguage, string> = {
  python: 'py',
  java: 'java',
  javascript: 'js',
  typescript: 'ts',
};

export type UseCaseTemplateContext = {
  /** Use case name, used as the class-name prefix (e.g. `Login`). */
  name: string;
  language: UseCaseLanguage;
  /** Absolute folder of each layer's files. */
  dirs: Record<UseCaseLayer, string>;
  /**
   * Source root that packages/modules are relative to (e.g. `src/main/java`),
   * or null if unknown; Java then gets no package line and Python plain imports.
   */
  sourceRoot: string | null;
};

export function useCaseFileName(
  kind: UseCaseFileKind,
  ctx: Pick<UseCaseTemplateContext, 'name' | 'language'>
): string {
  return `${ctx.name}${kind}.${LANGUAGE_EXTENSIONS[ctx.language]}`;
}

export function renderUseCaseFile(
  kind: UseCaseFileKind,
  ctx: UseCaseTemplateContext
): string {
  switch (ctx.language) {
    case 'java':
      return renderJava(kind, ctx);
    case 'python':
      return renderPython(kind, ctx);
    case 'typescript':
      return renderTs(kind, ctx, true);
    case 'javascript':
      return renderTs(kind, ctx, false);
  }
}

// --- wording ---------------------------------------------------------------

/**
 * Wording shared by the templates of every language. Change it here to change
 * it everywhere. Keep other layers' class names out of it (see the note above).
 */
const TEXT = {
  /** First line of each file's class/interface doc comment. */
  classDoc: {
    InputBoundary: (name: string) =>
      `Input boundary of the ${name} use case. The controller calls it and the interactor implements it.`,
    InputData: (name: string) => `The input passed into the ${name} use case.`,
    UseCaseInteractor: (name: string) =>
      `Business rules for the ${name} use case.`,
    OutputData: (name: string) => `Output of the ${name} use case.`,
    OutputBoundary: (name: string) =>
      `Output boundary of the ${name} use case. The interactor calls it and the presenter implements it.`,
    Controller: (name: string) =>
      `Controller of the ${name} use case. It turns user input into input data and runs the use case.`,
    Presenter: (name: string) =>
      `Presenter of the ${name} use case. It turns the use case's result into something the view can show.`,
  } satisfies Record<UseCaseFileKind, (name: string) => string>,
  /** Method doc comments. */
  runUseCase: 'Runs the use case.',
  runNamedUseCase: (name: string) => `Runs the ${name} use case.`,
  prepareSuccess: 'Prepares the view for a successful result.',
  prepareFail: 'Prepares the view for a failure.',
  inputDataParam: 'the input to the use case',
  outputDataParam: 'the result of the use case',
  errorMessageParam: 'why the use case failed',
  /** TODO comments left for the student. */
  todo: {
    dataFields: {
      java: 'add the fields this use case needs, set them in the constructor and add getters.',
      python:
        'add the fields this use case needs as parameters and attributes.',
      javascript:
        'add the fields this use case needs as constructor parameters.',
      typescript:
        'add the fields this use case needs as constructor parameters.',
    } satisfies Record<UseCaseLanguage, string>,
    interactor:
      'implement the use case, then report the result through the output boundary.',
    controller:
      "take the user's input as parameters and put it in the input data.",
    presentSuccess: 'update the view model with the result.',
    presentFail: 'update the view model with the error.',
  },
};

// --- helpers ---------------------------------------------------------------

/** Folder segments of a layer relative to the source root, or null if outside it. */
function packageSegments(
  ctx: UseCaseTemplateContext,
  layer: UseCaseLayer
): string[] | null {
  if (!ctx.sourceRoot) return null;
  const rel = path.relative(ctx.sourceRoot, ctx.dirs[layer]);
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.split(path.sep);
}

function cls(ctx: UseCaseTemplateContext, kind: UseCaseFileKind): string {
  return `${ctx.name}${kind}`;
}

/** Kinds each file refers to (and so must import when in another folder). */
const USES: Record<UseCaseFileKind, UseCaseFileKind[]> = {
  InputBoundary: ['InputData'],
  InputData: [],
  UseCaseInteractor: [
    'InputBoundary',
    'InputData',
    'OutputBoundary',
    'OutputData',
  ],
  OutputData: [],
  OutputBoundary: ['OutputData'],
  Controller: ['InputBoundary', 'InputData'],
  Presenter: ['OutputBoundary', 'OutputData'],
};

// --- Java ------------------------------------------------------------------

function renderJava(
  kind: UseCaseFileKind,
  ctx: UseCaseTemplateContext
): string {
  const n = (k: UseCaseFileKind) => cls(ctx, k);
  const own = packageSegments(ctx, LAYER_OF[kind]);
  const header: string[] = [];
  if (own) header.push(`package ${own.join('.')};`, '');
  // Same-package classes need no import; other layers do.
  const imports = USES[kind]
    .filter((k) => LAYER_OF[k] !== LAYER_OF[kind])
    .map((k) => {
      const pkg = packageSegments(ctx, LAYER_OF[k]);
      return pkg ? `import ${pkg.join('.')}.${n(k)};` : null;
    })
    .filter((line): line is string => line !== null);
  if (imports.length) header.push(...imports, '');

  const body = (() => {
    switch (kind) {
      case 'InputBoundary':
        return `/**
 * ${TEXT.classDoc.InputBoundary(ctx.name)}
 */
public interface ${n(kind)} {

    /**
     * ${TEXT.runUseCase}
     * @param inputData ${TEXT.inputDataParam}
     */
    void execute(${n('InputData')} inputData);
}`;
      case 'InputData':
      case 'OutputData': {
        return `/**
 * ${TEXT.classDoc[kind](ctx.name)}
 */
public class ${n(kind)} {

    // TODO: ${TEXT.todo.dataFields.java}

    public ${n(kind)}() {
    }
}`;
      }
      case 'OutputBoundary':
        return `/**
 * ${TEXT.classDoc.OutputBoundary(ctx.name)}
 */
public interface ${n(kind)} {

    /**
     * ${TEXT.prepareSuccess}
     * @param outputData ${TEXT.outputDataParam}
     */
    void prepareSuccessView(${n('OutputData')} outputData);

    /**
     * ${TEXT.prepareFail}
     * @param errorMessage ${TEXT.errorMessageParam}
     */
    void prepareFailView(String errorMessage);
}`;
      case 'UseCaseInteractor':
        return `/**
 * ${TEXT.classDoc.UseCaseInteractor(ctx.name)}
 */
public class ${n(kind)} implements ${n('InputBoundary')} {

    private final ${n('OutputBoundary')} outputBoundary;

    public ${n(kind)}(${n('OutputBoundary')} outputBoundary) {
        this.outputBoundary = outputBoundary;
    }

    @Override
    public void execute(${n('InputData')} inputData) {
        // TODO: ${TEXT.todo.interactor}
        final ${n('OutputData')} outputData = new ${n('OutputData')}();
        outputBoundary.prepareSuccessView(outputData);
    }
}`;
      case 'Controller':
        return `/**
 * ${TEXT.classDoc.Controller(ctx.name)}
 */
public class ${n(kind)} {

    private final ${n('InputBoundary')} inputBoundary;

    public ${n(kind)}(${n('InputBoundary')} inputBoundary) {
        this.inputBoundary = inputBoundary;
    }

    /**
     * ${TEXT.runNamedUseCase(ctx.name)}
     */
    public void execute() {
        // TODO: ${TEXT.todo.controller}
        final ${n('InputData')} inputData = new ${n('InputData')}();
        inputBoundary.execute(inputData);
    }
}`;
      case 'Presenter':
        return `/**
 * ${TEXT.classDoc.Presenter(ctx.name)}
 */
public class ${n(kind)} implements ${n('OutputBoundary')} {

    @Override
    public void prepareSuccessView(${n('OutputData')} outputData) {
        // TODO: ${TEXT.todo.presentSuccess}
    }

    @Override
    public void prepareFailView(String errorMessage) {
        // TODO: ${TEXT.todo.presentFail}
    }
}`;
    }
  })();

  return `${header.length ? `${header.join('\n')}\n` : ''}${body}\n`;
}

// --- Python ----------------------------------------------------------------

function renderPython(
  kind: UseCaseFileKind,
  ctx: UseCaseTemplateContext
): string {
  const n = (k: UseCaseFileKind) => cls(ctx, k);
  const imports: string[] = [];
  const abstract = kind === 'InputBoundary' || kind === 'OutputBoundary';
  if (abstract) imports.push('from abc import ABC, abstractmethod');
  for (const k of USES[kind]) {
    const pkg = packageSegments(ctx, LAYER_OF[k]);
    const module = pkg ? [...pkg, n(k)].join('.') : n(k);
    imports.push(`from ${module} import ${n(k)}`);
  }
  const header = imports.length ? `${imports.join('\n')}\n\n\n` : '';

  const body = (() => {
    switch (kind) {
      case 'InputBoundary':
        return `class ${n(kind)}(ABC):
    """${TEXT.classDoc.InputBoundary(ctx.name)}"""

    @abstractmethod
    def execute(self, input_data: ${n('InputData')}) -> None:
        """${TEXT.runUseCase}"""`;
      case 'InputData':
      case 'OutputData': {
        return `class ${n(kind)}:
    """${TEXT.classDoc[kind](ctx.name)}"""

    def __init__(self) -> None:
        # TODO: ${TEXT.todo.dataFields.python}
        pass`;
      }
      case 'OutputBoundary':
        return `class ${n(kind)}(ABC):
    """${TEXT.classDoc.OutputBoundary(ctx.name)}"""

    @abstractmethod
    def prepare_success_view(self, output_data: ${n('OutputData')}) -> None:
        """${TEXT.prepareSuccess}"""

    @abstractmethod
    def prepare_fail_view(self, error_message: str) -> None:
        """${TEXT.prepareFail}"""`;
      case 'UseCaseInteractor':
        return `class ${n(kind)}(${n('InputBoundary')}):
    """${TEXT.classDoc.UseCaseInteractor(ctx.name)}"""

    def __init__(self, output_boundary: ${n('OutputBoundary')}) -> None:
        self._output_boundary = output_boundary

    def execute(self, input_data: ${n('InputData')}) -> None:
        # TODO: ${TEXT.todo.interactor}
        output_data = ${n('OutputData')}()
        self._output_boundary.prepare_success_view(output_data)`;
      case 'Controller':
        return `class ${n(kind)}:
    """${TEXT.classDoc.Controller(ctx.name)}"""

    def __init__(self, input_boundary: ${n('InputBoundary')}) -> None:
        self._input_boundary = input_boundary

    def execute(self) -> None:
        """${TEXT.runNamedUseCase(ctx.name)}"""
        # TODO: ${TEXT.todo.controller}
        input_data = ${n('InputData')}()
        self._input_boundary.execute(input_data)`;
      case 'Presenter':
        return `class ${n(kind)}(${n('OutputBoundary')}):
    """${TEXT.classDoc.Presenter(ctx.name)}"""

    def prepare_success_view(self, output_data: ${n('OutputData')}) -> None:
        # TODO: ${TEXT.todo.presentSuccess}
        pass

    def prepare_fail_view(self, error_message: str) -> None:
        # TODO: ${TEXT.todo.presentFail}
        pass`;
    }
  })();

  return `${header}${body}\n`;
}

// --- TypeScript / JavaScript -----------------------------------------------

function importPath(
  ctx: UseCaseTemplateContext,
  from: UseCaseFileKind,
  to: UseCaseFileKind
): string {
  const fromDir = ctx.dirs[LAYER_OF[from]];
  const toDir = ctx.dirs[LAYER_OF[to]];
  let rel = path.relative(fromDir, toDir).split(path.sep).join('/');
  rel = rel === '' ? '.' : rel.startsWith('.') ? rel : `./${rel}`;
  // '.js' also resolves to the .ts file in TypeScript, and is required by Node ESM.
  return `${rel}/${cls(ctx, to)}.js`;
}

function renderTs(
  kind: UseCaseFileKind,
  ctx: UseCaseTemplateContext,
  ts: boolean
): string {
  const n = (k: UseCaseFileKind) => cls(ctx, k);
  // In JS, boundaries are classes, so the interactor/presenter extend them and
  // need a value import; data classes are constructed, so they do too.
  const typeOnly = (k: UseCaseFileKind) =>
    ts &&
    (k === 'InputBoundary' ||
      k === 'OutputBoundary' ||
      (k === 'InputData' && kind !== 'Controller') ||
      (k === 'OutputData' && kind !== 'UseCaseInteractor'));
  // JS boundaries only refer to data classes in JSDoc, so they import nothing.
  const uses =
    !ts && (kind === 'InputBoundary' || kind === 'OutputBoundary')
      ? []
      : USES[kind];
  const imports = uses.map(
    (k) =>
      `import ${typeOnly(k) ? 'type ' : ''}{ ${n(k)} } from '${importPath(ctx, kind, k)}';`
  );
  const header = imports.length ? `${imports.join('\n')}\n\n` : '';
  const t = (annotation: string) => (ts ? annotation : '');

  const body = (() => {
    switch (kind) {
      case 'InputBoundary':
        return ts
          ? `/** ${TEXT.classDoc.InputBoundary(ctx.name)} */
export interface ${n(kind)} {
  /** ${TEXT.runUseCase} */
  execute(inputData: ${n('InputData')}): void;
}`
          : `/** ${TEXT.classDoc.InputBoundary(ctx.name)} */
export class ${n(kind)} {
  /** ${TEXT.runUseCase} */
  execute(inputData) {
    throw new Error('Not implemented');
  }
}`;
      case 'InputData':
      case 'OutputData': {
        return `/** ${TEXT.classDoc[kind](ctx.name)} */
export class ${n(kind)} {
  // TODO: ${TEXT.todo.dataFields[ctx.language]}
  constructor() {}
}`;
      }
      case 'OutputBoundary':
        return ts
          ? `/** ${TEXT.classDoc.OutputBoundary(ctx.name)} */
export interface ${n(kind)} {
  /** ${TEXT.prepareSuccess} */
  prepareSuccessView(outputData: ${n('OutputData')}): void;

  /** ${TEXT.prepareFail} */
  prepareFailView(errorMessage: string): void;
}`
          : `/** ${TEXT.classDoc.OutputBoundary(ctx.name)} */
export class ${n(kind)} {
  /** ${TEXT.prepareSuccess} */
  prepareSuccessView(outputData) {
    throw new Error('Not implemented');
  }

  /** ${TEXT.prepareFail} */
  prepareFailView(errorMessage) {
    throw new Error('Not implemented');
  }
}`;
      case 'UseCaseInteractor':
        return `/** ${TEXT.classDoc.UseCaseInteractor(ctx.name)} */
export class ${n(kind)} ${ts ? 'implements' : 'extends'} ${n('InputBoundary')} {
  ${ts ? `constructor(private readonly outputBoundary: ${n('OutputBoundary')}) {}` : `constructor(outputBoundary) {\n    super();\n    this.outputBoundary = outputBoundary;\n  }`}

  execute(inputData${t(`: ${n('InputData')}`)})${t(': void')} {
    // TODO: ${TEXT.todo.interactor}
    const outputData = new ${n('OutputData')}();
    this.outputBoundary.prepareSuccessView(outputData);
  }
}`;
      case 'Controller':
        return `/** ${TEXT.classDoc.Controller(ctx.name)} */
export class ${n(kind)} {
  ${ts ? `constructor(private readonly inputBoundary: ${n('InputBoundary')}) {}` : `constructor(inputBoundary) {\n    this.inputBoundary = inputBoundary;\n  }`}

  /** ${TEXT.runNamedUseCase(ctx.name)} */
  execute()${t(': void')} {
    // TODO: ${TEXT.todo.controller}
    const inputData = new ${n('InputData')}();
    this.inputBoundary.execute(inputData);
  }
}`;
      case 'Presenter':
        return `/** ${TEXT.classDoc.Presenter(ctx.name)} */
export class ${n(kind)} ${ts ? 'implements' : 'extends'} ${n('OutputBoundary')} {
  prepareSuccessView(outputData${t(`: ${n('OutputData')}`)})${t(': void')} {
    // TODO: ${TEXT.todo.presentSuccess}
  }

  prepareFailView(errorMessage${t(': string')})${t(': void')} {
    // TODO: ${TEXT.todo.presentFail}
  }
}`;
    }
  })();

  return `${header}${body}\n`;
}
