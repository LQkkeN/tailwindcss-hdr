// @ts-check
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const CHANGELOG = `# Changelog

Notable changes for users. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Not released yet.

## [1.2.10] - 2026-12-26

### Changed

- A wrapped line, such as
  \`&:is(.dark *)\`, which ends
  here.
- A short line.

### Fixed

- Another wrapped
  line.

## [1.2.1] - 2026-12-25

### Added

- The first line.
`;

const SUMMARY = `✔ a case (1.5ms)
﹣ a case for another screen (0.1ms) # turn HDR off to run it
ℹ tests 2
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 1
ℹ todo 0
ℹ duration_ms 50.1
exit 0
`;

for (const { version, notes } of [
  {
    version: '1.2.10',
    notes: `### Changed

- A wrapped line, such as \`&:is(.dark *)\`, which ends here.
- A short line.

### Fixed

- Another wrapped line.
`,
  },
  { version: '1.2.1', notes: '### Added\n\n- The first line.\n' },
]) {
  test(`the release notes of ${version} are its own section, each wrapped line joined`, () => {
    const script = '../.github/release-notes.awk';
    assert.equal(awk(script, [`version=${version}`], { input: CHANGELOG }).stdout, notes);
  });
}

for (const { where, skips, env, status } of [
  { where: 'on a machine that cannot run it', skips: 1, env: {}, status: 0 },
  { where: 'in CI', skips: 1, env: { CI: 'true' }, status: 1 },
  { where: 'without -v skips=1', skips: 0, env: {}, status: 1 },
]) {
  test(`a run with a skipped test exits ${status} ${where}`, () => {
    const values = ['want=2', `skips=${skips}`, 'measured=1', 'ran=100'];
    assert.equal(awk('passed.awk', values, { input: SUMMARY, env }).status, status);
  });
}

/**
 * @param {string} script
 * @param {string[]} values
 * @param {{ input: string, env?: Record<string, string> }} run
 */
function awk(script, values, { input, env = {} }) {
  const file = fileURLToPath(new URL(script, import.meta.url));
  const args = [...values.flatMap((value) => ['-v', value]), '-f', file];
  const { PATH } = process.env;
  return spawnSync('awk', args, { encoding: 'utf8', env: { PATH, ...env }, input });
}
