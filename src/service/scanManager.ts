import * as path from 'node:path';
import * as vscode from 'vscode';
import { TreeLintConfigMissingException } from '../model/report';
import { ScanCancelledException } from '../runner/runner';
import { getSettings, type TreeLintSettings } from '../settings';
import { isInside } from './paths';
import { ScanService } from './scanService';

export class ScanManager implements vscode.Disposable {
  readonly service: ScanService;

  private readonly disposables: vscode.Disposable[] = [];
  private readonly onDidScanEmitter = new vscode.EventEmitter<void>();
  readonly onDidScan = this.onDidScanEmitter.event;

  private timer: NodeJS.Timeout | null = null;
  private abort: AbortController | null = null;
  private lastNotified: string | null = null;
  private settings: TreeLintSettings = getSettings();
  private configWatcher: vscode.Disposable | null = null;

  constructor(public readonly folder: vscode.WorkspaceFolder) {
    this.service = new ScanService(folder.uri.fsPath);
    this.track(vscode.workspace.onDidSaveTextDocument, (document) => {
      if (this.isInProject(document.uri.fsPath)) this.scheduleSaveScan();
    });
    this.track(vscode.workspace.onDidCreateFiles, (event) =>
      this.onStructureEvents(event.files),
    );
    this.track(vscode.workspace.onDidDeleteFiles, (event) =>
      this.onStructureEvents(event.files),
    );
    this.track(vscode.workspace.onDidRenameFiles, (event) =>
      this.onStructureEvents(event.files.map((file) => file.newUri)),
    );
    this.track(vscode.workspace.onDidChangeConfiguration, (event) => {
      if (event.affectsConfiguration('tree-lint')) this.onSettingsChanged();
    });
    this.updateConfigWatcher();
  }

  dispose(): void {
    this.cancelScheduled();
    this.abort?.abort();
    this.configWatcher?.dispose();
    for (const disposable of this.disposables) disposable.dispose();
    this.onDidScanEmitter.dispose();
  }

  /**
   * Runs the first scan shortly after the workspace is opened.
   */
  scheduleInitialScan(): void {
    if (this.settings.mode !== 'automatic') return;
    this.schedule(1000);
  }

  /**
   * Manual trigger for the manual mode (also available in automatic mode).
   */
  runManualScan(): void {
    if (this.settings.mode === 'disabled') return;
    this.schedule(0);
  }

  private track<T>(event: vscode.Event<T>, listener: (arg: T) => void): void {
    this.disposables.push(event(listener));
  }

  private onSettingsChanged(): void {
    this.settings = getSettings();
    this.updateConfigWatcher();

    switch (this.settings.mode) {
      case 'disabled':
        this.cancelScheduled();
        this.abort?.abort();
        this.service.clear();
        break;
      case 'automatic':
        this.schedule(0);
        break;
      case 'manual':
        this.cancelScheduled();
        this.abort?.abort();
        break;
    }
    this.onDidScanEmitter.fire();
  }

  /**
   * File saves: controlled by the "Scan the project on file save" checkbox,
   * works in both automatic and manual modes.
   */
  private scheduleSaveScan(): void {
    if (!this.settings.scanOnSave) return;
    if (this.settings.mode === 'disabled') return;
    this.schedule(800);
  }

  /**
   * Config changes and create/rename/delete events: always scanned in
   * automatic mode.
   */
  private scheduleAutoScan(): void {
    if (this.settings.mode !== 'automatic') return;
    this.schedule(800);
  }

  private onStructureEvents(uris: readonly vscode.Uri[]): void {
    if (uris.some((uri) => this.isInProject(uri.fsPath)))
      this.scheduleAutoScan();
  }

  private schedule(delayMs: number): void {
    this.cancelScheduled();
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.scanNow();
    }, delayMs);
  }

  private cancelScheduled(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private async scanNow(): Promise<void> {
    this.abort?.abort();
    const controller = new AbortController();
    this.abort = controller;
    const settings = this.settings;
    try {
      await this.service.scan(settings, controller.signal);
      this.lastNotified = null;
      this.onDidScanEmitter.fire();
      const report = this.service.lastReport;
      if (
        settings.showResultsOnViolations &&
        report &&
        report.violations.length > 0
      ) {
        void vscode.commands.executeCommand('tree-lint.results.focus');
      }
    } catch (error) {
      if (error instanceof ScanCancelledException) return;
      if (error instanceof TreeLintConfigMissingException) {
        // No config at all: not an error, do not report it. A manual trigger
        // still gets an informational heads-up.
        if (settings.mode === 'manual') {
          this.notify(
            'Tree-lint',
            'No tree-lint configuration file found — create one with `tree-lint init` or set it in the extension settings.',
            'info',
          );
        }
        this.onDidScanEmitter.fire();
        return;
      }
      this.notify(
        'Tree-lint scan failed',
        error instanceof Error ? error.message : String(error),
        'error',
      );
      this.onDidScanEmitter.fire();
    } finally {
      if (this.abort === controller) this.abort = null;
    }
  }

  private notify(title: string, message: string, type: 'info' | 'error'): void {
    const key = `${type}: ${message}`;
    if (key === this.lastNotified) return;
    this.lastNotified = key;
    const show =
      type === 'error'
        ? vscode.window.showErrorMessage
        : vscode.window.showInformationMessage;
    void show(`${title}: ${message}`);
  }

  private isInProject(filePath: string): boolean {
    if (!isInside(this.folder.uri.fsPath, filePath)) return false;
    const normalized = filePath.replace(/\\/g, '/');
    return (
      !normalized.includes('/.git/') &&
      !normalized.includes('/.idea/') &&
      !normalized.includes('/node_modules/')
    );
  }

  private updateConfigWatcher(): void {
    this.configWatcher?.dispose();
    this.configWatcher = null;

    const watchers: vscode.FileSystemWatcher[] = [
      vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(
          this.folder,
          '**/tree-lint.config.{ts,js,mjs,mts,json,yaml,yml}',
        ),
      ),
    ];

    const configured = this.settings.configPath.trim();
    if (configured) {
      const configuredPath = path.isAbsolute(configured)
        ? configured
        : path.join(this.folder.uri.fsPath, configured);
      watchers.push(
        vscode.workspace.createFileSystemWatcher(
          new vscode.RelativePattern(
            vscode.Uri.file(path.dirname(configuredPath)),
            path.basename(configuredPath),
          ),
        ),
      );
    }

    for (const watcher of watchers) {
      watcher.onDidChange(() => this.scheduleAutoScan());
      watcher.onDidCreate(() => this.scheduleAutoScan());
      watcher.onDidDelete(() => this.scheduleAutoScan());
    }
    this.configWatcher = new vscode.Disposable(() => {
      for (const watcher of watchers) watcher.dispose();
    });
  }
}
