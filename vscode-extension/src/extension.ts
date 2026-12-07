import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import {
  type DirEntry,
  detectProjectLayout,
  parseFeatureResult,
  parseModuleUseCaseResult,
} from './feature';
import {
  describeUnlocated,
  parseReport,
  planReport,
  type ReportPlan,
} from './report';
import { resolveProjectRoot, runEngine } from './runner';
import {
  fileToOpen,
  parseCreateResult,
  validateFeatureName,
  validateGroupName,
  validateUseCaseName,
} from './useCase';
import { Visualizer } from './visualizer';

const SOURCE = 'CAVE';

let diagnostics: vscode.DiagnosticCollection;
let output: vscode.OutputChannel;
let running = false;
let visualizer: Visualizer | undefined;
let visualizerStarting = false;
let creatingFiles = false;

// --- CAVE terminal -------------------------------------------------------
// A pseudoterminal: VSCode shows it in the Terminal panel, but no shell or
// Node install is needed because the extension writes the text itself.
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const UNDERLINE = '\x1b[4m';
const RESET = '\x1b[0m';
const SEPARATOR = '-'.repeat(60);

let terminal: vscode.Terminal | undefined;
let terminalWriter: vscode.EventEmitter<string> | undefined;
let terminalReady: Promise<void> | undefined;

function caveTerminal(): Promise<void> {
  if (terminal && terminal.exitStatus === undefined && terminalReady) {
    return terminalReady;
  }
  const writer = new vscode.EventEmitter<string>();
  let markReady!: () => void;
  terminalReady = new Promise((resolve) => (markReady = resolve));
  terminalWriter = writer;
  terminal = vscode.window.createTerminal({
    name: 'CAVE',
    pty: {
      onDidWrite: writer.event,
      open: () => markReady(),
      close: () => {
        terminal = undefined;
        terminalWriter = undefined;
        terminalReady = undefined;
      },
    },
  });
  return terminalReady;
}

async function printToTerminal(lines: string[]): Promise<void> {
  const ready = caveTerminal();
  terminal?.show(true); // true: keep focus in the editor
  await ready;
  terminalWriter?.fire(
    `${[SEPARATOR, ...lines, SEPARATOR].join('\r\n')}\r\n\r\n`
  );
}

function terminalReport(plan: ReportPlan, projectRoot: string): string[] {
  const header = `${BOLD}CAVE${RESET} ${DIM}${new Date().toLocaleTimeString()} · ${projectRoot}${RESET}`;
  if (plan.kind === 'clean') {
    return [
      header,
      `${GREEN}✓ Project adheres to Clean Architecture${RESET} (${plan.useCaseCount} use case(s) checked).`,
    ];
  }
  if (plan.kind === 'no_layout') {
    return [
      header,
      `${YELLOW}⚠ CAVE could not find a Clean Architecture layout.${RESET}`,
      '  It looks for src/use_case (one folder per use case) and src/interface_adapter,',
      '  a "features" folder, or one folder per use case that holds its own use_case',
      '  folder (e.g. login/use_case). If your project is in a sub-folder, set "cave.projectRoot".',
    ];
  }
  const total = plan.diagnostics.length + plan.unlocated.length;
  const lines = [
    header,
    `${YELLOW}${BOLD}⚠ CAVE found ${total} Clean Architecture violation(s):${RESET}`,
    '',
  ];
  for (const d of plan.diagnostics) {
    // "file:line" is clickable in the VSCode terminal.
    const where = `${path.relative(projectRoot, d.absolutePath)}:${d.line + 1}`;
    lines.push(
      `  ${YELLOW}⚠${RESET} ${UNDERLINE}${where}${RESET}`,
      `    Clean Architecture Violation: ${d.message} ${DIM}(${d.code})${RESET}`
    );
  }
  for (const v of plan.unlocated) {
    lines.push(
      `  ${YELLOW}⚠${RESET} (no file location)`,
      `    Clean Architecture Violation: ${describeUnlocated(v)}`
    );
  }
  return lines;
}

export function activate(context: vscode.ExtensionContext): void {
  diagnostics = vscode.languages.createDiagnosticCollection('cave');
  output = vscode.window.createOutputChannel('CAVE');

  const statusItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Left
  );
  statusItem.text = '$(checklist) CAVE';
  statusItem.tooltip = 'Verify Clean Architecture';
  statusItem.command = 'cave.verify';
  statusItem.show();

  context.subscriptions.push(
    diagnostics,
    output,
    { dispose: () => terminal?.dispose() },
    statusItem,
    vscode.commands.registerCommand('cave.verify', () => verify(context)),
    vscode.commands.registerCommand('cave.startWebsite', () =>
      startWebsite(context)
    ),
    vscode.commands.registerCommand('cave.stopWebsite', stopWebsite),
    vscode.commands.registerCommand('cave.addUseCase', () =>
      addUseCase(context)
    ),
    { dispose: () => visualizer?.stop() }
  );
}

export function deactivate(): void {
  visualizer?.stop();
}

function enginePathFor(context: vscode.ExtensionContext): string {
  return vscode.Uri.joinPath(
    context.extensionUri,
    'dist',
    'engine',
    'src',
    'app',
    'index.mjs'
  ).fsPath;
}

/** Pick the workspace folder and apply `cave.projectRoot`; shows a message and returns undefined on failure. */
async function resolveRootOrWarn(): Promise<string | undefined> {
  const folder = await pickWorkspaceFolder();
  if (!folder) {
    vscode.window.showWarningMessage(
      'CAVE: open your project folder first (File → Open Folder…).'
    );
    return undefined;
  }
  const setting = vscode.workspace
    .getConfiguration('cave', folder.uri)
    .get<string>('projectRoot');
  const projectRoot = resolveProjectRoot(folder.uri.fsPath, setting);
  if (!fs.existsSync(projectRoot)) {
    vscode.window.showErrorMessage(
      `CAVE: the folder set in "cave.projectRoot" does not exist: ${projectRoot}`
    );
    return undefined;
  }
  return projectRoot;
}

function offerVisualizer(v: Visualizer, message: string): void {
  vscode.window
    .showInformationMessage(message, 'Open in Browser', 'Stop')
    .then((choice) => {
      if (choice === 'Open in Browser') {
        vscode.env.openExternal(vscode.Uri.parse(v.url));
      }
      if (choice === 'Stop') stopWebsite();
    });
}

/** `cave start`: analyse the project and open the CAVE website. */
async function startWebsite(context: vscode.ExtensionContext): Promise<void> {
  if (visualizerStarting) {
    vscode.window.showInformationMessage('The CAVE website is starting…');
    return;
  }
  if (visualizer?.running) {
    offerVisualizer(
      visualizer,
      `The CAVE website is already running at ${visualizer.url}. To see recent code changes, stop it and open it again.`
    );
    return;
  }

  const projectRoot = await resolveRootOrWarn();
  if (!projectRoot) return;

  visualizerStarting = true;
  output.appendLine(`Starting the CAVE website for ${projectRoot} …`);
  try {
    const started = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: 'CAVE: analysing your project and starting the website…',
      },
      () =>
        Visualizer.start({
          enginePath: enginePathFor(context),
          projectRoot,
          onOutput: (text) => output.append(text),
          onExit: (code) => {
            output.appendLine(`The CAVE website stopped (code ${code}).`);
            if (visualizer === started) visualizer = undefined;
          },
        })
    );
    visualizer = started;
    // The engine opens the browser itself; this notification is the way back to it.
    offerVisualizer(started, `The CAVE website is running at ${started.url}.`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    output.appendLine(`Error: ${message}`);
    const choice = await vscode.window.showErrorMessage(
      `CAVE could not start the website: ${message}`,
      'Show Log'
    );
    if (choice === 'Show Log') output.show();
  } finally {
    visualizerStarting = false;
  }
}

function stopWebsite(): void {
  if (!visualizer?.running) {
    vscode.window.showInformationMessage('The CAVE website is not running.');
    return;
  }
  visualizer.stop();
  visualizer = undefined;
  vscode.window.showInformationMessage('Stopped the CAVE website.');
}

async function pickWorkspaceFolder(): Promise<
  vscode.WorkspaceFolder | undefined
> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  if (folders.length <= 1) return folders[0];
  // Prefer the folder of the active editor in a multi-root workspace.
  const activeUri = vscode.window.activeTextEditor?.document.uri;
  const active = activeUri && vscode.workspace.getWorkspaceFolder(activeUri);
  return active ?? vscode.window.showWorkspaceFolderPick();
}

async function verify(context: vscode.ExtensionContext): Promise<void> {
  if (running) {
    vscode.window.showInformationMessage('CAVE is already analysing.');
    return;
  }

  const projectRoot = await resolveRootOrWarn();
  if (!projectRoot) return;
  const enginePath = enginePathFor(context);

  running = true;
  output.appendLine(`Analysing ${projectRoot} …`);
  try {
    const result = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Window,
        title: 'CAVE: verifying Clean Architecture',
      },
      () => runEngine({ enginePath, projectRoot })
    );
    if (result.stderr.trim()) output.appendLine(result.stderr.trim());
    if (result.exitCode !== 0) {
      throw new Error(`The CAVE engine exited with code ${result.exitCode}.`);
    }
    const plan = planReport(parseReport(result.stdout), projectRoot);
    show(plan);
    await printToTerminal(terminalReport(plan, projectRoot));
  } catch (err) {
    diagnostics.clear();
    const message = err instanceof Error ? err.message : String(err);
    output.appendLine(`Error: ${message}`);
    const choice = await vscode.window.showErrorMessage(
      `CAVE could not analyse the project: ${message}`,
      'Show Log'
    );
    if (choice === 'Show Log') output.show();
  } finally {
    running = false;
  }
}

function show(plan: ReportPlan): void {
  // Each run replaces the previous run's results.
  diagnostics.clear();

  if (plan.kind === 'clean') {
    output.appendLine(`✓ ${plan.useCaseCount} use case(s), no violations.`);
    vscode.window.showInformationMessage(
      '✓ Project adheres to Clean Architecture.'
    );
    return;
  }

  if (plan.kind === 'no_layout') {
    output.appendLine('No recognizable Clean Architecture layout found.');
    vscode.window.showWarningMessage(
      'CAVE could not find a Clean Architecture layout. It looks for a "src" folder ' +
        'containing "use_case" (with one sub-folder per use case) and "interface_adapter", ' +
        'a "features" folder, or one folder per use case that holds its own "use_case" folder. If your project lives in a sub-folder, set "cave.projectRoot".'
    );
    return;
  }

  const byFile = new Map<string, vscode.Diagnostic[]>();
  for (const d of plan.diagnostics) {
    const diagnostic = new vscode.Diagnostic(
      // Whole line: the engine reports a line number but no column.
      new vscode.Range(d.line, 0, d.line, Number.MAX_SAFE_INTEGER),
      // Prefix so students know the extension flagged it, not the compiler.
      `Clean Architecture Violation: ${d.message}`,
      vscode.DiagnosticSeverity.Warning
    );
    diagnostic.source = SOURCE;
    diagnostic.code = d.code;
    const list = byFile.get(d.absolutePath) ?? [];
    list.push(diagnostic);
    byFile.set(d.absolutePath, list);
  }
  for (const [file, list] of byFile) {
    diagnostics.set(vscode.Uri.file(file), list);
  }

  const total = plan.diagnostics.length + plan.unlocated.length;
  output.appendLine(`Found ${total} violation(s).`);
  for (const v of plan.unlocated) {
    output.appendLine(`  (no file location) ${describeUnlocated(v)}`);
  }

  if (plan.unlocated.length > 0) {
    vscode.window
      .showWarningMessage(
        `CAVE found ${total} Clean Architecture violation(s); ` +
          `${plan.unlocated.length} could not be traced to a specific line.`,
        'Show Details',
        'Open Problems'
      )
      .then((choice) => {
        if (choice === 'Show Details') output.show();
        if (choice === 'Open Problems') {
          vscode.commands.executeCommand('workbench.actions.view.problems');
        }
      });
  } else {
    vscode.window
      .showWarningMessage(
        `CAVE found ${total} Clean Architecture violation(s).`,
        'Open Problems'
      )
      .then((choice) => {
        if (choice) {
          vscode.commands.executeCommand('workbench.actions.view.problems');
        }
      });
  }
}

/** The entries of a folder, or [] if it can't be read. */
function listEntries(dir: string): DirEntry[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .map((e) => ({ name: e.name, isDirectory: e.isDirectory() }));
  } catch {
    return [];
  }
}

/** Run one engine command that creates files, with a progress note in the status bar. */
async function runCreate(
  context: vscode.ExtensionContext,
  projectRoot: string,
  title: string,
  args: string[]
): Promise<string> {
  const run = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Window, title: `CAVE: ${title}` },
    () =>
      runEngine({
        enginePath: enginePathFor(context),
        projectRoot,
        args: [...args, '--json'],
        timeoutMs: 30_000,
      })
  );
  if (run.stderr.trim()) output.appendLine(run.stderr.trim());
  return run.stdout;
}

/** Log the created files, open the new interactor and say how many files were made. */
async function showCreated(
  files: string[],
  useCase: string,
  where: string
): Promise<void> {
  for (const f of files) output.appendLine(`  created ${f}`);
  const target = fileToOpen(files);
  if (target) await vscode.window.showTextDocument(vscode.Uri.file(target));
  vscode.window.showInformationMessage(
    `CAVE: created use case ${useCase}${where} (${files.length} files).`
  );
}

const NEW_FEATURE = '$(add) New feature…';
const NEW_GROUP = '$(add) New group…';
const TOP_LEVEL = '$(root-folder) Top level (no group)';

/**
 * "CAVE: Add Use Case": create the files for a new use case and open its
 * interactor. The project's layout decides where they go:
 * - layered: `cave usecase <name>` (use_case/ and interface_adapter/);
 * - module: pick a feature, or make a new one with `cave feature <name>`,
 *   then `cave module_usecase <feature> <name>`;
 * - by use case (CAWithBuilder): not supported by the engine yet.
 */
async function addUseCase(context: vscode.ExtensionContext): Promise<void> {
  if (creatingFiles) {
    vscode.window.showInformationMessage('CAVE is already creating files.');
    return;
  }
  const projectRoot = await resolveRootOrWarn();
  if (!projectRoot) return;

  const layout = detectProjectLayout(projectRoot, listEntries);
  // Projects packaged by use case: choose the group folder first.
  let group: string | undefined;
  if (layout.kind === 'byUseCase') {
    const picked = await vscode.window.showQuickPick(
      [...layout.groups, TOP_LEVEL, NEW_GROUP],
      {
        title: 'CAVE: Add Use Case',
        placeHolder: 'Which folder should the use case go in?',
      }
    );
    if (picked === undefined) return; // Esc
    if (picked === NEW_GROUP) {
      const input = await vscode.window.showInputBox({
        title: 'CAVE: Add Use Case: new group',
        prompt:
          'Name of the new group folder, e.g. account. Use / for a nested folder.',
        placeHolder: 'e.g. account',
        validateInput: validateGroupName,
      });
      if (input === undefined) return; // Esc
      group = input.trim();
    } else {
      group = picked === TOP_LEVEL ? '' : picked;
    }
  }

  // Module projects: choose the feature first.
  let feature: string | undefined;
  let isNewFeature = false;
  if (layout.kind === 'module') {
    const picked = await vscode.window.showQuickPick(
      [...layout.features, NEW_FEATURE],
      {
        title: 'CAVE: Add Use Case',
        placeHolder: 'Which feature should the use case go in?',
      }
    );
    if (picked === undefined) return; // Esc
    if (picked === NEW_FEATURE) {
      const input = await vscode.window.showInputBox({
        title: 'CAVE: Add Use Case: new feature',
        prompt: 'Name of the new feature. A folder is created in features.',
        placeHolder: 'e.g. Account',
        validateInput: validateFeatureName,
      });
      if (input === undefined) return; // Esc
      feature = input.trim();
      isNewFeature = true;
    } else {
      feature = picked;
    }
  }

  const input = await vscode.window.showInputBox({
    title: feature ? `CAVE: Add Use Case to ${feature}` : 'CAVE: Add Use Case',
    prompt: feature
      ? `Name of the new use case. Files will be created in features/${feature}.`
      : group !== undefined
        ? `Name of the new use case. A folder for it is created in ${group || 'the top level'}, with a use_case folder inside.`
        : 'Name of the new use case. Files will be created in use_case and interface_adapter.',
    placeHolder: 'e.g. Login',
    validateInput: validateUseCaseName,
  });
  if (input === undefined) return; // Esc
  const name = input.trim();

  creatingFiles = true;
  try {
    if (feature === undefined) {
      output.appendLine(`Creating use case ${name} in ${projectRoot} …`);
      const result = parseCreateResult(
        await runCreate(context, projectRoot, `creating use case ${name}`, [
          'usecase',
          name,
          ...(group ? ['--group', group] : []),
        ])
      );
      if (!result.ok) throw new Error(result.error);
      await showCreated(result.files, result.useCase, '');
      return;
    }

    if (isNewFeature) {
      output.appendLine(`Creating feature ${feature} in ${projectRoot} …`);
      const created = parseFeatureResult(
        await runCreate(context, projectRoot, `creating feature ${feature}`, [
          'feature',
          feature,
        ])
      );
      if (!created.ok) throw new Error(created.error);
    }
    output.appendLine(`Creating use case ${name} in feature ${feature} …`);
    const result = parseModuleUseCaseResult(
      await runCreate(context, projectRoot, `creating use case ${name}`, [
        'module_usecase',
        feature,
        name,
      ])
    );
    if (!result.ok) throw new Error(result.error);
    await showCreated(result.files, result.useCase, ` in ${result.feature}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    output.appendLine(`Error: ${message}`);
    const choice = await vscode.window.showErrorMessage(
      `CAVE could not create the use case: ${message}`,
      'Show Log'
    );
    if (choice === 'Show Log') output.show();
  } finally {
    creatingFiles = false;
  }
}
