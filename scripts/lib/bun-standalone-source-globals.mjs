export function createStandaloneSourceGlobals() {
  return `import type { Dirent, PathLike, Stats } from "node:fs";
import type { createRequire } from "node:module";

type StandaloneImageScope = {
  rootDir: string;
  relativePath: string;
  rootRealPath?: string;
};
type StandaloneImageEntry = {
  ok: true;
  path: string;
  rootRealPath: string;
  exists: true;
};
type StandaloneImageFile = {
  ok: true;
  path: string;
  rootRealPath: string;
  contents: Buffer;
  hash: string;
  signature: { size: number; mtimeMs: number; ctimeMs: number };
};
type StandaloneFileScope = {
  rootPath: string;
  rootRealPath?: string;
} & ({ filePath: string; absolutePath?: string } | { absolutePath: string; filePath?: string });
type StandaloneOperationArtifact = {
  rootDir: string;
  hasSource(source: string): boolean;
  resolve(source: string, rejectHardlinks?: boolean): string;
  prepareModule(filename: string): string[];
  linkHost(hostRoot: string): void;
  dispose(): void;
  disposeAsync(): Promise<void>;
};
type StandaloneNativeRequire = {
  (parent: string, specifier: string): unknown;
  resolve(parent: string, ...args: Parameters<NodeJS.RequireResolve>): string;
};

declare global {
  var __oStandaloneRootUrl: string;
  var __oStandaloneUnrenderedModuleUrl: (marker: string) => string;
  var __oStandaloneExternalModulePath: (pathname: string) => string | undefined;
  var __oStandaloneExternalModuleResolution: (pathname: string) => { path: string; namespace: string };
  var __oStandaloneEmbeddedPath: (pathname: string) => string | undefined;
  var __oStandaloneOriginalPath: (filename: string) => string;
  var __oStandaloneResolve: (parent: string, specifier: string, from?: string) => string;
  var __oStandaloneImport: <T>(
    parent: string,
    specifier: string,
    options: ImportCallOptions | undefined,
    original: () => Promise<T>,
  ) => Promise<T>;
  var __oStandaloneCreateRequire: (
    create: typeof createRequire,
    ...args: Parameters<typeof createRequire>
  ) => ReturnType<typeof createRequire>;
  var __oStandaloneNativePath: (relative: string) => string;
  var __oStandaloneNativeResolve: (parent: string, specifier: unknown) => string | undefined;
  var __oStandaloneNativeResolvePaths: (parent: string, specifier: unknown) => string[] | undefined;
  var __oStandaloneNativeRequire: StandaloneNativeRequire;

  var __oStandaloneImageStat: (filename: PathLike, lstat?: boolean) => Stats | undefined;
  var __oStandaloneImageLstat: (filename: PathLike) => Stats | undefined;
  var __oStandaloneImageExists: (filename: PathLike) => boolean | undefined;
  var __oStandaloneImageRealpath: (filename: PathLike) => string | undefined;
  var __oStandaloneImageDirectory: (directory: string, read: () => Dirent[]) => Dirent[];
  var __oStandaloneImageCheck: <T extends StandaloneImageScope>(params: T) => StandaloneImageEntry | undefined;
  var __oStandaloneImageRead: <T extends StandaloneImageScope>(params: T) => StandaloneImageFile | undefined;
  var __oStandaloneModuleOpen: <T extends StandaloneFileScope>(params: T) => StandaloneImageEntry | undefined;
  var __oStandaloneHookEntry: <T extends { rootPath: string; absolutePath: string; source: string }>(params: T) => { ok: true; path: string } | undefined;
  var __oStandaloneSqliteWorkerModule: (sourceUrl: URL) => { modulePath: string; moduleUrl: string } | undefined;
  var __oStandaloneDoctorHash: (filename: string) => string | undefined;

  var __oStandaloneLoadPluginModule: (target: string) => { moduleExport: unknown } | undefined;
  var __oStandaloneCaptureOperationArtifact: (
    capture: (rootDir: string, selected?: string | readonly string[]) => StandaloneOperationArtifact,
    rootDir: string,
    selected?: string | readonly string[],
  ) => StandaloneOperationArtifact;
}
`;
}
