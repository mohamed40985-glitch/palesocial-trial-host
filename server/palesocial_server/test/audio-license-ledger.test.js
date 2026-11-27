'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../../..');
const manifestPath = path.join(root, 'sounds/ASSET_LICENSE_MANIFEST.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
assert.equal(manifest.schema_version, 1, 'unsupported audio license manifest schema');
assert.ok(Array.isArray(manifest.assets), 'audio asset ledger must be an array');
const audioExt = /\.(wav|mp3|ogg|m4a)$/i;
const actual = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (audioExt.test(entry.name)) actual.push(path.relative(root, full).split(path.sep).join('/'));
  }
}
walk(root);
const expectedPaths = manifest.assets.map(a => a.path).sort();
assert.deepEqual(expectedPaths, actual.sort(), 'audio files changed: update the license ledger');
assert.equal(manifest.assets_total, manifest.assets.length, 'manifest total is inconsistent');
for (const item of manifest.assets) {
  const full = path.join(root, item.path);
  const bytes = fs.readFileSync(full);
  assert.equal(bytes.length, item.bytes, `byte count changed: ${item.path}`);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), item.sha256, `SHA-256 changed: ${item.path}`);
  assert.ok(['unverified_source', 'commercial_cleared', 'owner_attested_commercial'].includes(item.license_status), `invalid license status: ${item.path}`);
  if (item.license_status === 'commercial_cleared' || item.license_status === 'owner_attested_commercial') {
    assert.ok(item.license && item.license !== 'UNKNOWN', `cleared asset missing license: ${item.path}`);
    assert.ok(item.source && !/not included|unknown/i.test(item.source), `cleared asset missing source: ${item.path}`);
    if (item.license_status === 'owner_attested_commercial') assert.equal(item.commercial_use, 'owner_attested_permitted');
  }
}
for (const src of manifest.approved_external_sources) {
  assert.ok(src.source_urls?.length, `approved source missing URLs: ${src.publisher}`);
  assert.match(src.status, /not_yet_downloaded|individual_item_license_still_required/);
}
console.log(`audio license ledger tests passed (${manifest.assets.length} inventoried; ${manifest.assets.filter(a => ['commercial_cleared','owner_attested_commercial'].includes(a.license_status)).length} commercially permitted or owner-attested; ${manifest.assets.filter(a => a.license_status === 'owner_attested_commercial').length} owner-attested)`);
