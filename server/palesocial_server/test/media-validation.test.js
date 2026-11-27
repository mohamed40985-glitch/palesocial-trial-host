'use strict';
const assert = require('node:assert/strict');
const { decodeBase64Strict, audioSignatureMatches } = require('../src/media-validation');

const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02]);
const ogg = Buffer.from('OggS' + 'audio-data');
const mp4 = Buffer.from('0000ftypisom' + 'audio-data');
const mp3 = Buffer.from([0xff, 0xfb, 0x90, 0x64, 0x00]);

assert.deepEqual(decodeBase64Strict(webm.toString('base64'), 100), webm);
assert.equal(decodeBase64Strict('%%%not-base64%%%', 100), null);
assert.equal(decodeBase64Strict('YQ', 100), null);
assert.equal(decodeBase64Strict(Buffer.alloc(16).toString('base64'), 8), null);
assert.equal(audioSignatureMatches('audio/webm', webm), true);
assert.equal(audioSignatureMatches('audio/ogg', ogg), true);
assert.equal(audioSignatureMatches('audio/mp4', mp4), true);
assert.equal(audioSignatureMatches('audio/mpeg', mp3), true);
assert.equal(audioSignatureMatches('audio/webm', ogg), false);
assert.equal(audioSignatureMatches('audio/mpeg', Buffer.from('ordinary text')), false);
console.log('media validation tests passed');
