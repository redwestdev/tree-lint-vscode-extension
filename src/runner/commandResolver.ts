import * as fs from 'node:fs';
import * as path from 'node:path';

export interface ResolvedCommand {
  program: string;
  arguments: string[];
}

/**
 * Resolves what to run for a scan, in priority order:
 * 1. explicitly configured executable (a .js file is run through Node.js);
 * 2. node_modules/@redwestdev/tree-lint/dist/cli.js (walking up for monorepos);
 * 3. node_modules/.bin/tree-lint;
 * 4. tree-lint from PATH.
 */
export function resolveCommand(
  basePath: string,
  configuredExecutable: string,
  configuredNode: string,
  isWindows: boolean = process.platform === 'win32',
): ResolvedCommand {
  if (configuredExecutable) {
    if (configuredExecutable.toLowerCase().endsWith('.js')) {
      return {
        program: configuredNode || 'node',
        arguments: [path.resolve(configuredExecutable)],
      };
    }
    return { program: configuredExecutable, arguments: [] };
  }

  const cliJs = findCliJs(basePath);
  if (cliJs) {
    return { program: configuredNode || 'node', arguments: [cliJs] };
  }

  const localBin = path.join(
    basePath,
    'node_modules',
    '.bin',
    isWindows ? 'tree-lint.cmd' : 'tree-lint',
  );
  if (fs.existsSync(localBin)) {
    return { program: localBin, arguments: [] };
  }

  return { program: 'tree-lint', arguments: [] };
}

function findCliJs(start: string): string | null {
  let directory: string | null = path.resolve(start);
  while (directory) {
    const candidate = path.join(
      directory,
      'node_modules',
      '@redwestdev',
      'tree-lint',
      'dist',
      'cli.js',
    );
    try {
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // keep walking up
    }
    const parent = path.dirname(directory);
    directory = parent === directory ? null : parent;
  }
  return null;
}
