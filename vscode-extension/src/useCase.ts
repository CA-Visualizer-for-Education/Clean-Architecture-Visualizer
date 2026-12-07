// Pure helpers for "CAVE: Add Use Case" (`cave usecase <name> --json`).
// No `vscode` import, so it can be unit tested with Jest.

export type CreateUseCaseResult =
  | { ok: true; useCase: string; files: string[] }
  | { ok: false; error: string };

// Same rule as the engine's UseCaseName: the name prefixes generated class names.
const IDENTIFIER = /^[A-Za-z][A-Za-z0-9]*$/;

/**
 * Validate a use case name typed by the student. Returns an error message,
 * or undefined if the name is fine (the shape `showInputBox` expects).
 * Spaces are rejected rather than stripped, so students get exactly the name they typed.
 */
export function validateUseCaseName(name: string): string | undefined {
  return validateName(name, 'use case', 'Login', 'LoginUser');
}

/** Validate a feature name (`cave feature <name>`), with the same rule. */
export function validateFeatureName(name: string): string | undefined {
  return validateName(name, 'feature', 'Account', 'UserAccount');
}

function validateName(
  name: string,
  kind: string,
  example: string,
  joinedExample: string
): string | undefined {
  const trimmed = name.trim();
  if (trimmed === '') return `Enter a name for the ${kind}, e.g. ${example}.`;
  if (/\s/.test(trimmed)) {
    return `${kind[0].toUpperCase()}${kind.slice(1)} names cannot contain spaces. Try e.g. ${joinedExample}.`;
  }
  if (!IDENTIFIER.test(trimmed)) {
    return 'Use only letters and digits, starting with a letter.';
  }
  return undefined;
}

/** Parse the engine's `usecase --json` output; throws if it is not a valid result. */
export function parseCreateResult(stdout: string): CreateUseCaseResult {
  let data: unknown;
  try {
    data = JSON.parse(stdout.trim());
  } catch {
    throw new Error('The CAVE engine did not return a valid result.');
  }
  if (typeof data === 'object' && data !== null) {
    const d = data as Record<string, unknown>;
    if (
      d.ok === true &&
      typeof d.useCase === 'string' &&
      Array.isArray(d.files) &&
      d.files.every((f) => typeof f === 'string')
    ) {
      return { ok: true, useCase: d.useCase, files: d.files as string[] };
    }
    if (d.ok === false && typeof d.error === 'string') {
      return { ok: false, error: d.error };
    }
  }
  throw new Error('The CAVE engine did not return a valid result.');
}

/** The file to open after creation: the use case's interactor, else the first file. */
export function fileToOpen(files: string[]): string | undefined {
  return files.find((f) => /UseCaseInteractor\.[^./\\]+$/.test(f)) ?? files[0];
}

/**
 * Validate a group folder for projects packaged by use case, e.g. `account` or
 * `account/settings`: each part starts with a letter and holds letters, digits
 * and underscores (folders are snake_case, like change_password).
 */
export function validateGroupName(name: string): string | undefined {
  const trimmed = name.trim();
  if (trimmed === '') return 'Enter a folder name, e.g. account.';
  const parts = trimmed.split('/');
  if (parts.some((part) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(part))) {
    return 'Use letters, digits and _, starting with a letter; separate nested folders with /.';
  }
  return undefined;
}
