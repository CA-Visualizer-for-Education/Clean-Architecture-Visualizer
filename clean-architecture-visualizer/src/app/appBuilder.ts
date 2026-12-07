import chalk from 'chalk';
import type { CleanArchAccess } from '../data_access/cleanArchInfoAccess.js';
import type { FileAccess } from '../data_access/fileAccess.js';
import type { SessionDbAccess } from '../data_access/sessionDBAccess.js';
import { CreateModuleUseCaseController } from '../interface_adapter/CreateModuleUseCase/createModuleUseCaseController.js';
import { CreateModuleUseCasePresenter } from '../interface_adapter/CreateModuleUseCase/createModuleUseCasePresenter.js';
import { CreateFeatureController } from '../interface_adapter/createFeature/createFeatureController.js';
import { CreateFeaturePresenter } from '../interface_adapter/createFeature/createFeaturePresenter.js';
import { CreateUseCaseController } from '../interface_adapter/createUseCase/createUseCaseController.js';
import { CreateUseCasePresenter } from '../interface_adapter/createUseCase/createUseCasePresenter.js';
import { GetViolationsController } from '../interface_adapter/getViolations/getViolationsController.js';
import { GetViolationsPresenter } from '../interface_adapter/getViolations/getViolationsPresenter.js';
import { GraphVerificationController } from '../interface_adapter/graphVerification/graphVerificationController.js';
import { GraphVerificationPresenter } from '../interface_adapter/graphVerification/graphVerificationPresenter.js';
import { InitModuleProjectController } from '../interface_adapter/initModuleProject/initModuleProjectController.js';
import { InitProjectController } from '../interface_adapter/initProject/initProjectController.js';
import {
  buildVerifyJsonReport,
  type VerifyJsonReport,
} from '../interface_adapter/verifyJson/verifyJsonPresenter.js';
import { stopServer } from '../server/server.js';
import { startCommand } from '../server/startCommand.js';
import { CreateFeatureInteractor } from '../use_case/createFeature/createFeatureInteractor.js';
import { CreateFeatureOutputData } from '../use_case/createFeature/createFeatureOutputData.js';
import { CreateModuleUseCaseInteractor } from '../use_case/createModuleUseCase/createModuleUseCaseInteractor.js';
import { CreateModuleUseCaseOutputData } from '../use_case/createModuleUseCase/createModuleUseCaseOutputData.js';
import { CreateUseCaseInteractor } from '../use_case/createUseCase/createUseCaseInteractor.js';
import { CreateUseCaseOutputData } from '../use_case/createUseCase/createUseCaseOutputData.js';
import { GetViolationsInteractor } from '../use_case/getViolations/GetViolationsInteractor.js';
import {
  GetViolationsOutputData,
  type ViolationEntry,
} from '../use_case/getViolations/GetViolationsOutputData.js';
import { GraphVerificationInteractor } from '../use_case/graphVerification/graphVerificationInteractor.js';
import { GraphVerificationOutputData } from '../use_case/graphVerification/graphVerificationOutputData.js';
import { InitModuleProjectInteractor } from '../use_case/initModuleProject/initModuleProjectInteractor.js';
import { InitModuleProjectOutputData } from '../use_case/initModuleProject/initModuleProjectOutputData.js';
import { InitProjectInteractor } from '../use_case/initProject/initProjectInteractor.js';
import { InitProjectOutputData } from '../use_case/initProject/initProjectOutputData.js';
import { preloadDependencies } from '../utils/ast-preload.js';

/** Result of `cave usecase`; printed as-is by `cave usecase --json`. */
export type CreateUseCaseResult =
  | { ok: true; useCase: string; files: string[] }
  | { ok: false; error: string };

export type CreateFeatureResult =
  | { ok: true; feature: string }
  | { ok: false; error: string };

export type CreateModuleUseCaseResult =
  | { ok: true; feature: string; useCase: string; files: string[] }
  | { ok: false; error: string };

export class AppBuilder {
  private fileAccess?: FileAccess;
  private cleanArchAccess?: CleanArchAccess;
  private db?: SessionDbAccess;

  withFileAccess(fileAccess: FileAccess): this {
    this.fileAccess = fileAccess;
    return this;
  }

  withCleanArchAccess(access: CleanArchAccess): this {
    this.cleanArchAccess = access;
    return this;
  }

  withSessionDbAccess(db: SessionDbAccess): this {
    this.db = db;
    return this;
  }

  private requireDeps() {
    if (!this.fileAccess || !this.cleanArchAccess || !this.db) {
      throw new Error(
        'FileAccess, CleanArchAccess, and SessionDbAccess must be set'
      );
    }
    return {
      fileAccess: this.fileAccess,
      cleanArchAccess: this.cleanArchAccess,
      db: this.db,
    };
  }

  private requireFileAccess(): FileAccess {
    if (!this.fileAccess) {
      throw new Error('FileAccess must be set');
    }
    return this.fileAccess;
  }

  async runGraphVerification(): Promise<void> {
    const { fileAccess, cleanArchAccess, db } = this.requireDeps();
    await preloadDependencies(process.cwd(), fileAccess);
    const outputData = new GraphVerificationOutputData();
    const presenter = new GraphVerificationPresenter(outputData);
    const interactor = new GraphVerificationInteractor(
      fileAccess,
      cleanArchAccess,
      db,
      presenter,
      [],
      outputData
    );
    await new GraphVerificationController(interactor).execute(false);
  }

  /**
   * Analyse the project, then serve the results. The server reads from the
   * same session DB that verification just populated.
   */
  async runStart(backendOnly: boolean): Promise<void> {
    const { db } = this.requireDeps();
    await this.runGraphVerification();
    await startCommand({ backendOnly, db });
  }

  async runCliGraphVerification(): Promise<void> {
    const { fileAccess, cleanArchAccess, db } = this.requireDeps();
    await preloadDependencies(process.cwd(), fileAccess);
    const outputData = new GraphVerificationOutputData();
    const presenter = new GraphVerificationPresenter(outputData);
    const interactor = new GraphVerificationInteractor(
      fileAccess,
      cleanArchAccess,
      db,
      presenter,
      [],
      outputData
    );
    await new GraphVerificationController(interactor).execute(true);
  }

  /**
   * Analyse the project rooted at process.cwd() and return a structured report
   * of every incorrect-dependency violation, for `cave verify --json`.
   */
  async runJsonVerification(): Promise<VerifyJsonReport> {
    const { fileAccess, cleanArchAccess, db } = this.requireDeps();
    await this.runGraphVerification();

    const useCases = [];
    for (const useCase of db.getAllUseCases()) {
      const outputData = new GetViolationsOutputData();
      const interactor = new GetViolationsInteractor(
        db,
        fileAccess,
        outputData,
        cleanArchAccess
      );
      await new GetViolationsController(interactor).execute(useCase.id);
      const violations = new GetViolationsPresenter(outputData).getOutputData();
      useCases.push({
        name: useCase.name,
        violations: Array.isArray(violations)
          ? (violations as ViolationEntry[])
          : [],
      });
    }
    return buildVerifyJsonReport(process.cwd(), useCases);
  }

  async runInitProject(language: string): Promise<boolean> {
    const outputData = new InitProjectOutputData();
    const interactor = new InitProjectInteractor(
      this.requireFileAccess(),
      outputData
    );
    await new InitProjectController(interactor).execute(language);

    if (outputData.getOutputData()) {
      console.log(chalk.green('Your project has been initialized.'));
      return true;
    }
    console.log(
      chalk.red(
        outputData.getError() ??
          'An error occurred and your project has not been initialized.'
      )
    );
    return false;
  }

  async runInitModuleProject(language: string): Promise<boolean> {
    const outputData = new InitModuleProjectOutputData();
    const interactor = new InitModuleProjectInteractor(
      this.requireFileAccess(),
      outputData
    );
    await new InitModuleProjectController(interactor).execute(language);

    if (outputData.getOutputData()) {
      console.log(
        chalk.green('Your project packaged by module has been initialized.')
      );
      return true;
    }
    console.log(
      chalk.red(
        outputData.getError() ??
          'An error occurred and your project packaged by module has not been initialized.'
      )
    );
    return false;
  }

  async runCreateUseCase(
    name: string,
    group = ''
  ): Promise<CreateUseCaseResult> {
    const outputData = new CreateUseCaseOutputData();
    const presenter = new CreateUseCasePresenter(outputData);
    const interactor = new CreateUseCaseInteractor(
      this.requireFileAccess(),
      presenter,
      outputData
    );
    await new CreateUseCaseController(interactor).execute(name, group);
    const error = presenter.getError();
    if (error !== null) return { ok: false, error };
    return {
      ok: true,
      useCase: outputData.getUseCase(),
      files: outputData.getFiles(),
    };
  }

  async runCreateFeature(feature: string): Promise<CreateFeatureResult> {
    const outputData = new CreateFeatureOutputData();
    const presenter = new CreateFeaturePresenter(outputData);
    const interactor = new CreateFeatureInteractor(
      this.requireFileAccess(),
      presenter,
      outputData
    );
    await new CreateFeatureController(interactor).execute(feature);
    const error = outputData.getError();
    if (error !== null) return { ok: false, error };
    return { ok: true, feature: outputData.getFeature() };
  }

  async runCreateModuleUseCase(
    feature: string,
    name: string
  ): Promise<CreateModuleUseCaseResult> {
    const outputData = new CreateModuleUseCaseOutputData();
    const presenter = new CreateModuleUseCasePresenter(outputData);
    const interactor = new CreateModuleUseCaseInteractor(
      this.requireFileAccess(),
      presenter,
      outputData
    );
    await new CreateModuleUseCaseController(interactor).execute(feature, name);
    const error = outputData.getError();
    if (error !== null) return { ok: false, error };
    return {
      ok: true,
      feature: outputData.getFeature(),
      useCase: outputData.getUseCase(),
      files: outputData.getFiles(),
    };
  }

  async runEndProject(): Promise<void> {
    this.db?.resetDb();
    await stopServer();
  }
}
