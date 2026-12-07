import { jest } from '@jest/globals';
import type { FileAccessInterface } from '../../../src/data_access/fileAccessInterface.js';

// A FileAccess double with every method mocked and typed; tests stub only the
// methods they use.
export function makeMockFileAccess(): jest.Mocked<FileAccessInterface> {
  return {
    getUseCases: jest.fn<FileAccessInterface['getUseCases']>(),
    detectLayout: jest.fn<FileAccessInterface['detectLayout']>(),
    getFilePathsIn: jest.fn<FileAccessInterface['getFilePathsIn']>(),
    getFilePaths: jest.fn<FileAccessInterface['getFilePaths']>(),
    getAllSourceFiles: jest.fn<FileAccessInterface['getAllSourceFiles']>(),
    getFileImports: jest.fn<FileAccessInterface['getFileImports']>(),
    getProjectName: jest.fn<FileAccessInterface['getProjectName']>(),
    getFileContent: jest.fn<FileAccessInterface['getFileContent']>(),
    getFileSnippet: jest.fn<FileAccessInterface['getFileSnippet']>(),
    getLineNumber: jest.fn<FileAccessInterface['getLineNumber']>(),
    createDirectory: jest.fn<FileAccessInterface['createDirectory']>(),
    getCurrentPath: jest.fn<FileAccessInterface['getCurrentPath']>(),
    getSourcePath: jest.fn<FileAccessInterface['getSourcePath']>(),
    bfsFindDir: jest.fn<FileAccessInterface['bfsFindDir']>(),
    exists: jest.fn<FileAccessInterface['exists']>(),
    // An empty project folder by default, so cave init may run.
    listDirectory: jest
      .fn<FileAccessInterface['listDirectory']>()
      .mockResolvedValue([]),
    createFile: jest.fn<FileAccessInterface['createFile']>(),
  };
}
