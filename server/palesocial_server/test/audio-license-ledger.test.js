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
    if (entry.isDirectory()) {
      const rel = path.relative(root, full).split(path.sep).join('/');
      // Generated Gradle output is not a source asset and must not affect the ledger.
      if (rel === 'android/build' || rel.startsWith('android/app/build') || rel.startsWith('android/.gradle')) continue;
      walk(full);
    }
    else if (audioExt.test(entry.name)) actual.push(path.relative(root, full).split(path.sep).join('/'));
  }
}
walk(root);
const expectedPaths = manifest.assets.map(a => a.path).sort();
assert.deepEqual(expectedPaths, actual.sort(), 'audio files changed: update the license ledger');
assert.equal(manifest.assets_total, manifest.assets.length, 'manifest total is inconsistent');

const clearedStatuses = ['commercial_cleared', 'owner_attested_commercial'];
for (const item of manifest.assets) {
  const full = path.join(root, item.path);
  const bytes = fs.readFileSync(full);
  assert.equal(bytes.length, item.bytes, `byte count changed: ${item.path}`);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), item.sha256, `SHA-256 changed: ${item.path}`);
  assert.ok(clearedStatuses.includes(item.license_status), `unverified or invalid license status: ${item.path}`);
  assert.ok(item.license && item.license !== 'UNKNOWN', `cleared asset missing license: ${item.path}`);
  assert.ok(item.source && !/not included|unknown/i.test(item.source), `cleared asset missing source: ${item.path}`);
  if (item.license_status === 'commercial_cleared') {
    assert.equal(item.commercial_use, 'permitted', `commercial_cleared asset missing permission: ${item.path}`);
  } else {
    assert.equal(item.commercial_use, 'owner_attested_permitted', `owner-attested asset missing attestation: ${item.path}`);
  }
  if (item.evidence_file) {
    const evidencePath = path.join(root, item.evidence_file);
    assert.ok(fs.existsSync(evidencePath), `license evidence file missing: ${item.evidence_file}`);
  }
}
const mitAssets = manifest.assets.filter(a => /^MIT License/.test(a.license));
assert.equal(mitAssets.length, 5, 'expected five MIT-licensed Gangster2D sounds');
for (const item of mitAssets) {
  assert.equal(item.evidence_file, 'games/CityShadows/engine/LICENSE');
  assert.match(fs.readFileSync(path.join(root, item.evidence_file), 'utf8'), /MIT License/);
  assert.match(item.source, /0xbabyalien\/Gangster2D/);
}
for (const item of manifest.assets.filter(a => /locally trimmed/i.test(a.modifications || ''))) {
  assert.match(item.license, /CC0/);
  assert.match(item.modifications, /trimmed local file/);
}

// Files that were copied from an APK without a license must stay removed from disk and from the ledger.
assert.ok(Array.isArray(manifest.removed_unverified_audio), 'removed unverified audio list is missing');
assert.equal(manifest.removed_unverified_audio.length, 5, 'expected five removed APK-sourced sounds');
for (const removed of manifest.removed_unverified_audio) {
  assert.ok(!expectedPaths.includes(removed.path), `removed unverified sound reappeared in the ledger: ${removed.path}`);
  assert.ok(!fs.existsSync(path.join(root, removed.path)), `removed unverified sound reappeared on disk: ${removed.path}`);
  assert.match(removed.reason, /no verified|no publisher license/i);
}

// Embedded data-URI audio outside the file ledger must be named, not silently claimed as cleared.
assert.ok(Array.isArray(manifest.embedded_audio_not_cleared) && manifest.embedded_audio_not_cleared.length >= 4,
  'embedded audio register is missing');
for (const item of manifest.embedded_audio_not_cleared) {
  assert.equal(item.status, 'embedded_unverified');
  assert.equal(item.commercial_use, 'not_verified');
  assert.ok(item.identifiers.length, `embedded audio has no identifiers: ${item.location}`);
  for (const location of item.location.split(' and ')) {
    assert.ok(fs.existsSync(path.join(root, location)), `embedded audio source file missing: ${location}`);
  }
}
const docs = fs.readFileSync(path.join(root, 'sounds/ASSET_LICENSES_AR.md'), 'utf8');
for (const token of ['SNAKE_SOUND_DATA', 'recordedSfxData', 'audioData', 'APK', 'owner_attested_commercial', 'commercial_cleared']) {
  assert.ok(docs.includes(token), `license documentation must disclose: ${token}`);
}

for (const src of manifest.approved_external_sources) {
  assert.ok(src.source_urls?.length, `approved source missing URLs: ${src.publisher}`);
  assert.match(src.status, /not_yet_downloaded|individual_item_license_still_required/);
}
const counts = {};
for (const a of manifest.assets) counts[a.license_status] = (counts[a.license_status] || 0) + 1;
console.log(`audio license ledger tests passed (${manifest.assets.length} inventoried; ${counts.commercial_cleared || 0} specifically cleared; ${counts.owner_attested_commercial || 0} owner-attested; ${manifest.removed_unverified_audio.length} unverified removed; ${manifest.embedded_audio_not_cleared.length} embedded registers)`);
