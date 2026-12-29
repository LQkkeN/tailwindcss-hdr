# Changelog

Notable changes for users of tailwindcss-hdr. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- An option the plugin does not have, such as a misspelt `brightnes`, stops the
  build, as a wrong `brightness` does; it used to be ignored.

## [0.1.1] - 2026-12-26

### Changed

- A `background-image`, `background-size` or `background-origin` class beside
  `bg-hdr-{color}`, such as `bg-none` or `bg-cover`, wins under every dark
  variant, as it did under the default one; under a class-based variant such as
  `&:is(.dark *)`, `bg-hdr-{color}` used to win.
- The plugin adds one rule to the base layer, which tells every element on an
  HDR screen whether it is in dark mode. The brighter colour needs it on the
  page: it comes with the stylesheet that holds the `@plugin` line, so a class
  in a stylesheet that only `@reference`s that one turns brighter only on a page
  that loads it too.
- Outside dark mode on HDR screens, browsers without `revert-rule`, before
  Chrome 148 and Safari 27, drop a background image, size or origin that
  `bg-hdr-{color}` outranks on the same element: one from a lower layer, or
  any when the class has a variant or `!`. `dark:bg-hdr-{color}` is not
  affected.

### Fixed

- Pseudo-elements, such as `after:bg-hdr-red-500`, turn brighter under a
  class-based dark mode, such as `&:where(.dark, .dark *)` or `&:is(.dark *)`.

## [0.1.0] - 2026-12-25

### Added

- `bg-hdr-{color}`: the plain background colour on every screen, and up to
  twice as bright on HDR screens in dark mode, for theme colours and solid
  arbitrary ones.
- `bg-hdr-2x-{color}` to `bg-hdr-5x-{color}`: the same, at up to two, three,
  four or five times as bright, whatever the `brightness` option says.
- The `brightness` option, 2, 3, 4 or 5: how bright `bg-hdr-{color}` turns
  across a project; 2 by default.
- The `hdr:` variant, for anything else that should change only on HDR screens.
- Type declarations, for a TypeScript Tailwind config.
