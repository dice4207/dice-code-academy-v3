import { deflateRawSync } from 'node:zlib';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { taskFlowLabs } from '../src/taskFlowLabs.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const weeks = [
  ['mern-bootcamp-week-01-structure.svg', 'Dev Setup, Git & HTML5'],
  ['mern-bootcamp-week-02-structure.svg', 'CSS3 & Responsive Layouts'],
  ['mern-bootcamp-week-03-structure.svg', 'JavaScript Fundamentals'],
  ['mern-bootcamp-week-04-structure.svg', 'DOM & Async JavaScript'],
  ['mern-bootcamp-week-05-structure.svg', 'React Fundamentals'],
  ['mern-bootcamp-week-06-structure.svg', 'Node.js & Express'],
  ['mern-bootcamp-week-07-structure.svg', 'MongoDB Atlas & Mongoose'],
  ['mern-bootcamp-week-08-structure.svg', 'Full-Stack Capstone'],
];

const weekOne = [
  '1. Create and clone your repository from the Week 1 template; make a feature branch.',
  '2. Build semantic Home, Projects, and Contact pages with consistent navigation and a labeled contact form.',
  '3. Make at least four distinct commits, push your branch, and open a pull request.',
  '4. Publish the finished site with GitHub Pages, test it, and add its URL to README and the pull request.',
  '5. Run npm test and submit the pull request URL for instructor review.',
];
const weekGuides = weeks.map(([file, title], index) => {
  const week = index + 1;
  if (week === 1) return `WEEK 1: ${title}\nDiagram: ${file}\nTemplate: https://github.com/dice4207/mern-bootcamp-week-01\nOnline lab: https://dicejonesstudio.com/#lesson/week-1-lab\nChecklist:\n${weekOne.map(item => `  ${item}`).join('\n')}`;
  const lab = taskFlowLabs[week];
  return `WEEK ${week}: ${lab.title}\nDiagram: ${file}\nDeliverable: ${lab.deliverable}\nDeployment target: ${lab.target}\nTemplate: https://github.com/dice4207/${lab.name}\nOnline lab: https://dicejonesstudio.com/#lesson/week-${week}-lab\nChecklist:\n${lab.checks.map((item, checkIndex) => `  ${checkIndex + 1}. ${item}`).join('\n')}`;
});
const readme = `DICE JONES CODE ACADEMY - OFFLINE LAB PACK\n\n` +
  `Each week includes a visual SVG guide and an exercise checklist. Open the SVG in a browser or vector editor. Starter templates and online lessons need an internet connection.\n\n` +
  weekGuides.join('\n\n' + '-'.repeat(72) + '\n\n') +
  '\n\nThe checklists are study aids. Follow the online course page for current instructions and submit work through the enrolled student dashboard.\n';

const worksheet = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Dice Jones Code Academy - Course Progress Worksheet</title>
  <style>
    :root { color-scheme: light; font: 16px/1.5 system-ui, sans-serif; color: #172235; }
    body { max-width: 900px; margin: 2rem auto; padding: 0 1rem; }
    h1, h2 { line-height: 1.2; }
    .identity { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin: 1.5rem 0; }
    .field { width: 100%; min-height: 2.5rem; padding: .45rem .2rem; border: 0; border-bottom: 1px solid #738094; border-radius: 0; background: transparent; color: inherit; font: inherit; }
    .week { border: 1px solid #aab3c0; border-radius: .6rem; padding: 1rem; margin: 1rem 0; break-inside: avoid; }
    .checks { display: flex; flex-wrap: wrap; gap: .65rem 1.25rem; }
    label { display: inline-flex; align-items: center; gap: .4rem; }
    input[type=checkbox] { width: 1.1rem; height: 1.1rem; }
    .notes { min-height: 3rem; width: 100%; margin-top: .5rem; padding: .45rem; border: 1px solid #aab3c0; border-radius: .3rem; background: transparent; color: inherit; font: inherit; resize: vertical; }
    .muted { color: #4a586d; }
    .rehearsing #presentation-outline li { display: none; }
    .rehearsing #presentation-outline li.current-prompt { display: list-item; }
    .visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
    button { padding: .6rem .9rem; font: inherit; cursor: pointer; }
    @media print { body { margin: 0; max-width: none; } .week { border-color: #687386; } .no-print { display: none; } #presentation-outline li { display: list-item !important; } }
  </style>
</head>
<body>
  <h1>Eight-week course progress worksheet</h1>
  <p class="muted">Print this page or fill it in on your device. Digital entries autosave in this browser on this device; they are not sent to the Academy and do not update account progress.</p>
  <p class="no-print">
    <button id="export-saved" type="button">Download a worksheet backup</button>
    <label for="import-saved">Restore a worksheet backup</label><input id="import-saved" type="file" accept="application/json,.json">
    <button id="clear-saved" type="button">Clear saved worksheet entries</button>
    <span id="save-status" role="status" aria-live="polite"></span>
  </p>
  <div class="identity"><label>Student name<input class="field" data-save="student-name" autocomplete="name"></label><label>Course start date<input class="field" data-save="course-start-date" type="date"></label></div>
  ${weeks.map(([, fallbackTitle], index) => {
    const week = index + 1;
    const lab = taskFlowLabs[week];
    const title = lab?.title ?? fallbackTitle;
    return `<section class="week"><h2>Week ${week}: ${title}</h2><div class="checks"><label><input type="checkbox" data-save="week-${week}-lessons"> Lessons reviewed</label><label><input type="checkbox" data-save="week-${week}-submitted"> Project submitted</label><label><input type="checkbox" data-save="week-${week}-reviewed"> Instructor review received</label><label><input type="checkbox" data-save="week-${week}-revision"> Revision complete</label></div><label>Project URL<input class="field" data-save="week-${week}-url" type="url"></label><label>Feedback or next step<textarea class="notes" data-save="week-${week}-notes" rows="2"></textarea></label></section>`;
  }).join('\n')}
  <section class="week" aria-labelledby="capstone-demo-heading">
    <h2 id="capstone-demo-heading">Capstone demo preparation</h2>
    <p>Use the same evidence checklist as the online Week 8 submission.</p>
    <div class="checks">
      <label><input type="checkbox" data-save="capstone-tasks"> Demonstrated create, complete, delete, and persistence</label>
      <label><input type="checkbox" data-save="capstone-isolation"> Tested two-account data isolation</label>
      <label><input type="checkbox" data-save="capstone-setup"> README includes setup and test steps</label>
      <label><input type="checkbox" data-save="capstone-responsive"> Checked a narrow screen and keyboard use</label>
    </div>
    <label>Deployed client URL<input class="field" data-save="capstone-client-url" type="url"></label>
    <label>API health URL<input class="field" data-save="capstone-api-url" type="url"></label>
    <label>README or repository URL<input class="field" data-save="capstone-readme-url" type="url"></label>
    <label>Demo notes and verification evidence<textarea class="notes" data-save="capstone-demo-notes" rows="4"></textarea></label>
    <h3>Capstone demo run sheet</h3>
    <p>Record what you observed. Do not write passwords, tokens, or other secrets here.</p>
    <ol>
      <li><label><input type="checkbox" data-save="demo-health-done"> Open the deployed client and API health URL.</label><textarea class="notes" data-save="demo-health-result" rows="2" aria-label="Health check result" placeholder="Record the URLs and observed status"></textarea></li>
      <li><label><input type="checkbox" data-save="demo-task-actions-done"> Sign in to your demo account; create, complete, and delete a sample task.</label><textarea class="notes" data-save="demo-task-actions-result" rows="2" aria-label="Task action result" placeholder="Record the observed task behavior"></textarea></li>
      <li><label><input type="checkbox" data-save="demo-persistence-done"> Reload the app and confirm the remaining task state persists.</label><textarea class="notes" data-save="demo-persistence-result" rows="2" aria-label="Persistence result" placeholder="Record what remained after reload"></textarea></li>
      <li><label><input type="checkbox" data-save="demo-isolation-done"> Sign in to a second test account and confirm the first account's tasks are not visible.</label><textarea class="notes" data-save="demo-isolation-result" rows="2" aria-label="Account isolation result" placeholder="Record the isolation result; never record credentials"></textarea></li>
      <li><label><input type="checkbox" data-save="demo-mobile-done"> Check the app at a narrow mobile width.</label><textarea class="notes" data-save="demo-mobile-result" rows="2" aria-label="Mobile check result" placeholder="Record viewport and any layout issues"></textarea></li>
      <li><label><input type="checkbox" data-save="demo-keyboard-done"> Navigate key controls with a keyboard and confirm visible focus.</label><textarea class="notes" data-save="demo-keyboard-result" rows="2" aria-label="Keyboard check result" placeholder="Record controls checked and result"></textarea></li>
    </ol>
    <h3>Fix and retest log</h3>
    <p>For any failed check, write the observed issue, the change you made, and the result after testing again.</p>
    ${[1, 2, 3].map(index => `<div class="week"><h4>Issue ${index}</h4><label>What failed<textarea class="notes" data-save="capstone-fix-${index}-issue" rows="2"></textarea></label><label>Change made<textarea class="notes" data-save="capstone-fix-${index}-change" rows="2"></textarea></label><label>Retest result<textarea class="notes" data-save="capstone-fix-${index}-retest" rows="2"></textarea></label><label><input type="checkbox" data-save="capstone-fix-${index}-verified"> Retest passed</label></div>`).join('')}
    <h3>Three-minute project presentation</h3>
    <ol id="presentation-outline">
      <li class="presentation-prompt"><strong>0:00–0:30 · Problem and result.</strong> What user need does TaskFlow address?</li>
      <li class="presentation-prompt"><strong>0:30–1:15 · Architecture.</strong> How do the React client, Express API, MongoDB, and account system work together?</li>
      <li class="presentation-prompt"><strong>1:15–2:15 · Live walkthrough.</strong> Show the task flow and the account-isolation evidence.</li>
      <li class="presentation-prompt"><strong>2:15–2:45 · One decision or challenge.</strong> Explain a tradeoff or bug, what you changed, and how you verified it.</li>
      <li class="presentation-prompt"><strong>2:45–3:00 · Next step.</strong> Name one improvement you would make next and why.</li>
    </ol>
    <div class="no-print" aria-label="Three-minute presentation rehearsal timer">
      <p><strong>Rehearse the presentation</strong></p>
      <p id="presentation-time" aria-label="Time remaining">3:00</p>
      <p id="presentation-stage" aria-live="off">Ready: problem and result</p>
      <p id="presentation-announcement" class="visually-hidden" role="status" aria-live="polite">Ready: problem and result</p>
      <button id="presentation-start" type="button">Start</button>
      <button id="presentation-reset" type="button">Reset</button>
    </div>
    <label>Opening: user need and project result<textarea class="notes" data-save="presentation-opening" rows="2"></textarea></label>
    <label>Architecture explanation<textarea class="notes" data-save="presentation-architecture" rows="3"></textarea></label>
    <label>Technical decision or challenge and evidence<textarea class="notes" data-save="presentation-challenge" rows="3"></textarea></label>
    <label>Next improvement<textarea class="notes" data-save="presentation-next-step" rows="2"></textarea></label>
  </section>
  <label>Course reflection<textarea class="notes" data-save="course-reflection" rows="4"></textarea></label>
  <script>
    (() => {
      const timerDisplay = document.getElementById('presentation-time');
      const timerStage = document.getElementById('presentation-stage');
      const timerAnnouncement = document.getElementById('presentation-announcement');
      const timerButton = document.getElementById('presentation-start');
      const stageNames = ['Problem and result', 'Architecture', 'Live walkthrough', 'Decision or challenge', 'Next step'];
      const nextStageAt = [150, 105, 45, 15];
      const prompts = [...document.querySelectorAll('#presentation-outline .presentation-prompt')];
      let secondsLeft = 180;
      let timer = null;
      let announcedStage = 'Ready: problem and result';
      const announceStage = message => {
        if (message === announcedStage) return;
        announcedStage = message;
        timerAnnouncement.textContent = message;
      };
      const renderTimer = () => {
        timerDisplay.textContent = Math.floor(secondsLeft / 60) + ':' + String(secondsLeft % 60).padStart(2, '0');
        const stageIndex = nextStageAt.findIndex(start => secondsLeft > start);
        const current = Math.max(0, stageIndex);
        prompts.forEach((prompt, index) => prompt.classList.toggle('current-prompt', secondsLeft > 0 && index === current));
        const message = secondsLeft === 0 ? 'Time. Finish your presentation.' : 'Now: ' + stageNames[current];
        timerStage.textContent = message;
        announceStage(message);
      };
      timerButton.addEventListener('click', () => {
        if (timer) {
          clearInterval(timer);
          timer = null;
          timerButton.textContent = 'Resume';
          return;
        }
        if (secondsLeft === 0) secondsLeft = 180;
        document.body.classList.add('rehearsing');
        timerButton.textContent = 'Pause';
        renderTimer();
        timer = setInterval(() => {
          secondsLeft = Math.max(0, secondsLeft - 1);
          renderTimer();
          if (secondsLeft === 0) {
            clearInterval(timer);
            timer = null;
            timerButton.textContent = 'Start again';
          }
        }, 1000);
      });
      document.getElementById('presentation-reset').addEventListener('click', () => {
        if (timer) clearInterval(timer);
        timer = null;
        secondsLeft = 180;
        document.body.classList.remove('rehearsing');
        timerButton.textContent = 'Start';
        announcedStage = '';
        renderTimer();
      });
      const storageKey = 'dice-code-academy-progress-worksheet-v1';
      const fields = [...document.querySelectorAll('[data-save]')];
      const status = document.getElementById('save-status');
      let memoryValues = {};
      const readSaved = () => {
        try {
          const stored = localStorage.getItem(storageKey);
          if (stored) return JSON.parse(stored);
        } catch {}
        return memoryValues;
      };
      const saved = readSaved();
      let storageAvailable = true;
      for (const field of fields) {
        const value = saved[field.dataset.save];
        if (value !== undefined) {
          if (field.type === 'checkbox') field.checked = Boolean(value);
          else field.value = String(value);
        }
        const persist = () => {
          const values = readSaved();
          values[field.dataset.save] = field.type === 'checkbox' ? field.checked : field.value;
          memoryValues = values;
          try { localStorage.setItem(storageKey, JSON.stringify(values)); status.textContent = 'Saved on this device.'; }
          catch { storageAvailable = false; status.textContent = 'Browser storage is unavailable. Entries remain while this page is open; download a backup to keep them.'; }
        };
        field.addEventListener(field.type === 'checkbox' ? 'change' : 'input', persist);
      }
      document.getElementById('export-saved').addEventListener('click', () => {
        const values = Object.fromEntries(fields.map(field => [field.dataset.save, field.type === 'checkbox' ? field.checked : field.value]));
        const blob = new Blob([JSON.stringify({ version: 1, values }, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'dice-code-academy-worksheet-backup.json';
        link.click();
        URL.revokeObjectURL(url);
        status.textContent = 'Backup downloaded to your device.';
      });
      document.getElementById('import-saved').addEventListener('change', async event => {
        const file = event.target.files?.[0];
        if (!file) return;
        try {
          const backup = JSON.parse(await file.text());
          if (backup?.version !== 1 || !backup.values || typeof backup.values !== 'object' || Array.isArray(backup.values)) throw new Error('Invalid backup format');
          const values = {};
          for (const field of fields) {
            const value = backup.values[field.dataset.save];
            if (field.type === 'checkbox' && typeof value === 'boolean') values[field.dataset.save] = value;
            if (field.type !== 'checkbox' && typeof value === 'string') values[field.dataset.save] = value.slice(0, 5000);
          }
          localStorage.setItem(storageKey, JSON.stringify(values));
          memoryValues = values;
          storageAvailable = true;
          for (const field of fields) {
            const value = values[field.dataset.save];
            if (value === undefined) continue;
            if (field.type === 'checkbox') field.checked = value;
            else field.value = value;
          }
          status.textContent = storageAvailable ? 'Backup restored and saved in this browser.' : 'Backup restored for this page. Download a backup to keep it after closing.';
        } catch {
          try {
            const backup = JSON.parse(await file.text());
            if (backup?.version !== 1 || !backup.values || typeof backup.values !== 'object' || Array.isArray(backup.values)) throw new Error('Invalid backup format');
            memoryValues = Object.fromEntries(fields.flatMap(field => {
              const value = backup.values[field.dataset.save];
              return field.type === 'checkbox' && typeof value === 'boolean' || field.type !== 'checkbox' && typeof value === 'string'
                ? [[field.dataset.save, field.type === 'checkbox' ? value : value.slice(0, 5000)]]
                : [];
            }));
            for (const field of fields) {
              const value = memoryValues[field.dataset.save];
              if (value === undefined) continue;
              if (field.type === 'checkbox') field.checked = value;
              else field.value = value;
            }
            storageAvailable = false;
            status.textContent = 'Backup restored for this page. Download a backup to keep it after closing.';
          } catch {
            status.textContent = 'Could not restore that file. Choose a valid Academy worksheet backup.';
          }
        } finally {
          event.target.value = '';
        }
      });
      document.getElementById('clear-saved').addEventListener('click', () => {
        memoryValues = {};
        try { localStorage.removeItem(storageKey); }
        catch { storageAvailable = false; }
        for (const field of fields) {
          if (field.type === 'checkbox') field.checked = false;
          else field.value = '';
        }
        status.textContent = storageAvailable ? 'Saved entries cleared.' : 'Entries cleared for this page.';
      });
      try { localStorage.getItem(storageKey); }
      catch { storageAvailable = false; status.textContent = 'Browser storage is unavailable. Download a backup to keep entries after closing.'; }
    })();
  </script>
</body>
</html>`;

const encoder = new TextEncoder();
await writeFile(resolve(root, 'public', 'course-progress-worksheet.html'), encoder.encode(worksheet));
const files = [['README.txt', encoder.encode(readme)], ['course-progress-worksheet.html', encoder.encode(worksheet)]];
for (const [name] of weeks) files.push([name, await readFile(resolve(root, 'public', name))]);

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function u16(value) { const out = Buffer.alloc(2); out.writeUInt16LE(value); return out; }
function u32(value) { const out = Buffer.alloc(4); out.writeUInt32LE(value >>> 0); return out; }

const localParts = [];
const directoryParts = [];
let offset = 0;
for (const [name, data] of files) {
  const nameBytes = Buffer.from(name, 'utf8');
  const compressed = deflateRawSync(data);
  const crc = crc32(data);
  const local = Buffer.concat([u32(0x04034b50), u16(20), u16(0x800), u16(8), u16(0), u16(0), u32(crc), u32(compressed.length), u32(data.length), u16(nameBytes.length), u16(0), nameBytes, compressed]);
  localParts.push(local);
  directoryParts.push(Buffer.concat([u32(0x02014b50), u16(20), u16(20), u16(0x800), u16(8), u16(0), u16(0), u32(crc), u32(compressed.length), u32(data.length), u16(nameBytes.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), nameBytes]));
  offset += local.length;
}
const directory = Buffer.concat(directoryParts);
const end = Buffer.concat([u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(directory.length), u32(offset), u16(0)]);
const output = resolve(root, 'public', 'dice-code-academy-offline-labs.zip');
await writeFile(output, Buffer.concat([...localParts, directory, end]));
console.log(`Created ${output} with ${files.length} files.`);
