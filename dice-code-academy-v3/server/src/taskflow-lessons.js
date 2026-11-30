export const taskFlowLessons = [
  [
    ['Read the semantic dashboard markup', `
Open the Week 2 template in Live Server. Find aside, nav, main, header, and the task list. In DevTools > Elements, select one .task-card and inspect its box model. Padding lives inside the border. Margin lives outside it.

Practice
Change the card padding and compare the highlighted box in DevTools. Keep the original headings and link labels so keyboard and screen-reader users can find the tasks. `],
    ['Lay out a sidebar with Flexbox', `
Flexbox handles one axis. On a small screen put nav links in a row and let them wrap. Add to styles.css:
~~~
.sidebar { background: #172942; color: white; }
.sidebar nav { display: flex; flex-wrap: wrap; gap: .75rem; }
.sidebar a { color: white; }
.task-card { display: flex; justify-content: space-between; flex-wrap: wrap; gap: .75rem; }
~~~
Check your work
Increase browser text size. Observe whether links and task labels still wrap. `],
    ['Build responsive task cards with Grid', `
Use one column by default, then give the layout a sidebar when there is enough room.
~~~
.task-grid { display: grid; gap: 1rem; }
main { min-width: 0; }
@media (min-width: 48rem) {
  .dashboard { display: grid; grid-template-columns: 12rem minmax(0, 1fr); }
  .sidebar nav { flex-direction: column; }
  .task-grid { grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
}
~~~
Check your work
Compare 320px and 1024px in responsive mode. Add a long title and check that the page does not scroll sideways. Try the same test with keyboard zoom. `],
    ['Check accessibility and publish TaskFlow UI', `
Use Tab to reach each navigation link. Give keyboard focus a visible outline:
~~~
a:focus-visible { outline: 3px solid #f5a543; outline-offset: 4px; }
~~~
Commit the CSS and enable Pages from main and /(root). Open the published URL at narrow and desktop widths. Submit the Pages URL and the repository link with one screenshot from each width. `],
  ],
  [
    ['Work with task objects and arrays', `
Open src/sampleData.js in the Week 3 template. Each task has an id, title, and status. An array stores tasks in order. Use const for a binding you keep and let for a counter you reassign.
~~~
const task = { id: 'demo', title: 'Learn JavaScript', status: 'todo' };
const items = [task];
console.log(items[0].title, items.length);
~~~
Try changing the title of a copy with { ...task, title: 'Practice arrays' }. Check that task.title is unchanged. `],
    ['Write functions to add and filter tasks', `
Open src/taskManager.js and INSTRUCTIONS.md. A pure function returns a result from its arguments. It leaves the inputs alone.

Use trim() to normalize the title. Before adding, use an if statement to reject blank or long titles. Use some() to check whether an ID is already in the array. To append, use [...tasks, newTask]. For the filter, return the whole array for all and use filter for a specific status.

Check your work
Run npm test after completing each function. Confirm repeated IDs are rejected and filtering never removes objects from the original list. `],
    ['Mark a task complete and calculate stats', `
Use map() to produce a new list. Replace only the object with the matching ID. For totals, walk through the tasks with a for...of loop.
~~~
let done = 0;
for (const task of tasks) {
  if (task.status === 'done') done += 1;
}
~~~
Use the number of completed tasks and tasks.length to calculate todo. Verify the empty-list case. Test that an unknown ID leaves the input values unchanged. `],
    ['Use test failures to debug your logic', `
Run npm test. Start with the first failed assertion and read the expected value beside the actual result. Change one function, rerun, then move to the next.

Add a new test case to tests/runTests.js, such as preserving the title of a task after completion. Open a PR and inspect the GitHub Actions results. Include the passing test run in your submission. `],
  ],
  [
    ['Connect events, task functions, and the DOM', `
Open the Week 4 template over HTTP in Live Server. The CSS layout and working task functions are supplied. In src/app.js, find querySelector, addEventListener, and render. After submit, tasks changes, then render reads the new state and replaces the list.

Practice
Trace an add in DevTools > Sources. Put a breakpoint in the submit handler and inspect title.value and tasks. Then change the filter and explain why it changes the view without deleting records. `],
    ['Save and restore a task list with localStorage', `
Implement loadTasks and saveTasks in src/taskStorage.js. The app passes a storage object and a key. Storage only holds strings, so serialize tasks with JSON.stringify(tasks). Wrap reads and writes in try/catch so storage problems do not break task controls.
~~~
const raw = storage.getItem(key);
if (raw !== null) {
  const parsed = JSON.parse(raw);
  // Confirm it is an array of task objects with IDs, titles, and allowed statuses.
}
~~~
The app calls loadTasks before the first render. A saved empty array is valid. Return fallback when the key is missing or unreadable. Have saveTasks return true on success and false if storage throws. Run npm test, then create a task, complete it, and reload to confirm both changes persist. `],
    ['Fetch a motivational quote and show request status', `
Implement loadQuote(fetchImpl) in src/quote.js. An async function can await a Promise. Fetch resolves for HTTP errors, so check response.ok before reading JSON.
~~~
const response = await fetchImpl('https://dummyjson.com/quotes/random');
if (!response.ok) throw new Error('Quote unavailable');
const { quote, author } = await response.json();
return { quote, author };
~~~
The click handler in app.js manages loading, retry feedback, and button state. Let failures reject so the handler can catch them. Run npm test using the mock fetch, then simulate offline in DevTools before publishing to GitHub Pages. `],
  ],
  [
    ['Start the React project and trace its components', `
In Week 5 run npm ci and npm run dev. Open src/main.jsx and trace how the root renders App. In App, find where it renders Header, TaskForm, and TaskCard. JSX describes the UI. Props pass data or functions from a parent into its child.

Check your work
Change the demo task title in App and see it update. Explain why TaskForm owns its draft while App owns the collection. `],
    ['Build the TaskCard with props and callbacks', `
Open src/components/TaskCard.jsx. Its props contain a task and onComplete. Add a status label and a button next to the title:
~~~
<button type="button" disabled={task.status === 'done'} onClick={() => onComplete(task.id)}>
  Complete
</button>
~~~
Call the function inside an event handler. App already maps the existing array to a new array. Find where stable IDs are passed as keys. Complete a task and verify its new status. `],
    ['Use state to filter and deploy the React dashboard', `
Inspect useState in App and TaskForm. A change to state triggers a new render. Keep filtered values derived from the task array so hidden tasks return when you change the filter.

Test add, complete, filter, empty results, and keyboard focus. Run npm run build, then deploy dist with the Vite preset on Vercel or Netlify. Verify the live URL on a fresh browser tab. `],
  ],
  [
    ['Trace an HTTP request through routes and controllers', `
Run npm ci and npm start from the Week 6 template. Open /api/health on localhost:5000. In src/server.js, find the /api/tasks router. In src/routes/taskRoutes.js, match GET, POST, PATCH, and DELETE to their controller functions.

Check your work
Call GET /api/tasks. Then post a JSON title and find where the controller trims it and returns status 201. Explain what restarts do to the in-memory array. `],
    ['Validate task updates before applying them', `
PATCH already changes status. Extend updateTask to accept a title change as well. Check whether each field is present. Validate every supplied field before changing the task. Use status 400 for invalid data and 404 if the ID does not exist.

Practice
Test a title-only edit and a combined edit. Send a valid status with an invalid blank title and verify that the original task is unchanged. `],
    ['Test CRUD with Thunder Client or Postman', `
Use the request table in INSTRUCTIONS.md. Save the ID returned by POST, then PATCH and DELETE it. Verify GET shows the new status before deletion and that DELETE returns 204 with an empty body. Repeat the request on a missing ID.

Deploy a sample instance on Render. Use npm ci for build and npm start to run. Repeat the checks against the HTTPS service URL. `],
  ],
  [
    ['Set up Atlas and connect Mongoose', `
In Atlas, create a user for the lab database and configure network access for the machines that need it. In Week 7 copy .env.example to .env and set MONGO_URI. Run npm ci and npm run dev. Confirm /api/health returns ok after connecting.

Inspect src/config/db.js. The app awaits mongoose.connect before it starts listening. If it fails, check network access, the database user, and the URI. Keep the full URI in the environment only. `],
    ['Define task schemas and validate writes', `
Look at src/models/Task.js. The schema describes title, status, and dueDate. Timestamps record when Mongoose creates or updates the document. Add a validated field such as priority with an enum:
~~~
priority: { type: String, enum: ['low', 'normal', 'high'], default: 'normal' },
~~~
Accept the field in create and update, expose it in the response, and keep runValidators enabled for updates. Add a request that sends an unsupported priority and verify it returns 400. `],
    ['Handle database errors and verify persistence', `
Express 5 sends rejected async route Promises to the error middleware. Check how the app reports input errors and unexpected database failures without exposing connection details.

Create a task and record its ID. Restart the API, then read and complete the same task. Deploy the API to Render, configure Atlas network access, and repeat the persistence check. Use a private or temporary service for this shared sample list. `],
  ],
  [
    ['Trace signup, login, and JWT authorization', `
Use the Week 8 template. Set MONGO_URI, JWT_SECRET, and CLIENT_URL on the server. Set VITE_API_URL in the client. Run npm ci and npm run dev separately in both folders.

Trace signup from AuthContext to the server auth router. The server hashes the password and signs a token with the user’s ID. Compare what happens when you call GET /api/tasks with and without a valid bearer token. Find the owner filter in the controller. Refresh the client to practice signing in again. `],
    ['Wire up the remaining task controls', `
Open client/src/api/tasksApi.js and find updateTask and deleteTask. In Dashboard add a Complete handler that sends status done and replaces the saved task by ID. Add Delete and remove the task locally only after the server confirms.

Check your work
Disable controls while waiting. Force the API offline and confirm the error appears without resetting the list. Test another account and verify it cannot update or remove your first account’s records. `],
    ['Deploy React, Express, and MongoDB together', `
Deploy server/ on Render and client/ on Vercel. Configure Atlas network access for the API. The frontend build needs the HTTPS Render API origin followed by /api. The server needs the exact frontend origin without a trailing slash in CLIENT_URL.

Inspect DevTools > Network. Check the API health response, signup request, and task request. If there is a browser CORS error, compare the browser origin against CLIENT_URL and verify the deployed client URL. Keep the database URI and signing secret on the server. `],
    ['Test and present the full-stack capstone', `
Run through signup, login, add, complete, filter, delete, and login again to verify persistent changes. Check that a second test account starts with an empty list and cannot access the first account’s records. Include keyboard and mobile checks.

Write a README with local setup, deployment links, and expected versus actual results. Submit the frontend URL and include the API health URL and repository link in your notes. Describe one bug you fixed and one improvement you would make next. `],
  ],
];
