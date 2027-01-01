import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import prettier from 'eslint-config-prettier/flat'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

/** Що модулю з src дозволено брати поза своєю папкою. Решту заборонено. */
const modules = {
  engine: { folders: [], packages: [] },
  math: { folders: [], packages: ['react', 'katex'] },
  ui: { folders: [], packages: ['react', 'react-router'] },
  templates: { folders: ['engine', 'math', 'ui'], packages: ['react'] },
  play: {
    folders: ['engine', 'math', 'ui', 'templates/template'],
    packages: ['react'],
  },
  authoring: { folders: ['engine', 'math/parseMath.ts'], packages: [] },
  editor: {
    folders: [
      'authoring',
      'engine',
      'math',
      'play',
      'templates/template',
      'ui',
    ],
    packages: ['react', 'react-router'],
  },
  data: { folders: ['authoring', 'engine'], packages: [] },
}

/**
 * Те саме правило для `import x from`, `import()` та типу `import('…')`:
 * вбудоване no-restricted-imports динамічних імпортів не бачить.
 */
const localRules = {
  rules: {
    imports: {
      meta: { schema: [{ type: 'object' }] },
      create(context) {
        const { allowed, message } = context.options[0]
        const check = (node, source) => {
          // Адресу, складену під час роботи, перевірити неможливо.
          const path = source?.type === 'Literal' && String(source.value)
          if (!path || !new RegExp(allowed).test(path))
            context.report({ node, message })
        }
        return {
          ImportDeclaration: (node) => check(node, node.source),
          ExportAllDeclaration: (node) => check(node, node.source),
          ExportNamedDeclaration: (node) =>
            node.source && check(node, node.source),
          ImportExpression: (node) => check(node, node.source),
          TSImportType: (node) => check(node, node.source),
        }
      },
    },
  },
}
const only = (allowed, message) => ({
  plugins: { local: localRules },
  rules: { 'local/imports': ['error', { allowed, message }] },
})

const boundaries = Object.entries(modules).map(
  ([name, { folders, packages }]) => ({
    files: [`src/${name}/**/*.{ts,tsx}`],
    // Свої файли, дозволені папки та пакети; усе інше — помилка.
    ...only(
      `^(?:\\./|(?:\\.\\./)+(?:${[...folders, '$'].join('|')})(?:/|$)|(?:${[...packages, '$'].join('|')})(?:/|$))`,
      `Модуль ${name} не може це імпортувати. Межі описано в docs/architecture.md.`,
    ),
  }),
)

export default defineConfig(
  globalIgnores(['dist/', 'test-results/', 'playwright-report/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    files: ['public/*.js'],
    languageOptions: {
      globals: {
        document: 'readonly',
        localStorage: 'readonly',
        matchMedia: 'readonly',
      },
    },
  },
  {
    files: ['tests/unit/**/*.js'],
    languageOptions: {
      globals: { DOMException: 'readonly', structuredClone: 'readonly' },
    },
  },
  ...boundaries,
  {
    // Про місце збереження знає лише data. ThemeButton памʼятає тему.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/data/**', 'src/ui/ThemeButton.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Identifier[name=/^(localStorage|sessionStorage|indexedDB)$/]',
          message: 'Зберігайте через Repository або DraftStore.',
        },
      ],
    },
  },
  {
    // Шаблони не знають один про одного: ../<інший шаблон> заборонено.
    files: ['src/templates/*/**/*.{ts,tsx}'],
    ...only(
      '^(?:\\./|\\.\\./template$|\\.\\./\\.\\./(?:engine|math|ui)/|react$)',
      'Шаблон бере лише engine, math, ui та опис ../template.',
    ),
  },
  {
    // Час і мережу ядро отримує від плеєра.
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        'Date',
        'fetch',
        'window',
        'document',
        'setTimeout',
        'performance',
      ],
    },
  },
  prettier,
)
