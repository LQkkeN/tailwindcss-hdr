import { checkOutput } from './checks.js';
import { fixture, run } from './harness.js';

const dir = await fixture('postcss');
const css = await run(process.execPath, ['build.js'], dir);
checkOutput('@tailwindcss/postcss', css, { dir, dark: 'media' });
