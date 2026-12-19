import * as path from 'node:path';
import {
  maxSeverity,
  severityOf,
  type TreeLintSeverity,
  type TreeLintViolation,
} from '../model/report';

export interface AncestorIssue {
  severity: TreeLintSeverity;
  count: number;
}

export function normalize(
  p: string,
  projectRoot?: string | null,
  projectBase?: string | null,
): string {
  let resolved: string;
  if (path.isAbsolute(p)) resolved = p;
  else if (projectRoot) resolved = path.join(projectRoot, p);
  else if (projectBase) resolved = path.join(projectBase, p);
  else resolved = p;
  return path.normalize(path.resolve(resolved)).replace(/\\/g, '/');
}

export function isInside(root: string, target: string): boolean {
  const rootPath = normalize(root);
  const targetPath = normalize(target);
  return targetPath === rootPath || targetPath.startsWith(`${rootPath}/`);
}

function dirnamePosix(p: string): string | null {
  const index = p.lastIndexOf('/');
  if (index < 0) return null;
  return index === 0 ? '/' : p.slice(0, index);
}

/**
 * Marks every parent directory of each violation (up to, but not including,
 * the project root) with the most severe descendant severity. Keys of
 * `violationsByPath` must already be normalized paths.
 */
export function buildAncestorIssues(
  violationsByPath: ReadonlyMap<string, readonly TreeLintViolation[]>,
  projectRoot: string,
): Map<string, AncestorIssue> {
  const rootPath = normalize(projectRoot);
  const result = new Map<string, AncestorIssue>();

  for (const [key, violations] of violationsByPath) {
    if (violations.length === 0) continue;

    let severity: TreeLintSeverity = 'unknown';
    for (const violation of violations) {
      severity = maxSeverity(severity, severityOf(violation.type));
    }

    let parent = dirnamePosix(normalize(key));
    while (parent) {
      const parentPath = normalize(parent);
      if (parentPath === rootPath || !parentPath.startsWith(`${rootPath}/`))
        break;

      const existing = result.get(parentPath);
      result.set(
        parentPath,
        existing
          ? {
              severity: maxSeverity(existing.severity, severity),
              count: existing.count + violations.length,
            }
          : { severity, count: violations.length },
      );

      parent = dirnamePosix(parentPath);
    }
  }

  return result;
}
