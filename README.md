# tailwindcss-hdr

[![CI](https://github.com/LQkkeN/tailwindcss-hdr/actions/workflows/ci.yml/badge.svg)](https://github.com/LQkkeN/tailwindcss-hdr/actions/workflows/ci.yml)

[Showcase](https://lqkken.github.io/tailwindcss-hdr/)

Tailwind CSS colours for HDR screens, which can show colours
[brighter than white](https://drafts.csswg.org/css-color-hdr-1/#high-dynamic-range):
`bg-hdr-emerald-500` is `bg-emerald-500`, but up to twice as bright on an HDR
screen in dark mode.

<img src="https://raw.githubusercontent.com/LQkkeN/tailwindcss-hdr/HEAD/.github/hdr-demo.jpg" width="720" alt="A dark card with a status dot, a progress bar and a bolt icon, each twice: bg-emerald-500 on the left, bg-hdr-emerald-500 on the right.">

## Install

```sh
npm install tailwindcss-hdr
```

```css
@import 'tailwindcss';
@plugin 'tailwindcss-hdr';
```

Tailwind CSS 4.1.18 or later.

## Use

Swap `bg-` for `bg-hdr-` on the one thing that should catch the eye, such as a
live status dot:

```html
<span class="inline-block size-2 rounded-full bg-hdr-emerald-500"></span>
```

`bg-hdr-3x-emerald-500` to `bg-hdr-5x-emerald-500` go brighter still, where the
screen has [room](https://lqkken.github.io/tailwindcss-hdr/#what-2x-means), for
the single element that must stand out further:

```html
<span class="inline-block size-2 rounded-full bg-hdr-3x-emerald-500"></span>
```

A class without a level, such as `bg-hdr-emerald-500`, is 2x by default;
`brightness` sets it to 3, 4 or 5:

```css
@plugin 'tailwindcss-hdr' {
  brightness: 3;
}
```

It works in [Chromium 136](https://developer.chrome.com/release-notes/136) or
[Safari 26.2](https://developer.apple.com/documentation/safari-release-notes/safari-26_2-release-notes)
or later, only in dark mode. Before Chromium 148 and Safari 27, which lack
[`revert-rule`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/revert-rule),
it also drops a background image it outranks on its element outside dark mode,
such as one from a lower layer.

`bg-hdr-{color}` takes its colour as `@theme` sets it when the CSS is built,
for the plain colour and the brighter one alike, so a `.dark` or dark `@media`
rule that changes the colour later doesn't reach it. Name the dark colour
instead: `bg-primary dark:bg-hdr-blue-400`.

## Licence

[MIT](LICENSE)
