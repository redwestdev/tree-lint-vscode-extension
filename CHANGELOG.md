# Changelog

## [0.1.0]

### Added

- Automatic and manual scan modes (VS Code settings → Tree-lint).
- Automatic discovery of `tree-lint.config.*`, Node.js and the `tree-lint` CLI.
- Scans on workspace open, file save, file create/rename/delete and config changes.
- Explorer highlighting with severity-colored badges and violation counts on parent folders.
- Tree-lint results view with the violation list, a "Scan project" button and the detected config name.
- `Tree-lint: Scan Project` and `Tree-lint: Show Results` commands, an explorer context menu entry and a status bar summary.
- Diagnostics in the Problems panel and editor for violating files.
- Scan timeout setting and friendly CLI error messages.
