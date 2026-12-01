import * as vscode from 'vscode';
import type { ScanManager } from '../service/scanManager';
import { getSettings, resolveConfigName } from '../settings';

/**
 * Status bar summary of the last scan; clicking it opens the results view.
 */
export class TreeLintStatusBar implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;

  constructor(private readonly managers: () => ScanManager[]) {
    this.item = vscode.window.createStatusBarItem(
      'tree-lint.status',
      vscode.StatusBarAlignment.Left,
      100,
    );
    this.item.command = 'tree-lint.showResults';
  }

  dispose(): void {
    this.item.dispose();
  }

  update(): void {
    const managers = this.managers();
    if (getSettings().mode === 'disabled') {
      this.item.hide();
      return;
    }

    const failed = managers.find((manager) => manager.service.lastError);
    const hasReport = managers.some((manager) => manager.service.lastReport);

    if (failed) {
      this.item.text = '$(error) Tree-lint: scan failed';
    } else if (!hasReport) {
      this.item.text = '$(search) Tree-lint';
    } else {
      const errors = managers.reduce(
        (sum, manager) => sum + (manager.service.lastReport?.errors ?? 0),
        0,
      );
      const warnings = managers.reduce(
        (sum, manager) => sum + (manager.service.lastReport?.warnings ?? 0),
        0,
      );
      if (errors > 0) {
        this.item.text = `$(error) Tree-lint: ${errors} error${errors === 1 ? '' : 's'}`;
      } else if (warnings > 0) {
        this.item.text = `$(warning) Tree-lint: ${warnings} warning${warnings === 1 ? '' : 's'}`;
      } else {
        this.item.text = '$(check) Tree-lint: clean';
      }
    }

    this.item.tooltip = `Config: ${resolveConfigName(managers) ?? 'not found'}\nClick to show the Tree-lint results view`;
    this.item.show();
  }
}
