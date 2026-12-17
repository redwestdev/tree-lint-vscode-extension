# Tree-lint VS Code Extension

A VS Code extension that runs [`@redwestdev/tree-lint`](https://github.com/redwestdev/tree-lint)
and shows project structure violations right inside the editor. It is the VS Code
counterpart of the
[`tree-lint-intellij-plugin`](https://github.com/redwestdev/tree-lint-intellij-plugin)
and follows the same CLI and JSON report contract:

```bash
tree-lint scan <project> --report --group-by path --no-fail-on-error
```

## What it does

- **Three lint modes** (Settings → Extensions → Tree-lint):
  - `Disabled` — the extension is off, all highlighting is cleared;
  - `Automatic` — everything is detected automatically: the root config is
    searched from the workspace folder upwards
    (`tree-lint.config.{ts,js,mjs,mts,json,yaml,yml}`), Node.js comes from
    `PATH`, and the CLI is resolved as
    `node_modules/@redwestdev/tree-lint/dist/cli.js` (including monorepos) →
    `node_modules/.bin/tree-lint` → `tree-lint` from `PATH`. Scans run when the
    workspace opens, on file save (if the checkbox is on), on file
    create/rename/delete, and when the config changes;
  - `Manual` — scans run only on demand via **Tree-lint: Scan Project** (or the
    **Scan project** button in the Tree-lint panel). This mode exposes the
    manual fields: `tree-lint` executable, Node.js executable, configuration
    file, and scan timeout.
- **Checkboxes**: "Scan the project on file save" and "Show the Tree-lint
  results view when violations are found" (off by default).
- **Explorer highlighting**: files and directories with violations — and
  **every parent folder up to the workspace root** — get a severity-colored
  badge in the Explorer. Parents use the most severe descendant severity, and
  their tooltip shows the number of violations inside.
- **Tree-lint panel**: a violation list (with severity icons, messages and
  paths), a **Scan project** button and a summary line that shows the detected
  config name. Clicking a violation opens the file, or reveals the directory in
  the Explorer.
- **Problems panel**: violating files are reported as diagnostics, so open
  files get squiggles in the severity color. A status bar item summarizes the
  last scan.

## Requirements

- Node.js 18+ on `PATH` (or an explicit path in the Manual mode settings).
- A `tree-lint.config.*` in the project (created via `tree-lint init`); scans
  are not possible without it. When no config is found the automatic mode skips
  the scan silently (a manual scan shows an informational message instead).
- A `tree-lint` version that supports `--report` (`@redwestdev/tree-lint`
  0.0.6+; see the contract below).

## CLI contract

The extension does not parse colored output. It runs:

```bash
tree-lint scan <project> --report --group-by path --no-fail-on-error
```

and expects the JSON validation report on stdout:

```json
{
  "generatedAt": "2026-01-01T00:00:00.000Z",
  "root": ["src"],
  "errors": 1,
  "warnings": 0,
  "grouped": {
    "/project/src/components/Ui": {
      "error": ["Name length is outside the allowed character limits"],
      "warning": []
    }
  }
}
```

`--report` suppresses the human-readable output and writes only the report; it
takes an optional file name, so the project path comes first in the command
line. `--group-by path` keys violations by their absolute path.
`--no-fail-on-error` keeps the exit code at zero when violations exist so the
report is still parsed. If stdout is empty, the extension unwraps the CLI error
from stderr (`{"error": "..."}`) and shows it, or falls back to the exit code.

Severity comes from the tree-lint config (`type` fields): `error` → red,
`warning` → yellow; an unexpected severity falls back to blue.

## Development

```bash
npm install
npm run compile
```

Press `F5` to launch the Extension Development Host. To try it, open a project
with a `tree-lint.config.*` (for example `tree-lint-demo`) with the extension in
**Automatic** mode and save a file — the Explorer and the Tree-lint panel update
automatically.

## Linting this repository

The repository lints itself: [`tree-lint.config.ts`](./tree-lint.config.ts)
describes the architecture with layers and entities. `src` is the code section:
it may contain only entry files (`extension.ts`, `settings.ts`) and the module
directories. Each module is its own layer with its own entity — `model`,
`runner`, `service`, `ui` (plain `.ts` files with per-layer size limits) and
`test` (only `*.test.ts`); `resources` is the assets layer with the `asset`
entity.

```bash
npm run lint:tree          # fails on errors, warnings pass
npm run lint:tree:report   # machine-readable report
```

The same rules run in CI, and the extension (in Automatic mode) scans this
workspace automatically when it is opened.

## Packaging

```bash
npm run package   # produces tree-lint-vscode-0.1.0.vsix
code --install-extension tree-lint-vscode-0.1.0.vsix
```

## Publishing

The CI workflow runs type-checking, tests, tree-lint and packaging on every
push and pull request. On a push to `main` (or a `v*` tag), it also publishes
the packaged VSIX to the VS Code Marketplace; a `v*` tag additionally creates
a GitHub Release with the VSIX attached.

Publishing uses [Trusted Publishing](https://aka.ms/vsm/trustedpublishing) via
GitHub Actions OIDC (`vsce publish --oidc`), so no PAT or Azure DevOps secret
is needed. One-time setup in the Marketplace publisher management page:

1. Sign in to <https://marketplace.visualstudio.com/manage> under the Microsoft
   account that owns the `redwestdev` publisher.
2. Open the publisher → **Trusted Publishing** → **Create**.
3. Fill in the policy:
   - **Repository owner**: `redwestdev`
   - **Repository**: `tree-lint-vscode-extension`
   - **Workflow**: `ci.yml`
   - **Environment**: leave empty

The publish job requests an OIDC token (`permissions: id-token: write`), which
`@vscode/vsce` 4+ (Node.js 22+) exchanges for a short-lived Marketplace
credential. On a tag push the tag name must match the `package.json` version
(for example `v0.1.0`); a version that is already on the Marketplace is skipped
by the pipeline.

Release flow:

```bash
npm version patch   # updates package.json and creates the v* tag
git push --follow-tags
```

## Testing

```bash
npm test
```

Unit tests cover JSON report parsing, severity mapping, config discovery, CLI
command resolution, and path/ancestor highlighting logic.

## Structure

```text
src/
├── model/       # JSON report DTOs + severity logic
├── runner/      # config discovery, CLI resolution, process run, report parsing
├── service/     # per-workspace report cache + scan scheduler
├── ui/          # results view, explorer decorator, diagnostics, status bar
├── settings.ts  # settings access
└── extension.ts # activation, commands, multi-root wiring
```

## Known limitations

- Highlighting lives in the Explorer and the Problems panel; code-level
  highlighting will arrive together with import analysis.
- No LSP: tree-lint is a file-tree CLI linter and ships no language server.

## License

[MIT](LICENSE)
