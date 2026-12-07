import {
  fileToOpen,
  parseCreateResult,
  validateGroupName,
  validateUseCaseName,
} from '../src/useCase';

describe('validateUseCaseName', () => {
  it('accepts identifiers', () => {
    expect(validateUseCaseName('Login')).toBeUndefined();
    expect(validateUseCaseName('loginUser2')).toBeUndefined();
    expect(validateUseCaseName('  Login  ')).toBeUndefined();
  });

  it('rejects empty names', () => {
    expect(validateUseCaseName('')).toMatch(/Enter a name/);
    expect(validateUseCaseName('   ')).toMatch(/Enter a name/);
  });

  it('rejects spaces instead of stripping them', () => {
    expect(validateUseCaseName('log in')).toMatch(/spaces/);
  });

  it('rejects illegal characters and leading digits', () => {
    expect(validateUseCaseName('log-in')).toMatch(/letters and digits/);
    expect(validateUseCaseName('2fa')).toMatch(/letters and digits/);
    expect(validateUseCaseName('../evil')).toMatch(/letters and digits/);
  });

  it('rejects underscores, like the engine does', () => {
    expect(validateUseCaseName('login_user')).toMatch(/letters and digits/);
  });
});

describe('parseCreateResult', () => {
  it('parses a success result', () => {
    const stdout = `${JSON.stringify({ ok: true, useCase: 'Login', files: ['/a/LoginInputData.java'] })}\n`;
    expect(parseCreateResult(stdout)).toEqual({
      ok: true,
      useCase: 'Login',
      files: ['/a/LoginInputData.java'],
    });
  });

  it('parses a failure result', () => {
    const stdout = JSON.stringify({ ok: false, error: 'already exists' });
    expect(parseCreateResult(stdout)).toEqual({
      ok: false,
      error: 'already exists',
    });
  });

  it('throws on invalid output', () => {
    expect(() => parseCreateResult('')).toThrow('valid result');
    expect(() => parseCreateResult('Usecase Login has been created.')).toThrow(
      'valid result'
    );
    expect(() => parseCreateResult('{"ok":true}')).toThrow('valid result');
  });
});

describe('fileToOpen', () => {
  it('prefers the interactor', () => {
    expect(
      fileToOpen([
        '/p/use_case/Login/LoginInputBoundary.java',
        '/p/use_case/Login/LoginUseCaseInteractor.java',
      ])
    ).toBe('/p/use_case/Login/LoginUseCaseInteractor.java');
  });

  it('falls back to the first file, or undefined', () => {
    expect(fileToOpen(['/p/a.py', '/p/b.py'])).toBe('/p/a.py');
    expect(fileToOpen([])).toBeUndefined();
  });
});

describe('validateGroupName', () => {
  it('accepts snake_case and nested folders', () => {
    expect(validateGroupName('account')).toBeUndefined();
    expect(validateGroupName('account/user_settings')).toBeUndefined();
  });
  it('rejects empty, .. and leading digits', () => {
    expect(validateGroupName(' ')).toMatch(/Enter/);
    expect(validateGroupName('../x')).toMatch(/letters/);
    expect(validateGroupName('1st')).toMatch(/letters/);
  });
});
