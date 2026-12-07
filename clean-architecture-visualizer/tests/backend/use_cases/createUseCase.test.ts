import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { FileAccessInterface } from '../../../src/data_access/fileAccessInterface.js';
import { CreateUseCaseInputData } from '../../../src/use_case/createUseCase/createUseCaseInputData.js';
import { CreateUseCaseInteractor } from '../../../src/use_case/createUseCase/createUseCaseInteractor.js';
import type { CreateUseCaseOutputBoundary } from '../../../src/use_case/createUseCase/createUseCaseOutputBoundary.js';
import { CreateUseCaseOutputData } from '../../../src/use_case/createUseCase/createUseCaseOutputData.js';
import { makeMockFileAccess } from '../doubles/mock-file-access.js';

describe('CreateUseCaseInteractor', () => {
  let mockFileAccess: jest.Mocked<FileAccessInterface>;
  let mockPresenter: jest.Mocked<CreateUseCaseOutputBoundary>;
  let outputData: CreateUseCaseOutputData;

  beforeEach(() => {
    mockFileAccess = makeMockFileAccess();

    mockPresenter = {
      execute: jest.fn<CreateUseCaseOutputBoundary['execute']>(),
    };

    outputData = new CreateUseCaseOutputData();
  });

  function runInteractor(name: string) {
    const interactor = new CreateUseCaseInteractor(
      mockFileAccess,
      mockPresenter,
      outputData
    );
    return interactor.execute(new CreateUseCaseInputData(name));
  }

  it('rejects invalid names before creating files', async () => {
    await runInteractor('../Login');

    expect(outputData.getError()).toEqual(
      expect.stringContaining('use letters and digits, starting with a letter')
    );
    expect(mockPresenter.execute).toHaveBeenCalledTimes(1);
    expect(mockFileAccess.createDirectory).not.toHaveBeenCalled();
    expect(mockFileAccess.createFile).not.toHaveBeenCalled();
  });

  it('successfully creates directories and files for a valid use case name in java', async () => {
    // Arrange
    mockFileAccess.getCurrentPath.mockResolvedValue('/root');
    mockFileAccess.bfsFindDir
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('root/src/java');
    mockFileAccess.bfsFindDir.mockImplementation(
      async (_path, dirName) => `/root/src/${dirName}`
    );

    // Act
    await runInteractor('LoginUser');

    // Assert
    // Verify directory creation
    expect(mockFileAccess.createDirectory).toHaveBeenCalledWith(
      '/root/src/use_case/LoginUser'
    );
    expect(mockFileAccess.createDirectory).toHaveBeenCalledWith(
      '/root/src/interface_adapter/LoginUser'
    );

    // Verify key files were created
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserInputBoundary.java'),
      expect.any(String)
    );
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserUseCaseInteractor.java'),
      expect.any(String)
    );
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserController.java'),
      expect.any(String)
    );

    // Verify success signal
    expect(outputData.getUseCase()).toBe('LoginUser');
    expect(mockPresenter.execute).toHaveBeenCalledTimes(1);
    expect(outputData.getError()).toBeNull();
  });

  it('successfully creates directories and files for a valid use case name in python', async () => {
    // Arrange
    mockFileAccess.getCurrentPath.mockResolvedValue('/root');
    mockFileAccess.bfsFindDir.mockResolvedValueOnce('root/src/python');
    mockFileAccess.bfsFindDir.mockImplementation(
      async (_path, dirName) => `/root/src/${dirName}`
    );

    // Act
    await runInteractor('LoginUser');

    // Assert
    // Verify directory creation
    expect(mockFileAccess.createDirectory).toHaveBeenCalledWith(
      '/root/src/use_case/LoginUser'
    );
    expect(mockFileAccess.createDirectory).toHaveBeenCalledWith(
      '/root/src/interface_adapter/LoginUser'
    );

    // Verify key files were created
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserInputBoundary.py'),
      expect.any(String)
    );
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserUseCaseInteractor.py'),
      expect.any(String)
    );
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserController.py'),
      expect.any(String)
    );

    // Verify success signal
    expect(outputData.getUseCase()).toBe('LoginUser');
    expect(mockPresenter.execute).toHaveBeenCalledTimes(1);
    expect(outputData.getError()).toBeNull();
  });

  it('successfully creates directories and files for a valid use case name in javascript', async () => {
    // Arrange
    mockFileAccess.getCurrentPath.mockResolvedValue('/root');
    mockFileAccess.bfsFindDir
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('root/src/javascript');
    mockFileAccess.bfsFindDir.mockImplementation(
      async (_path, dirName) => `/root/src/${dirName}`
    );

    // Act
    await runInteractor('LoginUser');

    // Assert
    // Verify directory creation
    expect(mockFileAccess.createDirectory).toHaveBeenCalledWith(
      '/root/src/use_case/LoginUser'
    );
    expect(mockFileAccess.createDirectory).toHaveBeenCalledWith(
      '/root/src/interface_adapter/LoginUser'
    );

    // Verify key files were created
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserInputBoundary.js'),
      expect.any(String)
    );
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserUseCaseInteractor.js'),
      expect.any(String)
    );
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserController.js'),
      expect.any(String)
    );

    // Verify success signal
    expect(outputData.getUseCase()).toBe('LoginUser');
    expect(mockPresenter.execute).toHaveBeenCalledTimes(1);
    expect(outputData.getError()).toBeNull();
  });

  it('successfully creates directories and files for a valid use case name in typescript', async () => {
    // Arrange
    mockFileAccess.getCurrentPath.mockResolvedValue('/root');
    mockFileAccess.bfsFindDir
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('root/src/typescript');
    mockFileAccess.bfsFindDir.mockImplementation(
      async (_path, dirName) => `/root/src/${dirName}`
    );

    // Act
    await runInteractor('LoginUser');

    // Assert
    // Verify directory creation
    expect(mockFileAccess.createDirectory).toHaveBeenCalledWith(
      '/root/src/use_case/LoginUser'
    );
    expect(mockFileAccess.createDirectory).toHaveBeenCalledWith(
      '/root/src/interface_adapter/LoginUser'
    );

    // Verify key files were created
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserInputBoundary.ts'),
      expect.any(String)
    );
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserUseCaseInteractor.ts'),
      expect.any(String)
    );
    expect(mockFileAccess.createFile).toHaveBeenCalledWith(
      expect.stringContaining('LoginUserController.ts'),
      expect.any(String)
    );

    // Verify success signal
    expect(outputData.getUseCase()).toBe('LoginUser');
    expect(mockPresenter.execute).toHaveBeenCalledTimes(1);
    expect(outputData.getError()).toBeNull();
  });

  it('records the paths of every created file in the output data', async () => {
    // Arrange
    mockFileAccess.getCurrentPath.mockResolvedValue('/root');
    mockFileAccess.bfsFindDir.mockImplementation(async (_path, dirName) =>
      dirName === 'python' ? null : `/root/src/${dirName}`
    );

    // Act
    await runInteractor('LoginUser');

    // Assert
    expect(outputData.getFiles()).toEqual([
      '/root/src/use_case/LoginUser/LoginUserInputBoundary.java',
      '/root/src/use_case/LoginUser/LoginUserInputData.java',
      '/root/src/use_case/LoginUser/LoginUserUseCaseInteractor.java',
      '/root/src/use_case/LoginUser/LoginUserOutputData.java',
      '/root/src/use_case/LoginUser/LoginUserOutputBoundary.java',
      '/root/src/interface_adapter/LoginUser/LoginUserController.java',
      '/root/src/interface_adapter/LoginUser/LoginUserPresenter.java',
    ]);
  });

  it('fills the files with starter code using packages relative to the source root', async () => {
    // Arrange: src/main/java/{use_case, interface_adapter}
    mockFileAccess.getCurrentPath.mockResolvedValue('/root');
    mockFileAccess.bfsFindDir.mockImplementation(async (_path, dirName) => {
      if (dirName === 'python') return null;
      if (dirName === 'java') return '/root/src/main/java';
      return `/root/src/main/java/${dirName}`;
    });

    // Act
    await runInteractor('LoginUser');

    // Assert
    const contents = new Map(
      mockFileAccess.createFile.mock.calls.map(
        ([p, c]) => [p as string, c as string] as const
      )
    );
    const controller = contents.get(
      '/root/src/main/java/interface_adapter/LoginUser/LoginUserController.java'
    );
    expect(controller).toContain('package interface_adapter.LoginUser;');
    expect(controller).toContain(
      'import use_case.LoginUser.LoginUserInputBoundary;'
    );
    expect(controller).toContain('public class LoginUserController');
    const interactor = contents.get(
      '/root/src/main/java/use_case/LoginUser/LoginUserUseCaseInteractor.java'
    );
    expect(interactor).toContain('package use_case.LoginUser;');
    expect(interactor).toContain(
      'public class LoginUserUseCaseInteractor implements LoginUserInputBoundary'
    );
    expect(interactor).not.toContain('import ');
  });

  it('records no files when creation fails', async () => {
    // Arrange
    mockFileAccess.getCurrentPath.mockResolvedValue('/root');
    mockFileAccess.bfsFindDir.mockResolvedValueOnce('/root/src/python');
    mockFileAccess.bfsFindDir.mockImplementation(
      async (_path, dirName) => `/root/src/${dirName}`
    );
    mockFileAccess.exists.mockResolvedValue(true);

    // Act
    await runInteractor('Test');

    // Assert
    expect(outputData.getFiles()).toEqual([]);
  });

  it('fails and sets output data to false if directories are not found', async () => {
    // Arrange
    mockFileAccess.getCurrentPath.mockResolvedValue('/root');
    mockFileAccess.bfsFindDir.mockResolvedValueOnce('/root/src/python');
    // Simulate missing directory
    mockFileAccess.bfsFindDir.mockResolvedValue(null);

    // Act
    await runInteractor('Test');

    // Assert
    expect(mockPresenter.execute).toHaveBeenCalledTimes(1);
    expect(outputData.getError()).toEqual(
      'Could not find use_case or interface_adapter, try initiating project first.'
    );
    // Ensure no files were attempted to be created
    expect(mockFileAccess.createFile).not.toHaveBeenCalled();
  });

  it('fails and sets output data to false if directories are already present', async () => {
    // Arrange
    mockFileAccess.getCurrentPath.mockResolvedValue('/root');
    mockFileAccess.bfsFindDir.mockResolvedValueOnce('/root/src/python');
    mockFileAccess.bfsFindDir.mockImplementation(
      async (_path, dirName) => `/root/src/${dirName}`
    );
    // Simulate already existing directory
    mockFileAccess.exists.mockResolvedValue(true);

    // Act
    await runInteractor('Test');

    // Assert
    expect(mockPresenter.execute).toHaveBeenCalledTimes(1);
    expect(outputData.getError()).toEqual(
      'Usecase Test already exists. Please choose a different name.'
    );
    // Ensure no files or directories were attempted to be created
    expect(mockFileAccess.createFile).not.toHaveBeenCalled();
    expect(mockFileAccess.createDirectory).not.toHaveBeenCalled();
  });

  it('fails if an unexpected error occurs during file creation', async () => {
    // Arrange
    mockFileAccess.getCurrentPath.mockResolvedValue('/root');
    mockFileAccess.bfsFindDir
      .mockResolvedValueOnce('/root/src/python')
      .mockResolvedValueOnce('/root/dir');
    mockFileAccess.createFile.mockRejectedValue(new Error('Disk Full'));

    // Act
    await runInteractor('Test');

    // Assert
    expect(mockPresenter.execute).toHaveBeenCalledTimes(1);
    expect(outputData.getError()).not.toBeNull();
  });

  it('fails if there is no programming language directory', async () => {
    // Arrange
    mockFileAccess.getCurrentPath.mockResolvedValue('/root');
    mockFileAccess.bfsFindDir
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    // Act
    await runInteractor('Test');

    // Assert
    expect(mockPresenter.execute).toHaveBeenCalledTimes(1);
    expect(outputData.getError()).not.toBeNull();
  });
});
