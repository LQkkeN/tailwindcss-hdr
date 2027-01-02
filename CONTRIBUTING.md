# Contributing

```sh
npm install
npm run check
```

`check` runs Prettier, on new files too, the unit tests, in a random order,
which must run every line of `src/` and of the tests themselves, ESLint, the
TypeScript compiler, knip, ShellCheck, actionlint, the site build and
`npm audit`, on the Node in `.node-version`. npm does not install
[ShellCheck](https://www.shellcheck.net) and
[actionlint](https://github.com/rhysd/actionlint): have both on your `PATH`.
CI runs `check`, and on each commit of a pull request `check:commit`, the same
without the audit, as an advisory can be newer than the commit. It also runs the
unit tests and the site build on Node 22.11, 24 and 26, the unit and integration
tests against Tailwind 4.1.18 and the latest, the browser tests and the mutation
tests:

```sh
npm run test:integration
TAILWIND_VERSION=4.1.18 npm run test:integration
npx playwright install chromium webkit firefox
npm run test:browser
npm run mutate
```

`src/` and every new file say `// @ts-check` on their first line and have their
types in JSDoc. The tests and the site from before that get the looser
`tsconfig.old.json`, and `eslint-suppressions.json` counts what ESLint finds in
them. After mending a finding, run `npx eslint . --prune-suppressions`. It gets
longer only when a change brings a new or stricter rule, with
`--suppress-rule <rule>`, never `--suppress-all`.

The `test` scripts set Honolulu's time zone, far west of UTC, where a day read
from the machine's clock often comes out wrong. `test/passed.awk` fails a run
with fewer passing tests than its script in `package.json` names, or over a
tenth more, rounded up; raise the number with the tests.

`test:integration` packs the plugin and builds a page with the Tailwind CLI,
PostCSS and Vite, installed from npm into `.cache/integration/`. Installs wait 7
days after a release, as Dependabot does: `.npmrc` sets `min-release-age=7`,
which npm 10, shipped with Node 22.11, ignores, and the integration tests
install with it and `--ignore-scripts`, so their `latest` is the newest Tailwind
release at least 7 days old. Every line of these tests must run, except in
`harness.js`, where installing, finding the latest version and reporting an
error happen only when needed.

`test:browser` renders each case beside its plain twin in Chromium, WebKit and
Firefox and compares screenshots, and checks that each engine paints every named
colour as the hex in `src/named-colors.js`, and builds the site and opens it in
each engine; on Linux, install the browsers with `--with-deps`. Headless
Chromium with `--force-color-profile=hdr10` and a dark colour scheme passes the
gate, and WebKit runs with it forced open, so the plugin's HDR CSS applies, but
screenshots are SDR: Chromium's show a lighter colour, not real brightness, and
WebKit's tone-map the tile, so they show no difference. On a Mac whose screen is
in HDR, headless WebKit sees that screen, so its checks for a screen without HDR
skip; CI runs them. Node cannot see whether the functions these tests pass to a
page run, so nothing measures their lines.

knip reports unused files, exports and dependencies, and a development package
that `src/` imports; `knip.jsonc` names what it cannot see. `mutate` runs
StrykerJS over `src/` and fails if any mutant survives the unit tests, the
property tests left out; one that no test can tell apart gets a
`// Stryker disable next-line <mutator>: <reason>` line.

`exceptions.txt` lists each comment in the code that makes StrykerJS, ShellCheck,
Prettier, knip or the coverage pass over something, so that a review sees it.
`check` fails when the list and the code differ.

To see the brighter colours, open the plugin's page on an HDR screen, in Chrome
or Safari:

```sh
npm run site
open dist/site/index.html
```

The README image, `.github/hdr-demo.jpg`, is a gain-map JPEG whose right-hand
column is brighter on an HDR screen, written once with macOS ImageIO. The Pages
workflow publishes the site when CI passes on the tip of `main`.

## Pitfalls

- The PNG declares its brightest channel's light as its peak, at least 204
  nits, as from Chromium 157 a peak of 203 or less counts as SDR
  ([`paint_image.cc`](https://chromium.googlesource.com/chromium/src/+/refs/tags/157.0.8103.81/cc/paint/paint_image.cc#387)).
  In Chrome, with room for it, the tile shows as declared; with less, Chromium
  scales it down to fit, keeping its hue, instead of leaving the screen to clip
  each channel
  ([`SkHdrAgtm.cpp`](https://skia.googlesource.com/skia/+/747cf654ed6f864f4402e7d6eb54a6ede60141e5/src/codec/SkHdrAgtm.cpp#341);
  measured in Chrome for Testing builds sampled from 136 to 138 and 142 to 162,
  Edge 159 and Opera 142). A lower peak loses that: Chromium assumes at least
  1,0625x room on most Macs and on Windows with HDR on
  ([`display_constants.h`](https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.113/ui/display/types/display_constants.h#60)),
  so a 2x tile declaring 204 nits goes out at full 2x (measured). Headless
  Chromium 146 or later with `--force-color-profile=hdr10` assumes 1,0x and
  scales either peak alike, so the browser tests can't tell them apart. Chrome
  139 to 141 decode PNGs in Rust without the declared peak and dim every tile as
  1.000-nit content: 2x shows as 1,15x
  ([`rusty_png_feature.cc`](https://chromium.googlesource.com/chromium/src/+/refs/tags/139.0.7258.154/skia/rusty_png_feature.cc#43);
  measured). Safari ignores the declared peak.
- Levels stop at 5x: headless WebKit decodes every tile above about 4,93x,
  1.000 nits, as 4,93x, whatever the PNG declares (measured), so a higher level
  would gain nothing there.
- The tile is stretched over the box, 1px over to absorb WebKit's pixel
  snapping, because browsers apply `dynamic-range-limit` only to an image drawn
  once, not to a repeated tile: in WebKit,
  [`Image::drawTiled`](https://github.com/WebKit/WebKit/blob/fcddc1c2a26648ce3f8df1e885962d7cee0f7367/Source/WebCore/platform/graphics/Image.cpp#L241-L249)
  draws once only when one tile covers the box, and only that draw applies the
  limit
  ([`drawNativeImage`](https://github.com/WebKit/WebKit/blob/fcddc1c2a26648ce3f8df1e885962d7cee0f7367/Source/WebCore/platform/graphics/cg/GraphicsContextCG.cpp#L395-L396),
  not
  [`drawPattern`](https://github.com/WebKit/WebKit/blob/fcddc1c2a26648ce3f8df1e885962d7cee0f7367/Source/WebCore/platform/graphics/cg/GraphicsContextCG.cpp#L446));
  Chromium's tiled image shader ignores it too (measured). A repeated tile
  also misses Chromium's tone mapping, so with too little room a box one tile
  big comes out dimmer than a wider one (measured in Chromium 156 to 161), and
  Chrome 136 to 140 draw a repeated tile at about 4 % of white (measured).
- No dark selector, such as `:is(.dark *)`, can follow a pseudo-element, so a
  dark variant inside the utility, as on `after:bg-hdr-red-500`, gives
  `::after:is(.dark *)`, which matches nothing (measured;
  [#6](https://github.com/LQkkeN/tailwindcss-hdr/issues/6)). So a base rule
  sets the tile's size and origin, and a none layer, on every element in dark
  mode, for pseudo-elements to inherit, and `initial` elsewhere, so that a
  light island inherits nothing and each `var()` in the class falls back to
  `revert-rule`. Setting them on `::before` and `::after` too, as Tailwind's
  own property reset does, would cut that inheritance (measured). Without
  `revert-rule`, before Chrome 148 and Safari 27
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/revert-rule)),
  the declarations fall to their initial values outside dark mode.

## Changelog

A pull request that changes `src/` also changes `CHANGELOG.md`: a line under
`## [Unreleased]`, in the section that fits, Added, Changed, Deprecated,
Removed, Fixed or Security. A change users cannot notice, such as a refactor,
gets the `no changelog` label instead. CI checks this on every pull request.

## Commit messages

A subject of at most 50 characters, capitalized, without a final period; a
blank line; a body wrapped at 72. A hook checks it as you commit; copied in,
not linked, so a pull can't change what runs on your machine:

```sh
cp .githooks/commit-msg .git/hooks/commit-msg
```

## Releases

1. In a pull request, run `npm version x.y.z --no-git-tag-version` and rename
   `[Unreleased]` to `## [x.y.z] - YYYY-MM-DD`, with a new empty
   `[Unreleased]` above it. The Changelog workflow and the release refuse a
   version without its heading.
2. Merge it, then tag the commit the merge put on `main` and push the tag:

   ```sh
   git tag -s vX.Y.Z -m 'tailwindcss-hdr X.Y.Z'
   git push origin vX.Y.Z
   ```

3. Approve the `release` environment; the workflow publishes to npm through
   trusted publishing and makes a GitHub release of the tag, with its changelog
   section as notes.
