import * as vscode from 'vscode';
import type { TreeLintSeverity } from '../model/report';
import { isInside } from '../service/paths';
import type { ScanManager } from '../service/scanManager';

const BADGES: Record<TreeLintSeverity, string> = {
  error: 'E',
  warning: 'W',
  unknown: '?',
};
const COLORS: Record<TreeLintSeverity, string> = {
  error: 'treeLint.error',
  warning: 'treeLint.warning',
  unknown: 'treeLint.unknown',
};

/**
 * Marks files and folders with violations — and every parent folder up to the
 * workspace root — with a severity-colored badge in the Explorer.
 */
export class TreeLintExplorerDecorator
  implements vscode.FileDecorationProvider, vscode.Disposable
{
  private readonly onDidChangeFileDecorationsEmitter = new vscode.EventEmitter<
    vscode.Uri | vscode.Uri[] | undefined
  >();
  readonly onDidChangeFileDecorations =
    this.onDidChangeFileDecorationsEmitter.event;

  constructor(private readonly managers: () => ScanManager[]) {}

  dispose(): void {
    this.onDidChangeFileDecorationsEmitter.dispose();
  }

  refresh(): void {
    this.onDidChangeFileDecorationsEmitter.fire(undefined);
  }

  provideFileDecoration(
    uri: vscode.Uri,
  ): vscode.ProviderResult<vscode.FileDecoration> {
    const manager = this.managers().find((candidate) =>
      isInside(candidate.folder.uri.fsPath, uri.fsPath),
    );
    if (!manager) return undefined;

    const severity = manager.service.severityFor(uri.fsPath);
    if (!severity) return undefined;

    const messages = manager.service.messagesFor(uri.fsPath);
    return {
      badge: BADGES[severity],
      color: new vscode.ThemeColor(COLORS[severity]),
      tooltip: messages.join('\n'),
    };
  }
}
