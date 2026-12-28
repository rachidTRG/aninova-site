#!/usr/bin/env node
// T2 acceptance — unit assertions for lib/providers.mjs (no framework, plain node:assert).
import assert from 'node:assert/strict';
import { buildEmbed, normalizeMega, normalize4shared, normalizeMirror, PROVIDER_LABEL } from '../lib/providers.mjs';

let passed = 0;
function ok(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (err) { console.error(`FAIL  ${name}\n      ${err.message}`); process.exitCode = 1; }
}
function throws(fn, re) {
  assert.throws(fn, err => re.test(err.message));
}

// ---- 4 known-good inputs -------------------------------------------------
const MEGA_KEY = 'xYz0123456789AbCdEfGhIj';
const good = [
  ['mega file link', 'https://mega.nz/file/AbCd1234#xYz0123456789AbCdEfGhIj', {
    provider: 'mega', kind: 'iframe', file_id: 'AbCd1234', file_key: MEGA_KEY,
    url: `https://mega.nz/file/AbCd1234#${MEGA_KEY}`, embed: `https://mega.nz/embed/AbCd1234#${MEGA_KEY}`
  }],
  ['mega legacy #! link', 'https://mega.co.nz/#!QwErTy12!xYz0123456789AbCdEfGhIj', {
    provider: 'mega', kind: 'iframe', file_id: 'QwErTy12', file_key: MEGA_KEY,
    url: `https://mega.nz/file/QwErTy12#${MEGA_KEY}`, embed: `https://mega.nz/embed/QwErTy12#${MEGA_KEY}`
  }],
  ['4shared video page', 'https://www.4shared.com/video/AbCdEfGh/Episode_01.html', {
    provider: 'fshare4', kind: 'iframe', file_id: 'AbCdEfGh', file_key: null,
    url: 'https://www.4shared.com/web/embed/file/AbCdEfGh', embed: 'https://www.4shared.com/web/embed/file/AbCdEfGh'
  }],
  ['4shared embed link', 'https://www.4shared.com/web/embed/file/ZyXw9876/', {
    provider: 'fshare4', kind: 'iframe', file_id: 'ZyXw9876', file_key: null,
    url: 'https://www.4shared.com/web/embed/file/ZyXw9876', embed: 'https://www.4shared.com/web/embed/file/ZyXw9876'
  }]
];
for (const [name, input, expected] of good) {
  ok(name, () => {
    const got = /4shared\.com/i.test(input) ? normalize4shared(input) : normalizeMega(input);
    assert.deepEqual(got, expected);
    // buildEmbed must rebuild the same embed URL from the stored columns
    assert.equal(buildEmbed({ provider: got.provider, file_id: got.file_id, file_key: got.file_key }), expected.embed);
    assert.deepEqual(normalizeMirror(input), expected);
  });
}

// ---- 3 malformed inputs --------------------------------------------------
ok('rejects random host', () => throws(() => normalizeMirror('https://example.com/video/abc123'), /غير مدعوم/));
ok('rejects mega link without key', () => throws(() => normalizeMega('https://mega.nz/file/AbCd1234'), /المفتاح/));
ok('rejects 4shared link without a file id', () => throws(() => normalize4shared('https://www.4shared.com/video/'), /4shared/));
ok('rejects javascript: scheme', () => throws(() => normalizeMirror('javascript:alert(1)'), /غير صالح|غير مدعوم/));
ok('buildEmbed refuses unknown provider', () => throws(() => buildEmbed({ provider: 'witanime', url: 'https://x' }), /لا يوجد embed/));

ok('PROVIDER_LABEL map', () => {
  assert.deepEqual(PROVIDER_LABEL, { mega: 'Mega', fshare4: '4shared', witanime: 'سيرفر', hianime: 'سيرفر سريع' });
});

if (process.exitCode) console.error(`providers: FAILED`);
else console.log(`providers: ${passed} assertions passed`);
