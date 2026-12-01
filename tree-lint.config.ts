import { createConfig } from "@redwestdev/tree-lint";

/**
 * Tree-lint configuration for the extension repository itself.
 *
 * Architecture:
 * - src/ is the only code layer; it may contain only entry files
 *   (extension.ts, settings.ts) and module directories.
 * - Module directories: model, runner, service, ui, test — each holds
 *   plain TypeScript files (module-file). Tests live exclusively in test/
 *   as *.test.ts (test-file).
 * - resources/ holds the packaged icon (asset).
 */
export default createConfig({
  roots: ["src", "resources"],
  ignore: ["node_modules", "dist", "out", "*.vsix", "**/*.map"],

  entities: {
    entry: {
      matches: { type: "file", name: "{extension,settings}.ts" },
      rules: {
        name: { type: "error", pattern: "{extension,settings}.ts" },
        lineCount: { type: "warning", max: 200 },
      },
    },

    module: {
      matches: {
        type: "directory",
        name: "{model,runner,service,ui,test}",
        children: [{ type: "file", name: "*.ts" }],
      },
      entities: ["test-file", "module-file"],
      rules: {
        name: { type: "error", pattern: "{model,runner,service,ui,test}" },
        childrenAmount: { type: "warning", max: 4 },
        custom: {
          type: "error",
          message:
            "Module directories may contain only TypeScript files: source files in code modules, *.test.ts in the test module",
          callback: (module) =>
            module.children.every((child) => {
              if (!("entity" in child)) return false;
              return module.name === "test"
                ? child.entity === "test-file"
                : child.entity === "module-file";
            }),
        },
      },
    },

    "module-file": {
      matches: { type: "file", name: "*.ts" },
      rules: {
        name: { type: "error", pattern: "[a-z]*" },
        lineCount: { type: "warning", max: 250 },
      },
    },

    "test-file": {
      matches: { type: "file", name: "*.test.ts" },
      rules: {
        name: { type: "error", pattern: "*.test.ts" },
        lineCount: { type: "warning", max: 250 },
      },
    },

    asset: {
      matches: { type: "file", name: "*.{svg,png}" },
      rules: {
        name: { type: "error", pattern: "*.{svg,png}" },
        size: { type: "warning", max: 2048 },
      },
    },
  },

  layers: {
    src: {
      entities: ["entry", "module"],
      rules: {
        childrenAmount: { type: "warning", max: 8 },
        custom: {
          type: "error",
          message:
            "src may contain only entry files (extension.ts, settings.ts) and module directories",
          callback: (layer) =>
            layer.children.every(
              (child) =>
                "entity" in child &&
                (child.entity === "entry" || child.entity === "module"),
            ),
        },
      },
    },
    resources: {
      entities: ["asset"],
    },
  },
});
