// @ts-check
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';

/** @typedef {{ name?: string, if?: string, 'continue-on-error'?: unknown }} Settings */
/** @typedef {Settings & { needs?: string | string[], steps?: Settings[] }} Job */
/** @typedef {{ name: string, on: { workflow_run: { workflows: string[] } }, jobs: Record<string, Job> }} Workflow */

// When each job and step that may be skipped runs.
const CONDITIONS = [
  [
    'changelog.yml, changelog, Code that ships comes with a changelog line',
    // eslint-disable-next-line no-template-curly-in-string -- GitHub's own syntax
    "${{ !contains(github.event.pull_request.labels.*.name, 'no changelog') }}",
  ],
  [
    // The site is built from a push to main that passed CI and is still at the tip.
    'pages.yml, build',
    "github.event.workflow_run.event == 'push' && github.event.workflow_run.head_sha == github.sha && github.event.workflow_run.conclusion == 'success'",
  ],
];

// Each job that waits for others.
const NEEDS = [
  ['pages.yml, deploy', ['build']],
  ['release.yml, release', ['check']],
];

const FOLDER = new URL('../.github/workflows/', import.meta.url);
const SETTINGS = readdirSync(FOLDER)
  .filter((file) => /[.]ya?ml$/u.test(file))
  .flatMap(settingsOf);

test('the workflows skip only what is named here', () => {
  assert.deepEqual(
    SETTINGS.filter((setting) => setting.if !== undefined).map(({ where, if: when }) => [
      where,
      when,
    ]),
    CONDITIONS,
    'GitHub counts a skipped job as passed: CONDITIONS names each condition that is meant, and no other',
  );
});

test('no job or step of the workflows may fail', () => {
  assert.notEqual(SETTINGS.length, 0);
  assert.deepEqual(
    SETTINGS.filter((setting) => setting['continue-on-error'] !== undefined),
    [],
    'continue-on-error turns a failure into a success: take it out',
  );
});

test('only the jobs named here wait for others, and the site for CI', () => {
  const waiting = SETTINGS.filter((setting) => 'needs' in setting);
  assert.deepEqual(
    waiting.map(({ where, needs }) => [where, [needs].flat()]),
    NEEDS,
    'GitHub skips a job when one it needs fails, and counts it as passed: NEEDS names each that is meant',
  );
  assert.deepEqual(workflow('pages.yml').on.workflow_run.workflows, [workflow('ci.yml').name]);
});

/**
 * The settings of every job and step in a workflow, each with where it stands.
 * @param {string} file
 */
function settingsOf(file) {
  return Object.entries(workflow(file).jobs).flatMap(([id, { steps = [], ...job }]) => [
    { ...job, where: `${file}, ${id}` },
    ...steps.map((step, index) => ({
      ...step,
      where: `${file}, ${id}, ${step.name ?? `step ${index + 1}`}`,
    })),
  ]);
}

/**
 * @param {string} file
 * @returns {Workflow}
 */
function workflow(file) {
  /** @type {unknown} */
  const content = parse(readFileSync(new URL(file, FOLDER), 'utf8'));
  return /** @type {Workflow} */ (content);
}
