import { spawn } from 'node:child_process';
import {
  parseCliError,
  parseReport,
  TreeLintConfigMissingException,
  TreeLintException,
  type TreeLintReport,
} from '../model/report';
import type { TreeLintSettings } from '../settings';
import { resolveCommand } from './commandResolver';
import { resolveConfig } from './configResolver';

export class ScanCancelledException extends TreeLintException {
  constructor() {
    super('tree-lint scan cancelled');
  }
}

interface ProcessOutput {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
}

export async function scanProject(
  basePath: string,
  settings: TreeLintSettings,
  signal?: AbortSignal,
): Promise<TreeLintReport> {
  const config = resolveConfig(basePath, settings.configPath);
  if (!config) {
    throw new TreeLintConfigMissingException();
  }

  const resolved = resolveCommand(
    basePath,
    settings.executablePath,
    settings.nodePath,
  );
  // The project path must come before --report: the flag takes an optional
  // file name, so a positional argument right after it would be consumed.
  const args = [
    ...resolved.arguments,
    'scan',
    basePath,
    '--report',
    '--group-by',
    'path',
    '--no-fail-on-error',
  ];
  const configured = settings.configPath.trim();
  if (configured) args.push('--config-path', configured);

  const timeoutMs = Math.max(1, settings.timeoutSeconds) * 1000;
  const output = await spawnAndCapture(
    resolved.program,
    args,
    basePath,
    timeoutMs,
    signal,
  );
  if (output.timedOut) {
    throw new TreeLintException('tree-lint scan timed out');
  }

  const stdout = output.stdout.trim();
  if (!stdout) {
    if (output.exitCode !== 0) {
      throw new TreeLintException(
        failureMessage(output.exitCode, output.stderr.trim()),
      );
    }
    throw new TreeLintException('tree-lint produced no report');
  }
  return parseReport(stdout);
}

function failureMessage(exitCode: number | null, stderr: string): string {
  const detail = parseCliError(stderr) ?? stderr;
  if (/configuration file not found/i.test(detail)) {
    return 'tree-lint config not found: create tree-lint.config.* in the project (run `tree-lint init`).';
  }
  if (/unknown option/i.test(detail)) {
    return 'The installed tree-lint does not support the `--report` flag. Update @redwestdev/tree-lint to 0.0.6 or newer.';
  }
  if (detail) return detail;
  return `tree-lint exited with code ${exitCode}`;
}

function spawnAndCapture(
  program: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<ProcessOutput> {
  return new Promise<ProcessOutput>((resolve, reject) => {
    const child = spawn(program, args, {
      cwd,
      env: { ...process.env, NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    let timer: NodeJS.Timeout | undefined;

    function cleanup(): void {
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
      signal?.removeEventListener('abort', onAbort);
    }

    function finish(result: ProcessOutput): void {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    }

    function fail(error: Error): void {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    }

    function onAbort(): void {
      fail(new ScanCancelledException());
      child.kill('SIGKILL');
    }

    timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
      finish({ stdout, stderr, exitCode: null, timedOut: true });
    }, timeoutMs);

    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort, { once: true });

    child.stdout?.on('data', (chunk) => {
      stdout += String(chunk);
    });
    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('error', (error: NodeJS.ErrnoException) => {
      const message =
        error.code === 'ENOENT'
          ? `tree-lint not found: ${program} is neither on PATH nor in node_modules. Install @redwestdev/tree-lint or set the executable in the settings.`
          : `Failed to run tree-lint: ${error.message}`;
      fail(new TreeLintException(message, error));
    });
    child.on('close', (code) => {
      finish({ stdout, stderr, exitCode: code, timedOut });
    });
  });
}
