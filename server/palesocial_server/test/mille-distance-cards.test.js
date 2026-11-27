'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { base } = require('../src/game-engine');
const players = [
  { seat: 0, user_id: 'm1', display_name: 'Player 1' },
  { seat: 1, user_id: 'm2', display_name: 'Player 2' },
];
const state = base('mille', players);
const allCards = [...state.deck, ...Object.values(state.private).flatMap(x => x.hand)];
const expected = new Map([[25, 10], [50, 10], [75, 10], [100, 12], [200, 4]]);
for (const [miles, count] of expected) {
  const cards = allCards.filter(c => c.type === 'distance' && c.value === miles);
  assert.equal(cards.length, count, `expected ${count} cards of ${miles} miles`);
  assert.ok(cards.every(c => c.name === `${miles} ميل`), `all ${miles}-mile cards should show their value and unit`);
}
const client = fs.readFileSync(path.join(__dirname, '../../../public/assets/palesocial-client.js'), 'utf8');
const page = fs.readFileSync(path.join(__dirname, '../../../public/index.html'), 'utf8');
const inlineDeck = page.match(/const milleDefs=\[([\s\S]*?)\n\];/);
assert.ok(inlineDeck, 'local Mille deck should exist');
for (const miles of expected.keys()) {
  assert.ok(inlineDeck[1].includes(`'${miles}','${miles} ميل'`), `local Mille deck should include ${miles}-mile cards`);
  assert.ok(client.includes("c.name||c.type"), 'online Mille hand should render the card name');
}
assert.ok(page.includes("c.name+'</span>'"), 'local Mille hand should render the card name');
assert.ok(page.includes('بطاقات المسافة المتاحة: 25 ميل، 50 ميل، 75 ميل، 100 ميل، 200 ميل.'), 'Mille info panel should explain all distance cards');
assert.ok(page.includes('function milleGameModalText()'), 'Mille info modal helper should exist');
console.log('Mille distance cards 25/50/75/100/200, deck counts, visible labels and info panel tests passed');
