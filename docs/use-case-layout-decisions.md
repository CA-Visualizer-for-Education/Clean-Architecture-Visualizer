# Use Cases in CAVE: Decisions

Decisions made for two related changes:

- **Part A**: "CAVE: Add Use Case", the VS Code command that creates the files for a new use case (built).
- **Part B**: teaching CAVE to analyse projects packaged **by use case**, such as `CAWithBuilder` (analysis built; see status below).

## Terms

| Term | Folder shape | Example |
|---|---|---|
| **Layered** (package by layer) | `use_case/<UseCase>/…` and `interface_adapter/<UseCase>/…` | `cave-test-repo/clean-standard` |
| **Module** (package by feature, existing) | `features/<Feature>/<UseCase>/{use_case, interface_adapter}/…` | `cave-test-repo/module-clean-standard` |
| **By use case** (new) | `[<group>/]<use_case>/` holds the controller, presenter, view and view model, plus a `use_case/` subfolder for the business rules | `CAWithBuilder` (`authentication/login/use_case/…`) |

The code already uses "feature" for the `features/` module layout, so this document calls the new layout **by use case** to keep the two apart.

The dependency rules are the same in every layout. CAVE assigns a file to a layer by its **file name** (`…Controller`, `…Interactor`, …), not by its folder. Only how CAVE *finds* use cases depends on the layout.

---

## Part A: "CAVE: Add Use Case" (built)

| # | Decision | Why |
|---|---|---|
| A1 | Supports the **layered** layout only (`cave usecase <name>`). Module and by-use-case come later. | Smallest useful change. The command code is kept general so other layouts can be added. |
| A2 | The extension **runs the bundled engine CLI** (`cave usecase <name> --json`) rather than reimplementing it or calling the website. | The engine stays the single source of truth. It works the same way as Verify and needs no running website. |
| A3 | The name is typed in an **input box with live validation**: letters, digits and `_`, starting with a letter. Spaces are rejected, not stripped. | Students get exactly the name they typed. The engine would otherwise turn "log in" into `login` without saying so. |
| A4 | On success, the **Interactor file opens** and a notification says how many files were created. | Puts the student where they write code. |
| A5 | The command is `cave.addUseCase`, titled "CAVE: Add Use Case", **in the Command Palette only**. | A right-click menu on folders would raise the question of what happens when someone clicks a folder that isn't the project root. |
| A6 | New engine flag `cave usecase <name> --json` prints `{ok, useCase, files}` or `{ok:false, error}`. | The extension needs the created paths to open the Interactor. Same pattern as `verify --json`. |
| A7 | `cave usecase` now **exits with code 1 on failure**. Its plain output is otherwise unchanged. | Failures used to exit 0, so no script or tool could detect them. |
| A8 | Only one Add Use Case runs at a time. It doesn't block Verify or the website. | Prevents double-clicks without blocking unrelated commands. |
| A9 | Verify does **not** run automatically afterwards. | The new files are empty, so the result would only be noise. |
| A10 | The generated files stay **empty**. | Starter code is an engine feature that the CLI and website should get too. See open question O1. |
| A11 | Pure logic lives in `vscode-extension/src/useCase.ts` with Jest tests. The engine test checks the recorded paths. | Matches the existing split (`report.ts`, `runner.ts`). `extension.ts` is checked by hand. |

### What a new use case contains today (layered)

| Folder | Files created |
|---|---|
| `use_case/<Name>/` | `<Name>InputBoundary`, `<Name>InputData`, `<Name>UseCaseInteractor`, `<Name>OutputData`, `<Name>OutputBoundary` |
| `interface_adapter/<Name>/` | `<Name>Controller`, `<Name>Presenter` |

It creates **no** entity, data access interface, data access object, database, view, view model or state file. Entities and data access are usually shared between use cases, so a new use case shouldn't create its own copies. Whether to add a `<Name>DataAccessInterface` and/or `<Name>ViewModel` is open question O2.

---

## Part B: Analysing projects packaged by use case (analysis built)

| # | Decision | Why |
|---|---|---|
| B1 | The target shape is **`CAWithBuilder`**: `[<group>/]<use_case>/` with adapter, view and view-model files, plus `<use_case>/use_case/` with the boundaries, data, interactor and data access interface. | The layout taught in the course homework. CAVE currently reports `no_layout` on it. |
| B2 | It's a **third layout**. Layered and module stay unchanged. | No regressions for existing projects. |
| B3 | **Analysis only** for now (`cave verify`, `verify --json`, the website). Scaffolding stays layered, but its code is **kept general** so a by-use-case generator can be added. See B13. | Students mostly need to verify existing code. Generating code in the new layout is a separate change. |
| B4 | The layout is **detected automatically**. No `--layout` flag or setting. | Matches how `features/` is detected today. An override can be added if detection guesses wrong in practice. |
| B5 | Layout detection lives in **one function** (e.g. `FileAccess.detectLayout()`), which returns the layout and each use case with its folder. | It's currently written twice (`getUseCases()` and `buildFilePaths()`). Three layouts would make that worse. |
| B6 | **A use case is any folder that directly contains a `use_case/` subfolder.** The whole source tree is searched, not just the first match. | This marks a use case unambiguously in `CAWithBuilder`. `bfsFindDir` stops at the first match, which is why it fails today. |
| B7 | **Detection order:** a `features/` folder means module. Otherwise, a `use_case/` folder that **directly contains source files** means by use case. Otherwise it's layered. A project has one layout, and mixed layouts aren't merged. | Whether `use_case/` holds *files* (by use case) or *folders* (layered) is what tells them apart. |
| B8 | **A use case's files are everything inside its folder**, including `use_case/` and the controller, presenter, view, view model and state files next to it. Membership comes from the folder, not a name match. | The current `path.includes(name)` match is fragile (`Login` also catches `LoginAdmin`). Layered and module keep their current matching (O4). |
| B9 | **Shared (external) code is every other top-level folder** under the source root that holds no use case, **except `app/`**. | `CAWithBuilder` uses `user/` and `framework/`, not the fixed names CAVE expects (`entity`, `views`). `app/` wires every layer together by design and would only produce false violations. |
| B10 | Files whose names don't say their layer (`User`, `CommonUser`, `UserFactory`, `LoginState`) stay **unclassified** and aren't checked. This is a documented limitation. | Guessing a layer from the folder would create false violations, and the limitation applies to every layout (O3). |
| B11 | **A use case is named after its folder** (`login`, `change_password`). The group is added only when two names collide (`account/login`). Groups aren't shown as features on the website. | Short names in the common case, and no two use cases share a name. |
| B12 | **New test projects:** `cave-test-repo/usecase-clean-standard` and `usecase-violation-bad-import` (an Interactor imports a Presenter), modeled on `CAWithBuilder`'s shape with small new files, plus unit tests for `detectLayout()`. After the build, run verify on `CAWithBuilder` itself as a real-world check. | Each `cave-test-repo` folder is a CI test case. New files avoid copying course homework code into the test repo. |
| B13 | **Scaffolding is written generically:** each layout describes *which folders and files* make up a use case, and one generator creates them. Layered is the only layout provided for now. | Adding by-use-case (or module) generation later means adding a description, not a new code path. |

### Status

| Item | State |
|---|---|
| `FileAccess.detectLayout()` (B4–B7, B9, B11), type in `src/types/project-layout.ts` | Done |
| Verification uses folder membership for by-use-case projects (B8) | Done |
| Unit and end-to-end tests: `tests/backend/use_cases/by-use-case-layout.test.ts` | Done |
| Extension `no_layout` warning and README mention the by-use-case layout | Done |
| B5: layered and module still use `getUseCases()` / `buildFilePaths()`; `detectLayout()` only reports their kind | Not yet: moving them over changes existing results (O4) |
| B12: `cave-test-repo/usecase-*` projects and release-gate steps | Not yet: separate repo |
| B12: run verify on `CAWithBuilder` | Not yet |
| B13: generic scaffolding | Done for by use case: `cave usecase --group` (no `init` for this layout) |

---

## Part C: Making the professor's project pass (built)

`CAWithBuilder` is written by the course's professor, so CAVE must report no violations on it. The first run of Part B reported two kinds of false alarm.

| # | Decision | Why |
|---|---|---|
| C1 | ~~A file's layer comes from the end of its name.~~ **Dropped after rebasing onto `main`.** `main`'s #283 already treats `ViewManagerModel` as a view model, and #296 matches imports by the last part of the name, so the classifier is left unchanged. | Avoids a project-wide change to how layers are decided. |
| C2 | **Importing from another use case is allowed** (broadening `main`'s #297, which allowed only presenter → view model). The import is checked against the Dependency Rule like any other edge, and is no longer flagged with "(external)" just for crossing use cases. Applies to every layout. | The course allows it: `LoginPresenter` switches to the change-password screen through `ChangePasswordViewModel`. A cross-use-case import that breaks the rule (e.g. Output Data → Interactor) is still a violation. |

Result: `cave verify` on `CAWithBuilder` reports `✓ change_password`, `✓ login`, `✓ signup`. The existing `cave-test-repo` projects give the same results as before. The old tests that expected cross-use-case imports to be flagged were updated to the new rule.

Classifying files with **no** layer ending (e.g. `User` as an entity) is still open (O3).

---

## Open questions

| # | Question | Suggestion |
|---|---|---|
| O1 | Should generated files contain starter code (class/interface skeletons per language)? | Yes, in the engine, so the CLI, website and extension all get it. A separate change. |
| O2 | Should a new use case also include `<Name>DataAccessInterface` (in `use_case/`) and `<Name>ViewModel` (with the adapters)? Both appear in `CAWithBuilder`. | Add the data access interface. It belongs to the use case and students often forget it. The view model and view are optional, because not every use case has a screen. |
| O3 | Should files with no layer suffix (entities like `User`) be classified, e.g. by being in a shared folder? | A separate change covering all layouts, with tests for false positives. |
| O4 | Should the layered and module layouts also switch to folder-based membership (B8)? | Yes, later. It fixes the `Login`/`LoginAdmin` overlap, but it changes existing results, so it needs its own testing. |
| O5 | When by-use-case generation is added: where does a new use case go (which group), and how is the group chosen? | Ask for the group in a second input box (or pick from existing ones), mirroring `cave module_usecase <feature> <usecase>`. |

## Update: by-use-case generation

O5 is answered: `cave usecase <name> --group <folder>` creates `<group>/<snake_name>/` with the controller and presenter and a `use_case/` folder for the other five files. The VS Code extension picks the group from the existing ones, **Top level** or **New group…**.

**Limitation:** there is no `init` for this layout. `cave init` stays layered and `cave module_init` stays module. The layout is detected only once a `use_case/` folder holds files, so the first use case of a new project must be made by hand (or copied from an example); until then `cave usecase` creates a layered use case.
