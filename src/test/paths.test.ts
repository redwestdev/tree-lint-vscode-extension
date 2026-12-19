import { describe, expect, it } from 'vitest';
import type { TreeLintViolation } from '../model/report';
import { buildAncestorIssues, normalize } from '../service/paths';

const root = '/project';

function key(relative: string): string {
  return normalize(relative, root);
}

function violations(relative: string, type: string): TreeLintViolation[] {
  return [{ type, path: relative, message: type }];
}

describe('normalize', () => {
  it('normalizes absolute paths', () => {
    expect(key('/project/src/components/ui')).toBe(
      '/project/src/components/ui',
    );
    expect(normalize('/project/src/a/../b', root)).toBe('/project/src/b');
  });

  it('resolves relative paths against the project root', () => {
    expect(key('src/App.tsx')).toBe('/project/src/App.tsx');
  });

  it('normalizes windows separators', () => {
    expect(normalize('src\\app', '/project')).toBe('/project/src/app');
  });
});

describe('buildAncestorIssues', () => {
  it('marks all ancestors of a violating file', () => {
    const ancestors = buildAncestorIssues(
      new Map([
        [
          key('src/components/ui/Ui.tsx'),
          violations('src/components/ui/Ui.tsx', 'error'),
        ],
      ]),
      root,
    );

    expect(ancestors.get(key('src'))?.severity).toBe('error');
    expect(ancestors.get(key('src/components'))?.severity).toBe('error');
    expect(ancestors.get(key('src/components/ui'))?.severity).toBe('error');
    expect(ancestors.get(key('src/components/ui'))?.count).toBe(1);
    expect(ancestors.get(root)).toBeUndefined();
  });

  it('merges severities and counts across siblings', () => {
    const ancestors = buildAncestorIssues(
      new Map([
        [key('src/a/bad.ts'), violations('src/a/bad.ts', 'error')],
        [key('src/b/meh.ts'), violations('src/b/meh.ts', 'warning')],
        [key('src/b/note.ts'), violations('src/b/note.ts', 'info')],
      ]),
      root,
    );

    expect(ancestors.get(key('src'))?.severity).toBe('error');
    expect(ancestors.get(key('src'))?.count).toBe(3);
    expect(ancestors.get(key('src/b'))?.severity).toBe('warning');
    expect(ancestors.get(key('src/b'))?.count).toBe(2);
  });

  it('directory violations also mark their parents', () => {
    const ancestors = buildAncestorIssues(
      new Map([
        [key('src/components/ui'), violations('src/components/ui', 'warning')],
      ]),
      root,
    );

    expect(ancestors.get(key('src/components'))?.severity).toBe('warning');
    expect(ancestors.get(key('src'))?.severity).toBe('warning');
    expect(ancestors.get(key('src/components/ui'))).toBeUndefined();
  });

  it('exact violation path is not treated as its own ancestor', () => {
    const ancestors = buildAncestorIssues(
      new Map([[key('src/App.tsx'), violations('src/App.tsx', 'error')]]),
      root,
    );

    expect(ancestors.get(key('src/App.tsx'))).toBeUndefined();
    expect(ancestors.get(key('src'))?.count).toBe(1);
  });

  it('nothing is marked outside the project root', () => {
    const ancestors = buildAncestorIssues(
      new Map([
        ['/other/place/file.ts', violations('/other/place/file.ts', 'error')],
      ]),
      root,
    );

    expect(ancestors.size).toBe(0);
  });
});
