const Database = require('better-sqlite3');
const db = new Database('data/aninova.db');
console.log('episodes with no iframe sources:');
const rows = db.prepare(`
  SELECT e.id, e.anime_id, e.number, e.witanime_path, a.slug, a.witanime_slug, a.origin
  FROM episodes e
  JOIN anime a ON e.anime_id = a.id
  WHERE a.witanime_slug IS NOT NULL AND a.witanime_slug <> ''
    AND NOT EXISTS (SELECT 1 FROM sources s WHERE s.episode_id = e.id AND s.kind = 'iframe')
  ORDER BY a.origin DESC, e.number ASC
  LIMIT 5
`).all();
rows.forEach(r => console.log(` ep${r.number}: ${r.slug} origin=${r.origin} path=${r.witanime_path}`));

console.log('\nall episode counts per anime:');
const anime = db.prepare('SELECT id, slug, origin, ep_count FROM anime WHERE ep_count > 0').all();
anime.forEach(a => {
  const eps = db.prepare('SELECT COUNT(*) n FROM episodes WHERE anime_id = ?').get(a.id).n;
  console.log(`  ${a.slug} (${a.origin}): ep_count=${a.ep_count}, actual=${eps}`);
});
