import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const server = await createServer({
  configFile: false,
  plugins: [react()],
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch({ channel: process.env.ACADEMY_BROWSER_CHANNEL || 'chrome' });

  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    await page.goto('http://127.0.0.1:' + port);
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').textContent(), 'Skip to main content');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator(':focus').getAttribute('id'), 'top');
    const guideShortcut = page.getByRole('link', { name: 'Talk to the AI Assistant', exact: true });
    const shortcutBounds = await guideShortcut.boundingBox();
    assert(shortcutBounds && shortcutBounds.y >= 0 && shortcutBounds.y + shortcutBounds.height <= 844);
    await guideShortcut.click();
    await page.waitForFunction(() => document.activeElement?.id === 'academy-guide');
    const starterPath = page.locator('#starter-path');
    const openCourse = page.getByRole('link', { name: 'Open the free course', exact: true });
    await openCourse.click();
    await page.waitForFunction(() => document.activeElement?.id === 'starter-path');
    await starterPath.getByRole('link', { name: 'Find the AI Academy Guide' }).click();
    await page.waitForFunction(() => document.activeElement?.id === 'academy-guide');
    await starterPath.getByRole('link', { name: 'Start with HTML', exact: true }).click();
    const header = await page.locator('header').boundingBox();
    const html = page.locator('#free');
    assert((await html.boundingBox()).y >= header.height - 1);

    const guide = html.getByRole('region', { name: 'Academy Guide', exact: true });
    let guideRequests = 0;
    await page.route('https://embed.liveavatar.com/v1/**', route => {
      guideRequests += 1;
      return route.fulfill({ contentType: 'text/html', body: '<h1>Guide test player</h1>' });
    });
    assert.equal(await guide.locator('iframe').count(), 0);
    assert.equal(guideRequests, 0);
    await guide.getByRole('button', { name: 'Talk to the AI Assistant' }).click();
    const player = guide.locator('iframe');
    await player.contentFrame().getByRole('heading', { name: 'Guide test player' }).waitFor();
    assert.equal(guideRequests, 1);
    assert.equal(await player.getAttribute('allow'), 'microphone https://embed.liveavatar.com');
    await guide.getByRole('button', { name: 'Close Academy Guide' }).click();
    assert.equal(await player.count(), 0);

    const editor = html.getByRole('textbox', { name: 'Your HTML code' });
    await editor.fill('<h1>Hello, world!</h1><p>I am learning HTML.</p><ul><li>Read</li><li>Write</li></ul>');
    await html.getByRole('button', { name: 'Run and check' }).click();
    await html.getByText('1 of 3 checks passed.').waitFor();
    await html.getByText('Write your own introduction inside a paragraph tag.').waitFor();

    const draft = '<h1>Practice</h1><p>Keep learning</p><ul><li>Read</li><li>Write</li></ul>';
    await editor.fill(draft);
    await html.getByRole('button', { name: 'Run and check' }).click();
    await html.getByText('All three checks passed.', { exact: false }).waitFor();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      html.getByRole('button', { name: 'Download HTML' }).click(),
    ]);
    assert.equal(download.suggestedFilename(), 'my-introduction.html');
    await openCourse.click();
    await starterPath.getByRole('link', { name: 'Next: Style a card with CSS', exact: true }).click();
    assert.equal(new URL(page.url()).hash, '#free-css');

    const css = page.locator('#free-css');
    await css.getByRole('slider', { name: /Inside spacing/ }).fill('32');
    await css.getByRole('slider', { name: /Corner roundness/ }).fill('8');
    await css.getByRole('button', { name: 'Check spacing' }).click();
    await css.getByText('Challenge complete. Both properties match.').waitFor();

    const js = page.locator('#free-js');
    for (let click = 0; click < 3; click++) await js.getByRole('button', { name: 'Add one' }).click();
    await js.getByRole('button', { name: 'Reset', exact: true }).click();
    await js.getByText('Challenge complete.', { exact: false }).waitFor();

    const review = page.locator('#free-review');
    const checkAnswers = review.getByRole('button', { name: 'Check answers' });
    assert(await checkAnswers.isDisabled());
    for (const name of ['<h1>', 'color', 'The click event listener']) {
      await review.getByRole('radio', { name, exact: true }).check();
    }
    await checkAnswers.click();
    await review.getByText('2 of 3 correct').waitFor();
    await review.getByRole('link', { name: 'Revisit the CSS lesson' }).click();
    assert.equal(new URL(page.url()).hash, '#free-css');
    await review.getByRole('button', { name: 'Try again' }).click();
    assert(await checkAnswers.isDisabled());
    for (const name of ['<h1>', 'padding', 'The click event listener']) {
      await review.getByRole('radio', { name, exact: true }).check();
    }
    await review.getByRole('button', { name: 'Check answers' }).click();
    await review.getByText('3 of 3 correct').waitFor();

    const project = page.locator('#free-project');
    await project.scrollIntoViewIfNeeded();
    const tracker = project.frameLocator('iframe[title="Interactive Learning Tracker starter"]');
    await tracker.getByRole('button', { name: 'Log a session' }).click();
    assert.equal(await tracker.locator('#sessions').textContent(), '1');
    for (const task of await project.getByRole('checkbox').all()) await task.check();

    const completion = page.getByText('5 of 5 steps complete', { exact: true });
    await completion.waitFor();
    await page.reload();
    await completion.waitFor();
    assert.equal(await editor.inputValue(), draft);
    const account = page.locator('#account');
    const password = account.getByLabel('Password', { exact: true });
    await password.fill('example-password');
    await account.getByRole('button', { name: 'Show password' }).click();
    assert.equal(await password.getAttribute('type'), 'text');
    await account.getByRole('button', { name: /Create an account/ }).click();
    assert.equal(await password.getAttribute('type'), 'password');
    await account.getByRole('button', { name: 'Show password' }).click();
    assert.equal(await password.getAttribute('type'), 'text');
    await account.getByRole('button', { name: 'Hide password' }).click();
    assert.equal(await password.getAttribute('type'), 'password');
    assert.equal(await password.inputValue(), 'example-password');

    await page.close();
    console.log('Free course passed at ' + width + 'px.');
  }
} finally {
  try {
    await browser?.close();
  } finally {
    await server.close();
  }
}
