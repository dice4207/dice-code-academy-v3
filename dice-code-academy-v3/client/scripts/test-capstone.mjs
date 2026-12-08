import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import { taskFlowLabs } from '../src/taskFlowLabs.js';
import { autogradeUpdate, createProjectChecker } from '../../server/src/project-autograde.js';

const mongoose = createRequire(new URL('../../server/package.json', import.meta.url))('mongoose');
const Stripe = createRequire(new URL('../../server/package.json', import.meta.url))('stripe');
const suppliedMongoPort = process.env.ACADEMY_TEST_MONGO_PORT;
if (suppliedMongoPort && (!/^\d+$/.test(suppliedMongoPort) || Number(suppliedMongoPort) < 1 || Number(suppliedMongoPort) > 65535)) {
  throw new Error('ACADEMY_TEST_MONGO_PORT must be a valid local TCP port.');
}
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
  const mongoPort = suppliedMongoPort || await unusedPort();
  let mongo;
  if (!suppliedMongoPort) {
    const dbPath = join(temp, 'mongo');
    await mkdir(dbPath);
    mongo = start(process.env.ACADEMY_MONGOD || 'mongod', [
      '--dbpath', dbPath, '--bind_ip', '127.0.0.1', '--port', String(mongoPort),
      '--wiredTigerCacheSizeGB', '0.25',
    ]);
  }
  const mongoDatabase = 'capstone_test_' + randomBytes(8).toString('hex');
  const mongoUri = 'mongodb://127.0.0.1:' + mongoPort + '/' + mongoDatabase;
  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 8000 });
  } catch (error) {
    const message = mongo ? 'Could not start MongoDB. Set ACADEMY_MONGOD to the mongod executable. ' + mongo.failure :
      'Could not connect to MongoDB on local test port ' + mongoPort + '.';
    throw new Error(message, { cause: error });
  }

  const apiPort = await unusedPort();
  const frontendPort = await unusedPort();
  const emailOutbox = join(temp, 'email');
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
      PUBLIC_URL: 'http://127.0.0.1:' + frontendPort,
      ACADEMY_EMAIL_OUTBOX: emailOutbox,
      SENDGRID_API_KEY: '',
      STRIPE_SECRET_KEY: '',
      STRIPE_WEBHOOK_SECRET: 'whsec_academy_capstone_test_secret',
      ACADEMY_PUBLIC_ENROLLMENT_ENABLED: 'false',
    },
  });
  let ready = false;
  for (let attempt = 0; attempt < 60 && api.child.exitCode === null; attempt++) {
    ready = await fetch(apiOrigin + '/api/curriculum').then(response => response.ok).catch(() => false);
    if (ready) break;
    await delay(200);
  }
  assert(ready, 'Academy API did not start. ' + api.failure);

  const outDir = process.env.ACADEMY_TEST_EXPORT_BUILD === '1'
    ? fileURLToPath(new URL('../dist/', import.meta.url))
    : join(temp, 'dist');
  await build({ build: { outDir } });
  frontend = await preview({
    build: { outDir },
    preview: { host: '127.0.0.1', port: frontendPort, strictPort: true, proxy: { '/api': apiOrigin } },
  });
  const url = 'http://127.0.0.1:' + frontend.httpServer.address().port;
  browser = await chromium.launch({
    channel: process.env.ACADEMY_BROWSER_CHANNEL || 'chrome',
    args: ['--no-proxy-server', '--disable-gpu', '--renderer-process-limit=2'],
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
    const credentials = { email: name.toLowerCase() + '@example.test', password: 'capstone-test-password' };
    if (name === 'Student') {
      await page.clock.install();
      await page.goto(url + '/#account');
      await page.getByRole('button', { name: /New here/ }).click();
      await page.getByLabel('Your name').fill(name);
      await page.getByLabel('Email', { exact: true }).fill(credentials.email);
      await page.getByLabel('Password', { exact: true }).fill(credentials.password);
      await page.getByRole('button', { name: 'Create account', exact: true }).press('Enter');
      await page.getByText('Check your email for a verification link.', { exact: false }).waitFor();
      assert(await page.getByRole('button', { name: /^Resend available in \d+s$/ }).isDisabled());
    } else {
      const response = await mutate(page, 'POST', '/api/auth/register', { name, ...credentials });
      assert.equal(response.status(), 202, 'Could not register ' + name);
    }
    const linkFor = async () => {
      const messages = await Promise.all((await readdir(emailOutbox)).map(async file =>
        JSON.parse(await readFile(join(emailOutbox, file), 'utf8'))));
      return messages.filter(message => message.to === credentials.email).map(message => message.link);
    };
    const [link] = await linkFor();
    assert(link, 'No verification message for ' + name);
    if (name === 'Student') {
      assert.equal((await mutate(page, 'POST', '/api/auth/login', credentials)).status(), 403);
      assert.equal((await page.request.get(url + '/api/progress')).status(), 401);
      assert.equal((await mutate(page, 'POST', '/api/auth/resend-verification', credentials)).status(), 429);
      await mongoose.connection.collection('academyusers').updateOne({ email: credentials.email }, { $set: {
        emailVerificationSentAt: new Date(0), emailVerificationExpiresAt: new Date(0),
      } });
      const expired = await mutate(page, 'POST', '/api/auth/verify-email', {
        token: new URL(link).hash.split('/').at(-1), password: credentials.password,
      });
      assert.equal(expired.status(), 400);
      await page.clock.fastForward(61000);
      await Promise.all([
        page.waitForResponse(response => response.url().endsWith('/api/auth/resend-verification') && response.status() === 202),
        page.getByRole('button', { name: 'Resend verification email', exact: true }).click(),
      ]);
      const freshLink = (await linkFor()).find(candidate => candidate !== link);
      assert(freshLink, 'Resend did not create a new link');
      assert.equal(new URL(freshLink).origin, url);
      await page.goto(freshLink);
      assert.equal((await mutate(page, 'POST', '/api/auth/login', credentials)).status(), 403);
      await page.getByLabel('Academy password', { exact: true }).fill('wrong-password');
      await page.getByRole('button', { name: 'Verify email', exact: true }).click();
      await page.getByText('Incorrect Academy password', { exact: true }).waitFor();
      await page.getByLabel('Academy password', { exact: true }).fill(credentials.password);
      await page.getByRole('button', { name: 'Verify email', exact: true }).click();
      await page.getByText('Email verified. You can now sign in.', { exact: true }).waitFor();
      const reused = await mutate(page, 'POST', '/api/auth/verify-email', {
        token: new URL(freshLink).hash.split('/').at(-1), password: credentials.password,
      });
      assert.equal(reused.status(), 400);
      await page.getByRole('link', { name: 'Go to sign in' }).click();
      assert.equal(await page.getByLabel('Email', { exact: true }).inputValue(), credentials.email);
      await page.waitForFunction(() => document.activeElement?.id === 'academy-password');
    } else {
      const verified = await mutate(page, 'POST', '/api/auth/verify-email', {
        token: new URL(link).hash.split('/').at(-1), password: credentials.password,
      });
      assert.equal(verified.status(), 200);
    }
    const login = await mutate(page, 'POST', '/api/auth/login', credentials);
    assert.equal(login.status(), 200, 'Could not sign in after verifying ' + name);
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
  const mentored = await register('Mentored', { width: 390, height: 844 });
  const free = await register('Free', { width: 390, height: 844 });
  const downloadPath = '/api/lessons/week-8/starter';
  const checklistPath = '/api/progress/week-8/checklist';
  const weekSevenChecklistPath = '/api/progress/week-7/checklist';
  assert.equal((await free.request.get(url + checklistPath)).status(), 403);
  assert.equal((await free.request.get(url + weekSevenChecklistPath)).status(), 403);
  assert.equal((await fetch(url + downloadPath, { headers: { Connection: 'close' }, signal: AbortSignal.timeout(10000) })).status, 401);
  assert.equal((await student.request.get(url + downloadPath)).status(), 403);
  const users = mongoose.connection.collection('academyusers');
  const payments = mongoose.connection.collection('academypayments');
  const paymentCountBeforeUnconfiguredCheckout = await payments.countDocuments();
  const unavailableCheckout = await mutate(student, 'POST', '/api/payments/checkout', { plan: 'self' });
  assert.equal(unavailableCheckout.status(), 403);
  assert.deepEqual(await (await student.request.get(url + '/api/enrollment-status')).json(),
    { open: false, checkoutAvailable: false });
  assert.equal((await mutate(student, 'POST', '/api/cohort-applications', {})).status(), 403);
  await free.goto(url + '/#enroll');
  await free.getByRole('heading', { name: 'Public enrollment is closed' }).waitFor();
  await free.goto(url + '/#pricing');
  await free.locator('#pricing').getByText(/Public enrollment is closed/).waitFor();
  assert.equal(await free.locator('#pricing').getByRole('button', { name: /^Enroll/ }).count(), 0);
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

  const cohortPath = '/api/instructor/cohorts';
  assert.equal((await fetch(url + cohortPath, { headers: { Connection: 'close' }, signal: AbortSignal.timeout(10000) })).status, 401);
  assert.equal((await student.request.get(url + cohortPath)).status(), 403);
  const agenda = instructor.getByRole('region', { name: 'Weekly teaching agenda' });
  await agenda.getByLabel('Week of').fill('2030-02-25');
  const firstCohort = await mutate(instructor, 'POST', cohortPath, {
    name: 'January beginners', startDate: '2030-01-07', meetingUrl: 'https://example.test/first-workshop',
  });
  assert.equal(firstCohort.status(), 201);
  const scheduleForm = instructor.locator('form').filter({ has: instructor.getByRole('button', { name: 'Create cohort' }) });
  await scheduleForm.getByLabel('Cohort name').fill('February beginners');
  await scheduleForm.getByLabel('Start date').fill('2030-02-25');
  await scheduleForm.getByRole('button', { name: 'Create cohort' }).click();
  const januaryRow = agenda.getByRole('row', { name: /January beginners/ });
  const februaryRow = agenda.getByRole('row', { name: /February beginners/ });
  await januaryRow.getByRole('link', { name: 'Open Week 8 lab' }).waitFor();
  await februaryRow.getByRole('link', { name: 'Open Week 1 lab' }).waitFor();
  assert.equal(await januaryRow.getByRole('link', { name: 'Open meeting link' }).getAttribute('href'), 'https://example.test/first-workshop');
  const listedCohorts = await (await student.request.get(url + '/api/cohorts')).json();
  assert.equal(listedCohorts.find(cohort => cohort.name === 'January beginners').meetingUrl, undefined);
  await agenda.getByRole('button', { name: 'Next week' }).click();
  await februaryRow.getByRole('link', { name: 'Open Week 2 lab' }).waitFor();
  assert.equal(await januaryRow.count(), 0);
  console.log('Teaching agenda showed overlapping cohort weeks, private links, and completed cohort rollover.');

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

  const secondLesson = student.locator('#course-week-1 .roadmap-lessons a').nth(1);
  const secondLessonHref = await secondLesson.getAttribute('href');
  await secondLesson.click();
  await student.getByRole('link', { name: 'Back to Week 1', exact: true }).click();
  await student.reload();
  const resumeLesson = student.getByRole('link', { name: /^Resume lesson:/ });
  assert.equal(await resumeLesson.getAttribute('href'), secondLessonHref);
  await resumeLesson.click();
  await student.waitForURL(url + '/' + secondLessonHref);
  await student.getByRole('link', { name: 'Back to Week 1', exact: true }).click();

  for (let week = 1; week <= 7; week++) {
    assert((await mutate(student, 'PUT', '/api/progress/' + week, { completed: true })).ok());
  }
  await student.locator('#course-week-1 .roadmap-lessons a').last().click();
  const lessonNavigation = student.getByRole('navigation', { name: 'Lesson navigation' });
  const nextWeekLesson = await lessonNavigation.getByRole('link', { name: /^Next lesson/ }).getAttribute('href');
  await lessonNavigation.getByRole('link', { name: 'Week 1 lab and rubric' }).click();
  await student.waitForURL('**/#lesson/week-1-lab');
  const contactLab = student.getByRole('region', { name: 'Fix the contact form' });
  const checkContact = contactLab.getByRole('button', { name: 'Check with sample' });
  const contactStatus = contactLab.getByRole('status');
  await checkContact.click();
  await contactStatus.getByText(/label is disconnected/).waitFor();
  await contactLab.getByLabel('Label for value').selectOption('portfolio-email');
  await contactLab.locator('label[for="portfolio-email"]').click();
  const contactEmail = contactLab.getByRole('textbox', { name: 'Email', exact: true });
  assert(await contactEmail.evaluate(input => document.activeElement === input));
  await checkContact.click();
  await contactStatus.getByText(/field accepts the invalid sample/).waitFor();
  await contactLab.getByLabel('Input type value').selectOption('email');
  await checkContact.click();
  await contactStatus.getByText(/Both checks passed/).waitFor();
  assert(await contactEmail.evaluate(input => input.validity.typeMismatch));
  await contactLab.getByLabel('Input type value').selectOption('text');
  assert.equal(await contactStatus.textContent(), '');
  console.log('Week 1 contact form lab passed label focus, email validation, and feedback checks.');

  const weekOneProgress = student.getByRole('region', { name: 'Week 1 course progress' });
  const firstPortfolioStep = student.getByRole('checkbox', { name: 'Set up and clone', exact: true });
  await firstPortfolioStep.click();
  await student.getByText('1 of 5 items checked', { exact: true }).waitFor();
  await weekOneProgress.getByRole('button', { name: 'Mark Week 1 incomplete' }).click();
  await weekOneProgress.getByText('Week marked incomplete.', { exact: true }).waitFor();
  await student.reload();
  await student.getByText('1 of 5 items checked', { exact: true }).waitFor();
  assert(await firstPortfolioStep.isChecked());
  await weekOneProgress.getByRole('button', { name: 'Mark Week 1 complete' }).click();
  await weekOneProgress.getByText('Week marked complete.', { exact: true }).waitFor();
  await student.getByRole('link', { name: 'Back to Week 1', exact: true }).click();
  const weekOneComplete = student.locator('#course-week-1').getByRole('button', { name: 'Week 1 complete', exact: true });
  await weekOneComplete.waitFor();
  assert.equal(await weekOneComplete.getAttribute('aria-pressed'), 'true');
  const portfolioMeter = student.locator('#course-week-1').getByRole('progressbar', { name: '1 of 5 lab checklist items checked' });
  assert.equal(await portfolioMeter.getAttribute('value'), '1');
  await student.locator('#course-week-1').getByRole('link', { name: 'Week 1 portfolio lab and rubric' }).click();

  const continueWeek = student.getByRole('navigation', { name: 'Continue the course' })
    .getByRole('link', { name: 'Continue to Week 2' });
  await student.locator('a[href="' + nextWeekLesson + '"]').and(continueWeek).click();
  await student.waitForURL(url + '/' + nextWeekLesson);
  await student.waitForFunction(() => document.activeElement?.tagName === 'H1');
  await student.goto(url + '/#lesson/week-2-lab');
  const gridLab = student.getByRole('region', { name: 'Find the grid breakpoint', exact: true });
  const previewWidth = gridLab.getByRole('combobox', { name: 'Preview width', exact: true });
  const gridBreakpoint = gridLab.getByRole('combobox', { name: 'Two-column breakpoint', exact: true });
  const gridFrame = gridLab.frameLocator('iframe[title="Task grid preview"]');
  const taskGrid = gridFrame.locator('.task-grid');
  await gridFrame.getByText('One column', { exact: true }).waitFor();
  assert.deepEqual(await taskGrid.evaluate(element => ({
    width: window.innerWidth, columns: getComputedStyle(element).gridTemplateColumns.split(' ').length,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  })), { width: 320, columns: 1, overflow: false });
  await previewWidth.selectOption('1024');
  await gridFrame.getByText('Two columns', { exact: true }).waitFor();
  assert.deepEqual(await taskGrid.evaluate(element => ({
    width: window.innerWidth, columns: getComputedStyle(element).gridTemplateColumns.split(' ').length,
  })), { width: 1024, columns: 2 });
  await previewWidth.selectOption('640');
  await gridFrame.getByText('One column', { exact: true }).waitFor();
  await gridBreakpoint.selectOption('640');
  await gridFrame.getByText('Two columns', { exact: true }).waitFor();
  assert.deepEqual(await taskGrid.evaluate(element => ({
    width: window.innerWidth, columns: getComputedStyle(element).gridTemplateColumns.split(' ').length,
  })), { width: 640, columns: 2 });
  await gridLab.getByText('Show the CSS', { exact: true }).click();
  await gridLab.getByText(/@media \(min-width: 640px\)/).waitFor();
  console.log('Week 2 responsive grid lab passed real viewport, breakpoint, and overflow checks.');

  await student.goto(url + '/#lesson/week-3-lab');
  const functionLab = student.getByRole('region', { name: 'Predict the task function', exact: true });
  const practiceFunction = functionLab.getByRole('combobox', { name: 'Practice function', exact: true });
  const functionPrediction = functionLab.getByRole('combobox', { name: /^(How many|What number)/ });
  const runFunction = functionLab.getByRole('button', { name: 'Run function', exact: true });
  const originalTasks = functionLab.getByRole('region', { name: 'Original tasks', exact: true }).locator('pre');
  const functionOutput = functionLab.getByRole('region', { name: 'Returned value', exact: true }).locator('pre');
  const originalSnapshot = await originalTasks.textContent();
  assert(await runFunction.isDisabled());
  await functionPrediction.selectOption('2');
  await runFunction.click();
  await functionLab.getByRole('status').getByText(/Compare your prediction/).waitFor();
  assert.equal(JSON.parse(await functionOutput.textContent()).length, 3);
  await functionPrediction.selectOption('3');
  await runFunction.click();
  await functionLab.getByRole('status').getByText(/^Correct.*Array spread/).waitFor();
  await practiceFunction.selectOption('1');
  assert(await runFunction.isDisabled());
  await functionPrediction.selectOption('1');
  await runFunction.click();
  assert.deepEqual(JSON.parse(await functionOutput.textContent()).map(task => task.status), ['done']);
  await practiceFunction.selectOption('2');
  await functionPrediction.selectOption('2');
  await runFunction.click();
  assert(JSON.parse(await functionOutput.textContent()).every(task => task.status === 'done'));
  await practiceFunction.selectOption('3');
  await functionPrediction.selectOption('1');
  await runFunction.click();
  assert.deepEqual(JSON.parse(await functionOutput.textContent()), { total: 2, todo: 1, done: 1 });
  assert.equal(await originalTasks.textContent(), originalSnapshot);
  console.log('Week 3 task functions lab passed predictions, return values, and input preservation.');

  await student.goto(url + '/#lesson/week-4-lab');
  const quoteLab = student.getByRole('region', { name: 'Follow an async quote request', exact: true });
  const quoteScenario = quoteLab.getByRole('combobox', { name: 'Quote scenario', exact: true });
  const fetchQuote = quoteLab.getByRole('button', { name: 'Fetch quote', exact: true });
  const quoteStatus = quoteLab.getByRole('status');
  await fetchQuote.click();
  await quoteStatus.getByText('Loading quote…', { exact: true }).waitFor();
  assert(await quoteLab.getByRole('button', { name: 'Fetching quote…', exact: true }).isDisabled());
  assert(await quoteScenario.isDisabled());
  await quoteStatus.getByText(/^200 OK/).waitFor();
  await quoteScenario.selectOption('retry');
  await fetchQuote.click();
  await quoteStatus.getByText(/^503 Service Unavailable/).waitFor();
  await quoteLab.getByRole('button', { name: 'Retry quote', exact: true }).click();
  await quoteStatus.getByText(/^200 OK/).waitFor();
  await fetchQuote.click();
  await quoteStatus.getByText('Loading quote…', { exact: true }).waitFor();
  await quoteLab.getByRole('button', { name: 'Reset quote exercise', exact: true }).click();
  await student.clock.fastForward(1_500);
  await quoteStatus.getByText('Ready to fetch a quote.', { exact: true }).waitFor();
  assert.equal(await quoteScenario.inputValue(), 'success');
  console.log('Week 4 async quote lab passed loading, failure, retry, and reset checks.');

  await student.goto(url + '/#lesson/week-5-lab');
  const stateLab = student.getByRole('region', { name: 'Follow React state', exact: true });
  const renderedTasks = stateLab.getByRole('region', { name: 'Rendered tasks', exact: true });
  const stateSnapshot = stateLab.getByRole('region', { name: 'React state', exact: true }).locator('pre');
  const stateFilter = renderedTasks.getByRole('combobox', { name: 'Filter rendered tasks', exact: true });
  await renderedTasks.getByRole('button', { name: 'Complete task', exact: true }).click();
  await renderedTasks.getByText('Completed', { exact: true }).waitFor();
  await stateFilter.selectOption('todo');
  await renderedTasks.getByText('No tasks match this filter.', { exact: true }).waitFor();
  assert.equal(JSON.parse(await stateSnapshot.textContent())[0].status, 'done');
  const newReactTask = stateLab.getByLabel('New React practice task', { exact: true });
  await newReactTask.fill('   ');
  await stateLab.getByRole('button', { name: 'Add task', exact: true }).click();
  await stateLab.getByRole('alert').filter({ hasText: 'Enter a task title.' }).waitFor();
  await newReactTask.fill('Practice React state');
  await stateLab.getByRole('button', { name: 'Add task', exact: true }).click();
  await renderedTasks.getByText('Practice React state', { exact: true }).waitFor();
  assert.equal(JSON.parse(await stateSnapshot.textContent()).length, 2);
  await stateFilter.selectOption('done');
  await renderedTasks.getByText('Build a React task card', { exact: true }).waitFor();
  assert.equal(await renderedTasks.getByText('Practice React state', { exact: true }).count(), 0);
  await stateLab.getByRole('button', { name: 'Reset state lab', exact: true }).click();
  assert.equal(await stateFilter.inputValue(), 'all');
  assert.deepEqual(JSON.parse(await stateSnapshot.textContent()), [{ id: 'demo', title: 'Build a React task card', status: 'todo' }]);
  console.log('Week 5 React state lab passed task updates, filtering, and reset.');

  await student.goto(url + '/#lesson/week-6-lab');
  const playground = student.getByRole('region', { name: 'TaskFlow API playground', exact: true });
  const sendApiRequest = playground.getByRole('button', { name: 'Send request', exact: true });
  const apiMethod = playground.getByRole('combobox', { name: 'HTTP method', exact: true });
  const apiPath = playground.getByLabel('Request path', { exact: true });
  const apiBody = playground.getByLabel('JSON body', { exact: true });
  const apiResponse = playground.getByRole('status');
  const apiResponseBody = apiResponse.locator('pre');
  await sendApiRequest.click();
  await apiResponse.getByText('200 OK', { exact: true }).waitFor();
  assert.equal(JSON.parse(await apiResponseBody.textContent())[0].id, 'task-1');
  await apiMethod.selectOption('POST');
  await apiBody.fill('{"title":}');
  await sendApiRequest.click();
  await apiResponse.getByText('400 Bad Request', { exact: true }).waitFor();
  await apiResponse.getByText(/Invalid JSON/).waitFor();
  await apiBody.fill('{"title":"Practice HTTP methods"}');
  await sendApiRequest.click();
  await apiResponse.getByText('201 Created', { exact: true }).waitFor();
  const createdTask = JSON.parse(await apiResponseBody.textContent());
  assert.equal(createdTask.title, 'Practice HTTP methods');
  assert.equal(createdTask.status, 'todo');
  await apiMethod.selectOption('PATCH');
  await sendApiRequest.click();
  await apiResponse.getByText('404 Not Found', { exact: true }).waitFor();
  await apiPath.fill('/api/tasks/' + createdTask.id);
  await sendApiRequest.click();
  await apiResponse.getByText('200 OK', { exact: true }).waitFor();
  assert.equal(JSON.parse(await apiResponseBody.textContent()).status, 'done');
  await apiMethod.selectOption('DELETE');
  await sendApiRequest.click();
  await apiResponse.getByText('204 No Content', { exact: true }).waitFor();
  assert.equal(await apiResponseBody.count(), 0);
  await apiMethod.selectOption('GET');
  await apiPath.fill('/api/tasks');
  await sendApiRequest.click();
  await apiResponse.getByText('200 OK', { exact: true }).waitFor();
  assert.deepEqual(JSON.parse(await apiResponseBody.textContent()).map(task => task.id), ['task-1']);
  await apiMethod.selectOption('DELETE');
  await apiPath.fill('/api/tasks/task-1');
  await sendApiRequest.click();
  await apiResponse.getByText('204 No Content', { exact: true }).waitFor();
  await playground.getByRole('button', { name: 'Reset playground', exact: true }).click();
  assert.equal(await apiMethod.inputValue(), 'GET');
  assert.equal(await apiPath.inputValue(), '/api/tasks');
  await sendApiRequest.click();
  await apiResponse.getByText('200 OK', { exact: true }).waitFor();
  assert.equal(JSON.parse(await apiResponseBody.textContent())[0].id, 'task-1');
  console.log('Week 6 API playground passed its request, validation, and reset checks.');

  await student.goto(url + '/#lesson/week-7-lab');
  const weekSevenCheck = student.locator('.lab-checklist').getByRole('checkbox').first();
  await weekSevenCheck.click();
  const weekSevenCount = `1 of ${taskFlowLabs[7].checks.length} items checked`;
  await student.getByText(weekSevenCount, { exact: true }).waitFor();
  assert(!(await mutate(student, 'PATCH', weekSevenChecklistPath, {
    action: 'toggle', check: taskFlowLabs[8].checks[0], checked: true,
  })).ok(), 'The Week 7 checklist accepted a Week 8 item');
  await student.reload();
  await student.getByText(weekSevenCount, { exact: true }).waitFor();
  assert(await weekSevenCheck.isChecked());
  const persistence = student.getByRole('region', { name: 'Which tasks survive a restart?', exact: true });
  const memoryStore = persistence.getByRole('region', { name: 'In-memory API', exact: true });
  const mongoStore = persistence.getByRole('region', { name: 'MongoDB-backed API', exact: true });
  const practiceTitle = persistence.getByLabel('Practice task title', { exact: true });
  const saveBoth = persistence.getByRole('button', { name: 'Save in both APIs', exact: true });
  const restartServers = persistence.getByRole('button', { name: 'Restart both servers', exact: true });
  const prediction = persistence.getByRole('combobox', { name: 'Your prediction', exact: true });
  assert(await restartServers.isDisabled());
  await practiceTitle.fill('   ');
  await saveBoth.click();
  await persistence.getByRole('alert').filter({ hasText: 'Enter a title with 1–120 characters.' }).waitFor();
  await practiceTitle.fill('Keep this task after restart');
  await persistence.getByRole('combobox', { name: 'Task priority', exact: true }).selectOption('high');
  await saveBoth.click();
  await memoryStore.getByText('Keep this task after restart', { exact: true }).waitFor();
  await mongoStore.getByText('Keep this task after restart', { exact: true }).waitFor();
  assert.match(await mongoStore.getByRole('listitem').textContent(), /high priority/);
  assert(await restartServers.isDisabled());
  await prediction.selectOption('both');
  await restartServers.click();
  await persistence.getByRole('status').getByText(/Compare the two lists/).waitFor();
  await memoryStore.getByText('No saved tasks.', { exact: true }).waitFor();
  await mongoStore.getByText('Keep this task after restart', { exact: true }).waitFor();
  await practiceTitle.fill('Try the correct prediction');
  await saveBoth.click();
  await prediction.selectOption('database');
  await restartServers.click();
  await persistence.getByRole('status').getByText(/^Correct\./).waitFor();
  await memoryStore.getByText('No saved tasks.', { exact: true }).waitFor();
  assert.equal(await mongoStore.getByRole('listitem').count(), 2);
  await persistence.getByRole('button', { name: 'Reset exercise', exact: true }).click();
  await mongoStore.getByText('No saved tasks.', { exact: true }).waitFor();
  assert(await restartServers.isDisabled());
  console.log('Week 7 persistence lab passed validation, restart predictions, and reset.');

  await student.setViewportSize({ width: 320, height: 640 });
  await student.getByRole('link', { name: 'Open Week 7 project submission form', exact: true }).click();
  await student.waitForURL('**/#submit-week-7');
  await student.waitForFunction(() => document.activeElement?.id === 'project-url');
  const narrowForm = student.locator('.project-form');
  assert.equal(await narrowForm.getByLabel('Week', { exact: true }).inputValue(), '7');
  const narrowLayout = await narrowForm.evaluate(form => {
    const input = form.querySelector('#project-url');
    const field = input.getBoundingClientRect();
    const bounds = form.getBoundingClientRect();
    return {
      formFits: bounds.left >= 0 && bounds.right <= window.innerWidth,
      inputFits: field.left >= 0 && field.right <= window.innerWidth,
      inputIsUnobstructed: document.elementFromPoint(field.x + field.width / 2, field.y + field.height / 2) === input,
    };
  });
  assert.deepEqual(narrowLayout, { formFits: true, inputFits: true, inputIsUnobstructed: true });
  await student.setViewportSize({ width: 390, height: 844 });
  await student.goto(url + '/#lesson/week-1-lab');
  await student.getByRole('link', { name: 'Open Week 1 project submission form', exact: true }).click();
  await student.waitForURL('**/#submit-week-1');
  await student.waitForFunction(() => document.activeElement?.id === 'project-url');
  assert.equal(await student.locator('.project-form').getByLabel('Week', { exact: true }).inputValue(), '1');

  await student.goto(url);
  const projectProgress = student.getByRole('region', { name: 'Weekly project progress' });
  await projectProgress.getByText(/^0 of 8 weeks submitted/).waitFor();
  const certificateRequirements = projectProgress.locator('details');
  await certificateRequirements.getByText('Certificate requirements', { exact: true }).click();
  const capstoneRequirement = certificateRequirements.getByRole('listitem').filter({
    has: student.getByRole('link', { name: 'Week 8', exact: true }),
  });
  assert.match(await capstoneRequirement.textContent(), /Project needed/);
  assert.equal(await capstoneRequirement.getByRole('link').getAttribute('href'), '#lesson/week-8-lab');
  await projectProgress.getByRole('button', { name: 'Submit Week 1 project' }).click();
  assert.equal(await student.locator('.project-form').getByLabel('Week', { exact: true }).inputValue(), '1');
  await student.getByRole('link', { name: 'Open Week 8', exact: true }).click();
  const weekEight = student.locator('#course-week-8');
  const weekSeven = student.locator('#course-week-7');
  const weekSevenMeter = weekSeven.getByRole('progressbar', { name: `1 of ${taskFlowLabs[7].checks.length} lab checklist items checked` });
  assert.equal(await weekSevenMeter.getAttribute('value'), '1');
  assert.equal(await weekSeven.getByRole('link', { name: 'Resume Week 7 TaskFlow lab' }).getAttribute('href'), '#lesson/week-7-lab');
  const weekSix = student.locator('#course-week-6');
  assert.equal(await weekSix.getByRole('progressbar').getAttribute('value'), '0');
  const checklistTotal = taskFlowLabs[8].checks.length;
  await weekEight.getByText(`0 of ${checklistTotal} capstone checklist items checked`, { exact: true }).waitFor();
  assert.equal(await weekEight.getByRole('link', { name: 'Download the MERN task tracker starter', exact: true }).getAttribute('href'), downloadPath);
  const { user: studentAccount } = await (await student.request.get(url + '/api/auth/me')).json();
  const checklistKey = 'dice-code-academy:capstone-checklist:' + studentAccount.id;
  await student.evaluate(({ key, check }) => localStorage.setItem(key, JSON.stringify([check])), {
    key: checklistKey, check: taskFlowLabs[8].checks[0],
  });
  await weekEight.getByRole('link', { name: 'Open Week 8 TaskFlow lab', exact: true }).click();
  const checklist = student.locator('.lab-checklist');
  await checklist.waitFor();
  const checklistItems = checklist.getByRole('checkbox');
  const itemCount = await checklistItems.count();
  assert(itemCount > 1, 'The capstone checklist is missing steps');
  assert(await checklistItems.nth(0).isChecked(), 'Browser checklist did not migrate');
  assert.equal(await student.evaluate(key => localStorage.getItem(key), checklistKey), null);
  await checklistItems.nth(1).click();
  await student.getByText(`2 of ${itemCount} items checked`, { exact: true }).waitFor();
  await student.reload();
  await student.getByText(`2 of ${itemCount} items checked`, { exact: true }).waitFor();
  assert(await checklistItems.nth(0).isChecked());
  assert(await checklistItems.nth(1).isChecked());
  await checklistItems.nth(0).click();
  await student.getByText(`1 of ${itemCount} items checked`, { exact: true }).waitFor();
  const otherDevice = await browser.newPage({
    storageState: { cookies: await student.context().cookies(), origins: [] },
  });
  await otherDevice.goto(url + '/#lesson/week-8-lab');
  await otherDevice.getByText(`1 of ${itemCount} items checked`, { exact: true }).waitFor();
  const otherItems = otherDevice.locator('.lab-checklist').getByRole('checkbox');
  assert.equal(await otherItems.nth(0).isChecked(), false);
  assert(await otherItems.nth(1).isChecked());
  await otherDevice.goto(url + '/#lesson/week-7-lab');
  await otherDevice.getByText(weekSevenCount, { exact: true }).waitFor();
  assert(await otherItems.first().isChecked());
  await otherDevice.close();
  const resources = student.getByRole('region', { name: 'Capstone resources', exact: true });
  const traceLab = student.getByRole('region', { name: 'Trace a task save', exact: true });
  await traceLab.getByText('Follow a successful save', { exact: true }).click();
  await traceLab.getByText('201 Created', { exact: true }).waitFor();
  const checkAnswer = traceLab.getByRole('button', { name: 'Check answer', exact: true });
  assert(await checkAnswer.isDisabled());
  await traceLab.getByRole('radio', { name: 'Mongoose and MongoDB', exact: true }).check();
  await checkAnswer.click();
  await traceLab.getByRole('status').getByText(/Try again/).waitFor();
  await traceLab.getByRole('radio', { name: 'React request and Express authentication', exact: true }).check();
  await checkAnswer.click();
  await traceLab.getByRole('status').getByText(/Correct.*Express checks the session/).waitFor();

  const practiceRequest = traceLab.getByRole('combobox', { name: 'Practice request', exact: true });
  await practiceRequest.selectOption('1');
  assert(await checkAnswer.isDisabled());
  await traceLab.getByRole('radio', { name: 'Express task validation', exact: true }).check();
  await checkAnswer.click();
  await traceLab.getByRole('status').getByText(/Correct.*Express trims the title/).waitFor();
  await practiceRequest.selectOption('2');
  await traceLab.getByRole('radio', { name: 'Mongoose and MongoDB', exact: true }).check();
  await checkAnswer.click();
  await traceLab.getByRole('status').getByText(/Correct.*server log points to the database/).waitFor();
  assert.equal(await resources.getByRole('link', { name: 'Open or print the progress worksheet' }).getAttribute('href'), '/course-progress-worksheet.html');
  assert((await student.request.get(url + '/course-progress-worksheet.html')).ok(), 'Progress worksheet did not load');
  const [download] = await Promise.all([
    student.waitForEvent('download', { timeout: 15000 }),
    resources.getByRole('link', { name: 'Download the MERN task tracker starter' }).click(),
  ]);
  assert.deepEqual(await readFile(await download.path()), await readFile(new URL(
    '../../server/resources/week-8-mern-task-tracker.zip', import.meta.url,
  )));
  await resources.getByRole('link', { name: 'Open capstone submission form', exact: true }).click();
  const form = student.locator('.project-form');
  await student.waitForURL('**/#submit-capstone');
  await student.waitForFunction(() => document.activeElement?.id === 'project-url');
  assert.equal(await form.getByLabel('Week', { exact: true }).inputValue(), '8');
  const roadmapMeter = weekEight.getByRole('progressbar', { name: `1 of ${checklistTotal} capstone checklist items checked` });
  assert.equal(await roadmapMeter.getAttribute('value'), '1');
  const continueCourse = student.getByRole('region', { name: 'Continue your course' });
  await continueCourse.getByText(`1 of ${checklistTotal} lab checklist items checked`, { exact: true }).waitFor();
  await continueCourse.getByRole('link', { name: 'Resume Week 8 lab', exact: true }).click();
  await student.waitForURL('**/#lesson/week-8-lab');
  assert(await checklistItems.nth(1).isChecked());
  await resources.getByRole('link', { name: 'Open capstone submission form', exact: true }).click();
  await student.waitForFunction(() => document.activeElement?.id === 'project-url');
  await student.getByRole('button', { name: 'Week 8 mark complete' }).click();
  const finish = student.getByRole('region', { name: 'All eight weeks complete' });
  await finish.waitFor();
  assert.equal(await roadmapMeter.getAttribute('value'), '1');
  await finish.getByRole('button', { name: 'Submit Week 8 capstone' }).click();
  await form.getByRole('textbox', { name: /GitHub/ }).fill('https://example.test/capstone');
  await form.getByLabel('Notes').fill('First submission');
  await form.getByRole('button', { name: 'Submit project' }).click();
  await finish.getByRole('link', { name: 'View capstone submission' }).waitFor();
  const receipt = form.getByRole('status').filter({ hasText: 'Week 8 project submitted for instructor review.' });
  const receiptLink = receipt.getByRole('link', { name: 'View what you submitted' });
  const submittedHash = await receiptLink.getAttribute('href');
  if (!(await certificateRequirements.evaluate(details => details.open))) {
    await certificateRequirements.getByText('Certificate requirements', { exact: true }).click();
  }
  await capstoneRequirement.getByText(/Awaiting review/).waitFor();
  assert.equal(await capstoneRequirement.getByRole('link').getAttribute('href'), submittedHash);
  await receiptLink.click();
  await student.waitForFunction(id => document.activeElement?.id === id, submittedHash.slice(1));
  const submittedProject = student.locator(submittedHash);
  await submittedProject.getByText(/First submission/).waitFor();
  assert.equal(await submittedProject.getByRole('link', { name: 'View submission', exact: true }).getAttribute('href'), 'https://example.test/capstone');
  await projectProgress.getByText(/1 of 8 weeks submitted.*1 awaiting review.*0 reviewed/).waitFor();
  await student.goto(url + '/#lesson/week-8-lab');
  await resources.getByText('Your latest capstone submission is awaiting instructor review.').waitFor();
  assert.equal(await resources.getByRole('link', { name: 'Open capstone submission form' }).count(), 0);
  const pendingLink = resources.getByRole('link', { name: 'View capstone submission' });
  const submissionHash = await pendingLink.getAttribute('href');
  const gradePath = '/api/submissions/' + submissionHash.slice('#submission-'.length) + '/autograde';
  assert.equal((await mutate(mentored, 'POST', gradePath)).status(), 404);
  const externalGrade = await mutate(student, 'POST', gradePath);
  assert.equal(externalGrade.status(), 200);
  assert.equal((await externalGrade.json()).status, 'unsupported');
  const savedGrade = (await (await student.request.get(url + '/api/submissions')).json())[0].autograde;
  assert.equal(savedGrade.status, 'unsupported');
  await pendingLink.click();
  await student.waitForFunction(id => document.activeElement?.id === id, submissionHash.slice(1));

  await instructor.goto(url);
  const progressPath = '/api/instructor/student-progress';
  assert.equal((await fetch(url + progressPath, { headers: { Connection: 'close' }, signal: AbortSignal.timeout(10000) })).status, 401);
  assert.equal((await student.request.get(url + progressPath)).status(), 403);
  const progress = instructor.getByRole('region', { name: 'Enrolled student progress' });
  const studentProgress = progress.getByRole('listitem').filter({ hasText: 'student@example.test' });
  await studentProgress.getByText('8 of 8 weeks complete').waitFor();
  await studentProgress.getByText(`1 of ${checklistTotal} capstone checklist items checked`, { exact: true }).waitFor();
  const mentoredProgress = progress.getByRole('listitem').filter({ hasText: 'mentored@example.test' });
  await mentoredProgress.getByText('0 of 8 weeks complete').waitFor();
  const nextUnfinishedLab = row => row.getByRole('link', { name: /^Next unfinished week/ });
  assert.equal(await nextUnfinishedLab(studentProgress).count(), 0);
  assert.equal(await nextUnfinishedLab(mentoredProgress).getAttribute('href'), '#lesson/week-1-lab');
  await mentoredProgress.getByText(`0 of ${checklistTotal} capstone checklist items checked`, { exact: true }).waitFor();
  const rosterChecklist = studentProgress.locator('.instructor-lab-counts');
  await studentProgress.getByText('Weekly labs and projects', { exact: true }).click();
  await rosterChecklist.getByText('1 of 5 items checked', { exact: true }).first().waitFor();
  const rosterChecks = await rosterChecklist.locator('dd').allTextContents();
  assert.equal(rosterChecks.length, 8);
  assert.equal(rosterChecks[0], '1 of 5 items checked');
  assert.equal(rosterChecks[5], `0 of ${taskFlowLabs[6].checks.length} items checked`);
  assert.equal(rosterChecks[6], weekSevenCount);
  assert.equal(await rosterChecklist.getByRole('link', { name: 'Review Week 8 project' }).getAttribute('href'),
    await studentProgress.getByRole('link', { name: 'Open capstone review' }).getAttribute('href'));
  await mentoredProgress.getByText('Weekly labs and projects', { exact: true }).click();
  assert.equal(await mentoredProgress.locator('.instructor-lab-counts dd').first().textContent(), '0 of 5 items checked');
  assert.equal(await progress.getByRole('listitem').count(), 2);
  await studentProgress.getByText('Capstone · Awaiting review', { exact: true }).waitFor();
  await mentoredProgress.getByText('Capstone · Not submitted', { exact: true }).waitFor();
  const nextWeekFilter = progress.getByLabel('Next unfinished week', { exact: true });
  await nextWeekFilter.selectOption('1');
  await progress.getByText('Showing 1 of 1 matching student.', { exact: true }).waitFor();
  await mentoredProgress.waitFor();
  assert.equal(await studentProgress.count(), 0);
  await nextWeekFilter.selectOption('');
  await studentProgress.waitFor();
  const capstoneFilter = progress.getByLabel('Capstone status', { exact: true });
  await capstoneFilter.selectOption('submitted');
  assert.equal(await mentoredProgress.count(), 0);
  assert((await mutate(student, 'PUT', '/api/progress/8', { completed: false })).ok());
  assert((await mutate(student, 'PATCH', checklistPath, {
    action: 'toggle', check: taskFlowLabs[8].checks[0], checked: true,
  })).ok());
  await progress.getByRole('button', { name: 'Refresh progress' }).click();
  await studentProgress.getByText('7 of 8 weeks complete').waitFor();
  assert.equal(await nextUnfinishedLab(studentProgress).getAttribute('href'), '#lesson/week-8-lab');
  await studentProgress.getByText(`2 of ${checklistTotal} capstone checklist items checked`, { exact: true }).waitFor();
  await nextWeekFilter.selectOption('8');
  await studentProgress.waitFor();
  assert.equal(await mentoredProgress.count(), 0);
  assert((await mutate(student, 'PUT', '/api/progress/8', { completed: true })).ok());
  await progress.getByRole('button', { name: 'Refresh progress' }).click();
  await progress.getByText('No enrolled students match these filters.').waitFor();
  await nextWeekFilter.selectOption('');
  await studentProgress.waitFor();
  await instructor.getByLabel('Review week').selectOption('8');
  await instructor.getByLabel('Review status').selectOption('submitted');
  await instructor.getByRole('article').filter({ hasText: 'First submission' }).waitFor();
  const rosterSearch = progress.getByRole('searchbox', { name: 'Find a student' });
  const rosterPlan = progress.getByLabel('Course plan', { exact: true });
  await rosterPlan.selectOption('self');
  await rosterSearch.fill('student@example.test');
  await progress.getByRole('button', { name: 'Search students' }).click();
  const openReview = studentProgress.getByRole('link', { name: 'Open capstone review' });
  const reviewHash = await openReview.getAttribute('href');
  const reviewId = reviewHash.split('/').at(-1);
  const reviewPath = '/api/instructor/submissions/' + reviewId;
  assert.equal((await student.request.get(url + reviewPath)).status(), 403);
  assert.equal((await instructor.request.get(url + '/api/instructor/submissions/invalid')).status(), 400);
  await openReview.click();
  await instructor.waitForURL('**/' + reviewHash);
  await instructor.getByRole('heading', { name: 'Submission review', exact: true }).waitFor();
  const review = instructor.getByRole('article').filter({ hasText: 'First submission' });
  const feedbackField = review.getByLabel('Feedback');
  await review.getByRole('button', { name: 'Use feedback outline' }).click();
  await instructor.waitForFunction(() => document.activeElement?.matches('textarea[id^="feedback-"]'));
  const outline = await feedbackField.inputValue();
  assert.match(outline, /What works\s+What to improve\s+How to verify the revision/);
  assert(await review.getByRole('button', { name: 'Save review' }).isDisabled());
  assert.equal(await review.getByText('Preview student feedback', { exact: true }).count(), 0);
  const feedbackText = outline.replace('What to improve\n', 'What to improve\nAdd keyboard testing.').trim()
    + '\n\nCheck that <strong> is announced correctly.';
  await feedbackField.fill(feedbackText);
  await review.getByText('Feedback draft saved in this tab.', { exact: true }).waitFor();
  await review.getByText(`${feedbackText.length} of 3000 characters`, { exact: true }).waitFor();
  await review.getByText('Preview student feedback', { exact: true }).click();
  const previewText = review.locator('details .project-feedback');
  assert.equal(await previewText.locator('strong').count(), 1);
  const expectedStudentFeedback = await previewText.textContent();
  assert.equal(expectedStudentFeedback, 'Instructor feedback' + feedbackText);
  assert.equal((await (await instructor.request.get(url + reviewPath)).json()).feedback, '');
  await instructor.getByRole('link', { name: 'Back to student progress' }).click();
  assert.equal(await instructor.getByRole('article').filter({ hasText: 'First submission' }).getByLabel('Feedback').inputValue(), feedbackText);
  await openReview.click();
  await instructor.waitForURL('**/' + reviewHash);
  assert.equal(await feedbackField.inputValue(), feedbackText);
  await review.getByRole('button', { name: 'Save review' }).click();
  await review.getByText('Feedback saved.', { exact: true }).waitFor();
  await review.getByRole('button', { name: 'Discard feedback draft' }).waitFor({ state: 'hidden' });
  const savedReview = await (await instructor.request.get(url + reviewPath)).json();
  assert.equal(savedReview.feedback, feedbackText);
  assert.equal(await review.getByRole('button', { name: 'Use feedback outline' }).count(), 0);
  await instructor.getByRole('link', { name: 'Back to student progress' }).click();
  await instructor.waitForFunction(() => document.activeElement?.id === 'instructor-progress-heading');
  assert.equal(await rosterSearch.inputValue(), 'student@example.test');
  assert.equal(await rosterPlan.inputValue(), 'self');
  assert.equal(await capstoneFilter.inputValue(), 'submitted');
  await instructor.getByLabel('Review week').selectOption('8');
  await instructor.getByLabel('Review status').selectOption('submitted');
  await instructor.getByText('No submissions match these filters.').waitFor();
  await capstoneFilter.selectOption('submitted');
  await progress.getByText('No enrolled students match these filters.').waitFor();
  await capstoneFilter.selectOption('reviewed');
  await studentProgress.getByText('Capstone · Feedback ready', { exact: true }).waitFor();
  await rosterPlan.selectOption('');
  await progress.getByRole('button', { name: 'Clear search' }).click();
  await studentProgress.getByText('Capstone · Feedback ready', { exact: true }).waitFor();

  await student.goto(url + '/#lesson/week-8-lab');
  await resources.getByText('Your latest capstone feedback is ready.').waitFor();
  assert.equal(await resources.getByRole('link', { name: 'Open capstone revision form' }).getAttribute('href'), '#submit-capstone');
  await resources.getByRole('link', { name: 'Read capstone feedback' }).click();
  await student.waitForFunction(id => document.activeElement?.id === id, submissionHash.slice(1));
  await student.getByText('Add keyboard testing.', { exact: false }).waitFor();
  const actualFeedback = student.locator(submissionHash).locator('.project-feedback')
    .filter({ hasText: 'Instructor feedback' });
  assert.equal(await actualFeedback.textContent(), expectedStudentFeedback);
  await certificateRequirements.getByText('Certificate requirements', { exact: true }).click();
  assert.match(await capstoneRequirement.textContent(), /· Reviewed$/);
  assert.equal(await capstoneRequirement.getByRole('link').getAttribute('href'), submittedHash);
  await student.getByRole('button', { name: 'Start revision' }).click();
  await form.getByText('Review previous feedback', { exact: true }).click();
  await form.getByText('Add keyboard testing.', { exact: false }).waitFor();
  const revisionUrl = form.getByRole('textbox', { name: /GitHub/ });
  const reuseUrl = form.getByRole('button', { name: 'Use previous project URL' });
  assert.equal(await revisionUrl.inputValue(), '');
  await reuseUrl.click();
  assert.equal(await revisionUrl.inputValue(), 'https://example.test/capstone');
  await student.waitForFunction(() => document.activeElement?.id === 'project-url');
  await revisionUrl.fill('https://example.test/revised');
  assert(await reuseUrl.isDisabled());
  await form.getByLabel('Notes').fill('Added keyboard testing');
  const projectWeek = form.getByLabel('Week', { exact: true });
  await projectWeek.selectOption('7');
  assert.equal(await revisionUrl.inputValue(), '');
  await form.getByLabel('Notes').fill('Keep this Week 7 draft');
  await projectWeek.selectOption('8');
  assert.equal(await revisionUrl.inputValue(), 'https://example.test/revised');
  assert.equal(await form.getByLabel('Notes').inputValue(), 'Added keyboard testing');
  await form.getByRole('link', { name: 'View the Week 8 lab', exact: true }).click();
  await student.waitForURL('**/#lesson/week-8-lab');
  await resources.getByRole('link', { name: 'Open capstone revision form' }).click();
  await form.getByText('Draft saved in this tab.', { exact: true }).waitFor();
  await student.reload();
  await form.getByRole('button', { name: 'Send revision' }).waitFor();
  assert.equal(await revisionUrl.inputValue(), 'https://example.test/revised');
  assert.equal(await form.getByLabel('Notes').inputValue(), 'Added keyboard testing');
  await form.getByRole('button', { name: 'Send revision' }).click();
  await finish.getByRole('link', { name: 'View capstone submission' }).waitFor();
  const revisedHash = await receiptLink.getAttribute('href');
  assert.notEqual(revisedHash, submittedHash);
  assert.equal(revisedHash, await finish.getByRole('link', { name: 'View capstone submission' }).getAttribute('href'));
  await certificateRequirements.getByText('Certificate requirements', { exact: true }).click();
  await capstoneRequirement.getByText(/Awaiting review/).waitFor();
  assert.equal(await capstoneRequirement.getByRole('link').getAttribute('href'), revisedHash);
  assert.equal(await revisionUrl.inputValue(), '');
  assert.equal(await form.getByLabel('Notes').inputValue(), '');
  assert.equal(await projectProgress.getByRole('button', { name: 'Resume Week 8 draft' }).count(), 0);
  await projectProgress.getByRole('button', { name: 'Resume Week 7 draft' }).click();
  await student.waitForFunction(() => document.activeElement?.id === 'project-url');
  assert.equal(await projectWeek.inputValue(), '7');
  assert.equal(await form.getByLabel('Notes').inputValue(), 'Keep this Week 7 draft');
  const revisionLink = finish.getByRole('link', { name: 'View capstone submission' });
  const revision = student.locator(await revisionLink.getAttribute('href'));
  await mongoose.connection.collection('academysubmissions').insertOne({
    user: new mongoose.Types.ObjectId(studentAccount.id),
    week: 8,
    url: 'https://example.test/earliest',
    notes: 'Earliest draft',
    feedback: 'Start with the API health check.',
    status: 'reviewed',
    createdAt: new Date('2020-01-01T12:00:00Z'),
  });
  await student.reload();
  const recentFeedback = student.getByRole('region', { name: 'Recent instructor feedback' });
  const capstoneFeedback = recentFeedback.getByRole('link', { name: /^Week 8/ });
  await capstoneFeedback.waitFor();
  assert.equal(await capstoneFeedback.count(), 1);
  assert.equal(await capstoneFeedback.getAttribute('href'), submittedHash);
  assert.equal(await recentFeedback.getByRole('link', { name: 'Newer submission awaiting review' }).getAttribute('href'), revisedHash);
  await revision.getByRole('button', { name: 'Show previous submission' }).click();
  const previousVersion = revision.getByRole('region', { name: 'Previous submission', exact: true });
  const currentVersion = revision.getByRole('region', { name: 'Current submission', exact: true });
  await previousVersion.getByText('Add keyboard testing.', { exact: false }).waitFor();
  await previousVersion.getByText('First submission', { exact: false }).waitFor();
  await currentVersion.getByText('Added keyboard testing', { exact: false }).waitFor();
  assert.equal(await previousVersion.getByRole('link').getAttribute('href'), 'https://example.test/capstone');
  assert.equal(await currentVersion.getByRole('link').getAttribute('href'), 'https://example.test/revised');
  assert((await currentVersion.boundingBox()).y > (await previousVersion.boundingBox()).y);
  const versions = revision.getByRole('navigation', { name: 'Submission versions' });
  const olderVersion = versions.getByRole('button', { name: 'Older version' });
  const newerVersion = versions.getByRole('button', { name: 'Newer version' });
  assert(await newerVersion.isDisabled());
  await olderVersion.click();
  await versions.getByText('2 versions back', { exact: true }).waitFor();
  await previousVersion.getByText('Earliest draft', { exact: false }).waitFor();
  assert.equal(await previousVersion.getByRole('link').getAttribute('href'), 'https://example.test/earliest');
  assert.equal(await currentVersion.getByRole('link').getAttribute('href'), 'https://example.test/revised');
  assert(await olderVersion.isDisabled());
  await newerVersion.click();
  await previousVersion.getByText('First submission', { exact: false }).waitFor();
  await progress.getByRole('button', { name: 'Refresh progress' }).click();
  await progress.getByText('No enrolled students match these filters.').waitFor();
  await capstoneFilter.selectOption('submitted');
  await studentProgress.getByText('Capstone · Awaiting review', { exact: true }).waitFor();
  await openReview.click();
  const revisionReview = instructor.getByRole('article').filter({ hasText: 'Added keyboard testing' });
  await revisionReview.getByRole('button', { name: 'Show previous submission' }).click();
  const earlierReview = revisionReview.getByRole('region', { name: 'Previous submission', exact: true });
  const latestReview = revisionReview.getByRole('region', { name: 'Current submission', exact: true });
  await earlierReview.getByText('Add keyboard testing.', { exact: false }).waitFor();
  assert((await latestReview.boundingBox()).x > (await earlierReview.boundingBox()).x);
  await revisionReview.getByRole('button', { name: 'Older version' }).click();
  await earlierReview.getByText('Earliest draft', { exact: false }).waitFor();
  await revisionReview.getByRole('button', { name: 'Newer version' }).click();
  await earlierReview.getByText('Add keyboard testing.', { exact: false }).waitFor();
  await revisionReview.getByRole('button', { name: 'Flag for follow-up' }).click();
  await instructor.getByRole('button', { name: 'Clear follow-up flag' }).waitFor();
  assert.equal(await instructor.getByRole('region', { name: 'Current submission', exact: true })
    .getByText('Added keyboard testing', { exact: false }).count(), 0);
  await instructor.getByRole('button', { name: 'Clear follow-up flag' }).click();
  await latestReview.getByText('Added keyboard testing', { exact: false }).waitFor();
  await instructor.getByRole('link', { name: 'Back to student progress' }).click();
  await studentProgress.getByText('Capstone · Awaiting review', { exact: true }).waitFor();

  const rosterStart = Date.now() + 60000;
  await users.insertMany(Array.from({ length: 25 }, (_, index) => ({
    name: 'Roster fixture ' + index,
    email: 'roster-' + index + '@example.test',
    plan: 'mentored',
    role: 'student',
    createdAt: new Date(rosterStart + index),
  })));
  await capstoneFilter.selectOption('');
  await progress.getByText('Showing 1–25 of 27 enrolled students.', { exact: true }).waitFor();
  assert.equal(await studentProgress.count(), 0);
  const rosterPages = progress.getByRole('navigation', { name: 'Student progress pages' });
  await rosterPages.getByRole('button', { name: 'Next' }).click();
  await progress.getByText('Showing 26–27 of 27 enrolled students.', { exact: true }).waitFor();
  await studentProgress.waitFor();
  await openReview.click();
  await instructor.getByRole('heading', { name: 'Submission review', exact: true }).waitFor();
  await instructor.getByRole('link', { name: 'Back to student progress' }).click();
  await progress.getByText('Showing 26–27 of 27 enrolled students.', { exact: true }).waitFor();
  await rosterPages.getByRole('button', { name: 'Previous' }).click();
  await progress.getByText('Showing 1–25 of 27 enrolled students.', { exact: true }).waitFor();
  await progress.getByRole('searchbox', { name: 'Find a student' }).fill('STUDENT@EXAMPLE.TEST');
  await progress.getByRole('button', { name: 'Search students' }).click();
  await progress.getByText('Showing 1 of 1 matching student.', { exact: true }).waitFor();
  await studentProgress.waitFor();
  await progress.getByLabel('Course plan', { exact: true }).selectOption('mentored');
  await progress.getByText('No enrolled students match these filters.').waitFor();
  await progress.getByRole('button', { name: 'Clear search' }).click();
  await progress.getByText('Showing 1–25 of 26 matching students.', { exact: true }).waitFor();
  await progress.getByLabel('Course plan', { exact: true }).selectOption('');
  await capstoneFilter.selectOption('submitted');
  await studentProgress.waitFor();
  await openReview.click();
  await instructor.getByRole('heading', { name: 'Submission review', exact: true }).waitFor();
  const finalDraft = instructor.getByRole('article').filter({ hasText: 'Added keyboard testing' })
    .getByLabel('Feedback', { exact: true });
  await finalDraft.fill('Unfinished review notes');
  await instructor.getByText('Feedback draft saved in this tab.', { exact: true }).waitFor();
  await instructor.reload();
  assert.equal(await finalDraft.inputValue(), 'Unfinished review notes');
  await instructor.getByRole('button', { name: 'Discard feedback draft' }).click();
  assert.equal(await finalDraft.inputValue(), '');
  await instructor.reload();
  assert.equal(await finalDraft.inputValue(), '');
  const finalReviewPath = '/api/instructor/submissions/' + new URL(instructor.url()).hash.split('/').at(-1);
  await finalDraft.fill('Feedback drafted before another review.');
  const concurrentSave = await mutate(instructor, 'PATCH', finalReviewPath, {
    feedback: 'Feedback published from a second review.', expectedFeedbackVersion: 0,
  });
  assert.equal(concurrentSave.status(), 200);
  await instructor.getByRole('button', { name: 'Save review', exact: true }).click();
  const conflict = instructor.getByRole('region', { name: 'Newer published feedback' });
  await conflict.getByText('Feedback published from a second review.', { exact: false }).waitFor();
  assert(await instructor.getByRole('button', { name: 'Update feedback' }).isDisabled());
  assert.equal(await finalDraft.inputValue(), 'Feedback drafted before another review.');
  await instructor.reload();
  await conflict.waitFor();
  await conflict.getByRole('button', { name: 'Keep editing my draft' }).click();
  await finalDraft.fill('Updated feedback after checking the published review.');
  await instructor.getByRole('button', { name: 'Update feedback' }).click();
  await instructor.getByText('Feedback saved.', { exact: true }).waitFor();
  const resolvedReview = await (await instructor.request.get(url + finalReviewPath)).json();
  assert.equal(resolvedReview.feedback, 'Updated feedback after checking the published review.');
  assert.equal(resolvedReview.feedbackVersion, 2);

  await free.goto(url + '/#account');
  await free.getByText('Security activity', { exact: true }).click();
  const signInAlerts = free.getByRole('checkbox', { name: 'Email me about successful sign-ins' });
  assert.equal(await signInAlerts.isChecked(), false);
  await signInAlerts.click();
  await free.getByRole('checkbox', { name: 'Email me about successful sign-ins', checked: true }).waitFor();
  const recovery = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await recovery.goto(url + '/#account');
  await recovery.getByRole('link', { name: 'Forgot password?' }).click();
  const missingAccount = await mutate(recovery, 'POST', '/api/auth/forgot-password', { email: 'unknown@example.test' });
  assert.equal(missingAccount.status(), 202);
  await recovery.getByLabel('Email', { exact: true }).fill('free@example.test');
  const [resetRequest] = await Promise.all([
    recovery.waitForResponse(response => response.url().endsWith('/api/auth/forgot-password')),
    recovery.getByRole('button', { name: 'Send password reset link' }).click(),
  ]);
  assert.equal(resetRequest.status(), 202);
  assert.deepEqual(await resetRequest.json(), await missingAccount.json());
  await recovery.getByText('If you have a verified Academy account', { exact: false }).waitFor();
  const capturedEmails = await Promise.all((await readdir(emailOutbox)).map(async file =>
    JSON.parse(await readFile(join(emailOutbox, file), 'utf8'))));
  const resetLink = capturedEmails.find(message => message.to === 'free@example.test' &&
    new URL(message.link).hash.startsWith('#reset-password/'))?.link;
  assert(resetLink, 'No reset link was sent for the verified account');
  assert.equal(new URL(resetLink).origin, url);
  await recovery.goto(resetLink);
  const newPassword = 'new-capstone-test-password';
  await recovery.getByLabel('New password', { exact: true }).fill(newPassword);
  const confirmPassword = recovery.getByLabel('Confirm new password', { exact: true });
  await confirmPassword.fill('mismatched-password');
  await recovery.getByRole('button', { name: 'Set new password' }).click();
  await recovery.getByText('The passwords must match.', { exact: true }).waitFor();
  await confirmPassword.fill(newPassword);
  await recovery.getByRole('button', { name: 'Set new password' }).click();
  await recovery.getByText('Password reset. Sign in with your new password.', { exact: true }).waitFor();
  assert.equal((await free.request.get(url + '/api/auth/me')).status(), 401);
  const reuse = await mutate(recovery, 'POST', '/api/auth/reset-password', {
    token: new URL(resetLink).hash.split('/').at(-1), password: newPassword,
  });
  assert.equal(reuse.status(), 400);
  await recovery.getByRole('link', { name: 'Go to sign in' }).click();
  await recovery.getByLabel('Email', { exact: true }).fill('free@example.test');
  const loginPassword = recovery.getByLabel('Password', { exact: true });
  await loginPassword.fill('capstone-test-password');
  await recovery.getByRole('button', { name: 'Sign in', exact: true }).click();
  await recovery.getByText('Incorrect email or password', { exact: true }).waitFor();
  await loginPassword.fill(newPassword);
  await recovery.getByRole('button', { name: 'Sign in', exact: true }).click();
  await recovery.getByRole('heading', { name: 'Welcome, Free.', exact: true }).waitFor();
  await recovery.getByRole('link', { name: 'Open my free course', exact: true }).click();
  await recovery.waitForURL('**/#starter-path');
  await recovery.waitForFunction(() => document.activeElement?.id === 'starter-path');
  await recovery.goto(url + '/#account');
  await recovery.getByText('Security activity', { exact: true }).click();
  const activity = recovery.locator('.security-activity');
  const signInHistory = recovery.getByRole('list', { name: 'Recent successful sign-ins' }).locator('time');
  assert.equal(await signInHistory.count(), 2);
  const signInTime = signInHistory.nth(1);
  const passwordTime = activity.locator('div').filter({ hasText: 'Last password change' }).locator('time');
  const previousSignIn = await signInTime.getAttribute('datetime');
  const resetAt = await passwordTime.getAttribute('datetime');
  assert(Date.parse(await signInHistory.first().getAttribute('datetime')) >= Date.parse(resetAt));
  assert(Date.parse(previousSignIn) <= Date.parse(resetAt));
  const otherSession = await browser.newPage({
    storageState: { cookies: await recovery.context().cookies(), origins: [] },
  });
  assert.equal((await otherSession.request.get(url + '/api/auth/me')).status(), 200);
  await recovery.getByText('Change password', { exact: true }).click();
  const changeForm = recovery.getByRole('form', { name: 'Change password', exact: true });
  const currentPassword = changeForm.getByLabel('Current password', { exact: true });
  const replacement = 'changed-capstone-test-password';
  await currentPassword.fill('incorrect-password');
  const newPasswordField = changeForm.getByLabel('New password', { exact: true });
  await newPasswordField.fill(replacement);
  assert.equal(await newPasswordField.getAttribute('type'), 'password');
  await changeForm.getByRole('button', { name: 'Show new password', exact: true }).click();
  assert.equal(await newPasswordField.getAttribute('type'), 'text');
  assert.equal(await currentPassword.getAttribute('type'), 'password');
  assert.equal(await newPasswordField.inputValue(), replacement);
  await changeForm.getByRole('button', { name: 'Hide new password', exact: true }).click();
  assert.equal(await newPasswordField.getAttribute('type'), 'password');
  await changeForm.getByLabel('Confirm new password', { exact: true }).fill(replacement);
  const savePassword = changeForm.getByRole('button', { name: 'Save new password' });
  await savePassword.click();
  await changeForm.getByText('Incorrect current password.', { exact: true }).waitFor();
  await currentPassword.fill(newPassword);
  await savePassword.click();
  await changeForm.getByText('Password changed. Your other sessions were signed out.', { exact: true }).waitFor();
  assert(Date.parse(await passwordTime.getAttribute('datetime')) > Date.parse(resetAt));
  assert.equal(await signInTime.getAttribute('datetime'), previousSignIn);
  assert.equal(await signInHistory.count(), 2);
  assert.equal((await recovery.request.get(url + '/api/auth/me')).status(), 200);
  assert.equal((await otherSession.request.get(url + '/api/auth/me')).status(), 401);
  await otherSession.close();
  const staleSession = await browser.newPage({
    storageState: { cookies: await recovery.context().cookies(), origins: [] },
  });
  await recovery.getByText('Sign out other sessions', { exact: true }).click();
  const sessionsForm = recovery.getByRole('form', { name: 'Sign out other sessions' });
  await sessionsForm.getByLabel('Current password', { exact: true }).fill(replacement);
  await sessionsForm.getByRole('button', { name: 'End other sessions' }).click();
  await sessionsForm.getByText('Your other sessions were signed out.', { exact: true }).waitFor();
  const revokedAt = activity.locator('div').filter({ hasText: 'Other sessions last signed out' }).locator('time');
  assert(Date.parse(await revokedAt.getAttribute('datetime')) >= Date.parse(await passwordTime.getAttribute('datetime')));
  assert.equal((await recovery.request.get(url + '/api/auth/me')).status(), 200);
  assert.equal((await staleSession.request.get(url + '/api/auth/me')).status(), 401);
  await staleSession.close();
  const securityEmails = await Promise.all((await readdir(emailOutbox)).map(async file =>
    JSON.parse(await readFile(join(emailOutbox, file), 'utf8'))));
  const notices = securityEmails.filter(message => message.subject === 'Your Dice Jones Code Academy password changed');
  assert.equal(notices.length, 2);
  for (const notice of notices) {
    assert.equal(notice.to, 'free@example.test');
    assert.equal(notice.link, undefined);
    assert(!notice.text.includes(newPassword) && !notice.text.includes(replacement));
  }
  const signInNotices = securityEmails.filter(message => message.subject === 'New sign-in to Dice Jones Code Academy');
  assert.equal(signInNotices.length, 1);
  assert.equal(signInNotices[0].to, 'free@example.test');
  const recoveryAlerts = recovery.getByRole('checkbox', { name: 'Email me about successful sign-ins' });
  assert(await recoveryAlerts.isChecked());
  await recoveryAlerts.click();
  await recovery.getByRole('checkbox', { name: 'Email me about successful sign-ins', checked: false }).waitFor();
  await users.updateOne({ email: 'instructor@example.test' }, { $unset: { emailVerifiedAt: 1 } });
  await instructor.goto(url + '/#account');
  await instructor.reload();
  await instructor.getByText('Security activity', { exact: true }).click();
  await instructor.getByText('Email verification pending · instructor@example.test', { exact: true }).waitFor();
  const accountEmailsBefore = new Set(await readdir(emailOutbox));
  await instructor.getByRole('button', { name: 'Send verification link' }).click();
  await instructor.getByText('Check your email for a verification link.', { exact: true }).waitFor();
  const newMessage = (await readdir(emailOutbox)).find(file => !accountEmailsBefore.has(file));
  const instructorMessage = JSON.parse(await readFile(join(emailOutbox, newMessage), 'utf8'));
  assert.equal(instructorMessage.to, 'instructor@example.test');
  await instructor.goto(instructorMessage.link);
  await instructor.getByLabel('Academy password', { exact: true }).fill('capstone-test-password');
  await instructor.getByRole('button', { name: 'Verify email', exact: true }).click();
  await instructor.getByText('Email verified. Your account is ready.', { exact: true }).waitFor();
  await instructor.getByRole('link', { name: 'Back to account' }).click();
  await instructor.getByText('Security activity', { exact: true }).click();
  await instructor.getByText('Email verified · instructor@example.test', { exact: true }).waitFor();
  await instructor.getByRole('checkbox', { name: 'Email me about successful sign-ins' }).waitFor();
  const mailingPath = '/api/account/certificate-mailing';
  const mailingQueue = '/api/instructor/certificate-mailing';
  assert.equal((await student.request.get(url + mailingPath)).status(), 403);
  assert.equal((await student.request.get(url + mailingQueue)).status(), 403);
  const graduate = await users.findOne({ email: 'student@example.test' });
  const reviewedAt = new Date();
  await mongoose.connection.collection('academysubmissions').insertMany(
    Array.from({ length: 8 }, (_, index) => ({
      user: graduate._id, week: index + 1, url: 'https://example.test/certificate-' + (index + 1),
      status: 'reviewed', createdAt: reviewedAt, updatedAt: reviewedAt,
    })),
  );
  await student.goto(url + '/#account');
  await student.reload();
  const certificate = student.locator('.course-certificate');
  assert.equal(await certificate.locator('figcaption').textContent(), graduate.name);
  const [certificateDownload] = await Promise.all([
    student.waitForEvent('download'),
    certificate.getByRole('button', { name: 'Download certificate' }).click(),
  ]);
  assert.equal(certificateDownload.suggestedFilename(), 'dice-jones-code-academy-certificate.png');
  assert.equal((await readFile(await certificateDownload.path())).subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  await certificate.getByText('No mailing request on file.', { exact: true }).waitFor();
  await certificate.getByRole('button', { name: 'Enter mailing address' }).click();
  await certificate.getByLabel('Street address or PO box').fill('101 Test Avenue');
  await certificate.getByLabel('Apartment, suite, or unit (optional)', { exact: true }).fill('Suite 2');
  await certificate.getByLabel('City or town').fill('Example City');
  await certificate.getByLabel('Country').fill('United States');
  await certificate.getByRole('button', { name: 'Save mailing address' }).click();
  await certificate.getByText('Mailing address saved.', { exact: true }).waitFor();
  await certificate.getByText('Mailing request pending.', { exact: true }).waitFor();
  assert.equal(await certificate.getByLabel('Street address or PO box').count(), 0);
  const ownAddress = await student.request.get(url + mailingPath);
  assert.equal(ownAddress.headers()['cache-control'], 'private, no-store');
  assert.equal((await ownAddress.json()).address.line1, '101 Test Avenue');
  await instructor.getByRole('button', { name: 'View mailing requests' }).click();
  await instructor.getByText('101 Test Avenue', { exact: false }).waitFor();
  const mailingSearch = instructor.getByRole('search', { name: 'Certificate mailing requests' });
  await mailingSearch.getByRole('searchbox').fill('.*');
  await mailingSearch.getByRole('button', { name: 'Search requests' }).click();
  await instructor.getByText('No requests match your search in this tab.', { exact: true }).waitFor();
  await instructor.getByRole('button', { name: 'Pending (0)', exact: true }).waitFor();
  await mailingSearch.getByRole('searchbox').fill('STUDENT@EXAMPLE.TEST');
  await mailingSearch.getByRole('button', { name: 'Search requests' }).click();
  await instructor.getByText('101 Test Avenue', { exact: false }).waitFor();
  await instructor.getByRole('button', { name: 'Mailed (0)', exact: true }).click();
  await instructor.getByText('No requests match your search in this tab.', { exact: true }).waitFor();
  await instructor.getByRole('button', { name: 'Pending (1)', exact: true }).click();
  await instructor.getByText('101 Test Avenue', { exact: false }).waitFor();
  await mailingSearch.getByRole('button', { name: 'Clear search' }).click();
  await mailingSearch.getByRole('button', { name: 'Clear search' }).waitFor({ state: 'hidden' });
  const labelFixtures = await users.insertMany(Array.from({ length: 31 }, (_, index) => ({
    name: 'Mailing queue fixture',
    email: 'mailing-fixture-' + index + '@example.test',
    role: 'student',
    certificateMailingAddress: { recipient: 'Pagination Recipient', line1: 'Example address' },
  })));
  const query = mailingQueue + '?search=Pagination%20Recipient';
  const firstLabelPage = await (await instructor.request.get(url + query)).json();
  assert.equal(firstLabelPage.requests.length, 30);
  assert.deepEqual(firstLabelPage.counts, { pending: 31, mailed: 0 });
  assert.ok(firstLabelPage.next);
  const lastLabelPage = await (await instructor.request.get(url + query + '&after=' + firstLabelPage.next)).json();
  assert.equal(lastLabelPage.requests.length, 1);
  assert.deepEqual(lastLabelPage.counts, firstLabelPage.counts);
  assert.equal(lastLabelPage.next, null);
  assert.ok(!firstLabelPage.requests.some(item => item._id === lastLabelPage.requests[0]._id));
  await users.deleteMany({ _id: { $in: Object.values(labelFixtures.insertedIds) } });
  const copiedLabels = [];
  await instructor.exposeFunction('captureMailingLabel', label => {
    copiedLabels.push(label);
    if (copiedLabels.length > 1) throw new Error('Clipboard denied');
  });
  await instructor.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { value: window.captureMailingLabel });
  });
  await instructor.getByRole('button', { name: 'Copy for mailing label' }).click();
  await instructor.getByText('Mailing address copied.', { exact: true }).waitFor();
  assert.deepEqual(copiedLabels, [[graduate.name, '101 Test Avenue', 'Suite 2', 'Example City', 'United States'].join('\n')]);
  await instructor.getByRole('button', { name: 'Copy for mailing label' }).click();
  await instructor.getByText('Clipboard access is unavailable. Select the address and copy it manually.').waitFor();
  assert.equal((await recovery.request.get(url + mailingPath)).status(), 403);
  const profile = await (await student.request.get(url + '/api/auth/me')).json();
  assert.equal(profile.user.certificateMailingAddress, undefined);
  // Simulate an address saved before requests had a version.
  await users.updateOne({ _id: graduate._id }, { $unset: { certificateMailingVersion: 1 } });
  const initialRequest = (await (await instructor.request.get(url + mailingQueue)).json()).requests[0];
  assert.equal(initialRequest.certificateMailingVersion, undefined);
  const markPath = mailingQueue + '/' + initialRequest._id;
  assert.equal((await mutate(student, 'PATCH', markPath, { version: null })).status(), 403);
  assert.equal((await mutate(instructor, 'PATCH', markPath, { version: null })).status(), 204);
  await certificate.getByRole('button', { name: 'Edit mailing address' }).click();
  await certificate.getByLabel('Street address or PO box').fill('102 Test Avenue');
  await certificate.getByRole('button', { name: 'Update mailing address' }).click();
  await certificate.getByText('Mailing address saved.', { exact: true }).waitFor();
  assert.equal((await mutate(instructor, 'PATCH', markPath, { version: null })).status(), 409);
  await instructor.getByRole('button', { name: 'Refresh mailing requests' }).click();
  await instructor.getByText('102 Test Avenue', { exact: false }).waitFor();
  const markMailed = instructor.getByRole('button', { name: 'Mark mailed', exact: true });
  const [confirmation] = await Promise.all([
    instructor.waitForEvent('dialog').then(async dialog => {
      const details = { type: dialog.type(), message: dialog.message() };
      await dialog.dismiss();
      return details;
    }),
    markMailed.click(),
  ]);
  assert.equal(confirmation.type, 'confirm');
  assert.ok(confirmation.message.includes([graduate.name, '102 Test Avenue', 'Suite 2'].join('\n')));
  const pendingAfterCancel = (await (await instructor.request.get(url + mailingQueue)).json()).requests;
  assert.equal(pendingAfterCancel[0]._id, initialRequest._id);
  await Promise.all([
    instructor.waitForEvent('dialog').then(dialog => dialog.accept()),
    markMailed.click(),
  ]);
  await instructor.getByText('Certificate marked mailed for Student.', { exact: true }).waitFor();
  assert.equal((await (await instructor.request.get(url + mailingQueue)).json()).requests.length, 0);
  await instructor.getByRole('button', { name: 'Pending (0)', exact: true }).waitFor();
  await instructor.getByRole('button', { name: 'Mailed (1)', exact: true }).click();
  await instructor.getByText('102 Test Avenue', { exact: false }).waitFor();
  assert.equal(await instructor.getByRole('button', { name: 'Copy for mailing label' }).count(), 0);
  await certificate.getByRole('button', { name: 'Refresh mailing status' }).click();
  await certificate.getByText('Marked mailed on', { exact: false }).waitFor();
  await student.reload();
  await certificate.getByText('Marked mailed on', { exact: false }).waitFor();
  assert.equal(await certificate.getByLabel('Street address or PO box').count(), 0);
  const mailed = (await (await instructor.request.get(url + mailingQueue + '?status=mailed')).json()).requests[0];
  const returnPath = markPath + '/return-to-pending';
  const mailedVersion = { version: mailed.certificateMailingVersion };
  assert.equal((await mutate(student, 'PATCH', returnPath, mailedVersion)).status(), 403);
  await Promise.all([
    instructor.waitForEvent('dialog').then(dialog => dialog.accept()),
    instructor.getByRole('button', { name: 'Return to Pending', exact: true }).click(),
  ]);
  await instructor.getByText('Mailing request returned to pending for Student.', { exact: true }).waitFor();
  await certificate.getByRole('button', { name: 'Refresh mailing status' }).click();
  await certificate.getByText('Mailing request pending.', { exact: true }).waitFor();
  assert.equal((await mutate(instructor, 'PATCH', markPath, mailedVersion)).status(), 409);
  await instructor.getByRole('button', { name: 'Mailed (0)', exact: true }).waitFor();
  await instructor.getByRole('button', { name: 'Pending (1)', exact: true }).click();
  await instructor.getByText('102 Test Avenue', { exact: false }).waitFor();
  await Promise.all([
    instructor.waitForEvent('dialog').then(dialog => dialog.accept()),
    markMailed.click(),
  ]);
  await instructor.getByText('Certificate marked mailed for Student.', { exact: true }).waitFor();
  assert.equal((await mutate(instructor, 'PATCH', returnPath, mailedVersion)).status(), 409);
  await certificate.getByRole('button', { name: 'Refresh mailing status' }).click();
  await certificate.getByText('Marked mailed on', { exact: false }).waitFor();
  await certificate.getByRole('button', { name: 'Edit mailing address' }).click();
  await certificate.getByLabel('Street address or PO box').fill('Discard this edit');
  await certificate.getByRole('button', { name: 'Cancel', exact: true }).click();
  await certificate.getByRole('button', { name: 'Edit mailing address' }).click();
  assert.equal(await certificate.getByLabel('Street address or PO box').inputValue(), '102 Test Avenue');
  await certificate.getByLabel('Street address or PO box').fill('103 Test Avenue');
  await certificate.getByRole('button', { name: 'Update mailing address' }).click();
  await certificate.getByText('Mailing request pending.', { exact: true }).waitFor();
  const pending = (await (await instructor.request.get(url + mailingQueue)).json()).requests;
  assert.equal(pending[0].certificateMailingAddress.line1, '103 Test Avenue');
  const removeRequest = certificate.getByRole('button', { name: 'Remove mailing request' });
  await Promise.all([
    student.waitForEvent('dialog').then(dialog => dialog.dismiss()),
    removeRequest.click(),
  ]);
  await certificate.getByText('Mailing request pending.', { exact: true }).waitFor();
  await Promise.all([
    student.waitForEvent('dialog').then(dialog => dialog.accept()),
    removeRequest.click(),
  ]);
  await certificate.getByText('Mailing request removed.', { exact: true }).waitFor();
  await certificate.getByText('No mailing request on file.', { exact: true }).waitFor();
  assert.equal((await (await instructor.request.get(url + mailingQueue)).json()).requests.length, 0);
  console.log('Named certificate download and private mailing-address workflow passed.');
  let gradingChecks = 0;
  await student.clock.install();
  const gradingStatuses = ['missing', 'pending', 'passed', 'rateLimited', 'failed', 'failed'];
  await student.route('**/api/submissions/*/autograde', async route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2);
    const status = gradingStatuses[gradingChecks++];
    if (status === 'rateLimited') return route.fulfill({
      status: 429, headers: { 'Retry-After': '60' },
      json: { error: 'GitHub has temporarily limited project checks.', code: 'github_rate_limited', retryAfter: 60 },
    });
    const autograde = { status, sha: (status === 'failed' ? 'b' : 'a').repeat(40), checkedAt: new Date() };
    if (autograde.status === 'failed') {
      autograde.failedJob = 'grade';
      autograde.failedStep = 'Run automated grading tests';
      autograde.runUrl = 'https://github.com/example/taskflow/actions/runs/42';
    }
    const updated = await mongoose.connection.collection('academysubmissions').findOneAndUpdate(
      { _id: new mongoose.Types.ObjectId(id) }, autogradeUpdate(autograde), { returnDocument: 'after' },
    );
    await route.fulfill({ json: updated.autograde });
  });
  await form.getByLabel('Week', { exact: true }).selectOption('7');
  const projectLink = form.getByRole('textbox', { name: /GitHub/ });
  await form.getByText('What gets graded automatically?').click();
  await form.getByText(/Your instructor reviews the rest of the rubric/).waitFor();
  await projectLink.fill('https://example.com/taskflow');
  await form.getByText(/This link can be submitted for review/).waitFor();
  await projectLink.fill('https://github.com/example/taskflow/pull/1');
  await form.getByText(/Pull request link detected/).waitFor();
  assert.equal(await form.getByText(/This link can be submitted for review/).count(), 0);
  await form.getByRole('button', { name: /^(Submit project|Send revision)$/ }).click();
  const gradedRow = student.locator('[id^="submission-"]').filter({
    has: student.locator('a[href="https://github.com/example/taskflow/pull/1"]'),
  });
  const roadmapGrade = student.locator('#course-week-7').getByRole('link', { name: /GitHub grading:/ });
  await gradedRow.getByText(/No grading run.*will check again automatically/).waitFor();
  assert.equal(await roadmapGrade.textContent(), 'GitHub grading: Waiting for a grading run');
  await student.clock.fastForward(16_000);
  await gradedRow.getByText(/GitHub checks are still running.*will check again automatically/).waitFor();
  await student.clock.fastForward(31_000);
  await gradedRow.getByText(/GitHub checks passed.*Commit aaaaaaa/).waitFor();
  await roadmapGrade.filter({ hasText: 'Checks passed' }).click();
  assert.equal(new URL(student.url()).hash, '#' + await gradedRow.getAttribute('id'));
  await student.clock.fastForward(180_000);
  assert.equal(gradingChecks, 3);
  const recheckGrade = gradedRow.getByRole('button', { name: 'Refresh GitHub result' });
  await recheckGrade.click();
  await gradedRow.getByRole('alert').filter({ hasText: 'GitHub has temporarily limited project checks.' }).waitFor();
  await gradedRow.getByText(/GitHub checks passed.*Commit aaaaaaa/).waitFor();
  assert(await recheckGrade.isDisabled());
  await student.clock.fastForward(61_000);
  await recheckGrade.click();
  await gradedRow.getByText(/GitHub checks failed/).waitFor();
  await gradedRow.getByRole('listitem').filter({ hasText: 'Failed step Run automated grading tests' }).waitFor();
  assert.equal(await gradedRow.getByRole('link', { name: 'View grading run' }).getAttribute('href'),
    'https://github.com/example/taskflow/actions/runs/42');
  assert.equal(gradingChecks, 5);
  await gradedRow.getByRole('button', { name: 'Refresh GitHub result' }).click();
  const attempts = gradedRow.locator('details').filter({ hasText: 'Recent grading attempts' });
  await attempts.getByText('Recent grading attempts', { exact: true }).click();
  assert.equal(await attempts.getByRole('listitem').count(), 2);
  await attempts.getByText(/Checks passed.*aaaaaaa/).waitFor();
  await attempts.getByText(/Checks failed.*bbbbbbb/).waitFor();
  assert.equal(gradingChecks, 6);
  await student.reload();
  await roadmapGrade.filter({ hasText: 'Checks failed' }).waitFor();
  await gradedRow.getByRole('listitem').filter({ hasText: 'Failed job grade' }).waitFor();
  await attempts.getByText('Recent grading attempts', { exact: true }).click();
  assert.equal(await attempts.getByRole('listitem').count(), 2);
  console.log('Automatic grading updates, manual refresh, and roadmap results passed with simulated GitHub results.');

  await rosterSearch.fill('student@example.test');
  await progress.getByRole('button', { name: 'Search students' }).click();
  await studentProgress.getByText('Weekly labs and projects', { exact: true }).click();
  const weekSevenReview = studentProgress.getByRole('link', { name: 'Review Week 7 project', exact: true });
  const latestWeekSevenId = (await gradedRow.getAttribute('id')).replace(/^submission-/, '');
  assert.equal(await weekSevenReview.getAttribute('href'), '#instructor-review/' + latestWeekSevenId);
  await weekSevenReview.click();
  await instructor.locator('article a[href="https://github.com/example/taskflow/pull/1"]').waitFor();
  await instructor.getByRole('link', { name: 'Back to student progress' }).click();
  assert.equal(await rosterSearch.inputValue(), 'student@example.test');

  const projects = mongoose.connection.collection('academysubmissions');
  const older = new Date('2025-01-01T00:00:00Z');
  await projects.insertMany(Array.from({ length: 102 }, (_, index) => ({
    user: graduate._id, week: 4, status: 'submitted',
    url: 'https://example.test/review-pagination-' + index, createdAt: new Date(older.getTime() + index + 1),
  })));
  const olderFailure = await projects.insertOne({
    user: graduate._id, week: 6, status: 'submitted', notes: 'Earlier submission with failed checks',
    url: 'https://github.com/example/week-six/pull/1', createdAt: older, autograde: { status: 'failed' },
  });
  const olderId = String(olderFailure.insertedId);
  const queuePath = '/api/submissions';
  const firstPage = await (await instructor.request.get(url + queuePath)).json();
  assert(!firstPage.submissions.some(item => item._id === olderId));
  const failedPage = await (await instructor.request.get(url + queuePath + '?grade=failed')).json();
  assert.equal(failedPage.total, 2);
  assert(failedPage.submissions.some(item => item._id === olderId));
  assert.equal((await instructor.request.get(url + queuePath + '?grade=unknown')).status(), 400);
  assert.equal((await instructor.request.get(url + queuePath + '?week=9')).status(), 400);
  const filteredPage = await (await instructor.request.get(
    url + queuePath + '?week=6&status=submitted&grade=failed&q=STUDENT%40EXAMPLE.TEST',
  )).json();
  assert.equal(filteredPage.total, 1);
  assert.equal(filteredPage.submissions[0]._id, olderId);

  const reviewQueue = instructor.getByRole('region', { name: 'Student projects to review' });
  const gradeFilter = reviewQueue.getByLabel('GitHub grading', { exact: true });
  await gradeFilter.selectOption('failed');
  await reviewQueue.getByText('Earlier submission with failed checks', { exact: true }).waitFor();
  await reviewQueue.getByLabel('Review week', { exact: true }).selectOption('7');
  await reviewQueue.getByText('Showing 1 submission.', { exact: true }).waitFor();
  await reviewQueue.getByRole('button', { name: 'Refresh review queue' }).click();
  await reviewQueue.getByText('Showing 1 submission.', { exact: true }).waitFor();
  assert.equal(await gradeFilter.inputValue(), 'failed');
  await gradeFilter.selectOption('waiting');
  const noMatches = reviewQueue.getByText('No submissions match these filters.', { exact: true });
  await noMatches.waitFor();
  await gradeFilter.selectOption('failed');
  await reviewQueue.getByLabel('Review week', { exact: true }).selectOption('6');
  await reviewQueue.getByLabel('Review status', { exact: true }).selectOption('submitted');
  const olderNotes = reviewQueue.getByText('Earlier submission with failed checks', { exact: true });
  await olderNotes.waitFor();
  const queueSearch = reviewQueue.getByRole('searchbox', { name: 'Find a student' });
  await queueSearch.fill('unmatched@example.test');
  await reviewQueue.getByRole('button', { name: 'Search projects' }).click();
  await noMatches.waitFor();
  await queueSearch.fill('STUDENT@EXAMPLE.TEST');
  await reviewQueue.getByRole('button', { name: 'Search projects' }).click();
  await olderNotes.waitFor();
  const flagged = reviewQueue.getByRole('checkbox', { name: 'Follow-up flagged only' });
  await flagged.click();
  await noMatches.waitFor();
  await projects.updateOne({ _id: olderFailure.insertedId }, { $set: { flaggedForFollowUp: true } });
  await reviewQueue.getByRole('button', { name: 'Refresh review queue' }).click();
  await reviewQueue.getByText('Flagged for follow-up.', { exact: false }).waitFor();
  console.log('Instructor student search and combined review filters passed across pages.');

  const instructorGradePath = '/api/submissions/' + olderId + '/autograde';
  let instructorGradeChecks = 0;
  await instructor.route('**' + instructorGradePath, async route => {
    if (++instructorGradeChecks === 1) {
      return route.fulfill({ status: 503, json: { error: 'GitHub is temporarily unavailable.' } });
    }
    const autograde = { status: 'passed', sha: 'b'.repeat(40), checkedAt: new Date() };
    await projects.updateOne({ _id: olderFailure.insertedId }, { $set: { autograde } });
    await route.fulfill({ json: autograde });
  }, { times: 2 });
  const instructorRecheck = reviewQueue.getByRole('button', { name: 'Refresh GitHub result', exact: true });
  await instructorRecheck.click();
  await reviewQueue.getByText('GitHub is temporarily unavailable.', { exact: true }).waitFor();
  await reviewQueue.getByText(/GitHub checks failed/).waitFor();
  await instructorRecheck.click();
  await noMatches.waitFor();
  assert.equal(await gradeFilter.inputValue(), 'failed');
  await gradeFilter.selectOption('passed');
  await reviewQueue.getByText(/GitHub checks passed/).waitFor();
  assert.equal(await queueSearch.inputValue(), 'STUDENT@EXAMPLE.TEST');
  console.log('Instructor grading rechecks moved the project between filtered results without a manual queue refresh.');

  await gradeFilter.selectOption('ungraded');
  await reviewQueue.getByLabel('Review week', { exact: true }).selectOption('4');
  await flagged.click();
  await reviewQueue.getByRole('button', { name: 'Next page' }).click();
  const pageTwoStatus = reviewQueue.getByText(/^Showing 101.* of \d+ submissions\.$/);
  await pageTwoStatus.waitFor();
  const openFromQueue = reviewQueue.getByRole('link', { name: 'Open submission review' }).first();
  const queueReviewHash = await openFromQueue.getAttribute('href');
  const nextQueueRow = reviewQueue.getByRole('article').nth(1);
  const nextReviewHash = await nextQueueRow.getByRole('link', { name: 'Open submission review' }).getAttribute('href');
  const nextProjectUrl = await nextQueueRow.getByRole('link', { name: 'Open student project on example.test' }).getAttribute('href');
  await openFromQueue.click();
  await instructor.getByRole('heading', { name: 'Submission review', exact: true }).waitFor();
  assert.equal(new URL(instructor.url()).hash, queueReviewHash);
  const reviewNav = instructor.getByRole('navigation', { name: 'Instructor navigation' });
  assert.equal(await reviewNav.getByRole('link', { name: 'Previous submission', exact: true }).count(), 0);
  const firstQueueReviewId = queueReviewHash.split('/').at(-2);
  const firstQueueReviewPath = '/api/instructor/submissions/' + firstQueueReviewId;
  const advanceFeedback = 'The project meets the requirements. Add a short README for the next reader.';
  await instructor.getByLabel('Feedback', { exact: true }).fill(advanceFeedback);
  await instructor.route('**' + firstQueueReviewPath, route => route.fulfill({
    status: 503, json: { error: 'Review save temporarily unavailable.' },
  }), { times: 1 });
  const saveAndOpenNext = instructor.getByRole('button', { name: 'Save and open next', exact: true });
  await saveAndOpenNext.click();
  await instructor.getByText('Review save temporarily unavailable.', { exact: true }).waitFor();
  assert.equal(new URL(instructor.url()).hash, queueReviewHash);
  assert.equal(await instructor.getByLabel('Feedback', { exact: true }).inputValue(), advanceFeedback);
  await saveAndOpenNext.click();
  await instructor.waitForURL('**/' + nextReviewHash);
  await instructor.getByRole('link', { name: 'Open student project on example.test' })
    .and(instructor.locator('a[href="' + nextProjectUrl + '"]')).waitFor();
  const savedQueueReview = await (await instructor.request.get(url + firstQueueReviewPath)).json();
  assert.equal(savedQueueReview.feedback, advanceFeedback);
  assert.equal(savedQueueReview.status, 'reviewed');
  await reviewNav.getByRole('link', { name: 'Previous submission', exact: true }).click();
  await instructor.waitForURL('**/' + queueReviewHash);
  await instructor.getByRole('link', { name: 'Back to review queue' }).click();
  await pageTwoStatus.waitFor();
  await instructor.waitForFunction(() => document.activeElement?.id === 'review-queue-heading');
  assert.equal(await queueSearch.inputValue(), 'STUDENT@EXAMPLE.TEST');
  assert.equal(await gradeFilter.inputValue(), 'ungraded');
  assert.equal(await reviewQueue.getByLabel('Review week', { exact: true }).inputValue(), '4');
  assert.equal(await reviewQueue.getByLabel('Review status', { exact: true }).inputValue(), 'submitted');
  assert.equal(await openFromQueue.getAttribute('href'), nextReviewHash);
  console.log('Save and open next kept the draft on error, saved before advancing, and restored the filtered queue.');

  const cooldown = mongoose.connection.collection('academyratelimits');
  const cooldownTime = Date.now();
  const now = () => cooldownTime;
  const { promise: lookupsStarted, resolve: releaseLookups } = Promise.withResolvers();
  let startedLookups = 0;
  const limitedChecker = seconds => createProjectChecker({
    cooldown, now, request: async () => {
      if (++startedLookups === 2) releaseLookups();
      await lookupsStarted;
      return new Response(null, { status: 429, headers: { 'Retry-After': String(seconds) } });
    },
  });
  const cooldownProject = 'https://github.com/example/shared-cooldown/pull/1';
  await Promise.all([limitedChecker(30)(cooldownProject), limitedChecker(60)(cooldownProject)]);
  const persistedCooldown = await cooldown.findOne({ _id: 'github-project-checks' });
  assert.equal(persistedCooldown.retryAt, cooldownTime + 60_000);

  const cooldownSubmission = await mutate(student, 'POST', '/api/submissions', { week: 1, url: cooldownProject });
  assert.equal(cooldownSubmission.status(), 201);
  const cooldownId = (await cooldownSubmission.json())._id;
  const limitedGrade = await mutate(student, 'POST', '/api/submissions/' + cooldownId + '/autograde');
  assert.equal(limitedGrade.status(), 429);
  const limitedBody = await limitedGrade.json();
  assert.equal(limitedBody.code, 'github_rate_limited');
  assert(limitedBody.retryAfter > 0 && limitedBody.retryAfter <= 60);
  assert.equal(limitedGrade.headers()['retry-after'], String(limitedBody.retryAfter));
  const cooldownRecord = await projects.findOne({ _id: new mongoose.Types.ObjectId(cooldownId) });
  assert.equal(cooldownRecord.autograde, undefined);
  console.log('The signed-in grading API honored the longest cooldown saved by separate checker instances.');
  const instructorStats = await instructor.request.get(url + '/api/instructor/stats');
  assert.equal((await instructorStats.json()).githubRetryAt, persistedCooldown.retryAt);
  assert.equal((await student.request.get(url + '/api/instructor/stats')).status(), 403);
  await instructor.clock.install();
  await reviewQueue.getByRole('button', { name: 'Refresh review queue' }).click();
  const gradingPause = reviewQueue.getByRole('status').filter({ hasText: 'GitHub grading is paused until' });
  await gradingPause.waitFor();
  await instructor.clock.fastForward(61_000);
  await gradingPause.waitFor({ state: 'hidden' });
  console.log('The instructor queue displayed the shared GitHub pause and cleared it at the deadline.');
  await recovery.close();
  console.log('Password recovery passed, including one-time links and session revocation.');
  console.log('Signed-in password change passed, including current-password checks and session rotation.');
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
  } finally {
    try {
      for (const { child } of children.reverse()) {
        if (child.pid && child.exitCode === null && child.signalCode === null) {
          const closed = once(child, 'close');
          child.kill();
          await closed;
        }
      }
      if (suppliedMongoPort && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
      await rm(temp, { recursive: true, force: true });
    }
  }
}
