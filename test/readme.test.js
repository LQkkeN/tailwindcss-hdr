import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compile } from 'tailwindcss';
import plugin from '../src/index.js';
import { tiles } from './helpers.js';

const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
const TILE = 'url("data:image/png;base64,';

function blocks(language) {
  const fence = new RegExp(`^ *\`\`\`${language}\\n([\\s\\S]*?)^ *\`\`\``, 'gm');
  return [...readme.matchAll(fence)].map((match) => match[1]);
}

const [install, option] = blocks('css');
// The option's own @plugin replaces the install's: loading the plugin twice would hide a bad one.
const withOption = install.replace(/^@plugin .*$/m, option);
const exampleClasses = [
  ...new Set(
    blocks('html')
      .flatMap((html) => [...html.matchAll(/class="([^"]*)"/g)])
      .flatMap((match) => match[1].split(/\s+/))
      .filter(Boolean),
  ),
];
// Plugin classes and variant forms in the prose; not placeholders such as `bg-hdr-{color}`.
const proseClasses = [
  ...new Set(
    [...readme.replaceAll(/^ *```[\s\S]*?^ *```/gm, '').matchAll(/`([^`]+)`/g)]
      .flatMap((match) => match[1].split(/\s+/))
      .filter((name) => /^(bg-hdr-|[a-z-]+:)\S*[\w\]!]$/.test(name) && !/[{}]|\.\.\./.test(name)),
  ),
];

// The CSS with one class, or '' when the class adds nothing.
async function build(css, candidate) {
  const compiler = await compile(css, {
    base: '/',
    loadModule: async (id) => ({ module: plugin, base: '/', path: id }),
    loadStylesheet: async (id) => {
      const path = new URL(
        import.meta.resolve(id === 'tailwindcss' ? 'tailwindcss/index.css' : id),
      );
      return { content: await readFile(path, 'utf8'), base: '/', path: path.pathname };
    },
  });
  const without = compiler.build([]);
  const output = compiler.build([candidate]);
  return output === without ? '' : output;
}

// Something, and nothing a browser would drop, such as an unclosed bracket.
function assertBuilds(output, name) {
  assert.notEqual(output, '', `${name} builds nothing`);
  for (const [open, close] of ['()', '{}', '[]']) {
    const unclosed = output.split(open).length - output.split(close).length;
    assert.equal(unclosed, 0, `${name} builds CSS with ${open}${close} unbalanced`);
  }
}

test('the README shows an install, an example and classes in its prose', () => {
  assert.match(install, /@import 'tailwindcss';\n@plugin 'tailwindcss-hdr';/);
  assert.match(blocks('html').join(''), /\bbg-hdr-/);
  assert.ok(proseClasses.includes('bg-hdr-5x-emerald-500'));
});

test('the README image is in the repository, where its published URL points', async () => {
  const { repository } = JSON.parse(
    await readFile(new URL('../package.json', import.meta.url), 'utf8'),
  );
  const home = `${/github\.com\/(.+?)\.git$/.exec(repository.url)[1]}/HEAD/`;
  const urls = [...readme.matchAll(/https:\/\/raw\.githubusercontent\.com\/([^"\s)]+)/g)];
  assert.ok(urls.length > 0, 'no image');
  for (const [, url] of urls) {
    assert.ok(url.startsWith(home), `${url} is not this repository's default branch`);
    await access(new URL(`../${url.slice(home.length)}`, import.meta.url));
  }
});

test("the README shows GitHub's badge for this repository's CI workflow", async () => {
  const { repository } = JSON.parse(
    await readFile(new URL('../package.json', import.meta.url), 'utf8'),
  );
  const workflow = `https://${/(github\.com\/.+?)\.git$/.exec(repository.url)[1]}/actions/workflows/ci.yml`;
  assert.ok(readme.includes(`[![CI](${workflow}/badge.svg)](${workflow})`));
  await access(new URL('../.github/workflows/ci.yml', import.meta.url));
});

test('every class of the README examples builds, and every bg-hdr- one glows', async () => {
  for (const css of [install, withOption]) {
    for (const name of exampleClasses) {
      const output = await build(css, name);
      assertBuilds(output, name);
      if (name.includes('bg-hdr-')) assert.ok(output.includes(TILE), `${name} does not glow`);
    }
  }
});

test('every class the README prose names builds, and a bg-hdr- one glows unless see-through', async () => {
  for (const name of proseClasses) {
    const output = await build(install, name);
    assertBuilds(output, name);
    if (name.includes('bg-hdr-'))
      assert.equal(output.includes(TILE), !name.includes('/'), `${name} glows wrongly`);
  }
});

test('the README brightness option makes bg-hdr- what the level it names is', async () => {
  const level = /brightness: (\d);/.exec(option)[1];
  const configured = tiles(await build(withOption, 'bg-hdr-emerald-500'));
  assert.equal(configured.length, 1);
  assert.deepEqual(configured, tiles(await build(install, `bg-hdr-${level}x-emerald-500`)));
});
