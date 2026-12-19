import * as vscode from 'vscode';
import { severityOf, type TreeLintViolation } from '../model/report';
import type { ScanManager } from '../service/scanManager';
import { getSettings, resolveConfigName } from '../settings';

class ResultTreeItem extends vscode.TreeItem {
  children: ResultTreeItem[] = [];
}

/**
 * The Tree-lint panel: a summary line with the detected config, and the list
 * of violations. Clicking a violation opens the file or reveals the folder.
 */
export class TreeLintResultsView
  implements vscode.TreeDataProvider<ResultTreeItem>, vscode.Disposable
{
  private readonly onDidChangeTreeDataEmitter = new vscode.EventEmitter<
    ResultTreeItem | undefined | void
  >();
  readonly onDidChangeTreeData = this.onDidChangeTreeDataEmitter.event;

  constructor(private readonly managers: () => ScanManager[]) {}

  dispose(): void {
    this.onDidChangeTreeDataEmitter.dispose();
  }

  refresh(): void {
    this.onDidChangeTreeDataEmitter.fire();
  }

  getTreeItem(element: ResultTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: ResultTreeItem): ResultTreeItem[] {
    if (element) return element.children;
    return [this.buildRoot()];
  }

  private buildRoot(): ResultTreeItem {
    const managers = this.managers();
    const settings = getSettings();
    const failed = managers.find((manager) => manager.service.lastError);
    const hasReport = managers.some((manager) => manager.service.lastReport);

    let label: string;
    if (settings.mode === 'disabled') {
      label = 'Tree-lint is disabled';
    } else if (failed) {
      label = `Last scan failed: ${failed.service.lastError}`;
    } else if (!hasReport && settings.mode === 'manual') {
      label = 'Tree-lint has not run yet — click Scan project';
    } else if (!hasReport) {
      label = 'Tree-lint has not run yet';
    } else {
      const errors = managers.reduce(
        (sum, manager) => sum + (manager.service.lastReport?.errors ?? 0),
        0,
      );
      const warnings = managers.reduce(
        (sum, manager) => sum + (manager.service.lastReport?.warnings ?? 0),
        0,
      );
      label = `Errors: ${errors}, warnings: ${warnings}`;
    }

    const root = new ResultTreeItem(
      label,
      vscode.TreeItemCollapsibleState.Expanded,
    );
    root.description = `Config: ${resolveConfigName(managers) ?? 'not found'}`;
    root.iconPath = failed ? new vscode.ThemeIcon('error') : undefined;
    root.children = managers.flatMap((manager) =>
      (manager.service.lastReport?.violations ?? []).map((violation) =>
        this.violationItem(violation),
      ),
    );
    return root;
  }

  private violationItem(violation: TreeLintViolation): ResultTreeItem {
    const severity = severityOf(violation.type);
    const item = new ResultTreeItem(
      violation.message,
      vscode.TreeItemCollapsibleState.None,
    );
    item.description = vscode.workspace.asRelativePath(violation.path);
    item.tooltip = `${violation.type}: ${violation.message}\n${violation.path}`;
    item.iconPath = new vscode.ThemeIcon(
      severity === 'error'
        ? 'error'
        : severity === 'warning'
          ? 'warning'
          : 'info',
    );
    item.command = {
      command: 'tree-lint.revealViolation',
      title: 'Reveal Violation',
      arguments: [violation],
    };
    return item;
  }
}
