export class InitProjectOutputData {
  private apiOutputData?: boolean;

  setOutputData(outputData: boolean) {
    this.apiOutputData = outputData;
  }

  getOutputData(): boolean {
    if (this.apiOutputData) return this.apiOutputData;
    return false;
  }

  private error: string | null = null;

  // Why initialization failed, or null when it succeeded.
  setError(error: string): void {
    this.error = error;
  }

  getError(): string | null {
    return this.error;
  }
}
