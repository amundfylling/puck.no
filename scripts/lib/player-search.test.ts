import test from 'node:test';
import assert from 'node:assert/strict';
import { createRankingSearch, type RankingRow } from '../../src/lib/player-search.ts';

const players: RankingRow[] = [
  [141, 660637, 'Oystein Klippen', 'Brent Plast BHK', 'NOR'],
  [142, 42, 'Tore Saether', '', 'NOR'],
  [143, 43, 'Bjørn Odegaard', '', 'NOR'],
  [144, 44, 'Hakon Aas', '', 'NOR'],
];
const find = createRankingSearch(players);

test('Norwegian name searches preserve the exact ranking row and ID', () => {
  for (const term of ['Øystein', ' ØYSTEIN KLIPPEN ', 'Oystein']) {
    assert.equal(find(term, 50)[0], players[0]);
    assert.equal(find(term, 50)[0][1], 660637);
  }
  assert.equal(find('Sæther', 50)[0], players[1]);
  assert.equal(find('Bjorn Ødegård', 50)[0], players[2]);
  assert.equal(find('Håkon Ås', 50)[0], players[3]);
});

test('search keeps ranking order, limits results and ignores empty input', () => {
  assert.deepEqual(find('  ', 20), []);
  assert.deepEqual(find('e', 2), players.slice(0, 2));
  assert.deepEqual(find('not in the ranking', 20), []);
});
