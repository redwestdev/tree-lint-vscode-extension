import * as vscode from 'vscode';
import type { TreeLintViolation } from './model/report';
import { ScanManager } from './service/scanManager';
import { TreeLintDiagnostics } from './ui/diagnostics';
import { TreeLintExplorerDecorator } from './ui/explorerDecorator';
import { TreeLintResultsView } from './ui/resultsView';
import { TreeLintStatusBar } from './ui/statusBar';

export function activate(context: vscode.ExtensionContext): void {
  const managers = new Map<string, ScanManager>();
  const managerList = (): ScanManager[] => Array.from(managers.values());

  const decorator = new TreeLintExplorerDecorator(managerList);
  const diagnostics = new TreeLintDiagnostics();
  const resultsView = new TreeLintResultsView(managerList);
  const statusBar = new TreeLintStatusBar(managerList);

  context.subscriptions.push(
    vscode.window.registerFileDecorationProvider(decorator),
    vscode.window.registerTreeDataProvider('tree-lint.results', resultsView),
    decorator,
    diagnostics,
    resultsView,
    statusBar,
  );

  const refreshUi = (): void => {
    decorator.refresh();
    diagnostics.refresh(managerList());
    resultsView.refresh();
    statusBar.update();
  };

  const addFolder = (folder: vscode.WorkspaceFolder): void => {
    const manager = new ScanManager(folder);
    managers.set(folder.uri.toString(), manager);
    context.subscriptions.push(manager, manager.onDidScan(refreshUi));
    manager.scheduleInitialScan();
    statusBar.update();
  };

  vscode.workspace.workspaceFolders?.forEach(addFolder);

  context.subscriptions.push(
    vscode.workspace.onDidChangeWorkspaceFolders((event) => {
      for (const removed of event.removed) {
        const key = removed.uri.toString();
        managers.get(key)?.dispose();
        managers.delete(key);
      }
      for (const added of event.added) addFolder(added);
      refreshUi();
    }),
    vscode.commands.registerCommand('tree-lint.scanProject', () => {
      for (const manager of managerList()) manager.runManualScan();
    }),
    vscode.commands.registerCommand('tree-lint.showResults', () =>
      vscode.commands.executeCommand('tree-lint.results.focus'),
    ),
    vscode.commands.registerCommand(
      'tree-lint.revealViolation',
      async (violation: TreeLintViolation) => {
        const uri = vscode.Uri.file(violation.path);
        let stat: vscode.FileStat;
        try {
          stat = await vscode.workspace.fs.stat(uri);
        } catch {
          void vscode.window.showWarningMessage(
            `Tree-lint: path not found: ${violation.path}`,
          );
          return;
        }
        if (stat.type === vscode.FileType.Directory) {
          await vscode.commands.executeCommand('revealInExplorer', uri);
        } else {
          await vscode.commands.executeCommand('vscode.open', uri);
        }
      },
    ),
  );
}

export function deactivate(): void {
  // Disposables are released through the extension context subscriptions.
}
