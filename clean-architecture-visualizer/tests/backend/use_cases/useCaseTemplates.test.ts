import { describe, expect, it } from '@jest/globals';
import {
  renderUseCaseFile,
  USE_CASE_FILES,
  type UseCaseLanguage,
  type UseCaseTemplateContext,
  useCaseFileName,
} from '../../../src/use_case/createUseCase/useCaseTemplates.js';

function ctx(
  language: UseCaseLanguage,
  root = '/p/src/main'
): UseCaseTemplateContext {
  const sourceRoot = `${root}/${language}`;
  return {
    name: 'Login',
    language,
    dirs: {
      useCase: `${sourceRoot}/use_case/Login`,
      interfaceAdapter: `${sourceRoot}/interface_adapter/Login`,
    },
    sourceRoot,
  };
}

describe('useCaseTemplates', () => {
  it('lists the seven use case files in creation order', () => {
    expect(
      USE_CASE_FILES.map((f) => useCaseFileName(f.kind, ctx('java')))
    ).toEqual([
      'LoginInputBoundary.java',
      'LoginInputData.java',
      'LoginUseCaseInteractor.java',
      'LoginOutputData.java',
      'LoginOutputBoundary.java',
      'LoginController.java',
      'LoginPresenter.java',
    ]);
  });

  describe('java', () => {
    it('declares the package and imports other layers only', () => {
      const presenter = renderUseCaseFile('Presenter', ctx('java'));
      expect(presenter).toMatch(
        /^package interface_adapter\.Login;\n\nimport use_case\.Login\.LoginOutputBoundary;\nimport use_case\.Login\.LoginOutputData;\n/
      );
      expect(presenter).toContain(
        'public class LoginPresenter implements LoginOutputBoundary'
      );

      const boundary = renderUseCaseFile('InputBoundary', ctx('java'));
      expect(boundary).toMatch(/^package use_case\.Login;\n\n\/\*\*/);
      expect(boundary).toContain('void execute(LoginInputData inputData);');
    });

    it('omits package and imports when the folder is outside the source root', () => {
      const c = { ...ctx('java'), sourceRoot: '/elsewhere' };
      const controller = renderUseCaseFile('Controller', c);
      expect(controller).not.toContain('package ');
      expect(controller).not.toContain('import ');
      expect(controller).toContain('public class LoginController');
    });
  });

  it('python imports modules relative to the source root', () => {
    const controller = renderUseCaseFile('Controller', ctx('python'));
    expect(controller).toContain(
      'from use_case.Login.LoginInputBoundary import LoginInputBoundary'
    );
    expect(controller).toContain('class LoginController:');
    const boundary = renderUseCaseFile('OutputBoundary', ctx('python'));
    expect(boundary).toContain('from abc import ABC, abstractmethod');
    expect(boundary).toContain('class LoginOutputBoundary(ABC):');
  });

  it('typescript uses relative .js imports and interfaces', () => {
    const controller = renderUseCaseFile('Controller', ctx('typescript'));
    expect(controller).toContain(
      "import type { LoginInputBoundary } from '../../use_case/Login/LoginInputBoundary.js';"
    );
    expect(controller).toContain(
      "import { LoginInputData } from '../../use_case/Login/LoginInputData.js';"
    );
    const interactor = renderUseCaseFile(
      'UseCaseInteractor',
      ctx('typescript')
    );
    expect(interactor).toContain(
      "import type { LoginInputBoundary } from './LoginInputBoundary.js';"
    );
    expect(interactor).toContain('implements LoginInputBoundary');
    expect(renderUseCaseFile('InputBoundary', ctx('typescript'))).toContain(
      'export interface LoginInputBoundary'
    );
  });

  it('javascript uses base classes instead of interfaces', () => {
    const interactor = renderUseCaseFile(
      'UseCaseInteractor',
      ctx('javascript')
    );
    expect(interactor).toContain('extends LoginInputBoundary');
    expect(interactor).toContain('super();');
    expect(interactor).not.toContain('import type');
    expect(renderUseCaseFile('InputBoundary', ctx('javascript'))).toContain(
      'export class LoginInputBoundary'
    );
  });

  it('never names another layer’s class in the use case layer', () => {
    for (const language of [
      'java',
      'python',
      'javascript',
      'typescript',
    ] as const) {
      for (const { kind, layer } of USE_CASE_FILES) {
        if (layer !== 'useCase') continue;
        const text = renderUseCaseFile(kind, ctx(language));
        expect(text).not.toMatch(/LoginController|LoginPresenter/);
      }
    }
  });
});
