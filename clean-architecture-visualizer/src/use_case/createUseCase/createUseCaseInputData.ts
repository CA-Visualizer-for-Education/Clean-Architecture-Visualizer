export class CreateUseCaseInputData {
  /**
   * @param useCase the use case name, e.g. ChangePassword.
   * @param group projects packaged by use case only: the folder to put the use
   *   case in, relative to the source root (e.g. `account`); empty = top level.
   */
  constructor(
    private readonly useCase: string,
    private readonly group = ''
  ) {}

  getUseCaseName(): string {
    return this.useCase;
  }

  getGroup(): string {
    return this.group;
  }
}
