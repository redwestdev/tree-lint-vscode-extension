import { describe, expect, it } from 'vitest';
import {
  maxSeverity,
  parseCliError,
  parseReport,
  severityOf,
  TreeLintException,
} from '../model/report';

describe('severity mapping', () => {
  it('covers known and unknown types', () => {
    expect(severityOf('error')).toBe('error');
    expect(severityOf(' Error ')).toBe('error');
    expect(severityOf('WARNING')).toBe('warning');
    expect(severityOf('info')).toBe('unknown');
    expect(severityOf('')).toBe('unknown');
  });

  it('max severity prefers error then warning', () => {
    expect(maxSeverity('warning', 'error')).toBe('error');
    expect(maxSeverity('unknown', 'warning')).toBe('warning');
    expect(maxSeverity('unknown', 'unknown')).toBe('unknown');
  });
});

describe('parseReport', () => {
  it('parses a path-grouped report', () => {
    const json = `{
      "generatedAt": "2026-01-01T00:00:00.000Z",
      "root": ["src"],
      "errors": 1,
      "warnings": 2,
      "grouped": {
        "/project/src/a": {"error": ["bad"], "warning": []},
        "/project/src/b": {"error": [], "warning": ["meh", "still meh"]}
      }
    }`;

    const report = parseReport(json);

    expect(report.roots).toEqual(['src']);
    expect(report.errors).toBe(1);
    expect(report.warnings).toBe(2);
    expect(report.violations).toEqual([
      { type: 'error', path: '/project/src/a', message: 'bad' },
      { type: 'warning', path: '/project/src/b', message: 'meh' },
      { type: 'warning', path: '/project/src/b', message: 'still meh' },
    ]);
    expect(severityOf(report.violations[0].type)).toBe('error');
  });

  it('parses a report without violations to an empty list', () => {
    const report = parseReport(
      '{"generatedAt":"x","root":["."],"errors":0,"warnings":0,"grouped":{}}',
    );
    expect(report.violations).toEqual([]);
    expect(report.errors).toBe(0);
    expect(report.warnings).toBe(0);
  });

  it('falls back missing counters and message lists to defaults', () => {
    const report = parseReport(
      '{"grouped":{"/p/a":{"warning":["w"]},"/p/b":null}}',
    );
    expect(report.errors).toBe(0);
    expect(report.warnings).toBe(1);
    expect(report.violations).toHaveLength(1);
    expect(report.violations[0].message).toBe('w');
  });

  it('throws on invalid json with context', () => {
    expect(() => parseReport('{not a json')).toThrowError(
      /Cannot parse tree-lint report/,
    );
  });

  it('rejects non-report json', () => {
    expect(() => parseReport('{"error":"[Config Error]: boom"}')).toThrow(
      TreeLintException,
    );
  });

  it('extracts the report from noisy stdout', () => {
    const noisy = `[tree-lint] scanning {project}...
{"info":"starting"}
some other output with } braces
{
  "generatedAt": "2026-01-01T00:00:00.000Z",
  "root": ["src"],
  "errors": 1,
  "warnings": 0,
  "grouped": {
    "/project/src/a": {"error": ["bad {nested} \\"quote\\""], "warning": []}
  }
}
done {ok}`;

    const report = parseReport(noisy);

    expect(report.roots).toEqual(['src']);
    expect(report.violations).toEqual([
      {
        type: 'error',
        path: '/project/src/a',
        message: 'bad {nested} "quote"',
      },
    ]);
  });
});

describe('parseCliError', () => {
  it('unwraps the error payload', () => {
    expect(
      parseCliError(
        '{"error":"[Config Error]: Configuration file not found."}',
      ),
    ).toBe('[Config Error]: Configuration file not found.');
  });

  it('returns null for non-json or empty stderr', () => {
    expect(parseCliError("error: unknown option '--report'")).toBeNull();
    expect(parseCliError('')).toBeNull();
  });

  it('extracts the error payload from noisy stderr', () => {
    const noisy = `warning: something happened
{"log":"step"}
{"error":"[Config Error]: Configuration file not found."}
`;
    expect(parseCliError(noisy)).toBe(
      '[Config Error]: Configuration file not found.',
    );
  });
});
