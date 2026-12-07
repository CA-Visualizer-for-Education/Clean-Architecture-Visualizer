#!/usr/bin/env node
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Command } from 'commander';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageJsonPath = path.resolve(__dirname, '../../package.json');
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));

import { CleanArchAccess } from '../data_access/cleanArchInfoAccess.js';
import { FileAccess } from '../data_access/fileAccess.js';
import { SessionDbAccess } from '../data_access/sessionDBAccess.js';
import { AppBuilder } from './appBuilder.js';

const program = new Command();

const app = new AppBuilder()
  .withFileAccess(new FileAccess())
  .withCleanArchAccess(new CleanArchAccess())
  .withSessionDbAccess(new SessionDbAccess());

program.version(packageJson.version);

const JSON_OPTION_HELP =
  'Print the result (created files or error) as JSON to stdout (used by the VSCode extension)';

/**
 * Run a command that creates files. Exits with code 1 on failure. With --json,
 * stdout holds only the JSON result and progress logs go to stderr.
 */
async function runCreateCommand(
  json: boolean,
  run: () => Promise<{ ok: boolean }>
): Promise<void> {
  if (!json) {
    const result = await run();
    if (!result.ok) process.exitCode = 1;
    return;
  }
  console.log = (...args: unknown[]) => console.error(...args);
  let result: { ok: boolean };
  try {
    result = await run();
  } catch (err) {
    result = {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    } as { ok: boolean };
  }
  process.stdout.write(`${JSON.stringify(result)}\n`);
  if (!result.ok) process.exitCode = 1;
}

program
  .command('start')
  .description('Start backend server and frontend dev server')
  .option('--backend-only', 'Start only the backend server', false)
  .action(async (options) => {
    await app.runStart(options.backendOnly);
  });

program
  .command('verify')
  .description(
    'Verify whether the use cases found in child directories adhere to Clean Architecture'
  )
  .option(
    '--json',
    'Print a machine-readable violation report to stdout (used by the VSCode extension)',
    false
  )
  .action(async (options) => {
    if (!options.json) {
      await app.runCliGraphVerification();
      return;
    }
    // stdout must contain only the JSON report, but the engine logs progress
    // messages (e.g. "Directory views not found") with console.log.
    // Send those to stderr instead.
    console.log = (...args: unknown[]) => console.error(...args);
    try {
      const report = await app.runJsonVerification();
      process.stdout.write(`${JSON.stringify(report)}\n`);
    } catch (err) {
      console.error(err instanceof Error ? (err.stack ?? err.message) : err);
      process.exitCode = 1;
    }
  });

program
  .command('init [language]')
  .description('Create the template for a new CSC207 project')
  .action(async (language: string = 'java') => {
    if (!(await app.runInitProject(language))) process.exitCode = 1;
  });

program
  .command('module_init [language]')
  .description(
    'Create the template for a new CSC207 project, packaged by module.'
  )
  .action(async (language: string = 'java') => {
    if (!(await app.runInitModuleProject(language))) process.exitCode = 1;
  });

program
  .command('usecase <name>')
  .description('Create the template for a new use case')
  .option(
    '--group <path>',
    'Projects packaged by use case only: the folder to create the use case in, relative to the source root (e.g. account)',
    ''
  )
  .option('--json', JSON_OPTION_HELP, false)
  .action(async (name: string, options) => {
    await runCreateCommand(options.json, () =>
      app.runCreateUseCase(name, options.group)
    );
  });

program
  .command('module_usecase <feature> <usecase>')
  .description('Add a new use case to a specified feature.')
  .option('--json', JSON_OPTION_HELP, false)
  .action(async (feature: string, usecase: string, options) => {
    await runCreateCommand(options.json, () =>
      app.runCreateModuleUseCase(feature, usecase)
    );
  });

program
  .command('feature <feature>')
  .description('Add a new feature to the directory of features.')
  .option('--json', JSON_OPTION_HELP, false)
  .action(async (feature: string, options) => {
    await runCreateCommand(options.json, () => app.runCreateFeature(feature));
  });

program
  .command('end')
  .description('Close the express server and clean the tempdir')
  .action(async () => {
    await app.runEndProject();
  });

program.parse(process.argv);
