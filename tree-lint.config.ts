import { createConfig } from "@redwestdev/tree-lint";

/**
 * Tree-lint configuration for the extension repository itself.
 *
 * Architecture (layers = project sections, entities = node kinds inside them):
 * - src/ is the code section: it holds entry files (extension.ts, settings.ts)
 *   and the module directories.
 * - Each module is its own layer with its own entity:
 *   model (model files), runner (runner files), service (service files),
 *   ui (UI files), test (*.test.ts files).
 * - resources/ is the assets layer with the asset entity (packaged icons).
 */

const MODULES = ["model", "runner", "service", "ui", "test"] as const;

interface TreeNode {
  name: string;
  extension?: string;
  entity?: unknown;
  children?: TreeNode[];
}

const sourceOnly = (entity: string, message: string) => ({
  type: "error" as const,
  message,
  callback: (node: { children?: TreeNode[] }) =>
    (node.children ?? []).every(
      (child) =>
        "entity" in child &&
        child.entity === entity &&
        !child.name.endsWith(".test.ts"),
    ),
});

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

    model: {
      matches: { type: "file", name: "*.ts" },
      rules: {
        name: { type: "error", pattern: "[a-z]*" },
        lineCount: { type: "warning", max: 150 },
      },
    },

    runner: {
      matches: { type: "file", name: "*.ts" },
      rules: {
        name: { type: "error", pattern: "[a-z]*" },
        lineCount: { type: "warning", max: 200 },
      },
    },

    service: {
      matches: { type: "file", name: "*.ts" },
      rules: {
        name: { type: "error", pattern: "[a-z]*" },
        lineCount: { type: "warning", max: 250 },
      },
    },

    ui: {
      matches: { type: "file", name: "*.ts" },
      rules: {
        name: { type: "error", pattern: "[a-z]*" },
        lineCount: { type: "warning", max: 150 },
      },
    },

    test: {
      matches: { type: "file", name: "*.test.ts" },
      rules: {
        name: { type: "error", pattern: "*.test.ts" },
        lineCount: { type: "warning", max: 150 },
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
      entities: ["entry"],
      rules: {
        childrenAmount: { type: "warning", max: 7 },
        custom: {
          type: "error",
          message:
            "src may contain only entry files (extension.ts, settings.ts) and module directories",
          callback: (layer) =>
            layer.children.every(
              (child) =>
                ("entity" in child && child.entity === "entry") ||
                ("children" in child &&
                  (MODULES as readonly string[]).includes(child.name)),
            ),
        },
      },
    },

    model: {
      entities: ["model"],
      rules: {
        childrenAmount: { type: "warning", max: 2 },
        custom: sourceOnly("model", "model may contain only model files (*.ts)"),
      },
    },

    runner: {
      entities: ["runner"],
      rules: {
        childrenAmount: { type: "warning", max: 4 },
        custom: sourceOnly("runner", "runner may contain only runner files (*.ts)"),
      },
    },

    service: {
      entities: ["service"],
      rules: {
        childrenAmount: { type: "warning", max: 4 },
        custom: sourceOnly("service", "service may contain only service files (*.ts)"),
      },
    },

    ui: {
      entities: ["ui"],
      rules: {
        childrenAmount: { type: "warning", max: 5 },
        custom: sourceOnly("ui", "ui may contain only UI files (*.ts)"),
      },
    },

    test: {
      entities: ["test"],
      rules: {
        childrenAmount: { type: "warning", max: 6 },
        custom: {
          type: "error",
          message: "test may contain only *.test.ts files",
          callback: (layer) =>
            layer.children.every(
              (child) =>
                "entity" in child &&
                child.entity === "test" &&
                child.name.endsWith(".test.ts"),
            ),
        },
      },
    },

    resources: {
      entities: ["asset"],
    },
  },
});
