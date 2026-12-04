import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';

const target = new URL(process.env.ACADEMY_STAGING_ORIGIN || 'https://dice-jones-academy.web.app');
assert(target.protocol === 'https:' && !target.username && !target.password &&
  target.pathname === '/' && !target.search && !target.hash, 'Set ACADEMY_STAGING_ORIGIN to an HTTPS origin.');
const { origin } = target;
const build = new URL('../dist/', import.meta.url);
const localHtml = await readFile(new URL('index.html', build), 'utf8').catch(error => {
  if (error.code === 'ENOENT') throw new Error('Build the Academy client before running the staging test.');
  throw error;
});

async function get(path, timeout = 20_000) {
  return fetch(origin + path, { cache: 'no-cache', redirect: 'error', signal: AbortSignal.timeout(timeout) });
}

async function waitForHealth() {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const health = await get('/api/health', 35_000);
      assert.equal(health.status, 200, 'Staging API health endpoint');
      assert.equal((await health.json()).ok, true, 'Staging API health response');
      return;
    } catch (error) {
      if (attempt === 3) throw error;
      await delay(2_000);
    }
  }
}

const home = await get('/');
assert.equal(home.status, 200, 'Staging homepage');
assert.equal(await home.text(), localHtml, 'Deployed homepage differs from the local client build.');
const assets = [...localHtml.matchAll(/(?:src|href)="\/(assets\/[a-zA-Z0-9._-]+\.(?:js|css))"/g)]
  .map(match => match[1]);
assert(assets.some(asset => asset.endsWith('.js')) && assets.some(asset => asset.endsWith('.css')),
  'The local build should reference a JavaScript and a CSS entry.');
for (const asset of assets) {
  const response = await get('/' + asset);
  assert.equal(response.status, 200, asset);
  const deployed = Buffer.from(await response.arrayBuffer());
  const local = await readFile(new URL(asset, build));
  assert(deployed.equals(local), 'Deployed asset differs from the local build: ' + asset);
  console.log('Verified ' + asset);
}

await waitForHealth();
for (const route of ['/api/instructor/stats', '/api/submissions']) {
  assert.equal((await get(route)).status, 401, 'Signed-out access to ' + route);
}
console.log('API health and sign-in requirements passed.');

const browser = await chromium.launch({
  channel: process.env.ACADEMY_BROWSER_CHANNEL || 'chrome',
  args: ['--disable-gpu', '--renderer-process-limit=2'],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 25_000 });
  await page.getByRole('link', { name: 'Open the free course', exact: true }).click();
  await page.locator('#starter-path').getByRole('link', { name: 'Start with HTML', exact: true }).click();
  await page.getByRole('textbox', { name: 'Your HTML code', exact: true }).waitFor();
  console.log('Mobile free course opened successfully on ' + origin + '.');
} finally {
  await browser.close();
}
