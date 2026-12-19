import * as path from 'node:path';
import * as vscode from 'vscode';
import { findConfig } from './runner/configResolver';

export type TreeLintMode = 'disabled' | 'automatic' | 'manual';

export interface TreeLintSettings {
  mode: TreeLintMode;
  scanOnSave: boolean;
  showResultsOnViolations: boolean;
  executablePath: string;
  nodePath: string;
  configPath: string;
  timeoutSeconds: number;
}

export interface ConfigLocation {
  folder: vscode.WorkspaceFolder;
}

export function getSettings(): TreeLintSettings {
  const config = vscode.workspace.getConfiguration('tree-lint');
  return {
    mode: config.get<TreeLintMode>('mode', 'automatic'),
    scanOnSave: config.get<boolean>('scanOnSave', true),
    showResultsOnViolations: config.get<boolean>(
      'showResultsOnViolations',
      false,
    ),
    executablePath: config.get<string>('executablePath', ''),
    nodePath: config.get<string>('nodePath', ''),
    configPath: config.get<string>('configPath', ''),
    timeoutSeconds: config.get<number>('timeoutSeconds', 120),
  };
}

export function resolveConfigName(
  managers: readonly ConfigLocation[],
): string | null {
  const configured = getSettings().configPath.trim();
  if (configured) return path.basename(configured);
  for (const manager of managers) {
    const found = findConfig(manager.folder.uri.fsPath);
    if (found) return path.basename(found);
  }
  return null;
}
