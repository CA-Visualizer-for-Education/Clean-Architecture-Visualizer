export class CreateModuleUseCaseOutputData {
  private error: string | null = null;
  private feature = '';
  private usecase = '';
  private files: string[] = [];

  addFile(filePath: string): void {
    this.files.push(filePath);
  }

  /** Paths of the files created for the use case, in creation order. */
  getFiles(): string[] {
    return [...this.files];
  }

  setFeature(feature: string): void {
    this.feature = feature;
  }

  setUseCase(usecase: string): void {
    this.usecase = usecase;
  }

  getFeature(): string {
    return this.feature;
  }

  getUseCase(): string {
    return this.usecase;
  }

  // Why the use case failed, or null when it succeeded.
  setError(error: string): void {
    this.error = error;
  }

  getError(): string | null {
    return this.error;
  }
}
