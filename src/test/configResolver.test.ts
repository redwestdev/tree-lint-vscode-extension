import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findConfig, resolveConfig } from '../runner/configResolver';

describe('TreeLintConfigResolver', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(tmpdir(), 'tree-lint-config-'));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('finds config in the project directory', async () => {
    await writeFile(path.join(tempDir, 'tree-lint.config.json'), '{}');
    expect(findConfig(tempDir)).toBe(
      path.join(tempDir, 'tree-lint.config.json'),
    );
  });

  it('walks up to parent directories like monorepos', async () => {
    await writeFile(path.join(tempDir, 'tree-lint.config.json'), '{}');
    const nested = path.join(tempDir, 'apps', 'web');
    await mkdir(nested, { recursive: true });
    expect(findConfig(nested)).toBe(
      path.join(tempDir, 'tree-lint.config.json'),
    );
  });

  it('supports other config extensions', async () => {
    await writeFile(
      path.join(tempDir, 'tree-lint.config.ts'),
      'export default {}',
    );
    expect(findConfig(tempDir)).toBe(path.join(tempDir, 'tree-lint.config.ts'));
  });

  it('returns null when no config exists', () => {
    expect(findConfig(tempDir)).toBeNull();
  });

  it('ignores directories named like configs', async () => {
    await mkdir(path.join(tempDir, 'tree-lint.config.json'));
    expect(findConfig(tempDir)).toBeNull();
  });

  it('resolveConfig uses the explicitly configured path even if the file does not exist', () => {
    const configured = '/somewhere/else/custom.config.json';
    expect(resolveConfig(tempDir, configured)).toBe(configured);
  });

  it('resolveConfig auto-detects when nothing is configured', async () => {
    await writeFile(path.join(tempDir, 'tree-lint.config.yaml'), 'root: []');
    expect(resolveConfig(tempDir, '')).toBe(
      path.join(tempDir, 'tree-lint.config.yaml'),
    );
  });

  it('resolveConfig returns null when nothing is configured and nothing found', () => {
    expect(resolveConfig(tempDir, '')).toBeNull();
    expect(resolveConfig(tempDir, '   ')).toBeNull();
  });
});
