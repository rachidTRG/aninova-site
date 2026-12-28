/* ANINOVA — shared catalog loader/writer (reads data.js safely via vm, reloads when the file changes). */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

/* CATALOG_FILE lets deployments (e.g. Docker) keep the auto-updated catalog on a persistent volume. */
const DATA_FILE = process.env.CATALOG_FILE ? path.resolve(process.env.CATALOG_FILE) : path.join(__dirname, '..', 'data.js');
let cache = null;

function normalizeData(data) {
  const d = data && typeof data === 'object' ? data : {};
  return {
    schema: Number(d.schema) || 1,
    updated: String(d.updated || ''),
    syncedAt: d.syncedAt ? String(d.syncedAt) : '',
    source: String(d.source || ''),
    anime: d.anime && typeof d.anime === 'object' && !Array.isArray(d.anime) ? d.anime : {},
    schedule: Array.isArray(d.schedule) ? d.schedule : []
  };
}

function loadCatalog(force = false) {
  let stat;
  try { stat = fs.statSync(DATA_FILE); } catch (e) { stat = null; }
  if (cache && !force && stat && cache.mtimeMs === stat.mtimeMs && cache.size === stat.size) return cache;
  try {
    const code = fs.readFileSync(DATA_FILE, 'utf8');
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox, { timeout: 5000 });
    cache = normalizeData(sandbox.window.ANINOVA_DATA);
    cache.mtimeMs = stat ? stat.mtimeMs : 0;
    cache.size = stat ? stat.size : 0;
  } catch (err) {
    console.error('[catalog] could not read data.js:', err.message);
    if (!cache) cache = { schema: 2, updated: '', syncedAt: '', source: '', anime: {}, schedule: [], mtimeMs: 0, size: 0 };
  }
  return cache;
}

/* Atomic replacement so the running server never reads a half-written data.js. */
function writeCatalog(data, header) {
  const out = normalizeData(data);
  const json = JSON.stringify(out);
  const banner = header || `/* ANINOVA catalog data — last updated ${new Date().toISOString()} (auto-generated). Do not edit by hand. */\n`;
  const tmp = DATA_FILE + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, banner + 'window.ANINOVA_DATA = ' + json + ';\n', 'utf8');
  fs.renameSync(tmp, DATA_FILE);
  cache = null; /* force reload on next access */
  return loadCatalog(true);
}

function animeIds() {
  return new Set(Object.keys(loadCatalog().anime));
}

module.exports = { loadCatalog, writeCatalog, animeIds, DATA_FILE };
