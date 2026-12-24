// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import security from 'eslint-plugin-security';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Imports forbidden inside src/domain (hexagonal architecture, see AGENTS.md §2). */
const DOMAIN_FORBIDDEN_PATTERNS = [
  { group: ['hono', 'hono/*', '@hono/*'], message: 'Domain must not depend on the HTTP framework.' },
  { group: ['drizzle-orm', 'drizzle-orm/*'], message: 'Domain must not depend on the ORM. Use a port.' },
  { group: ['@cloudflare/*', 'cloudflare:*'], message: 'Domain must not depend on Cloudflare APIs.' },
  { group: ['node:*'], message: 'Domain must be runtime-agnostic.' },
  { group: ['**/infra/**', '**/api/**', '**/web/**'], message: 'Domain may only import src/shared.' },
  { group: ['zod', 'react', 'react-dom'], message: 'Domain must be framework-free TypeScript.' },
];

const XLSX_BAN = {
  name: 'xlsx',
  message: 'Forbidden (known CVEs). Use read-excel-file / write-excel-file.',
};

export default tseslint.config(
  {
    ignores: ['dist/', 'node_modules/', '.wrangler/', 'coverage/', 'worker-configuration.d.ts'],
  },

  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  security.configs.recommended,

  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['*.js'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
    },
    rules: {
      eqeqeq: ['error', 'always'],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-console': 'error',
      'no-restricted-imports': [
        'error',
        { paths: [XLSX_BAN], patterns: [{ group: ['xlsx/*'], message: XLSX_BAN.message }] },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: false }],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
    },
  },

  // Domain layer: pure TypeScript only.
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [XLSX_BAN],
          patterns: [...DOMAIN_FORBIDDEN_PATTERNS, { group: ['xlsx/*'], message: XLSX_BAN.message }],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Use a port for I/O.' },
        { name: 'console', message: 'Use the ILogger port.' },
      ],
    },
  },

  // Logging adapter is the only place allowed to write to the console.
  {
    files: ['src/infra/logging/**/*.ts'],
    rules: { 'no-console': 'off' },
  },

  // React SPA.
  {
    files: ['src/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['error', { allowConstantExport: true }],
    },
  },

  // Tests, scripts and tooling run on Node.js.
  {
    files: ['tests/**/*.ts', 'scripts/**/*.ts', '*.config.{ts,js}', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
    rules: {
      // Tests and build scripts read/write fixed, repository-local paths.
      'security/detect-non-literal-fs-filename': 'off',
    },
  },

  {
    files: ['**/*.js'],
    ...tseslint.configs.disableTypeChecked,
  },

  prettier,
);
