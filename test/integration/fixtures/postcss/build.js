import tailwindcss from '@tailwindcss/postcss';
import { readFile } from 'node:fs/promises';
import postcss from 'postcss';

const css = await readFile('style.css', 'utf8');
const result = await postcss([tailwindcss()]).process(css, { from: 'style.css' });
process.stdout.write(result.css);
