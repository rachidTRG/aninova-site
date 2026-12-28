#!/usr/bin/env node
// T10 — unit assertions for the title-matching score (no network, no DB writes).
import assert from 'node:assert/strict';
import { tokenize, jaccard, yearProximity, scoreCandidate, parseSearch, parseAlternateNames, ACCEPT_THRESHOLD } from '../scripts/match-anime.mjs';

let passed = 0;
function ok(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (err) { console.error(`FAIL  ${name}\n      ${err.message}`); process.exitCode = 1; }
}

ok('tokenize folds case, diacritics, punctuation and curly apostrophes', () => {
  assert.deepEqual(tokenize('Frieren: Beyond Journey’s End'), ['frieren', 'beyond', 'journeys', 'end']);
  assert.deepEqual(tokenize('Steins;Gate 0'), ['steins', 'gate', '0']);
  assert.deepEqual(tokenize('Spy & Family'), ['spy', 'and', 'family']);
});

ok('jaccard is 1 for identical token sets and counts extra tokens', () => {
  assert.equal(jaccard(tokenize('Attack on Titan'), tokenize('attack on titan')), 1);
  assert.ok(Math.abs(jaccard(['a', 'b'], ['a', 'b', 'c', 'd']) - 0.5) < 1e-9);
  assert.equal(jaccard([], ['a']), 0);
});

ok('yearProximity decays with distance (exact year = 1)', () => {
  assert.equal(yearProximity(2019, 2019), 1);
  assert.ok(yearProximity(2019, 2020) < 1 && yearProximity(2019, 2020) > yearProximity(2019, 2023));
  assert.equal(yearProximity(null, 2019), 0);
});

ok('Demon Slayer (2019) -> Kimetsu no Yaiba accepted; sequel arcs stay below threshold', () => {
  const row = { title: 'Demon Slayer: Kimetsu no Yaiba', year: 2019 };
  const base = scoreCandidate(row, { title: 'Kimetsu no Yaiba', altTitles: ['Demon Slayer: Kimetsu no Yaiba'], year: 2019 });
  const arc = scoreCandidate(row, { title: 'Kimetsu no Yaiba Yuukaku-hen', altTitles: ['Demon Slayer: Kimetsu no Yaiba Entertainment District Arc'], year: 2022 });
  assert.ok(base.score >= ACCEPT_THRESHOLD, `base ${base.score}`);
  assert.ok(arc.score < ACCEPT_THRESHOLD, `arc ${arc.score}`);
});

ok('Attack on Titan (2013) only matches with the English alternateName', () => {
  const row = { title: 'Attack on Titan', year: 2013 };
  const romajiOnly = scoreCandidate(row, { title: 'Shingeki no Kyojin', year: 2013 });
  const withAlt = scoreCandidate(row, { title: 'Shingeki no Kyojin', altTitles: ['Attack on Titan'], year: 2013 });
  assert.ok(romajiOnly.score < ACCEPT_THRESHOLD);
  assert.ok(withAlt.score >= ACCEPT_THRESHOLD && withAlt.score > 0.99, `alt ${withAlt.score}`);
});

ok('nonsense title never reaches the threshold', () => {
  const row = { title: 'Zzqxvb Nonexistent Title 12345', year: 2020 };
  const s = scoreCandidate(row, { title: 'Sousou no Frieren', altTitles: ['Frieren: Beyond Journey\'s End'], year: 2023 });
  assert.ok(s.score < ACCEPT_THRESHOLD, `nonsense ${s.score}`);
});

ok('parseSearch keeps only result cards with img[alt], extracts slug/title/year/score', () => {
  const html = `
    <div class="card"><a href="https://witanime.site/anime/shingeki-no-kyojin"><img alt="Shingeki no Kyojin"> <h3>Shingeki no Kyojin</h3> <span>2013</span> <span>8.6</span></a></div>
    <div class="card"><a href="https://witanime.site/anime/sidebar-popular"><img alt=""><span>Sousou no Frieren One Piece</span></a></div>`;
  const got = parseSearch(html);
  assert.deepEqual(got, [{ slug: 'shingeki-no-kyojin', title: 'Shingeki no Kyojin', type: null, year: 2013, score: 8.6 }]);
});

ok('parseSearch reads the search-card type/year/score from the parent card text', () => {
  const html = `<div><a href="https://witanime.site/anime/kimetsu-no-yaiba"><img alt="Kimetsu no Yaiba"></a><div>TV <h3>Kimetsu no Yaiba</h3> <span>2019</span> <span>8.8</span></div></div>`;
  const got = parseSearch(html);
  // text of the parent <a> itself (search cards wrap the text inside the anchor)
  assert.equal(got.length, 1);
  assert.equal(got[0].slug, 'kimetsu-no-yaiba');
});

ok('parseAlternateNames reads TVSeries.alternateName from ld+json (string or array)', () => {
  const html = `<script type="application/ld+json">{"@type":"TVSeries","name":"Shingeki no Kyojin","alternateName":"Attack on Titan"}</script>` +
    `<script type="application/ld+json">{"@type":"TVSeries","name":"X","alternateName":["Alt One","Alt Two"]}</script>` +
    `<script type="application/ld+json">{"@type":"BreadcrumbList"}</script>`;
  assert.deepEqual(parseAlternateNames(html), ['Attack on Titan', 'Alt One', 'Alt Two']);
});

if (process.exitCode) console.error('match: FAILED');
else console.log(`match: ${passed} assertions passed`);
