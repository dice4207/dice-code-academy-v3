import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

async function artifactBuild(directory) {
  const root = resolve(directory);
  const dist = join(root, 'dist');
  const commit = (await readFile(join(root, 'COMMIT'), 'utf8')).trim();
  assert(/^[a-f0-9]{40}$/.test(commit), 'The artifact COMMIT file must identify its source commit.');
  const manifest = (await readFile(join(root, 'SHA256SUMS'), 'utf8')).trimEnd();
  const checksums = new Map();
  for (const line of manifest.split(/\r?\n/)) {
    const entry = /^([a-f0-9]{64})  (dist\/[a-zA-Z0-9._/-]+)$/.exec(line);
    assert(entry && !entry[2].split('/').some(part => !part || part === '.' || part === '..'),
      'The artifact contains an invalid checksum entry.');
    const [, hash, name] = entry;
    assert(!checksums.has(name), 'The artifact checksum manifest repeats ' + name + '.');
    checksums.set(name, hash);
  }

  const entries = await readdir(dist, { withFileTypes: true, recursive: true });
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    assert(entry.isFile(), 'The artifact contains an unsupported file type.');
    const path = join(entry.parentPath, entry.name);
    const name = relative(root, path).split(sep).join('/');
    const hash = createHash('sha256').update(await readFile(path)).digest('hex');
    assert.equal(hash, checksums.get(name), 'Artifact checksum mismatch for ' + name + '.');
    checksums.delete(name);
  }
  assert.equal(checksums.size, 0, 'The artifact is missing files listed in its checksum manifest.');
  console.log('Verified the Hosting artifact from commit ' + commit + '.');
  return pathToFileURL(dist + sep);
}

const target = new URL(process.env.ACADEMY_STAGING_ORIGIN || 'https://dice-jones-academy.web.app');
assert(target.protocol === 'https:' && !target.username && !target.password &&
  target.pathname === '/' && !target.search && !target.hash, 'Set ACADEMY_STAGING_ORIGIN to an HTTPS origin.');
const { origin } = target;
const artifact = process.env.ACADEMY_STAGING_ARTIFACT;
const build = artifact ? await artifactBuild(artifact) : new URL('../dist/', import.meta.url);
const localHtml = await readFile(new URL('index.html', build), 'utf8').catch(error => {
  if (error.code === 'ENOENT') throw new Error(artifact
    ? 'The Hosting artifact is missing dist/index.html.'
    : 'Build the Academy client before running the staging test.');
  throw error;
});

async function get(path, timeout = 20_000) {
  return fetch(origin + path, { cache: 'no-cache', redirect: 'error', signal: AbortSignal.timeout(timeout) });
}

function normalizeLineEndings(text) {
  // Git checkouts on Windows and Linux can use different line endings for public text files.
  return text.replaceAll('\r\n', '\n');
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

  await page.goto(origin + '/#tracker-portfolio', { waitUntil: 'domcontentloaded', timeout: 25_000 });
  await page.waitForFunction(() => document.activeElement?.id === 'tracker-portfolio');
  const [readme] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Download README template', exact: true }).click(),
  ]);
  assert.equal(readme.suggestedFilename(), 'README.md');
  const expectedReadme = await readFile(new URL('learning-tracker-readme.md', build), 'utf8');
  const downloadedReadme = await readFile(await readme.path(), 'utf8');
  assert.equal(normalizeLineEndings(downloadedReadme), normalizeLineEndings(expectedReadme), 'Portfolio README differs from the build.');
  console.log('Portfolio shortcut and README download passed.');

  await page.goto(origin + '/#free-api-practice', { waitUntil: 'domcontentloaded', timeout: 25_000 });
  const apiPractice = page.locator('#free-api-practice');
  await apiPractice.getByText('Send a real request and read JSON', { exact: true }).click();
  const [quote] = await Promise.all([
    page.waitForResponse(origin + '/practice-quote.json'),
    apiPractice.getByRole('button', { name: 'Fetch quote JSON', exact: true }).click(),
  ]);
  assert.equal(quote.status(), 200, 'Week 4 JSON response status');
  const expectedQuote = await readFile(new URL('practice-quote.json', build), 'utf8');
  assert.equal(normalizeLineEndings(await quote.text()), normalizeLineEndings(expectedQuote), 'Week 4 JSON response differs from the build.');
  await apiPractice.getByText('HTTP 200. Quote received.', { exact: true }).waitFor();
  console.log('Week 4 live JSON request passed.');

  await apiPractice.getByRole('button', { name: 'Mark practice complete', exact: true }).click();
  await apiPractice.getByText('Practice marked complete.', { exact: true }).waitFor();
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 25_000 });
  await apiPractice.getByRole('button', { name: 'Mark practice incomplete', exact: true }).waitFor();
  await page.locator('#practice-progress').getByRole('link', { name: 'Resume practice at Week 5', exact: true }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'free-react-practice');
  console.log('Practice completion survived reload and resumed at Week 5.');
} finally {
  await browser.close();
}
