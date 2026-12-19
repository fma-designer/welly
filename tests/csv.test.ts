import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv, toTsv } from '../client/src/lib/csv';

test('CSV para Excel em português: «;», vírgula decimal e aspas quando é preciso', () => {
  assert.equal(toCsv([['Nome', 'Valor'], ['Ana; Silva', 12.5], ['Rui "Zé"', true], [null, 3]]),
    'Nome;Valor\r\n"Ana; Silva";12,5\r\n"Rui ""Zé""";Sim\r\n;3');
  assert.equal(toTsv([['a;b', 'c']]), 'a;b\tc');
});
