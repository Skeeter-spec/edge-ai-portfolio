#!/usr/bin/env node
/**
 * boot-probe.mjs — does each app's entry module actually RESOLVE?
 *
 * Why this exists (real incident, 2026-07-16): porting BenefitsBridge into this repo correctly
 * excluded the dev-only `screenshot-helpers.js`, but `app.js` still statically imported it. A dead
 * static import 404s in the browser and kills the ENTIRE module graph — the page renders nothing.
 * The app's own suite was 27/27 GREEN the whole time, because the tests import the verification
 * engine (citation.js) and never import app.js. A green suite on a dead page.
 *
 * This probe closes exactly that gap and nothing else. It does NOT test behaviour — the suites do
 * that. It answers one question: if a browser loaded this page, would the module graph resolve?
 *
 * Method: import the entry module in node behind a stub DOM, and read only the error CODE.
 *   ERR_MODULE_NOT_FOUND -> broken graph -> FAIL (this is the browser's 404)
 *   any other error      -> the graph resolved; it just wanted a real DOM -> PASS
 *
 * Usage:  node tools/boot-probe.mjs            # every app with a build/app.js
 *         node tools/boot-probe.mjs benefitsbridge
 * Exit 0 = every graph resolves. Exit 1 = at least one app would render a blank page.
 */
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function stubDom() {
  const el = new Proxy({}, {
    get: (_, k) => {
      if (k === 'classList') return new Proxy({}, { get: () => () => {} });
      if (k === 'style' || k === 'dataset') return {};
      if (k === 'children') return [];
      if (k === 'innerHTML' || k === 'textContent' || k === 'value') return '';
      return typeof k === 'string' ? () => el : undefined;
    },
    set: () => true,
  });
  globalThis.document = {
    getElementById: () => el, querySelector: () => el, querySelectorAll: () => [],
    createElement: () => el, addEventListener: () => {}, removeEventListener: () => {},
    readyState: 'loading', body: el, documentElement: el,
  };
  globalThis.window = {
    addEventListener: () => {}, removeEventListener: () => {},
    location: { search: '', href: '' },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  // navigator is getter-only on modern node — define it, don't assign it, or the probe crashes
  // and exits 1 on EVERY app, which reads exactly like "the control fired". (Caught 2026-07-16 by
  // the negative case: a clean tree also exited 1. A check that fires on everything is not a check.)
  if (!('language' in (globalThis.navigator || {}))) {
    try { Object.defineProperty(globalThis, 'navigator', { value: { language: 'en' }, configurable: true }); }
    catch { /* node already provides one; fine */ }
  }
  globalThis.fetch = async () => { throw new Error('boot-probe: no network'); };
}

const apps = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(ROOT, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(ROOT, d.name, 'build', 'app.js')))
      .map((d) => d.name)
      .sort();

if (!apps.length) { console.error('boot-probe: no apps with build/app.js found'); process.exit(1); }

stubDom();
let failed = 0;
for (const app of apps) {
  const entry = join(ROOT, app, 'build', 'app.js');
  if (!existsSync(entry)) { console.log(`  ✗ ${app.padEnd(16)} no build/app.js`); failed++; continue; }
  try {
    await import(pathToFileURL(entry).href + `?t=${failed}-${app}`);
    console.log(`  ✓ ${app.padEnd(16)} module graph resolves`);
  } catch (err) {
    if (err && err.code === 'ERR_MODULE_NOT_FOUND') {
      const missing = (String(err.message).match(/Cannot find module '([^']+)'/) || [, '?'])[1];
      console.log(`  ✗ ${app.padEnd(16)} DEAD IMPORT -> ${missing.replace(ROOT, '.')}`);
      console.log(`      This 404s in the browser and renders a BLANK PAGE. Tests cannot see it.`);
      failed++;
    } else {
      console.log(`  ✓ ${app.padEnd(16)} module graph resolves (DOM/runtime error only, expected)`);
    }
  }
}

console.log(failed ? `\nboot-probe: ${failed} app(s) would render a blank page.` : `\nboot-probe: all ${apps.length} entry graphs resolve.`);
process.exit(failed ? 1 : 0);
