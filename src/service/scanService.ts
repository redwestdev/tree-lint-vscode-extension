import * as vscode from 'vscode';
import {
  maxSeverity,
  severityOf,
  TreeLintConfigMissingException,
  type TreeLintReport,
  type TreeLintSeverity,
  type TreeLintViolation,
} from '../model/report';
import { ScanCancelledException, scanProject } from '../runner/runner';
import type { TreeLintSettings } from '../settings';
import { type AncestorIssue, buildAncestorIssues, normalize } from './paths';

export class ScanService {
  private readonly listeners = new Set<() => void>();

  lastReport: TreeLintReport | null = null;
  lastError: string | null = null;
  private projectRoot: string | null = null;
  private violationsByPath = new Map<string, TreeLintViolation[]>();
  private ancestorIssues = new Map<string, AncestorIssue>();

  constructor(private readonly basePath: string) {}

  async scan(
    settings: TreeLintSettings,
    signal?: AbortSignal,
  ): Promise<TreeLintReport> {
    try {
      const report = await scanProject(this.basePath, settings, signal);
      this.lastReport = report;
      this.lastError = null;
      // Violation paths come from the CLI already resolved against the scanned
      // project path, so the project base is the report root.
      this.projectRoot = this.basePath;
      this.violationsByPath = new Map();
      for (const violation of report.violations) {
        const key = this.normalize(violation.path);
        const list = this.violationsByPath.get(key);
        if (list) list.push(violation);
        else this.violationsByPath.set(key, [violation]);
      }
      this.ancestorIssues = this.projectRoot
        ? buildAncestorIssues(this.violationsByPath, this.projectRoot)
        : new Map();
      return report;
    } catch (error) {
      if (error instanceof ScanCancelledException) throw error;
      if (error instanceof TreeLintConfigMissingException) {
        // Nothing to scan: clear previous results but keep lastError null so
        // the results view does not report a failure.
        this.clearState();
        throw error;
      }
      this.clearState();
      this.lastError = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      this.emit();
    }
  }

  violationsFor(path: string): TreeLintViolation[] {
    return this.violationsByPath.get(this.normalize(path)) ?? [];
  }

  severityFor(path: string): TreeLintSeverity | null {
    const key = this.normalize(path);
    const violations = this.violationsByPath.get(key);
    if (violations && violations.length > 0) {
      return violations
        .map((violation) => severityOf(violation.type))
        .reduce(maxSeverity);
    }
    return this.ancestorIssues.get(key)?.severity ?? null;
  }

  messagesFor(path: string): string[] {
    const key = this.normalize(path);
    const exact =
      this.violationsByPath.get(key)?.map((violation) => violation.message) ??
      [];
    if (exact.length > 0) return exact;
    const issue = this.ancestorIssues.get(key);
    return issue ? [`${issue.count} tree-lint violation(s) inside`] : [];
  }

  clear(): void {
    this.clearState();
    this.emit();
  }

  onDidScan(listener: () => void): vscode.Disposable {
    this.listeners.add(listener);
    return new vscode.Disposable(() => this.listeners.delete(listener));
  }

  private normalize(path: string): string {
    return normalize(path, this.projectRoot, this.basePath);
  }

  private clearState(): void {
    this.lastReport = null;
    this.lastError = null;
    this.projectRoot = null;
    this.violationsByPath = new Map();
    this.ancestorIssues = new Map();
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}
