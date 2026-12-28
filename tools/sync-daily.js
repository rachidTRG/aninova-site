/* ANINOVA — manual daily sync: `npm run sync` (same job the running server does automatically). */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
  try { process.loadEnvFile(envPath); } catch (err) { console.warn('[sync] could not load .env:', err.message); }
}

const { runDailySync } = require('../server/sync');

runDailySync({ log: msg => console.log(msg) })
  .then(r => {
    console.log('[sync] summary:', JSON.stringify({
      added: r.added, refreshed: r.refreshed, schedule: r.schedule,
      aired24h: r.aired24h, next24h: r.next24h, animeTotal: r.animeTotal, updated: r.updated
    }));
    console.log('[sync] ok ✓');
  })
  .catch(err => {
    console.error('[sync] failed:', err.message);
    process.exit(1);
  });
