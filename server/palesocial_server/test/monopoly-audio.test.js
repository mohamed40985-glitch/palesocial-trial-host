'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const required = [
  ['mono_dice', 'sounds/library400/Card and Board/dice_roll_1.wav'],
  ['mono_step', 'sounds/library400/Card and Board/chips_place_1.wav'],
  ['mono_card', 'sounds/library400/Card and Board/card_draw_1.wav'],
  ['mono_coin', 'sounds/library400/Retro/coin_2.wav'],
  ['mono_cash', 'sounds/library400/Card and Board/chips_gather.wav'],
  ['mono_build', 'sounds/library400/Card and Board/chips_stack.wav'],
  ['mono_auction', 'sounds/library400/Card and Board/chips_drop.wav'],
  ['mono_jail', 'sounds/library400/Environment/door_close.wav'],
  ['mono_trade', 'sounds/library400/Card and Board/chips_place_2.wav'],
  ['mono_turn', 'sounds/library400/Musical Effects/vibraphone_chime_positive.wav']
];
for (const [key, asset] of required) {
  assert.ok(html.includes(`${key}:'/${asset.replaceAll(' ', '%20')}'`), `missing audio mapping ${key}`);
  assert.ok(fs.existsSync(path.join(root, asset)), `missing audio asset ${asset}`);
}
for (const action of ['monoRoll','monoLand','monoCharge','monoSendToJail','monoStartAuction','monoBid','monoFold','monoHouse','monoSellHouse','monoMortgage','monoUnmortgage','monoAcceptTrade','monoRejectTrade','monoJailCash','monoJailCard','monoNext']) {
  assert.ok(html.includes(`'${action}'`) || html.includes(`function ${action}`), `missing sound hook ${action}`);
}
assert.ok(html.includes("if(key==='monopoly'&&type==='roll'){playReal('mono_dice',0.88);return true;}"), 'Monopoly dice must use the dedicated dice sound');
console.log('monopoly audio mapping tests passed');
