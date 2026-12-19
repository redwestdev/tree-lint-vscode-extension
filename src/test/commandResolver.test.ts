import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolveCommand } from '../runner/commandResolver';

describe('CommandResolver', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await mkdtemp(path.join(tmpdir(), 'tree-lint-cmd-'));
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('runs a configured js executable through node', () => {
    const resolved = resolveCommand(
      tempDir,
      '/tools/custom.js',
      '/usr/bin/node',
      false,
    );
    expect(resolved.program).toBe('/usr/bin/node');
    expect(resolved.arguments).toEqual(['/tools/custom.js']);
  });

  it('runs a configured non-js executable directly', () => {
    const resolved = resolveCommand(tempDir, '/tools/tree-lint-bin', '', false);
    expect(resolved.program).toBe('/tools/tree-lint-bin');
    expect(resolved.arguments).toEqual([]);
  });

  it('defaults node executable to bare node', () => {
    const resolved = resolveCommand(tempDir, '/tools/custom.js', '', false);
    expect(resolved.program).toBe('node');
  });

  it('finds package cli js in project node_modules', async () => {
    const cliJs = path.join(
      tempDir,
      'node_modules',
      '@redwestdev',
      'tree-lint',
      'dist',
      'cli.js',
    );
    await mkdir(path.dirname(cliJs), { recursive: true });
    await writeFile(cliJs, '#!/usr/bin/env node');

    const resolved = resolveCommand(tempDir, '', '', false);

    expect(resolved.program).toBe('node');
    expect(resolved.arguments).toEqual([cliJs]);
  });

  it('finds package cli js in parent directory for monorepos', async () => {
    const cliJs = path.join(
      tempDir,
      'node_modules',
      '@redwestdev',
      'tree-lint',
      'dist',
      'cli.js',
    );
    await mkdir(path.dirname(cliJs), { recursive: true });
    await writeFile(cliJs, '#!/usr/bin/env node');
    const nestedProject = path.join(tempDir, 'apps', 'web');
    await mkdir(nestedProject, { recursive: true });

    const resolved = resolveCommand(nestedProject, '', '', false);

    expect(resolved.arguments).toEqual([cliJs]);
  });

  it('falls back to local bin shim', async () => {
    const bin = path.join(tempDir, 'node_modules', '.bin', 'tree-lint');
    await mkdir(path.dirname(bin), { recursive: true });
    await writeFile(bin, '#!/bin/sh');

    const resolved = resolveCommand(tempDir, '', '', false);

    expect(resolved.program).toBe(bin);
    expect(resolved.arguments).toEqual([]);
  });

  it('uses cmd shim on windows', async () => {
    const bin = path.join(tempDir, 'node_modules', '.bin', 'tree-lint.cmd');
    await mkdir(path.dirname(bin), { recursive: true });
    await writeFile(bin, '@echo off');

    const resolved = resolveCommand(tempDir, '', '', true);

    expect(resolved.program).toBe(bin);
  });

  it('falls back to tree-lint from PATH', () => {
    const resolved = resolveCommand(tempDir, '', '', false);
    expect(resolved.program).toBe('tree-lint');
    expect(resolved.arguments).toEqual([]);
  });
});
