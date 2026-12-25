# Changelog

Notable changes for users of tailwindcss-hdr. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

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
