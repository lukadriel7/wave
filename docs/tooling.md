# Linting and formatting tooling

The project uses [Oxlint](https://oxc.rs/docs/guide/usage/linter) for linting and
[Oxfmt](https://oxc.rs/docs/guide/usage/formatter) for formatting. Both run through the same npm
scripts that CI already uses:

| Script                 | Command           | Purpose                  |
| ---------------------- | ----------------- | ------------------------ |
| `npm run lint`         | `oxlint .`        | Lint all supported files |
| `npm run format`       | `oxfmt --write .` | Format in place          |
| `npm run format:check` | `oxfmt --check .` | Verify formatting (CI)   |

Tool versions are pinned by `package-lock.json` (`oxlint` 1.95.x, `oxfmt` 0.80.x). Both require
Node.js `^20.19.0 || >=22.12.0` for development; the published SDK still supports Node.js >= 22.

## ESLint → Oxlint mapping

Configuration lives in [`.oxlintrc.json`](../.oxlintrc.json).

### Rules carried over exactly

| Previous ESLint rule                         | Oxlint rule                                                 | Configuration                                                         |
| -------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------- |
| `@typescript-eslint/no-explicit-any`         | `typescript/no-explicit-any`                                | `error`                                                               |
| `@typescript-eslint/consistent-type-imports` | `typescript/consistent-type-imports`                        | `["error", { "prefer": "type-imports" }]`                             |
| `@typescript-eslint/no-unused-vars`          | `no-unused-vars` (Oxlint's TypeScript-aware implementation) | `["error", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }]` |
| `eqeqeq`                                     | `eqeqeq`                                                    | `["error", "always"]`                                                 |
| `no-console`                                 | `no-console`                                                | `error`; `off` for `examples/**/*.ts` and `tests/**/*.ts`             |

The `_`-prefix exemptions and the `prefer: "type-imports"` option were verified against a fixture
that produced the same five diagnostics under ESLint and Oxlint.

### Additional rules enabled to preserve coverage

ESLint's JavaScript and TypeScript recommended presets enabled rules that Oxlint does not turn on by
default. The following are enabled explicitly:

`no-array-constructor`, `no-case-declarations`, `no-empty`, `no-fallthrough`,
`no-prototype-builtins`, `no-redeclare`, `no-regex-spaces`, `no-unexpected-multiline`, `no-var`,
`prefer-const`, `prefer-rest-params`, `prefer-spread`, `typescript/ban-ts-comment`,
`typescript/no-empty-object-type`, `typescript/no-namespace`, `typescript/no-require-imports`,
`typescript/no-unnecessary-type-constraint`, `typescript/no-unsafe-function-type`.

The remaining previously enabled rules are part of Oxlint's `correctness` category, which is enabled
at `error`. Overall, 85 of the 87 distinct rules enabled by the previous ESLint configuration have an
Oxlint equivalent; the two exceptions are listed below.

### Per-file behavior

| Path                                        | Behavior                                                                                                                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `examples/**/*.ts`, `tests/**/*.ts`         | `no-console` disabled                                                                                                                                                           |
| `tests/bun/**/*.mjs`                        | `no-console` disabled; `Buffer`, `console`, `process` declared readonly; `no-undef` enabled; `no-unused-vars` without `_` patterns (matching the previous `.mjs` configuration) |
| `dist/**`, `coverage/**`, `node_modules/**` | Ignored                                                                                                                                                                         |

The `typescript` plugin is the only enabled plugin. The default `unicorn` and `oxc` plugins are
disabled because the previous configuration did not enable them; leaving them on would add rules
that were never part of the old baseline.

### Differences and gaps

- **`no-octal`** — no Oxlint equivalent. Octal literals are rejected by TypeScript in module/strict
  code, and `tsc` runs in CI.
- **`no-dupe-args`** — no Oxlint equivalent. Duplicate parameter names are a syntax error in strict
  mode, caught by `tsc`.
- **`@typescript-eslint/no-array-constructor` → `no-array-constructor`** — Oxlint exposes the core
  rule, not the TypeScript variant. The core rule may not catch generic `Array<T>()` construction
  forms that the TypeScript rule reports.
- **`@typescript-eslint/no-unused-vars` → `no-unused-vars`** — Oxlint's implementation understands
  TypeScript, but the rule name is the core name rather than the plugin name.
- **`@typescript-eslint/no-unused-expressions` → `no-unused-expressions`** — same naming difference;
  the rule is enabled through the `correctness` category.
- **`no-undef`** — only enabled for `tests/bun/**/*.mjs`, matching the previous configuration. It is
  a Nursery rule in Oxlint; TypeScript sources continue to rely on `tsc` rather than `no-undef`.
- **Option-level parity** — the five rules listed as carried over exactly use the same options as
  before. Other carried-over rules use Oxlint's default options. Rules whose ESLint configuration
  had options (`no-empty`, `no-fallthrough`, `no-cond-assign`, `no-constant-condition`,
  `no-irregular-whitespace`, `no-redeclare` with `builtinGlobals`, and similar) have not been proven
  option-for-option equivalent; the current codebase passes with the Oxlint defaults.
- **Broader correctness set** — Oxlint's `correctness` category is not a one-to-one copy of ESLint's
  recommended presets. It includes additional correctness rules such as `no-caller`,
  `no-unassigned-vars`, and `no-useless-rename`. These are intentional additions and pass on the
  current codebase; parity with ESLint is not claimed for them.

## Prettier → Oxfmt mapping

Configuration lives in [`.oxfmtrc.json`](../.oxfmtrc.json), generated with
`oxfmt --migrate=prettier` and reviewed.

| Prettier option            | Oxfmt option     | Value                                                   |
| -------------------------- | ---------------- | ------------------------------------------------------- |
| `printWidth`               | `printWidth`     | `100`                                                   |
| `singleQuote`              | `singleQuote`    | `true`                                                  |
| `semi`                     | `semi`           | `true`                                                  |
| `trailingComma`            | `trailingComma`  | `"all"`                                                 |
| `arrowParens`              | `arrowParens`    | `"always"`                                              |
| `.prettierignore` patterns | `ignorePatterns` | `dist`, `coverage`, `node_modules`, `package-lock.json` |

Behavior kept at Prettier-compatible defaults:

- `endOfLine: "lf"` and `insertFinalNewline: true` match `.editorconfig`.
- `tabWidth: 2`, `useTabs: false` match `.editorconfig`.
- `sortImports` stays disabled; imports are not reordered.
- `sortPackageJson: false` prevents Oxfmt from reordering `package.json`.

`oxfmt --check` on the whole repository reports every existing file as already formatted; migrating
the formatter did not rewrite any source, test, example, or documentation file.

Known limitations:

- Oxfmt is still pre-1.0, so its configuration surface may change in minor releases.
- Prettier plugins are not used in this repository, so no plugin compatibility is required.
- `endOfLine: "auto"` is unsupported by Oxfmt; the repository uses `lf`, so this has no effect.

## CI

`.github/workflows/ci.yml` is unchanged: it runs `npm ci`, `npm run typecheck`, `npm run lint`,
`npm run format:check`, `npm test`, and `npm run build`. The scripts now invoke Oxlint and Oxfmt, and
the lockfile installs their platform-specific binaries.
