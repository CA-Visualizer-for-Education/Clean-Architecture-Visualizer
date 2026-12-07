import path from 'node:path';
import type { FileAccessInterface } from '../../data_access/fileAccessInterface.js';
import { UseCaseName } from '../../entity/useCaseName.js';
import type { CreateUseCaseInputBoundary } from './createUseCaseInputBoundary.js';
import type { CreateUseCaseInputData } from './createUseCaseInputData.js';
import type { CreateUseCaseOutputBoundary } from './createUseCaseOutputBoundary.js';
import type { CreateUseCaseOutputData } from './createUseCaseOutputData.js';
import {
  renderUseCaseFile,
  USE_CASE_FILES,
  type UseCaseLanguage,
  type UseCaseTemplateContext,
  useCaseFileName,
} from './useCaseTemplates.js';

/** Order in which language folders are looked for. */
const LANGUAGE_ORDER: UseCaseLanguage[] = [
  'python',
  'java',
  'javascript',
  'typescript',
];

export class CreateUseCaseInteractor implements CreateUseCaseInputBoundary {
  constructor(
    private readonly fileAccess: FileAccessInterface,
    private readonly presenter: CreateUseCaseOutputBoundary,
    private readonly outputData: CreateUseCaseOutputData
  ) {}

  async execute(inputData: CreateUseCaseInputData): Promise<void> {
    try {
      await this.createUseCase(inputData);
    } catch (error) {
      this.outputData.setError(
        error instanceof Error ? error.message : String(error)
      );
    }
    this.presenter.execute();
  }

  // Throws when the use case can't be created. execute catches every error
  // and records it in the output data.
  private async createUseCase(
    inputData: CreateUseCaseInputData
  ): Promise<void> {
    const useCaseName = new UseCaseName(inputData.getUseCaseName()).value;
    const currPath = await this.fileAccess.getCurrentPath();
    // Search the main source, not build output or tests
    const sourcePath = (await this.fileAccess.getSourcePath()) ?? currPath;

    // Find the language directory -- makes assumption only one directory is named after language.
    // Packages/modules in the starter code are relative to it (e.g. src/main/java).
    let language: UseCaseLanguage | undefined;
    let sourceRoot: string | null = null;
    for (const candidate of LANGUAGE_ORDER) {
      const dir = await this.fileAccess.bfsFindDir(sourcePath, candidate);
      if (dir) {
        language = candidate;
        sourceRoot = dir;
        break;
      }
    }

    if (language === undefined) {
      throw new Error(
        'Your project does not have a specified programming language. You must create a directory that has the name: java, python, typescript, or javascript.'
      );
    }

    // Projects packaged by use case (CAWithBuilder) get one folder per use case.
    const layout = await this.fileAccess.detectLayout?.();
    if (layout?.kind === 'byUseCase' && layout.sourceRoot) {
      await this.createByUseCase(
        useCaseName,
        inputData.getGroup(),
        layout.sourceRoot,
        language
      );
      return;
    }

    const useCaseDir = await this.fileAccess.bfsFindDir(sourcePath, 'use_case');
    const interfaceAdapterDir = await this.fileAccess.bfsFindDir(
      sourcePath,
      'interface_adapter'
    );

    if (!useCaseDir || !interfaceAdapterDir) {
      throw new Error(
        'Could not find use_case or interface_adapter, try initiating project first.'
      );
    }

    const targetUseCasePath = path.join(useCaseDir, useCaseName);
    const targetInterfacePath = path.join(interfaceAdapterDir, useCaseName);

    // Check if files already exist
    const useCaseExists = await this.fileAccess.exists(targetUseCasePath);
    const interfaceExists = await this.fileAccess.exists(targetInterfacePath);
    if (useCaseExists || interfaceExists) {
      throw new Error(
        `Usecase ${useCaseName} already exists. Please choose a different name.`
      );
    }

    // Create use case
    await this.fileAccess.createDirectory(targetUseCasePath);
    await this.fileAccess.createDirectory(targetInterfacePath);

    // Create each file with starter code; the template derives packages/imports from the folders.
    const ctx: UseCaseTemplateContext = {
      name: useCaseName,
      language,
      dirs: {
        useCase: targetUseCasePath,
        interfaceAdapter: targetInterfacePath,
      },
      sourceRoot,
    };
    for (const { kind, layer } of USE_CASE_FILES) {
      const fullPath = path.join(ctx.dirs[layer], useCaseFileName(kind, ctx));
      await this.fileAccess.createFile(fullPath, renderUseCaseFile(kind, ctx));
      this.outputData.addFile(fullPath);
    }

    this.outputData.setUseCase(useCaseName);
  }

  /**
   * Create a use case in a project packaged by use case: a folder named after
   * the use case in snake_case (ChangePassword -> change_password), holding the
   * controller and presenter, with a use_case/ folder for the business rules.
   * @param group the folder to put it in, relative to the source root; '' = top level.
   */
  private async createByUseCase(
    useCaseName: string,
    group: string,
    sourceRoot: string,
    language: UseCaseLanguage
  ): Promise<void> {
    const groupParts = group.split(/[\\/]/).filter((part) => part !== '');
    for (const part of groupParts) {
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(part)) {
        throw new Error(
          `"${group}" can't be a group folder: use letters, digits and _, starting with a letter.`
        );
      }
    }

    const folderName = toSnakeCase(useCaseName);
    const useCaseFolder = path.join(sourceRoot, ...groupParts, folderName);
    if (await this.fileAccess.exists(useCaseFolder)) {
      throw new Error(
        `Usecase ${useCaseName} already exists at ${useCaseFolder}. Please choose a different name.`
      );
    }

    const businessRulesFolder = path.join(useCaseFolder, 'use_case');
    await this.fileAccess.createDirectory(businessRulesFolder);

    const ctx: UseCaseTemplateContext = {
      name: useCaseName,
      language,
      dirs: { useCase: businessRulesFolder, interfaceAdapter: useCaseFolder },
      sourceRoot,
    };
    for (const { kind, layer } of USE_CASE_FILES) {
      const fullPath = path.join(ctx.dirs[layer], useCaseFileName(kind, ctx));
      await this.fileAccess.createFile(fullPath, renderUseCaseFile(kind, ctx));
      this.outputData.addFile(fullPath);
    }
    this.outputData.setUseCase(useCaseName);
  }
}

/** ChangePassword -> change_password, LoginUser2 -> login_user2. */
export function toSnakeCase(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
}
