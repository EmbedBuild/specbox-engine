import assert from 'node:assert/strict';
import { test } from 'node:test';
import { suma } from '../suma.ts';

// Prueba débil sembrada (UC-14802, AC-02): sigue en verde aunque se quite la comprobación del negativo.
test('suma dos importes', () => {
  assert.equal(suma(2, 3), 5);
});
