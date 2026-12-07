import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { CleanArchAccess } from '../../../src/data_access/cleanArchInfoAccess.js';
import { FileAccess } from '../../../src/data_access/fileAccess.js';
import { SessionDbAccess } from '../../../src/data_access/sessionDBAccess.js';
import type { UseCaseGraph } from '../../../src/entity/useCaseGraph.js';
import { GraphVerificationPresenter } from '../../../src/interface_adapter/graphVerification/graphVerificationPresenter.js';
import { CreateUseCaseInputData } from '../../../src/use_case/createUseCase/createUseCaseInputData.js';
import {
  CreateUseCaseInteractor,
  toSnakeCase,
} from '../../../src/use_case/createUseCase/createUseCaseInteractor.js';
import { CreateUseCaseOutputData } from '../../../src/use_case/createUseCase/createUseCaseOutputData.js';
import { GraphVerificationInputData } from '../../../src/use_case/graphVerification/graphVerificationInputData.js';
import { GraphVerificationInteractor } from '../../../src/use_case/graphVerification/graphVerificationInteractor.js';
import { GraphVerificationOutputData } from '../../../src/use_case/graphVerification/graphVerificationOutputData.js';

// Builds small projects on disk in the shapes from docs/use-case-layout-decisions.md.

let root: string;
const originalCwd = process.cwd();

function write(rel: string, content = ''): void {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function javaClass(pkg: string, name: string, imports: string[] = []): string {
  return `package ${pkg};\n${imports.map((i) => `import ${i};`).join('\n')}\n\npublic class ${name} {}\n`;
}

/** A CAWithBuilder-shaped project: authentication/login, account/change_password. */
function buildByUseCaseProject(
  opts: { badImport?: boolean; badCrossImport?: boolean } = {}
): void {
  const j = 'src/main/java';
  const login = `${j}/authentication/login`;
  write(
    `${login}/LoginController.java`,
    javaClass('authentication.login', 'LoginController', [
      'authentication.login.use_case.LoginInputBoundary',
    ])
  );
  write(
    `${login}/LoginPresenter.java`,
    javaClass('authentication.login', 'LoginPresenter', [
      'authentication.login.use_case.LoginOutputBoundary',
      'framework.ViewManagerModel', // C1: not a view, despite the name
      'account.change_password.ChangePasswordViewModel', // C2: another use case, allowed
    ])
  );
  write(
    `${login}/LoginViewModel.java`,
    javaClass('authentication.login', 'LoginViewModel')
  );
  write(
    `${login}/use_case/LoginInputBoundary.java`,
    javaClass('authentication.login.use_case', 'LoginInputBoundary')
  );
  write(
    `${login}/use_case/LoginOutputBoundary.java`,
    javaClass('authentication.login.use_case', 'LoginOutputBoundary')
  );
  write(
    `${login}/use_case/LoginInteractor.java`,
    javaClass('authentication.login.use_case', 'LoginInteractor', [
      'authentication.login.use_case.LoginInputBoundary',
      'authentication.login.use_case.LoginOutputBoundary',
      ...(opts.badImport ? ['authentication.login.LoginPresenter'] : []),
    ])
  );

  const cp = `${j}/account/change_password`;
  write(
    `${cp}/ChangePasswordController.java`,
    javaClass('account.change_password', 'ChangePasswordController')
  );
  write(
    `${cp}/use_case/ChangePasswordInteractor.java`,
    javaClass(
      'account.change_password.use_case',
      'ChangePasswordInteractor',
      opts.badCrossImport ? ['authentication.login.LoginPresenter'] : []
    )
  );

  write(
    `${cp}/ChangePasswordViewModel.java`,
    javaClass('account.change_password', 'ChangePasswordViewModel')
  );
  write(
    `${j}/framework/ViewManagerModel.java`,
    javaClass('framework', 'ViewManagerModel')
  );
  write(`${j}/user/User.java`, javaClass('user', 'User'));
  write(
    `${j}/app/Main.java`,
    javaClass('app', 'Main', ['authentication.login.LoginController'])
  );
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'cave-layout-'));
  process.chdir(root);
});

afterEach(() => {
  process.chdir(originalCwd);
  fs.rmSync(root, { recursive: true, force: true });
});

describe('detectLayout', () => {
  it('detects the by-use-case layout, its use cases and shared folders', async () => {
    buildByUseCaseProject();
    const layout = await new FileAccess().detectLayout();

    expect(layout.kind).toBe('byUseCase');
    expect(layout.useCases.map((u) => u.name)).toEqual([
      'change_password',
      'login',
    ]);
    expect(layout.sourceRoot).toBe(path.join(root, 'src', 'main', 'java'));
    // user/ is shared; app/ and the groups holding use cases are not.
    expect(layout.externalDirs.map((d) => path.basename(d)).sort()).toEqual([
      'framework',
      'user',
    ]);
  });

  it('ignores a mirrored src/test tree', async () => {
    buildByUseCaseProject();
    write(
      'src/test/java/authentication/login/use_case/LoginInteractorTest.java'
    );
    const layout = await new FileAccess().detectLayout();

    expect(layout.useCases.map((u) => u.name)).toEqual([
      'change_password',
      'login',
    ]);
    expect(layout.sourceRoot).toBe(path.join(root, 'src', 'main', 'java'));
  });

  it('adds the group to the name only when two use cases share a folder name', async () => {
    write('src/a/login/use_case/AInteractor.java');
    write('src/b/login/use_case/BInteractor.java');
    write('src/c/logout/use_case/CInteractor.java');
    const layout = await new FileAccess().detectLayout();

    expect(layout.useCases.map((u) => u.name)).toEqual([
      'a/login',
      'b/login',
      'logout',
    ]);
  });

  it('treats use_case/ holding folders as layered', async () => {
    write('src/use_case/Login/LoginInteractor.java');
    write('src/interface_adapter/Login/LoginController.java');
    expect((await new FileAccess().detectLayout()).kind).toBe('layered');
  });

  it('treats a features/ folder as module, even next to by-use-case folders', async () => {
    write('src/features/auth/Login/use_case/LoginInteractor.java');
    expect((await new FileAccess().detectLayout()).kind).toBe('module');
  });

  it('reports none without a src folder', async () => {
    write('lib/x.java');
    expect((await new FileAccess().detectLayout()).kind).toBe('none');
  });
});

describe('verify on a by-use-case project', () => {
  async function verify(): Promise<UseCaseGraph[]> {
    const graphs: UseCaseGraph[] = [];
    const interactor = new GraphVerificationInteractor(
      new FileAccess(),
      new CleanArchAccess(),
      new SessionDbAccess(),
      new GraphVerificationPresenter(new GraphVerificationOutputData()),
      graphs
    );
    await interactor.execute(new GraphVerificationInputData(false));
    return graphs;
  }

  it('finds each use case and its files by folder', async () => {
    buildByUseCaseProject();
    const graphs = await verify();

    expect(graphs.map((g) => g.getName()).sort()).toEqual([
      'change_password',
      'login',
    ]);
    const login = graphs.find((g) => g.getName() === 'login');
    if (!login) throw new Error('login use case not found');
    const files = [...login.getFiles().keys()];
    expect(files).toEqual(
      expect.arrayContaining([
        'LoginController.java',
        'LoginInteractor.java',
        'LoginViewModel.java',
      ])
    );
    expect(files).not.toContain('ChangePasswordController.java');
    expect(graphs.every((g) => !g.hasViolations())).toBe(true);
  });

  it('flags an Interactor that imports a Presenter', async () => {
    buildByUseCaseProject({ badImport: true });
    const graphs = await verify();

    const login = graphs.find((g) => g.getName() === 'login');
    if (!login) throw new Error('login use case not found');
    expect(login.getViolationEdges()).toContainEqual([
      'useCaseInteractor',
      'presenter',
    ]);
  });

  it('still flags an import from another use case that breaks the Dependency Rule', async () => {
    buildByUseCaseProject({ badCrossImport: true });
    const graphs = await verify();

    const cp = graphs.find((g) => g.getName() === 'change_password');
    if (!cp) throw new Error('change_password use case not found');
    expect(cp.getViolationEdges()).toContainEqual([
      'useCaseInteractor',
      'presenter',
    ]);
  });
});

describe('creating a use case in a by-use-case project', () => {
  async function create(name: string, group = '') {
    const outputData = new CreateUseCaseOutputData();
    await new CreateUseCaseInteractor(
      new FileAccess(),
      { execute: () => {} },
      outputData
    ).execute(new CreateUseCaseInputData(name, group));
    return outputData;
  }
  const java = () => path.join(root, 'src', 'main', 'java');

  it('names the folder in snake_case', () => {
    expect(toSnakeCase('ChangePassword')).toBe('change_password');
    expect(toSnakeCase('LoginUser2')).toBe('login_user2');
    expect(toSnakeCase('Login')).toBe('login');
  });

  it('creates <group>/<name>/ with the adapters and a use_case folder', async () => {
    buildByUseCaseProject();
    const out = await create('DeleteAccount', 'account');

    expect(out.getError()).toBeNull();
    const folder = path.join(java(), 'account', 'delete_account');
    expect(
      out
        .getFiles()
        .map((f) => path.relative(folder, f))
        .sort()
    ).toEqual(
      [
        'DeleteAccountController.java',
        'DeleteAccountPresenter.java',
        path.join('use_case', 'DeleteAccountInputBoundary.java'),
        path.join('use_case', 'DeleteAccountInputData.java'),
        path.join('use_case', 'DeleteAccountOutputBoundary.java'),
        path.join('use_case', 'DeleteAccountOutputData.java'),
        path.join('use_case', 'DeleteAccountUseCaseInteractor.java'),
      ].sort()
    );
    const controller = fs.readFileSync(
      path.join(folder, 'DeleteAccountController.java'),
      'utf8'
    );
    expect(controller).toContain('package account.delete_account;');
    expect(controller).toContain(
      'import account.delete_account.use_case.DeleteAccountInputBoundary;'
    );
  });

  it('creates a use case at the top level when no group is given', async () => {
    buildByUseCaseProject();
    const out = await create('Logout');
    expect(out.getError()).toBeNull();
    expect(fs.existsSync(path.join(java(), 'logout', 'use_case'))).toBe(true);
  });

  it('is then detected as a use case', async () => {
    buildByUseCaseProject();
    await create('DeleteAccount', 'account');
    const layout = await new FileAccess().detectLayout();
    expect(layout.useCases.map((u) => u.name)).toContain('delete_account');
  });

  it('refuses a use case that already exists, and a bad group', async () => {
    buildByUseCaseProject();
    expect((await create('Login', 'authentication')).getError()).toMatch(
      /already exists/
    );
    expect((await create('Logout', '../outside')).getError()).toMatch(
      /group folder/
    );
  });
});
