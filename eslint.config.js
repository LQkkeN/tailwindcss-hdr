// @ts-check
// Every rule is on; each exception below says why. Where the Google TypeScript Style Guide,
// https://google.github.io/styleguide/tsguide.html, takes a side, the settings follow it.
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import eslint from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

// A later setting of a rule replaces the earlier one, so what several of them share has a name.
const RESTRICTED_GLOBALS = [
  { name: 'Date', message: 'Takes 30 February for 2 March: use Temporal.' },
  { name: 'parseFloat', message: 'Reads 1.5abc: match the digits, then Number.' },
  { name: 'parseInt', message: 'Reads 12abc: match the digits, then Number.' },
];
// A decimal literal is allowed: a colour is made of fractions, and nothing here counts money.
const RESTRICTED_SYNTAX = [
  {
    // Not among the globals above, as Number.isFinite only looks.
    selector: "Identifier[name='Number']:not(MemberExpression[property.name=/^is/] > Identifier)",
    message: "Number('') is 0: match the digits, then Number.",
  },
  { selector: 'ImportExpression', message: 'An import stands at the top, where rules see it.' },
  {
    selector: 'Property[key.name=/^(expectFailure|only|skip|todo)$/]',
    message: 'A test that does not count is not a test.',
  },
  {
    selector:
      'CallExpression:matches([callee.name=/^(rejects|throws)$/], [callee.property.name=/^(rejects|throws)$/])[arguments.length<2]',
    message: 'Passes on any error, a TypeError too: name the one expected.',
  },
];
const TS_CHECK = {
  selector: "Program:not([comments.0.value=' @ts-check'][comments.0.range.0=0])",
  message: 'Without // @ts-check on its first line the compiler skips the file.',
};
const HAS_TEST = {
  selector: "Program:not(:has(CallExpression[callee.name='test']))",
  message: 'The runner counts a file without a test as one that passed.',
};

export default defineConfig(
  // Made by the tools, but for the last: templates for projects the integration harness installs.
  globalIgnores(['.cache/', '.stryker-tmp/', 'dist/', 'reports/', 'test/integration/fixtures/']),
  eslint.configs.all,
  tseslint.configs.all,
  comments.recommended,
  {
    languageOptions: { parserOptions: { projectService: true } },
    linterOptions: { reportUnusedDisableDirectives: 'error', reportUnusedInlineConfigs: 'error' },
    rules: {
      // An exception stands on its line, with its reason.
      '@eslint-community/eslint-comments/no-use': [
        'error',
        { allow: ['eslint-disable-next-line'] },
      ],
      '@eslint-community/eslint-comments/require-description': 'error',
      'no-warning-comments': [
        'error',
        { terms: ['fixme', 'stryker disable all', 'todo', 'xxx'], location: 'anywhere' },
      ],

      // The guide's side.
      '@typescript-eslint/explicit-member-accessibility': ['error', { accessibility: 'no-public' }],
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'default', format: ['camelCase'] },
        { selector: 'import', format: ['camelCase', 'PascalCase'] },
        { selector: 'variable', format: ['camelCase', 'UPPER_CASE'] },
        { selector: 'typeLike', format: ['PascalCase'] },
        // Named by whoever reads them: an SDK, the environment.
        { selector: ['property', 'objectLiteralMethod'], format: null },
      ],
      'func-style': ['error', 'declaration', { allowArrowFunctions: true }],
      'no-duplicate-imports': ['error', { allowSeparateTypeImports: true }],
      'no-ternary': 'off',
      'one-var': ['error', 'never'],

      // The entry function stands first, and the helpers it calls below it.
      '@typescript-eslint/no-use-before-define': ['error', { functions: false }],
      '@typescript-eslint/no-magic-numbers': ['error', { ignore: [-1, 0, 1, '0n', '1n', '2n'] }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // No class of a library passes it.
      '@typescript-eslint/prefer-readonly-parameter-types': 'off',
      // The naming convention above does its work.
      camelcase: 'off',
      // A comment may start with a name from the code.
      'capitalized-comments': 'off',
      // Error classes stand together.
      'max-classes-per-file': 'off',
      // What is not there is compared with undefined.
      'no-undefined': 'off',
      // The order of a literal or of the imports is the reader's, not the alphabet's.
      'sort-imports': 'off',
      'sort-keys': 'off',

      'no-restricted-globals': ['error', { globals: RESTRICTED_GLOBALS, checkGlobalObject: true }],
      'no-restricted-properties': [
        'error',
        { object: 'JSON', property: 'parse', message: 'Takes the last of two equal keys.' },
        { property: 'localeCompare', message: "Sorts by the machine's language: compare with <." },
        { property: 'only', message: 'Leaves every other test out.' },
        { property: 'skip', message: 'A skipped test stays green when its reason is gone.' },
        { property: 'todo', message: 'A test to do stays green when it fails.' },
      ],
      'no-restricted-syntax': ['error', ...RESTRICTED_SYNTAX],
    },
  },
  {
    files: ['test/**'],
    rules: {
      // The runner waits for its tests itself.
      '@typescript-eslint/no-floating-promises': [
        'error',
        { allowForKnownSafeCalls: [{ from: 'package', name: 'test', package: 'node:test' }] },
      ],
      // A number in a test is data in view.
      '@typescript-eslint/no-magic-numbers': 'off',
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    rules: {
      'no-restricted-syntax': ['error', ...RESTRICTED_SYNTAX, TS_CHECK],
      // Its types stand in JSDoc, which the compiler reads and these rules do not.
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      // The compiler does its work.
      'no-undef': 'off',
      // A JSDoc cast stands inside its line.
      'no-inline-comments': ['error', { ignorePattern: '^\\* @type ' }],
    },
  },
  {
    files: ['test/**/*.{test,spec}.{ts,mts,cts}'],
    rules: { 'no-restricted-syntax': ['error', ...RESTRICTED_SYNTAX, HAS_TEST] },
  },
  {
    files: ['test/**/*.{test,spec}.{js,mjs,cjs}'],
    rules: { 'no-restricted-syntax': ['error', ...RESTRICTED_SYNTAX, TS_CHECK, HAS_TEST] },
  },
  {
    // The library does no IO. Buffer is none: it holds the PNG.
    files: ['src/**'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          globals: [...RESTRICTED_GLOBALS, 'console', 'fetch', 'process'],
          checkGlobalObject: true,
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex:
                '^(?!\\./[\\w/-]+[.]js$|node:zlib$|tailwindcss/(lib/util/flattenColorPalette|plugin)$)',
              message: 'The library does no IO.',
            },
          ],
        },
      ],
      // The colour specs' own numbers, each in the table or function that names it.
      '@typescript-eslint/no-magic-numbers': 'off',
      // CSS names a colour's channels, and the CIE its XYZ, with one letter.
      'id-length': ['error', { exceptions: ['a', 'b', 'c', 'h', 'l', 's', 'w', 'x', 'y', 'z'] }],
    },
  },
);
