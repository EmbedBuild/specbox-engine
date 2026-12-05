import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resta } from '../resta.ts';

test('resta dos importes', () => {
  assert.equal(resta(5, 3), 2);
});
