import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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
    const welcome = page.getByRole('region', { name: 'Learn full-stack web development' });
    await welcome.getByRole('link', { name: 'Start the free course' }).waitFor();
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
    const workedExample = project.locator('details').filter({ hasText: 'See a worked example' });
    const stretch = project.locator('details').filter({ hasText: 'Stretch challenge: Add a practice goal' });
    await stretch.locator('summary').click();
    const [goalMarkup, goalScript] = await stretch.locator('pre code').allTextContents();
    const [resetMarkup, resetScript] = await workedExample.locator('pre code').allTextContents();
    const starter = await readFile(new URL('../public/learning-tracker-starter.html', import.meta.url), 'utf8');
    const trackerWithGoal = starter
      .replace('</main>', () => `${resetMarkup}\n${goalMarkup}\n</main>`)
      .replace('// Add a Reset button and its click listener here.', () => resetScript)
      .replaceAll('display.textContent = sessions;', 'display.textContent = sessions;\nupdateGoal();')
      .replace('</script>', () => `${goalScript}\n</script>`);
    const goalPage = await browser.newPage({ viewport: { width, height: 844 } });
    await goalPage.setContent(trackerWithGoal);
    const goalStatus = goalPage.getByRole('status').filter({ hasText: /goal/ });
    assert.equal(await goalStatus.textContent(), 'Log 3 more sessions to reach your goal.');
    const log = goalPage.getByRole('button', { name: 'Log a session' });
    await log.click();
    await log.click();
    assert.equal(await goalStatus.textContent(), 'Log 1 more session to reach your goal.');
    await log.click();
    assert.equal(await goalStatus.textContent(), 'Practice goal reached!');
    await log.click();
    assert.equal(await goalStatus.textContent(), 'Practice goal reached!');
    await goalPage.getByRole('button', { name: 'Reset' }).click();
    assert.equal(await goalStatus.textContent(), 'Log 3 more sessions to reach your goal.');
    await goalPage.close();
    for (const task of await project.getByRole('checkbox').all()) await task.check();
    await starterPath.getByRole('link', { name: 'Publish your Learning Tracker' }).click();
    assert.equal(new URL(page.url()).hash, '#tracker-portfolio');
    await page.waitForFunction(() => document.activeElement?.id === 'tracker-portfolio');
    await page.reload();
    await page.waitForFunction(() => document.activeElement?.id === 'tracker-portfolio');
    const [readme] = await Promise.all([
      page.waitForEvent('download'),
      project.getByRole('link', { name: 'Download README template' }).click(),
    ]);
    assert.equal(readme.suggestedFilename(), 'README.md');
    assert.match(await readFile(await readme.path(), 'utf8'), /# Learning Tracker[\s\S]*## Live demo/);
    const repository = project.getByRole('textbox', { name: 'Repository URL' });
    const demo = project.getByRole('textbox', { name: 'Live demo URL' });
    const savePortfolio = project.getByRole('button', { name: 'Save portfolio draft' });
    const description = project.getByRole('textbox', { name: 'What your tracker does' });
    const testNotes = project.getByRole('textbox', { name: 'What happened when you tested it' });
    await description.fill('It counts my daily web practice sessions.');
    await testNotes.fill('I logged two sessions, then Reset returned the count to zero.');
    await repository.fill('https://github.com/example/learning-tracker');
    await demo.fill('http://example.com');
    await savePortfolio.click();
    await project.getByText('Enter an HTTPS address for the live demo url.').waitFor();
    await demo.fill('https://example.github.io/learning-tracker/');
    await savePortfolio.click();
    await project.getByText('Portfolio draft saved.').waitFor();
    assert.equal(await project.getByRole('link', { name: 'Open live demo' }).getAttribute('href'), await demo.inputValue());
    const [portfolioReadme] = await Promise.all([
      page.waitForEvent('download'),
      project.getByRole('button', { name: 'Download saved README draft' }).click(),
    ]);
    assert.equal(portfolioReadme.suggestedFilename(), 'README.md');
    const markdown = await readFile(await portfolioReadme.path(), 'utf8');
    assert(markdown.includes('## Live demo\n\n<https://example.github.io/learning-tracker/>'));
    assert(markdown.includes('## Source code\n\n<https://github.com/example/learning-tracker>'));
    assert(markdown.includes('## How I tested it'));
    assert(markdown.includes('It counts my daily web practice sessions.'));
    assert(markdown.includes('I logged two sessions, then Reset returned the count to zero.'));

    const completion = page.getByText('5 of 5 steps complete', { exact: true });
    await completion.waitFor();
    await starterPath.getByRole('link', { name: 'Continue with free practice' }).click();
    assert.equal(new URL(page.url()).hash, '#practice-progress');
    await page.waitForFunction(() => document.activeElement?.id === 'practice-progress');
    const practiceProgress = page.locator('#practice-progress');
    const checklist = practiceProgress.getByRole('list', { name: 'Free practice checklist' });
    const apiChecklistItem = checklist.getByRole('listitem').filter({ hasText: 'Week 4' });
    assert.equal(await checklist.getByRole('listitem').count(), 5);
    assert.match(await apiChecklistItem.textContent(), /Incomplete$/);
    await checklist.getByRole('link', { name: /Week 8/ }).click();
    await page.waitForFunction(() => document.activeElement?.id === 'free-capstone-practice');
    const earlyCapstone = page.locator('#free-capstone-practice');
    await earlyCapstone.getByRole('button', { name: 'Mark practice complete', exact: true }).click();
    await earlyCapstone.getByText('Practice marked complete.', { exact: true }).waitFor();
    await earlyCapstone.getByRole('link', { name: 'Continue to Week 4' }).click();
    await page.waitForFunction(() => document.activeElement?.id === 'free-api-practice');
    await earlyCapstone.getByRole('button', { name: 'Mark practice incomplete' }).click();
    await earlyCapstone.getByRole('link', { name: 'View practice progress' }).click();
    await page.waitForFunction(() => document.activeElement?.id === 'practice-progress');
    await practiceProgress.getByText(/^0 of 5 Week/).waitFor();
    await practiceProgress.getByRole('link', { name: 'Start practice at Week 4' }).click();
    assert.equal(new URL(page.url()).hash, '#free-api-practice');
    const apiPractice = page.locator('#free-api-practice');
    await apiPractice.getByRole('combobox', { name: 'Quote scenario' }).selectOption('retry');
    await apiPractice.getByRole('button', { name: 'Fetch quote' }).click();
    await apiPractice.getByText(/^503 Service Unavailable/).waitFor();
    await apiPractice.getByRole('button', { name: 'Retry quote' }).click();
    await apiPractice.getByText(/^200 OK/).waitFor();
    const liveQuote = apiPractice.locator('details').filter({ hasText: 'Send a real request and read JSON' });
    await liveQuote.locator('summary').click();
    await page.route('**/practice-quote.json', route => route.fulfill({ status: 503 }), { times: 1 });
    await liveQuote.getByRole('button', { name: 'Fetch quote JSON' }).click();
    await liveQuote.getByText('HTTP 503. Try the request again.').waitFor();
    await liveQuote.getByRole('button', { name: 'Retry JSON request' }).click();
    await liveQuote.getByText('HTTP 200. Quote received.').waitFor();
    await liveQuote.getByText(/"quote": "Build one small thing, then test it."/).waitFor();
    await apiPractice.getByRole('button', { name: 'Mark practice complete', exact: true }).click();
    await practiceProgress.getByText(/^1 of 5 Week/).waitFor();
    assert.match(await apiChecklistItem.textContent(), / Complete$/);
    await page.reload();
    await project.getByText('Publish your tracker with GitHub Pages', { exact: true }).click();
    assert.equal(await repository.inputValue(), 'https://github.com/example/learning-tracker');
    assert.equal(await demo.inputValue(), 'https://example.github.io/learning-tracker/');
    assert.equal(await description.inputValue(), 'It counts my daily web practice sessions.');
    assert.equal(await testNotes.inputValue(), 'I logged two sessions, then Reset returned the count to zero.');
    await demo.clear();
    await savePortfolio.click();
    assert.equal(await project.getByRole('link', { name: 'Open live demo' }).count(), 0);
    assert.equal(await project.getByRole('link', { name: 'Open repository' }).count(), 1);
    await completion.waitFor();
    await practiceProgress.getByText(/^1 of 5 Week/).waitFor();
    await apiPractice.getByRole('button', { name: 'Mark practice incomplete' }).waitFor();
    await page.goto('http://127.0.0.1:' + port);
    const resumePractice = welcome.getByRole('link', { name: 'Resume at Week 5', exact: true });
    await resumePractice.focus();
    await page.keyboard.press('Enter');
    assert.equal(new URL(page.url()).hash, '#free-react-practice');
    await page.waitForFunction(() => document.activeElement?.id === 'free-react-practice');
    await practiceProgress.getByRole('link', { name: 'Resume practice at Week 5' }).click();
    assert.equal(new URL(page.url()).hash, '#free-react-practice');

    const remainingPractice = [
      '#free-react-practice',
      '#free-task-api-practice',
      '#free-database-practice',
      '#free-capstone-practice',
    ];
    for (const [index, hash] of remainingPractice.entries()) {
      assert.equal(new URL(page.url()).hash, hash);
      const lab = page.locator(hash);
      await lab.getByRole('button', { name: 'Mark practice complete', exact: true }).click();
      const nextLabel = index === remainingPractice.length - 1
        ? 'View practice progress'
        : 'Continue to Week ' + (index + 6);
      await lab.getByRole('link', { name: nextLabel, exact: true }).click();
    }
    assert.equal(new URL(page.url()).hash, '#practice-progress');
    const finishedPractice = practiceProgress.getByRole('heading', { name: 'You finished all five free practice exercises!' });
    await finishedPractice.waitFor();
    await practiceProgress.getByText(/^5 of 5 Week/).waitFor();
    await page.reload();
    await finishedPractice.waitFor();
    assert.equal(await welcome.getByRole('link', { name: /Resume at Week/ }).count(), 0);
    assert.equal(await welcome.getByRole('link', { name: 'View free practice progress' }).getAttribute('href'), '#practice-progress');
    await practiceProgress.getByText('Preview the TaskFlow capstone', { exact: true }).click();
    const capstoneImage = practiceProgress.getByRole('img', { name: /TaskFlow dashboard/ });
    await capstoneImage.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const image = document.querySelector('.taskflow-preview img');
      return image?.complete && image.naturalWidth > 0;
    });
    const previewBounds = await capstoneImage.boundingBox();
    assert(previewBounds && previewBounds.x >= 0 && previewBounds.x + previewBounds.width <= width);
    await practiceProgress.getByRole('link', { name: 'Compare enrollment options' }).click();
    assert.equal(new URL(page.url()).hash, '#pricing');

    const capstonePractice = page.locator('#free-capstone-practice');
    await capstonePractice.getByRole('button', { name: 'Mark practice incomplete' }).click();
    await practiceProgress.getByText(/^4 of 5 Week/).waitFor();
    await finishedPractice.waitFor({ state: 'hidden' });
    await practiceProgress.getByRole('link', { name: 'Resume practice at Week 8' }).click();
    assert.equal(new URL(page.url()).hash, '#free-capstone-practice');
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

    const sharedLinkPage = await browser.newPage({ viewport: { width, height: 844 } });
    await sharedLinkPage.goto('http://127.0.0.1:' + port + '/#free-react-practice');
    await sharedLinkPage.waitForFunction(() => document.activeElement?.id === 'free-react-practice');
    const exerciseBounds = await sharedLinkPage.locator('#free-react-practice').boundingBox();
    const headerBounds = await sharedLinkPage.locator('header').boundingBox();
    assert(exerciseBounds && headerBounds && exerciseBounds.y >= headerBounds.height - 1 && exerciseBounds.y < 844);
    await sharedLinkPage.close();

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
