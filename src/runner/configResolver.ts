import * as fs from 'node:fs';
import * as path from 'node:path';

const EXTENSIONS = ['ts', 'js', 'mjs', 'mts', 'json', 'yaml', 'yml'];

function isFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

/**
 * Locates the root config the same way the CLI does: `tree-lint.config.*`
 * from the given directory up to the filesystem root.
 */
export function findConfig(start: string): string | null {
  let directory: string | null = path.resolve(start);
  while (directory) {
    for (const extension of EXTENSIONS) {
      const candidate = path.join(directory, `tree-lint.config.${extension}`);
      if (isFile(candidate)) return candidate;
    }
    const parent = path.dirname(directory);
    directory = parent === directory ? null : parent;
  }
  return null;
}

/**
 * An explicitly configured path wins even if the file does not exist yet
 * (the CLI reports that); otherwise the config is auto-detected.
 */
export function resolveConfig(
  start: string,
  configuredPath: string,
): string | null {
  const configured = configuredPath.trim();
  if (configured) return configured;
  return findConfig(start);
}
