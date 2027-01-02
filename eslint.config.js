// @ts-check
// Every rule is on; each exception below says why. Where the Google TypeScript Style Guide,
// https://google.github.io/styleguide/tsguide.html, takes a side, the settings follow it, but for
// `Number`, `Date` and what `erasableSyntaxOnly` refuses.
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import eslint from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const TESTS = 'test/**';
const TYPESCRIPT = '**/*.{ts,tsx,mts,cts}';
const JAVASCRIPT = '**/*.{js,jsx,mjs,cjs}';
const SPECS = '**/*.{test,spec}.*';

// A later setting of a rule replaces the earlier one, so what several of them share has a name.
const RESTRICTED_GLOBALS = [
  { name: 'Date', message: 'Takes 30 February for 2 March: use Temporal.' },
  { name: 'parseFloat', message: 'Reads 1.5abc: match the digits, then BigInt or Number.' },
  { name: 'parseInt', message: 'Reads 12abc: match the digits, then BigInt or Number.' },
];
// Decimal literals, `/` and negative powers are allowed: a colour is made of fractions, and nothing
// here counts money.
const RESTRICTED_SYNTAX = [
  {
    // Number.isSafeInteger and its like do not convert, and a field may have the name.
    selector:
      "Identifier[name='Number']:not(MemberExpression[property.name!=/^parse/] > .object, MemberExpression > .property, .key)",
    message: "Number('') is 0: match the digits first, and say so in the exception.",
  },
  { selector: 'ImportExpression', message: 'An import stands at the top, where rules see it.' },
  {
    selector: ":matches(CallExpression, NewExpression)[callee.name='Date'][arguments.length=0]",
    message: 'Take today as an argument.',
  },
];
// A test reads back with json() what our own code sent, so that is refused here alone.
const SOURCE_SYNTAX = [
  ...RESTRICTED_SYNTAX,
  {
    selector:
      "CallExpression[callee.property.name='json'][callee.object.name!='z'][arguments.length=0]",
    message: 'Takes the last of two equal keys, as JSON.parse does: parse the text().',
  },
  {
    selector:
      'CallExpression:matches([callee.name=/^(it|test)$/], :matches([callee.object.name=/^(describe|it|suite|test)$/], [callee.object.object.name=/^(describe|it|suite|test)$/])[callee.property.name=/^(each|only|skip|todo)$/])',
    message: 'A test where the rules for tests do not reach it: mend TESTS in eslint.config.js.',
  },
];
const TS_CHECK = {
  selector: "Program:not([comments.0.value=' @ts-check'][comments.0.range.0=0])",
  message: 'Without // @ts-check on its first line the compiler skips the file.',
};
const ASSERTS = 'Identifier[name=/^(assert|expect)(?!ation|ed|ion)/]';
const EACH = 'CallExpression[callee.property.name=/^(flatMap|forEach|from|map)$/]';
const TEST_SYNTAX = [
  ...RESTRICTED_SYNTAX,
  {
    selector: 'Property[key.name=/^(expectFailure|only|skip|todo)$/]',
    message: 'A test that does not count is not a test.',
  },
  {
    selector:
      "CallExpression:matches([callee.name=/^(rejects|throws)$/], [callee.property.name=/^(rejects|throws)$/]):matches([arguments.length<2], [arguments.1.type='TemplateLiteral'], [arguments.1.type='Literal']:not([arguments.1.regex]), [arguments.1.name='Error'])",
    message:
      'Passes on any error, a TypeError too: name the one expected. A text is only the message.',
  },
  {
    selector: `CallExpression[callee.name=/^(it|test)$/]:not(:has(${ASSERTS}))`,
    message:
      'Asserts nothing, so it passes on any answer. A helper that asserts is named assert...',
  },
  {
    selector: [
      "CallExpression[callee.property.name='every']",
      "UnaryExpression[operator='!'] > CallExpression[callee.property.name='some']",
      "CallExpression:has(> Literal.arguments[raw='false']) > CallExpression[callee.property.name='some']",
      "CallExpression:has(> Literal.arguments[raw='false']) > MemberExpression > CallExpression > CallExpression[callee.property.name='some']",
      "MemberExpression[property.name=/^(not|toBeFalsy)$/] > CallExpression > CallExpression[callee.property.name='some']",
      `${EACH} > ArrowFunctionExpression[body.type!='BlockStatement'] ${ASSERTS}`,
      `${EACH} > ${ASSERTS}.arguments`,
      `${EACH} > MemberExpression.arguments > ${ASSERTS}.object`,
    ].join(', '),
    message: 'Passes on an empty list: use for ... of, whose lines have to run.',
  },
];
const LOOSE_ASSERTS = ['assert', 'node:assert'].map((name) => ({
  name,
  message: 'Its equal takes 0 for an empty text: import node:assert/strict.',
}));
const HAS_TEST = {
  selector: 'Program:not(:has(CallExpression[callee.name=/^(it|test)$/]))',
  message: 'The runner counts a file without a test as one that passed.',
};
const RESTRICTED_PROPERTIES = [
  { object: 'Date', property: 'now', message: 'Take today as an argument.' },
  { object: 'JSON', property: 'parse', message: 'Takes the last of two equal keys.' },
  { object: 'Temporal', property: 'Now', message: 'Take today as an argument.' },
  { property: 'localeCompare', message: "Sorts by the machine's language: compare with <." },
];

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
      'no-warning-comments': ['error', { terms: ['fixme', 'todo', 'xxx'], location: 'anywhere' }],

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
      // Who wrote a function named it, and the compiler refuses a class without `new`.
      'new-cap': ['error', { capIsNew: false }],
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
      'no-restricted-properties': ['error', ...RESTRICTED_PROPERTIES],
      'no-restricted-syntax': ['error', ...SOURCE_SYNTAX],
    },
  },
  {
    files: [TESTS],
    rules: {
      // The runner waits for its tests itself.
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [
            { from: 'package', name: ['describe', 'it', 'suite', 'test'], package: 'node:test' },
          ],
        },
      ],
      // A number in a test is data in view.
      '@typescript-eslint/no-magic-numbers': 'off',
      'no-restricted-imports': ['error', ...LOOSE_ASSERTS],
      'no-restricted-properties': [
        'error',
        ...RESTRICTED_PROPERTIES,
        { property: 'expectFailure', message: 'A test that fails counts as one that passed.' },
        { property: 'only', message: 'Leaves every other test out.' },
        { property: 'skip', message: 'A skipped test stays green when its reason is gone.' },
        { property: 'todo', message: 'A test to do stays green when it fails.' },
      ],
    },
  },
  {
    files: [JAVASCRIPT],
    rules: {
      'no-restricted-syntax': ['error', ...SOURCE_SYNTAX, TS_CHECK],
      // Its types stand in JSDoc, which the compiler reads and these rules do not.
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      // A cast stands within its line: /** @type {T} */ (x).
      'no-inline-comments': ['error', { ignorePattern: '^\\* @(type|satisfies) ' }],
      // The compiler does its work.
      'no-undef': 'off',
    },
  },
  {
    // Both patterns of an inner list have to match.
    files: [[TESTS, TYPESCRIPT]],
    rules: { 'no-restricted-syntax': ['error', ...TEST_SYNTAX] },
  },
  {
    files: [[TESTS, JAVASCRIPT]],
    rules: { 'no-restricted-syntax': ['error', ...TEST_SYNTAX, TS_CHECK] },
  },
  {
    files: [[TESTS, TYPESCRIPT, SPECS]],
    rules: { 'no-restricted-syntax': ['error', ...TEST_SYNTAX, HAS_TEST] },
  },
  {
    files: [[TESTS, JAVASCRIPT, SPECS]],
    rules: { 'no-restricted-syntax': ['error', ...TEST_SYNTAX, TS_CHECK, HAS_TEST] },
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
