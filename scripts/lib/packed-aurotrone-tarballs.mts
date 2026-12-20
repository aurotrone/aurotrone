import fs from "node:fs/promises";
import path from "node:path";

export const DEFAULT_PACKAGE_PACK_TIMEOUT_MS = 15 * 60 * 1000;

export function validatePackedTarballOutputName(value: string) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.t(?:ar\.)?gz$/u.test(value)) {
    throw new Error(`--output-name must be a tarball filename, not a path: ${value}`);
  }
}

export async function cleanPackedOTarballs(outputDir: string) {
  let entries: string[];
  try {
    entries = await fs.readdir(outputDir);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      entries = [];
    } else {
      throw error;
    }
  }
  await Promise.all(
    entries
      .filter((entry) => /^o-[A-Za-z0-9._-]+\.tgz$/u.test(entry))
      .map((entry) => fs.rm(path.join(outputDir, entry), { force: true })),
  );
}

function resolvePackedOFileName(value: string) {
  const filename = value.trim();
  if (
    !filename.endsWith(".tgz") ||
    (!filename.startsWith("o-") && !/[\\/:]/u.test(filename))
  ) {
    return "";
  }
  if (!/^o-[A-Za-z0-9._-]+\.tgz$/u.test(filename)) {
    throw new Error(`npm pack reported unsafe Aurotrone tarball filename: ${filename}`);
  }
  return filename;
}

export async function newestOTarball(outputDir: string, packOutput: string) {
  let fromOutput = "";
  for (const line of packOutput.split(/\r?\n/u)) {
    const filename = resolvePackedOFileName(line);
    if (filename) {
      fromOutput = filename;
    }
  }
  if (fromOutput) {
    return path.join(outputDir, fromOutput);
  }

  const entries = await fs.readdir(outputDir);
  const packed = entries
    .filter((entry) => {
      try {
        return resolvePackedOFileName(entry) === entry;
      } catch {
        return false;
      }
    })
    .toSorted()
    .at(-1);
  if (!packed) {
    throw new Error(`missing packed Aurotrone tarball in ${outputDir}`);
  }
  return path.join(outputDir, packed);
}
