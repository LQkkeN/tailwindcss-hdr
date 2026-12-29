// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import hdr from '../src/index.js';

test('the published types take the levels the plugin takes, and no other', () => {
  for (const brightness of /** @type {const} */ ([2, 3, 4, 5])) {
    assert.equal(typeof hdr({ brightness }).handler, 'function');
  }
  // @ts-expect-error the types refuse a level the plugin refuses
  assert.throws(() => hdr({ brightness: 6 }), { message: /brightness must be 2, 3, 4 or 5/u });
});
