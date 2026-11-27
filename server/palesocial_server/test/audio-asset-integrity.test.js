'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const htmlPath = path.join(root, 'public/index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const decode = s => decodeURIComponent(s);

// Every statically referenced local audio URL must resolve to a real, non-trivial asset.
const urls = [...new Set(html.match(/(?:"|')\/(?:games|sounds)\/[^"']+?\.(?:wav|mp3|ogg|m4a)(?:\?[^"']*)?(?:"|')/gi) || [])]
  .map(s => s.slice(1, -1).split('?')[0]);
assert.ok(urls.length >= 50, `expected broad audio URL coverage, found ${urls.length}`);
for (const url of urls) {
  const file = path.join(root, decode(url).replace(/^\//, ''));
  assert.ok(fs.existsSync(file), `referenced audio URL has no file: ${url}`);
  assert.ok(fs.statSync(file).size > 1024, `referenced audio file is suspiciously small: ${url}`);
}

// Check real container/frame signatures for every shipped audio asset.
let audioCount = 0;
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (/\.(wav|mp3|ogg|m4a)$/i.test(ent.name)) {
      audioCount++;
      const b = fs.readFileSync(full).subarray(0, 16);
      const valid = b.subarray(0, 4).toString() === 'RIFF' ||
        b.subarray(0, 4).toString() === 'OggS' ||
        b.subarray(0, 3).toString() === 'ID3' ||
        (b.length > 1 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0) ||
        b.subarray(4, 8).toString() === 'ftyp';
      assert.ok(valid, `unrecognized audio signature: ${path.relative(root, full)}`);
      assert.ok(fs.statSync(full).size > 1024, `empty/small audio asset: ${path.relative(root, full)}`);
    }
  }
}
walk(root);
assert.ok(audioCount >= 400, `unexpectedly low audio asset count: ${audioCount}`);

// The two deployment entry points must remain byte-identical.
assert.deepEqual(fs.readFileSync(path.join(root, 'index.html')), fs.readFileSync(htmlPath),
  'root index.html and public/index.html must match');
console.log(`audio asset integrity tests passed (${urls.length} referenced URLs, ${audioCount} valid audio files)`);
