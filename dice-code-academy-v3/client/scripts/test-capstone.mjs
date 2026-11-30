import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';

const mongoose = createRequire(new URL('../../server/package.json', import.meta.url))('mongoose');
const Stripe = createRequire(new URL('../../server/package.json', import.meta.url))('stripe');
const temp = await mkdtemp(join(resolve(tmpdir()), 'academy-capstone-test-'));
const children = [];
let frontend, browser;

async function unusedPort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

function start(command, args, options) {
  const child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], ...options });
  const info = { child, failure: '' };
  children.push(info);
  child.on('error', error => { info.failure += error.message; });
  child.stderr.on('data', chunk => { info.failure = (info.failure + chunk).slice(-4000); });
  return info;
}

try {
  const mongoPort = await unusedPort();
  const dbPath = join(temp, 'mongo');
  await mkdir(dbPath);
  const mongo = start(process.env.ACADEMY_MONGOD || 'mongod', [
    '--dbpath', dbPath, '--bind_ip', '127.0.0.1', '--port', String(mongoPort),
  ]);
  const mongoUri = 'mongodb://127.0.0.1:' + mongoPort + '/capstone_test';
  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 8000 });
  } catch (error) {
    throw new Error('Could not start MongoDB. Set ACADEMY_MONGOD to the mongod executable. ' + mongo.failure, { cause: error });
  }

  const apiPort = await unusedPort();
  const apiOrigin = 'http://127.0.0.1:' + apiPort;
  const api = start(process.execPath, ['src/index.js'], {
    cwd: new URL('../../server/', import.meta.url),
    env: {
      ...process.env,
      DOTENV_CONFIG_PATH: join(temp, 'unused.env'),
      NODE_ENV: 'test',
      MONGODB_URI: mongoUri,
      JWT_SECRET: randomBytes(32).toString('hex'),
      PORT: String(apiPort),
      STRIPE_SECRET_KEY: 'sk_test_academy_capstone',
      STRIPE_WEBHOOK_SECRET: 'whsec_academy_capstone_test_secret',
    },
  });
  let ready = false;
  for (let attempt = 0; attempt < 60 && api.child.exitCode === null; attempt++) {
    ready = await fetch(apiOrigin + '/api/curriculum').then(response => response.ok).catch(() => false);
    if (ready) break;
    await delay(200);
  }
  assert(ready, 'Academy API did not start. ' + api.failure);

  const outDir = join(temp, 'dist');
  await build({ build: { outDir } });
  frontend = await preview({
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0, proxy: { '/api': apiOrigin } },
  });
  const url = 'http://127.0.0.1:' + frontend.httpServer.address().port;
  browser = await chromium.launch({
    channel: process.env.ACADEMY_BROWSER_CHANNEL || 'chrome',
    args: ['--no-proxy-server'],
  });

  async function register(name, viewport) {
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(10000);
    await page.route('https://**/*', route => route.abort());
    await page.request.get(url + '/api/health');
    const csrfToken = (await page.request.storageState()).cookies.find(cookie => cookie.name === 'academy_csrf')?.value;
    assert(csrfToken, 'API did not issue a CSRF token');
    const rejected = await page.request.post(url + '/api/auth/register', {
      data: { name, email: name.toLowerCase() + '@example.test', password: 'capstone-test-password' },
    });
    assert.equal(rejected.status(), 403, 'Registration without a CSRF header must be rejected');
    const response = await page.request.post(url + '/api/auth/register', {
      data: { name, email: name.toLowerCase() + '@example.test', password: 'capstone-test-password' },
      headers: { 'X-CSRF-Token': csrfToken },
    });
    assert(response.ok(), 'Could not register ' + name);
    return page;
  }

  async function mutate(page, method, path, data) {
    const csrfToken = (await page.request.storageState()).cookies.find(cookie => cookie.name === 'academy_csrf')?.value;
    assert(csrfToken, 'Browser session has no CSRF token');
    return page.request.fetch(url + path, {
      method,
      data,
      headers: { 'X-CSRF-Token': csrfToken },
    });
  }

  const student = await register('Student', { width: 390, height: 844 });
  const instructor = await register('Instructor', { width: 1280, height: 900 });
  await register('Mentored', { width: 390, height: 844 });
  const free = await register('Free', { width: 390, height: 844 });
  const downloadPath = '/api/lessons/week-8/starter';
  assert.equal((await fetch(url + downloadPath, { headers: { Connection: 'close' }, signal: AbortSignal.timeout(10000) })).status, 401);
  assert.equal((await student.request.get(url + downloadPath)).status(), 403);
  const users = mongoose.connection.collection('academyusers');
  const payments = mongoose.connection.collection('academypayments');
  const paymentCountBeforeUnconfiguredCheckout = await payments.countDocuments();
  const unavailableCheckout = await mutate(student, 'POST', '/api/payments/checkout', { plan: 'self' });
  assert.equal(unavailableCheckout.status(), 503);
  assert.deepEqual(await unavailableCheckout.json(), { error: 'Payments are not configured yet' });
  assert.equal(await payments.countDocuments(), paymentCountBeforeUnconfiguredCheckout, 'Unconfigured checkout must not create a pending payment');
  assert.equal((await users.updateOne({ email: 'instructor@example.test' }, { $set: { role: 'instructor' } })).modifiedCount, 1);
  assert.equal((await users.updateOne({ email: 'mentored@example.test' }, { $set: { plan: 'mentored' } })).modifiedCount, 1);

  async function enrollPilot(email, expectedExitCode) {
    const command = start(process.execPath, ['src/enroll-pilot.js', email], {
      cwd: new URL('../../server/', import.meta.url),
      env: { ...process.env, DOTENV_CONFIG_PATH: join(temp, 'unused.env'), MONGODB_URI: mongoUri },
    });
    const [exitCode] = await once(command.child, 'close');
    assert.equal(exitCode, expectedExitCode, command.failure);
  }

  await enrollPilot('missing@example.test', 1);
  await enrollPilot('instructor@example.test', 1);
  await enrollPilot('mentored@example.test', 0);
  assert.equal((await users.findOne({ email: 'mentored@example.test' })).plan, 'mentored');
  await enrollPilot(' STUDENT@example.test ', 0);
  await enrollPilot('student@example.test', 0);

  const webhookUser = await users.findOne({ email: 'free@example.test' });
  const pendingSession = {
    id: 'cs_test_delayed_success',
    payment_intent: 'pi_test_delayed_success',
    client_reference_id: String(webhookUser._id),
    metadata: { plan: 'self', paymentRequestId: 'request_delayed_success' },
  };
  await payments.insertOne({ sessionId: 'pending:request_delayed_success', requestId: 'request_delayed_success', user: webhookUser._id, plan: 'self', status: 'pending', createdAt: new Date(), updatedAt: new Date() });
  async function sendStripeEvent(type, object) {
    const payload = JSON.stringify({ id: 'evt_test_' + type.replaceAll('.', '_'), type, data: { object } });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_academy_capstone_test_secret' });
    return fetch(apiOrigin + '/api/payments/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signature },
      body: payload,
    });
  }
  assert((await sendStripeEvent('checkout.session.completed', { ...pendingSession, payment_status: 'unpaid' })).ok);
  assert.equal((await users.findOne({ email: 'free@example.test' })).plan, 'free');
  assert.equal((await payments.findOne({ sessionId: pendingSession.id })).status, 'pending');
  assert.equal((await payments.findOne({ requestId: 'request_delayed_success' })).sessionId, pendingSession.id, 'Webhook should link a pre-created payment request to its Stripe session');
  const successEvent = 'checkout.session.async_payment_succeeded';
  assert((await sendStripeEvent(successEvent, { ...pendingSession, payment_status: 'paid' })).ok);
  assert((await sendStripeEvent(successEvent, { ...pendingSession, payment_status: 'paid' })).ok);
  assert.equal((await users.findOne({ email: 'free@example.test' })).plan, 'self');
  assert.equal((await payments.findOne({ sessionId: pendingSession.id })).status, 'paid');
  assert.equal((await free.request.get(url + downloadPath)).status(), 200);

  const refundedCharge = { payment_intent: pendingSession.payment_intent, amount: 1000, amount_refunded: 400 };
  assert((await sendStripeEvent('charge.refunded', refundedCharge)).ok);
  assert.equal((await users.findOne({ email: 'free@example.test' })).plan, 'self', 'Partial refunds must preserve course access');
  assert.equal((await payments.findOne({ sessionId: pendingSession.id })).status, 'paid');
  assert((await sendStripeEvent('charge.refunded', { ...refundedCharge, amount_refunded: 1000 })).ok);
  assert.equal((await users.findOne({ email: 'free@example.test' })).plan, 'free');
  assert.equal((await payments.findOne({ sessionId: pendingSession.id })).status, 'refunded');
  assert.equal((await free.request.get(url + downloadPath)).status(), 403);
  assert((await sendStripeEvent(successEvent, { ...pendingSession, payment_status: 'paid' })).ok);
  assert.equal((await users.findOne({ email: 'free@example.test' })).plan, 'free', 'A retried success event must not restore refunded access');

  const failedSession = { ...pendingSession, id: 'cs_test_delayed_failure', metadata: { plan: 'mentored', paymentRequestId: 'request_delayed_failure' } };
  await payments.insertOne({ sessionId: 'pending:request_delayed_failure', requestId: 'request_delayed_failure', user: webhookUser._id, plan: 'mentored', status: 'pending', createdAt: new Date(), updatedAt: new Date() });
  assert((await sendStripeEvent('checkout.session.async_payment_failed', { ...failedSession, payment_status: 'unpaid' })).ok);
  assert.equal((await payments.findOne({ sessionId: failedSession.id })).status, 'failed');
  assert.equal((await users.findOne({ email: 'free@example.test' })).plan, 'free');
  console.log('Stripe webhook success, retry, failure, partial refund, and full refund handling passed.');

  await instructor.goto(url);
  await student.goto(url);
  const lessonPath = '/api/instructor/lessons';
  assert.equal((await fetch(url + lessonPath, { headers: { Connection: 'close' }, signal: AbortSignal.timeout(10000) })).status, 401);
  assert.equal((await student.request.get(url + lessonPath)).status(), 403);

  const lessonEditor = instructor.getByRole('region', { name: 'Supplemental lessons' });
  await lessonEditor.getByRole('combobox', { name: 'Week', exact: true }).selectOption('8');
  await lessonEditor.getByLabel('Lesson title').fill('Pilot accessibility checklist');
  await lessonEditor.getByLabel('Lesson content').fill('Check every control using the keyboard.');
  await lessonEditor.getByRole('button', { name: 'Create lesson' }).click();
  await lessonEditor.getByText('Draft saved.', { exact: true }).waitFor();
  const lessonId = await lessonEditor.getByLabel('Saved lesson').inputValue();
  assert.equal((await mutate(student, 'PUT', lessonPath + '/' + lessonId, {})).status(), 403);
  await student.reload();
  await student.locator('#course-week-8').waitFor();
  assert.equal(await student.getByText('Pilot accessibility checklist', { exact: true }).count(), 0);

  await instructor.reload();
  await lessonEditor.getByLabel('Saved lesson').selectOption(lessonId);
  assert.equal(await lessonEditor.getByLabel('Lesson content').inputValue(), 'Check every control using the keyboard.');
  await lessonEditor.getByLabel('Lesson title').fill('Capstone accessibility checklist');
  await lessonEditor.getByLabel('Publish for enrolled students').check();
  await lessonEditor.getByRole('button', { name: 'Save lesson changes' }).click();
  await lessonEditor.getByText('Published for enrolled students.', { exact: true }).waitFor();
  await student.reload();
  await student.locator('#course-week-8').waitFor();
  await student.getByText('Capstone accessibility checklist', { exact: true }).waitFor();

  await lessonEditor.getByLabel('Publish for enrolled students').uncheck();
  await lessonEditor.getByRole('button', { name: 'Save lesson changes' }).click();
  await lessonEditor.getByText('Draft saved.', { exact: true }).waitFor();
  await student.reload();
  await student.locator('#course-week-8').waitFor();
  assert.equal(await student.getByText('Capstone accessibility checklist', { exact: true }).count(), 0);
  assert.equal(await lessonEditor.getByLabel('Saved lesson').locator('option').count(), 2);

  console.log('Instructor lesson editing and student visibility passed.');

  for (let week = 1; week <= 7; week++) {
    assert((await mutate(student, 'PUT', '/api/progress/' + week, { completed: true })).ok());
  }
  await student.goto(url);
  await student.getByRole('link', { name: 'Open Week 8', exact: true }).click();
  const [download] = await Promise.all([
    student.waitForEvent('download', { timeout: 15000 }),
    student.getByRole('link', { name: 'Download the MERN task tracker starter' }).click(),
  ]);
  assert.deepEqual(await readFile(await download.path()), await readFile(new URL(
    '../../server/resources/week-8-mern-task-tracker.zip', import.meta.url,
  )));
  await student.getByRole('button', { name: 'Week 8 mark complete' }).click();
  const finish = student.getByRole('region', { name: 'All eight weeks complete' });
  await finish.getByRole('button', { name: 'Submit Week 8 capstone' }).click();
  const form = student.locator('.project-form');
  await form.getByRole('textbox', { name: /GitHub/ }).fill('https://example.test/capstone');
  await form.getByLabel('Notes').fill('First submission');
  await form.getByRole('button', { name: 'Submit project' }).click();
  await finish.getByRole('link', { name: 'View capstone submission' }).waitFor();

  await instructor.goto(url);
  const progressPath = '/api/instructor/student-progress';
  assert.equal((await fetch(url + progressPath, { headers: { Connection: 'close' }, signal: AbortSignal.timeout(10000) })).status, 401);
  assert.equal((await student.request.get(url + progressPath)).status(), 403);
  const progress = instructor.getByRole('region', { name: 'Enrolled student progress' });
  const studentProgress = progress.getByRole('listitem').filter({ hasText: 'student@example.test' });
  await studentProgress.getByText('8 of 8 weeks complete').waitFor();
  await progress.getByRole('listitem').filter({ hasText: 'mentored@example.test' }).getByText('0 of 8 weeks complete').waitFor();
  assert.equal(await progress.getByRole('listitem').count(), 2);
  assert((await mutate(student, 'PUT', '/api/progress/8', { completed: false })).ok());
  await progress.getByRole('button', { name: 'Refresh progress' }).click();
  await studentProgress.getByText('7 of 8 weeks complete').waitFor();
  assert((await mutate(student, 'PUT', '/api/progress/8', { completed: true })).ok());
  await instructor.getByLabel('Review week').selectOption('8');
  await instructor.getByLabel('Review status').selectOption('submitted');
  const review = instructor.getByRole('article').filter({ hasText: 'First submission' });
  await review.getByLabel('Feedback').fill('Add keyboard testing.');
  await review.getByRole('button', { name: 'Save review' }).click();
  await instructor.getByText('No submissions match these filters.').waitFor();

  await student.reload();
  await finish.getByRole('link', { name: 'Read capstone feedback' }).click();
  await student.getByText('Add keyboard testing.', { exact: false }).waitFor();
  await student.getByRole('button', { name: 'Start revision' }).click();
  await form.getByRole('textbox', { name: /GitHub/ }).fill('https://example.test/revised');
  await form.getByLabel('Notes').fill('Added keyboard testing');
  await form.getByRole('button', { name: 'Send revision' }).click();
  await finish.getByRole('link', { name: 'View capstone submission' }).waitFor();
  const revisionLink = finish.getByRole('link', { name: 'View capstone submission' });
  const revision = student.locator(await revisionLink.getAttribute('href'));
  await revision.getByRole('button', { name: 'Show previous submission' }).click();
  await revision.getByText('Add keyboard testing.', { exact: false }).waitFor();

  console.log('Capstone browser test passed, including supplemental lesson publishing and revision history.');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  try {
    await browser?.close();
    if (frontend) {
      frontend.httpServer.close();
      frontend.httpServer.closeAllConnections();
    }
    await mongoose.disconnect();
  } finally {
    for (const { child } of children.reverse()) {
      if (child.pid && child.exitCode === null && child.signalCode === null) {
        const closed = once(child, 'close');
        child.kill();
        await closed;
      }
    }
    await rm(temp, { recursive: true, force: true });
  }
}
