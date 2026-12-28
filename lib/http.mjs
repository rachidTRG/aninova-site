// Tiny shared HTTP helpers for the harvest scripts (no I/O side effects beyond fetch + debug dump).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './db.mjs';

export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Fetch a URL with a browser User-Agent. Returns { status, ok, url, text, headers }. */
export async function fetchText(url, { timeout = 30000, headers = {} } = {}) {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout),
    headers: {
      'user-agent': UA,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'accept-language': 'ar,en;q=0.8',
      ...headers
    }
  });
  const text = await res.text();
  return { status: res.status, ok: res.ok, url: res.url || url, text, headers: res.headers };
}

/** Dump the first 3000 chars of a response body to debug/<name>.html (debug/ is git-ignored). */
export function dumpDebug(name, text) {
  const dir = path.join(ROOT, 'debug');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.html`);
  fs.writeFileSync(file, String(text == null ? '' : text).slice(0, 3000), 'utf8');
  return file;
}

/** Append one JSON line to debug/<name>.jsonl (debug/ is git-ignored). */
export function appendJsonl(name, obj) {
  const dir = path.join(ROOT, 'debug');
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(path.join(dir, `${name}.jsonl`), JSON.stringify(obj) + '\n', 'utf8');
}

export function intArg(value, fallback) {
  const n = Number.parseInt(String(value == null ? '' : value), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
