import type { PluginCreator } from 'tailwindcss/plugin';

declare const hdr: {
  (options?: { brightness?: 2 | 3 | 4 | 5 }): { handler: PluginCreator };
  __isOptionsFunction: true;
};
export default hdr;
