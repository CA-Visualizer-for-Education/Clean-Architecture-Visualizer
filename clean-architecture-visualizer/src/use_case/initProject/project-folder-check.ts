import path from 'node:path';
import type { FileAccessInterface } from '../../data_access/fileAccessInterface.js';

const isHidden = (name: string) => name.startsWith('.');

/**
 * `cave init` and `cave module_init` only run in an empty project folder, so
 * they never mix the template into existing code. Hidden entries (.git,
 * .vscode, .idea) are ignored, and an empty src/ folder is allowed.
 * @param projectPath the folder cave runs in.
 * @returns why the folder can't be initialized, or null if it can.
 */
export async function checkProjectFolderIsEmpty(
  fileAccess: FileAccessInterface,
  projectPath: string
): Promise<string | null> {
  const entries = (await fileAccess.listDirectory(projectPath)).filter(
    (name) => !isHidden(name)
  );
  const others = entries.filter((name) => name !== 'src');
  const srcEntries = entries.includes('src')
    ? (await fileAccess.listDirectory(path.join(projectPath, 'src'))).filter(
        (name) => !isHidden(name)
      )
    : [];
  if (others.length === 0 && srcEntries.length === 0) return null;

  const found = [...others, ...srcEntries.map((name) => `src/${name}`)];
  const shown = found.slice(0, 5).join(', ');
  const more = found.length > 5 ? ` and ${found.length - 5} more` : '';
  return `cave init only runs in an empty folder, but this folder contains ${shown}${more}. Create a new, empty folder for your project and run it there.`;
}
