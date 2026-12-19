import { parseEmbeddedObjects } from "./embeddedJson";

export type TreeLintSeverity = "error" | "warning" | "unknown";

export function severityOf(type: string): TreeLintSeverity {
  switch (type.trim().toLowerCase()) {
    case "error":
      return "error";
    case "warning":
      return "warning";
    default:
      return "unknown";
  }
}

export function maxSeverity(
  a: TreeLintSeverity,
  b: TreeLintSeverity,
): TreeLintSeverity {
  if (a === "error" || b === "error") return "error";
  if (a === "warning" || b === "warning") return "warning";
  return "unknown";
}

export interface TreeLintViolation {
  type: string;
  path: string;
  message: string;
}

export interface TreeLintReport {
  generatedAt: string;
  roots: string[];
  errors: number;
  warnings: number;
  violations: TreeLintViolation[];
}

interface RawSeverityGroup {
  error?: unknown;
  warning?: unknown;
}

interface RawReport {
  generatedAt?: unknown;
  root?: unknown;
  errors?: unknown;
  warnings?: unknown;
  grouped?: unknown;
}

export class TreeLintException extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = new.target.name;
  }
}

export class TreeLintConfigMissingException extends TreeLintException {
  constructor() {
    super("No tree-lint configuration file found");
  }
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function isReportObject(value: unknown): value is RawReport {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const raw = value as RawReport;
  return (
    raw.generatedAt !== undefined ||
    raw.root !== undefined ||
    raw.errors !== undefined ||
    raw.warnings !== undefined ||
    raw.grouped !== undefined
  );
}

export function parseReport(stdout: string): TreeLintReport {
  const { values, lastError } = parseEmbeddedObjects(stdout);
  if (values.length === 0) {
    throw new TreeLintException(
      `Cannot parse tree-lint report: ${stdout.slice(0, 300)}`,
      lastError,
    );
  }
  const parsed = values.find(isReportObject);
  if (!parsed) {
    throw new TreeLintException(
      `tree-lint produced no report: ${stdout.slice(0, 300)}`,
    );
  }

  const raw = parsed;

  const violations: TreeLintViolation[] = [];
  if (
    raw.grouped &&
    typeof raw.grouped === "object" &&
    !Array.isArray(raw.grouped)
  ) {
    for (const [path, value] of Object.entries(
      raw.grouped as Record<string, unknown>,
    )) {
      if (!path.trim() || !value || typeof value !== "object") continue;
      const group = value as RawSeverityGroup;
      for (const message of stringList(group.error)) {
        violations.push({ type: "error", path, message });
      }
      for (const message of stringList(group.warning)) {
        violations.push({ type: "warning", path, message });
      }
    }
  }

  return {
    generatedAt: typeof raw.generatedAt === "string" ? raw.generatedAt : "",
    roots: stringList(raw.root).filter((root) => root.trim().length > 0),
    errors:
      typeof raw.errors === "number"
        ? raw.errors
        : violations.filter(
            (violation) => severityOf(violation.type) === "error",
          ).length,
    warnings:
      typeof raw.warnings === "number"
        ? raw.warnings
        : violations.filter(
            (violation) => severityOf(violation.type) === "warning",
          ).length,
    violations,
  };
}

export function parseCliError(stderr: string): string | null {
  const { values } = parseEmbeddedObjects(stderr);
  for (const value of values) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const raw = value as { error?: unknown };
    if (typeof raw.error === "string" && raw.error.trim()) {
      return raw.error.trim();
    }
  }
  return null;
}
