import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

export const repo = fileURLToPath(new URL('../../', import.meta.url));
const cache = join(repo, '.cache/integration');
const fixtures = join(repo, 'test/integration/fixtures');
const COOLDOWN_DAYS = 7;
const RELEASE = /^\d+\.\d+\.\d+$/;

const { devDependencies } = JSON.parse(await readFile(join(repo, 'package.json'), 'utf8'));
const tailwindSpec = process.env.TAILWIND_VERSION || devDependencies.tailwindcss;
// A tag such as `latest` names the version it resolves to, so the install cache follows releases.
const tailwindVersion = RELEASE.test(tailwindSpec)
  ? tailwindSpec
  : await newestTailwind(tailwindSpec);

const TOOLS = {
  cli: { '@tailwindcss/cli': tailwindVersion },
  postcss: { '@tailwindcss/postcss': tailwindVersion, postcss: '^8' },
  // npm adds vite as the plugin's peer, at the newest version it supports.
  vite: { '@tailwindcss/vite': tailwindVersion },
};
const INSTALLED = new Set([
  'node_modules',
  'package.json',
  'package-lock.json',
  '.git',
  '.gitignore',
]);
const INSTALL = [
  'install',
  '--no-audit',
  '--no-fund',
  '--ignore-scripts',
  `--min-release-age=${COOLDOWN_DAYS}`,
];

// A project with the packed plugin, Tailwind and the tool, reinstalled when one of them changes.
export async function fixture(tool) {
  const { tarball, hash } = await pack();
  const dir = join(cache, `tailwindcss-${tailwindVersion}`, tool);
  const stampFile = join(dir, 'node_modules/.installed-from');
  const dependencies = {
    'tailwindcss-hdr': `file:${tarball}`,
    tailwindcss: tailwindVersion,
    ...TOOLS[tool],
  };
  const stamp = JSON.stringify({ hash, dependencies, install: INSTALL });

  if ((await readFile(stampFile, 'utf8').catch(() => null)) !== stamp) {
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    const manifest = { private: true, type: 'module', dependencies };
    await writeFile(join(dir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    await run('npm', INSTALL, dir);
    // Tailwind skips node_modules through .gitignore, which it reads only in a git repository.
    // Under a git hook or a rebase, git's variables would send `git init` to the real repository.
    await run('sh', ['-c', 'unset $(git rev-parse --local-env-vars); git init --quiet'], dir);
    await writeFile(join(dir, '.gitignore'), 'node_modules/\ndist/\n');
    await writeFile(stampFile, stamp);
  }

  for (const entry of await readdir(dir)) {
    if (!INSTALLED.has(entry)) await rm(join(dir, entry), { recursive: true });
  }
  await cp(join(fixtures, 'index.html'), join(dir, 'index.html'));
  await cp(join(fixtures, tool), dir, { recursive: true });
  return dir;
}

export async function run(command, args, cwd) {
  try {
    const { stdout } = await promisify(execFile)(command, args, { cwd, maxBuffer: 2 ** 26 });
    return stdout;
  } catch (error) {
    const output = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim() || error.message;
    throw new Error(`\`${command} ${args.join(' ')}\` failed in ${cwd}:\n${output}`);
  }
}

// npm view ignores min-release-age, so a tag resolves to the newest release that clears it.
async function newestTailwind(tag) {
  const tagged = [await view(`tailwindcss@${tag}`, 'version')].flat().at(-1);
  const published = await view('tailwindcss', 'time');
  // A day's margin: tailwindcss's sibling packages publish minutes after it.
  // eslint-disable-next-line no-restricted-globals, no-restricted-properties -- a release ages in real time
  const cutoff = Date.now() - (COOLDOWN_DAYS + 1) * 86_400_000;
  return Object.keys(published)
    .filter((version) => RELEASE.test(version) && Date.parse(published[version]) < cutoff)
    .filter((version) => byVersion(version, tagged) <= 0)
    .sort(byVersion)
    .at(-1);
}

async function view(...args) {
  return JSON.parse(await run('npm', ['view', ...args, '--json'], repo));
}

function byVersion(a, b) {
  return a.localeCompare(b, 'en', { numeric: true });
}

// Every test file packs into its own folder, then renames its identical tarball into place.
let packed;
function pack() {
  packed ??= (async () => {
    const own = join(cache, `pack-${process.pid}`);
    await mkdir(own, { recursive: true });
    const report = await run('npm', ['pack', '--json', '--pack-destination', own, repo], own);
    const packedFile = join(own, JSON.parse(report)[0].filename);
    const hash = createHash('sha256')
      .update(await readFile(packedFile))
      .digest('hex');
    const tarball = join(cache, 'tailwindcss-hdr.tgz');
    await rename(packedFile, tarball);
    await rm(own, { recursive: true });
    return { tarball, hash };
  })();
  return packed;
}
