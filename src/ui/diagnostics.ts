import * as fs from 'node:fs';
import * as vscode from 'vscode';
import { severityOf } from '../model/report';
import { normalize } from '../service/paths';
import type { ScanManager } from '../service/scanManager';

/**
 * Publishes violations to the Problems panel, so open files get squiggles in
 * the severity color.
 */
export class TreeLintDiagnostics implements vscode.Disposable {
  private readonly collection =
    vscode.languages.createDiagnosticCollection('tree-lint');

  dispose(): void {
    this.collection.dispose();
  }

  refresh(managers: readonly ScanManager[]): void {
    this.collection.clear();

    for (const manager of managers) {
      const report = manager.service.lastReport;
      if (!report) continue;

      const byUri = new Map<string, vscode.Diagnostic[]>();
      for (const violation of report.violations) {
        const key = normalize(violation.path, manager.folder.uri.fsPath);
        try {
          if (!fs.statSync(key).isFile()) continue;
        } catch {
          continue;
        }

        const severity = severityOf(violation.type);
        const diagnostic = new vscode.Diagnostic(
          new vscode.Range(0, 0, 0, 0),
          violation.message,
          severity === 'error'
            ? vscode.DiagnosticSeverity.Error
            : severity === 'warning'
              ? vscode.DiagnosticSeverity.Warning
              : vscode.DiagnosticSeverity.Information,
        );
        diagnostic.source = 'tree-lint';

        const list = byUri.get(key);
        if (list) list.push(diagnostic);
        else byUri.set(key, [diagnostic]);
      }

      if (byUri.size > 0) {
        const entries: [vscode.Uri, vscode.Diagnostic[]][] = [];
        for (const [key, diagnostics] of byUri)
          entries.push([vscode.Uri.file(key), diagnostics]);
        this.collection.set(entries);
      }
    }
  }
}
