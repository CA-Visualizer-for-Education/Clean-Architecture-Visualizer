/**
 * How a project's use cases are packaged on disk.
 * - layered:   use_case/<UseCase>/… and interface_adapter/<UseCase>/…
 * - module:    features/<Feature>/<UseCase>/…
 * - byUseCase: [<group>/]<use_case>/ with a use_case/ subfolder (e.g. CAWithBuilder)
 * - none:      no src folder found
 */
export type LayoutKind = 'layered' | 'module' | 'byUseCase' | 'none';

export interface UseCaseLocation {
  /** Display name: the folder name, or group/folder when two names collide. */
  name: string;
  /** Absolute path of the use case folder. */
  dir: string;
}

export interface ProjectLayout {
  kind: LayoutKind;
  srcPath?: string;
  /** byUseCase only: the folder whose children are the top-level groups. */
  sourceRoot?: string;
  /** byUseCase only: every folder that directly contains a use_case/ folder. */
  useCases: UseCaseLocation[];
  /** byUseCase only: shared top-level folders (no use case inside, not app/). */
  externalDirs: string[];
}
