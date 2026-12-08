export const weekOneLabChecks = [
  'Set up and clone',
  'Build all three pages',
  'Make at least four commits',
  'Publish on GitHub Pages',
  'Submit the PR',
];

export function labChecksForWeek(week) {
  return week === 1 ? weekOneLabChecks : taskFlowLabs[week].checks;
}

export const taskFlowLabs = {
  "2": {
    "week": 2,
    "title": "TaskFlow UI",
    "deliverable": "Style a responsive dashboard with sidebar navigation, task cards, and mobile breakpoints.",
    "target": "GitHub Pages",
    "checks": [
      "Start from the supplied semantic HTML and keep its navigation and headings.",
      "Use Flexbox inside the navigation and cards. Use CSS Grid for the dashboard and card layout.",
      "Check 320px and 1024px, long titles, and keyboard focus. Publish the main branch from the repository root."
    ],
    "name": "mern-bootcamp-week-02",
    "tree": "mern-bootcamp-week-02/\n├── .github/\n│   ├── workflows/\n│   │   └── grade.yml\n│   └── pull_request_template.md\n├── tests/\n│   └── htmlCheck.test.js\n├── index.html\n├── INSTRUCTIONS.md\n├── package-lock.json\n├── package.json\n├── README.md\n└── styles.css"
  },
  "3": {
    "week": 3,
    "title": "TaskFlow Logic",
    "deliverable": "Write pure JavaScript functions to add, filter, complete, and count task objects.",
    "target": "GitHub Actions",
    "checks": [
      "Implement addTask, filterByStatus, completeTask, and getStats. Preserve the input array and task objects.",
      "Run npm test after each change. Add a test for an edge case.",
      "Open a pull request and confirm the automated tests pass."
    ],
    "name": "mern-bootcamp-week-03",
    "tree": "mern-bootcamp-week-03/\n├── .github/\n│   ├── workflows/\n│   │   └── grade.yml\n│   └── pull_request_template.md\n├── src/\n│   ├── sampleData.js\n│   └── taskManager.js\n├── tests/\n│   ├── runTests.js\n│   └── taskManager.test.js\n├── INSTRUCTIONS.md\n├── package-lock.json\n├── package.json\n└── README.md"
  },
  "4": {
    "week": 4,
    "title": "TaskFlow Interactive",
    "deliverable": "Connect the task list to the DOM, store it locally, and load a motivational quote.",
    "target": "GitHub Pages",
    "checks": [
      "Trace form, filter, and completion events through render().",
      "Restore and save tasks with localStorage. Handle corrupt storage and keep a saved empty list.",
      "Fetch a quote with loading and error feedback, then verify the deployed page."
    ],
    "name": "mern-bootcamp-week-04",
    "tree": "mern-bootcamp-week-04/\n├── .github/\n│   ├── workflows/\n│   │   └── grade.yml\n│   └── pull_request_template.md\n├── src/\n│   ├── app.js\n│   ├── quote.js\n│   ├── sampleData.js\n│   ├── taskManager.js\n│   └── taskStorage.js\n├── tests/\n│   └── interactive.test.js\n├── index.html\n├── INSTRUCTIONS.md\n├── package-lock.json\n├── package.json\n├── README.md\n└── styles.css"
  },
  "5": {
    "week": 5,
    "title": "TaskFlow React App",
    "deliverable": "Use Vite, reusable TaskCard components, props, and useState to rebuild the dashboard.",
    "target": "Vercel or Netlify",
    "checks": [
      "Run npm ci and npm run dev to open the working starter.",
      "Implement TaskCard and wire the completion callback. Verify the filter and empty states.",
      "Run npm run build and deploy dist as a Vite project."
    ],
    "name": "mern-bootcamp-week-05",
    "tree": "mern-bootcamp-week-05/\n├── .github/\n│   ├── workflows/\n│   │   └── grade.yml\n│   └── pull_request_template.md\n├── src/\n│   ├── components/\n│   │   ├── Header.jsx\n│   │   ├── TaskCard.jsx\n│   │   └── TaskForm.jsx\n│   ├── App.jsx\n│   ├── main.jsx\n│   └── styles.css\n├── tests/\n│   └── taskCard.test.js\n├── .gitignore\n├── index.html\n├── INSTRUCTIONS.md\n├── package-lock.json\n├── package.json\n├── README.md\n└── vite.config.js"
  },
  "6": {
    "week": 6,
    "title": "TaskFlow REST API",
    "deliverable": "Build and test GET, POST, PATCH, and DELETE routes with an in-memory controller.",
    "target": "Render",
    "checks": [
      "Trace how each route calls a controller. Extend PATCH to support title edits.",
      "Use Thunder Client or Postman to check valid requests, invalid data, missing IDs, and empty 204 responses.",
      "Deploy as a Render Web Service, then repeat the checks against the hosted URL."
    ],
    "name": "mern-bootcamp-week-06",
    "tree": "mern-bootcamp-week-06/\n├── .github/\n│   ├── workflows/\n│   │   └── grade.yml\n│   └── pull_request_template.md\n├── src/\n│   ├── controllers/\n│   │   └── taskController.js\n│   ├── middleware/\n│   │   └── handleError.js\n│   ├── routes/\n│   │   └── taskRoutes.js\n│   └── server.js\n├── tests/\n│   └── api.test.js\n├── .env.example\n├── .gitignore\n├── INSTRUCTIONS.md\n├── package-lock.json\n├── package.json\n└── README.md"
  },
  "7": {
    "week": 7,
    "title": "TaskFlow Database",
    "deliverable": "Use MongoDB Atlas and Mongoose for persistent task records and validation.",
    "target": "Render + MongoDB Atlas",
    "checks": [
      "Set MONGO_URI on the server and connect Atlas to your development and deployment environment.",
      "Extend the Task schema and test validation and async errors.",
      "Verify the same task ID survives a server restart. Keep the sample shared task list private or temporary."
    ],
    "name": "mern-bootcamp-week-07",
    "tree": "mern-bootcamp-week-07/\n├── .github/\n│   ├── workflows/\n│   │   └── grade.yml\n│   └── pull_request_template.md\n├── src/\n│   ├── config/\n│   │   └── db.js\n│   ├── controllers/\n│   │   └── taskController.js\n│   ├── middleware/\n│   │   └── handleError.js\n│   ├── models/\n│   │   └── Task.js\n│   ├── routes/\n│   │   └── taskRoutes.js\n│   └── server.js\n├── tests/\n│   └── api.test.js\n├── .env.example\n├── .gitignore\n├── INSTRUCTIONS.md\n├── package-lock.json\n├── package.json\n└── README.md"
  },
  "8": {
    "week": 8,
    "title": "Full-Stack Capstone",
    "deliverable": "Connect React to the live Express and MongoDB API, add JWT signup and login, and verify account ownership.",
    "target": "Vercel + Render + Atlas",
    "checks": [
      "Trace signup, login, and token verification. Set the frontend API URL and the server’s allowed frontend origin.",
      "Finish the task controls and test two accounts for record isolation.",
      "Deploy the Vite client and Express service, then submit both URLs and your verification notes."
    ],
    "name": "mern-bootcamp-week-08",
    "tree": "mern-bootcamp-week-08/\n├── .github/\n│   ├── workflows/\n│   │   └── grade.yml\n│   └── pull_request_template.md\n├── client/\n│   ├── src/\n│   │   ├── api/\n│   │   │   └── tasksApi.js\n│   │   ├── components/\n│   │   │   ├── Header.jsx\n│   │   │   └── TaskForm.jsx\n│   │   ├── context/\n│   │   │   └── AuthContext.jsx\n│   │   ├── App.jsx\n│   │   ├── main.jsx\n│   │   └── styles.css\n│   ├── .env.example\n│   ├── index.html\n│   ├── package-lock.json\n│   ├── package.json\n│   └── vite.config.js\n├── server/\n│   ├── src/\n│   │   ├── config/\n│   │   │   ├── auth.js\n│   │   │   └── db.js\n│   │   ├── controllers/\n│   │   │   └── taskController.js\n│   │   ├── middleware/\n│   │   │   ├── authMiddleware.js\n│   │   │   └── handleError.js\n│   │   ├── models/\n│   │   │   ├── Task.js\n│   │   │   └── User.js\n│   │   ├── routes/\n│   │   │   ├── authRoutes.js\n│   │   │   └── taskRoutes.js\n│   │   └── server.js\n│   ├── .env.example\n│   ├── package-lock.json\n│   └── package.json\n├── tests/\n│   └── api.test.js\n├── .gitignore\n├── INSTRUCTIONS.md\n├── package-lock.json\n├── package.json\n└── README.md"
  }
};
