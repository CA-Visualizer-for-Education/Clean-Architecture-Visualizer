# CAVE VS Code Extension: Overview for Review

The `feat/vscode-extension` branch adds a VS Code extension that runs CAVE inside the editor. Students install one `.vsix` file with the engine bundled inside, so no `npm install -g` is needed. The branch is rebased onto `main` and not yet pushed.

The extension does three jobs:

- **Check** a project against Clean Architecture and mark each violation on the offending `import` line.
- **Show** the CAVE website for the project without leaving the editor.
- **Create** the files for a new use case, in whichever layout the project uses.

To support it, the engine gains a machine-readable `--json` output, a third project layout (one folder per use case, as in `CAWithBuilder`), a broader rule for imports between use cases, and an empty-folder check for `cave init`.

## Commands

All commands are in the Command Palette (`Ctrl+Shift+P`) under **CAVE**. Each one runs the bundled engine CLI, so the extension and `cave` always behave the same.

| Command | Same as | What it does |
| --- | --- | --- |
| Verify Clean Architecture | `cave verify --json` | Checks the project, underlines each violating `import` in yellow, lists it in the Problems panel and prints a report in the CAVE terminal. Also on the status bar. |
| Start Website | `cave start` | Analyses the project and opens the CAVE website with a diagram per use case. |
| Stop Website | `cave end` | Stops the website; it also stops when VS Code closes. |
| Add Use Case | `cave usecase [--group]`, or `cave feature` + `cave module_usecase` | Creates a use case's files and opens its interactor. See below. |

### Add Use Case

One command covers every layout. It works out the layout the same way the engine does (`FileAccess.detectLayout()`), so students don't need to know which one their project uses.

| Project layout | How it is recognised | What Add Use Case does |
| --- | --- | --- |
| Layered | `use_case/` holds one folder per use case | Asks for a name, then runs `cave usecase <name>`: 5 files in `use_case/<Name>/` and 2 in `interface_adapter/<Name>/`, with starter code. |
| Module | There is a `features/` folder | Lists the features, with **New feature…** last. A new feature is created with `cave feature <name>`. Then asks for the use case name and runs `cave module_usecase <feature> <name>`: 5 files in `features/<Feature>/<Name>/use_case/` and 2 in `.../interface_adapter/`. |
| By use case (`CAWithBuilder`) | A `use_case/` folder holds files directly | Lists the existing group folders (e.g. `account`), plus **Top level** and **New group…**. Then asks for the name and runs `cave usecase <name> --group <group>`: a folder named in snake_case (`DeleteAccount` → `account/delete_account/`) holding the controller and presenter, and a `use_case/` folder inside it holding the other 5 files, with starter code. |

Names are checked as you type: letters and digits only, starting with a letter. That is the engine's own rule (`UseCaseName`). Only one create command runs at a time; it doesn't block Verify or the website. Verify does not run automatically afterwards, because the new files are still empty.

## Engine changes

The CLI and website get these changes too, since the extension only runs the engine.

| Change | What it does | Details |
| --- | --- | --- |
| `--json` output | `verify`, `usecase`, `feature` and `module_usecase` print one JSON result on stdout and send progress logs to stderr. They exit with code 1 on failure. | `verify --json` gives each violation a file path, line, snippet and a message such as "Student (entities) depends on controller…". See ADR 0005. |
| By-use-case layout | Checks projects packaged by use case, such as `CAWithBuilder`, where each use case folder holds its adapters and a `use_case/` subfolder. | A file belongs to the use case whose folder it is in. Other top-level folders except `app/` are shared code, and `src/test` is skipped. Layered and module projects are unchanged. |
| Imports between use cases | Allowed, and checked against the dependency rules like any other import. | Broadens #297, which allowed only presenter → view model. An import that breaks the rules, such as Output Data → another use case's Interactor, is still reported. |
| `cave init` empty-folder check | `init` and `module_init` run only in an empty folder. Hidden entries like `.git` and an empty `src/` are allowed, and `src/` is created if missing. | Otherwise they stop, name what they found and exit with code 1. The website's generate route follows the same rule. |
| Starter code | `cave usecase` fills new files with class or interface skeletons in the project's language. | Packages and imports come from the folders. `module_usecase` still creates empty files. |
| Windows fixes | Violations keep their file and line on Windows, and the bundled engine works with `main`'s tree-sitter parser. | |

The decisions behind the layout and import rules are in [use-case-layout-decisions.md](use-case-layout-decisions.md).

## Files to review

Paths are relative to the repo root; `cav/` stands for `clean-architecture-visualizer/`. Suggested order: the extension first, then the engine.

### Extension (`vscode-extension/`)

| File | What to look at |
| --- | --- |
| `src/extension.ts` | All commands: registration, the Add Use Case flow per layout, terminal report, diagnostics. Start here. |
| `src/feature.ts` | `detectProjectLayout` and the `feature` / `module_usecase` result parsers. |
| `src/useCase.ts` | Name validation and the `usecase` result parser. |
| `src/runner.ts` | Runs the bundled engine as a child process; resolves `cave.projectRoot`. |
| `src/report.ts` | Parses `verify --json` and turns it into diagnostics. |
| `src/visualizer.ts` | Starts and stops the website. |
| `scripts/build.mjs` | Bundles the engine, website and tree-sitter `.wasm` files into `dist/`. |
| `package.json` | Command list, settings, activation. |
| `README.md`, `RELEASING.md` | User docs and release steps. |
| `tests/*.test.ts` | Unit tests for the files above (52 tests). |

### Engine: `--json` and create commands

| File | What to look at |
| --- | --- |
| `cav/src/app/index.ts` | `--json` options and `runCreateCommand`. |
| `cav/src/app/appBuilder.ts` | `runJsonVerification`; create commands return results. |
| `cav/src/interface_adapter/verifyJson/verifyJsonPresenter.ts` | Builds the `verify --json` report. |
| `cav/src/use_case/getViolations/GetViolationsInteractor.ts` | Violation messages, project-relative paths, Windows path fix. |
| `cav/src/use_case/createUseCase/createUseCaseInteractor.ts`, `useCaseTemplates.ts` | Starter code and the created-file list. |
| `cav/src/use_case/createModuleUseCase/createModuleUseCaseInteractor.ts` | Records created files. |

### Engine: layouts and verification

| File | What to look at |
| --- | --- |
| `cav/src/data_access/fileAccess.ts` | `detectLayout`, `getFilePathsIn`, `listDirectory`. |
| `cav/src/types/project-layout.ts` | The layout types. |
| `cav/src/use_case/graphVerification/graphVerificationInteractor.ts` | By-use-case branches in `buildFilePaths` / `buildUseCaseGraphs`; the rule for imports between use cases. |

### Engine: init

| File | What to look at |
| --- | --- |
| `cav/src/use_case/initProject/project-folder-check.ts` | The empty-folder rule. |
| `cav/src/use_case/initProject/initProjectInteractor.ts`, `cav/src/use_case/initModuleProject/initModuleProjectInteractor.ts` | Use the check; create `src/`. |

### Engine tests

In `cav/tests/backend/use_cases/`: `by-use-case-layout.test.ts`, `verifyJson.test.ts`, `useCaseTemplates.test.ts`, `createUseCase.test.ts`, `graphVerification.test.ts`, `init-project.test.ts`, `initModuleProject.test.ts`. Also `cav/tests/backend/doubles/mock-file-access.ts`.

### Docs and CI

- `docs/use-case-layout-decisions.md`
- `docs/developers/adr/0005-vscode-extension-json-seam.md`
- `docs/vscode-extension-publishing-decisions.md`
- `docs/users/intro.md`
- `.github/workflows/ci.yml`, `.github/workflows/publish-vscode-extension.yml`

## Known issues and open questions

- **Windows test failures:** 28 engine tests fail on Windows because they expect `/` paths. 26 of them also fail on `main`; the other 2 are this branch's starter-code tests. All should pass on Linux CI, which has not run yet.
- **Push:** the branch was rebased, so it needs `git push --force-with-lease`. Tell teammates who use `feat/vscode-extension`.
- **No `cave init` for the by-use-case layout:** `cave init` always creates the layered layout and `cave module_init` the module layout. A project is recognised as by use case only once some `use_case/` folder holds files, so in a new, empty project Add Use Case creates a layered use case. Start the first by-use-case folder by hand or from an example. Documented in `docs/users/intro.md` and the extension README.
- **Folder names are snake_case** (`delete_account`) while class names stay PascalCase, matching `CAWithBuilder`. Views and view models are not generated in any layout.
- **Starter code for module use cases:** `module_usecase` still creates empty files, unlike `usecase`.
- **Files with no layer ending** (for example `User`) are not classified or checked, in any layout (O3).
- **Release-gate test projects:** `cave verify` passes on `CAWithBuilder` and gives the expected results on two `cave-test-repo` projects, but the `usecase-*` test projects for the release gate are not written yet (B12).
