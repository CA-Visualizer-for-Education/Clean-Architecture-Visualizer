export class CreateUseCaseOutputData {
  private error: string | null = null;
  private useCase = '';
  private files: string[] = [];

  setUseCase(useCase: string): void {
    this.useCase = useCase;
  }

  getUseCase(): string {
    return this.useCase;
  }

  // Why the use case failed, or null when it succeeded.
  setError(error: string): void {
    this.error = error;
  }

  getError(): string | null {
    return this.error;
  }

  addFile(filePath: string): void {
    this.files.push(filePath);
  }

  /** Paths of the files created for the use case, in creation order. */
  getFiles(): string[] {
    return [...this.files];
  }
}
