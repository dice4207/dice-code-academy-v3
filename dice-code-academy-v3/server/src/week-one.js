export const weekOneLessons = [
  ['How the Web Works & Dev Setup', `
A browser is a client. When you open a website, it sends an HTTP request to a server and reads the response. HTML structures the page, CSS styles it, and JavaScript adds behavior. In this lab, you will write HTML and use a local server to preview it.

1. Install VS Code, Node.js LTS, and Git. Reopen your terminal after installation.
2. In VS Code, open Extensions. Find Live Server by Ritwick Dey and Prettier by Prettier, then install them. Live Server serves files locally and refreshes the browser as you edit. Prettier formats source for consistent indentation.
3. Use File > Open Folder to open your workspace, then Terminal > New Terminal. Explorer manages files, the editor changes them, and the terminal runs commands.
~~~
node --version
npm --version
git --version
~~~
On Windows PowerShell, try npm.cmd --version if PowerShell blocks npm.ps1.

Check your work
All three commands should print versions. Explain what happens when you open a URL and how an editor, browser, and server each help you build the portfolio. `, [
    ['Download VS Code', 'https://code.visualstudio.com/download'],
    ['Download Node.js LTS', 'https://nodejs.org/en/download'],
    ['Install Git', 'https://git-scm.com/install'],
    ['Live Server extension', 'https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer'],
    ['Prettier extension', 'https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode'],
  ]],
  ['Terminal & Command Line Basics', `
Use the terminal to create a practice folder and move around without the mouse. Start in your home folder or an existing workspace.
~~~
pwd
ls
mkdir academy-projects
cd academy-projects
mkdir terminal-practice
cd terminal-practice
pwd
~~~
Create an empty file. On macOS, Linux, or Git Bash use touch. On PowerShell use New-Item.
~~~
touch notes.txt
~~~
~~~
New-Item notes.txt -ItemType File
~~~
Run ls to find the file. Use cd .. to go back to academy-projects. If a folder already exists, enter it with cd instead of creating it again. Put paths containing spaces in quotes.

Check your work
From academy-projects, navigate into terminal-practice, verify notes.txt exists, then return without using the mouse. `],
  ['Git & GitHub Workflow', `
Git stores local history. GitHub hosts repositories and lets you review changes in pull requests. A commit saves staged changes with a message. A branch lets you make changes before merging them into main.

Create a personal GitHub account, verify your email, and enable two-factor authentication. First practice Git in the terminal-practice folder. Replace the sample name and email. GitHub provides a no-reply email in settings if you want to keep your address private.
~~~
git init -b main
git config user.name "Your Name"
git config user.email "YOUR_COMMIT_EMAIL"
git status
git add notes.txt
git diff --staged
git commit -m "Add terminal practice notes"
git log --oneline
~~~
For the portfolio lab, create a copy from the academy template, clone your copy, and open a branch. Copy your repository's HTTPS URL from GitHub before running these commands.
~~~
git clone YOUR_REPOSITORY_URL
cd YOUR_REPOSITORY_FOLDER
git switch -c week-1-portfolio
~~~
After editing, repeat git status, git add with the files you changed, and git commit with a clear message. Push with git push -u origin week-1-portfolio. Open a PR from the branch into main in your template copy. A fork is also allowed. Use an upstream PR only if your instructor requests it.

Check your work
Identify an untracked file, a staged change, and a commit. Confirm the remote URL with git remote -v and the branch on GitHub after pushing. `, [
    ['Create a GitHub account', 'https://docs.github.com/en/account-and-profile/how-tos/account-management/creating-an-account-on-github'],
    ['Create a repository from a template', 'https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-repository-from-a-template'],
  ]],
  ['HTML5 Document Structure', `
The doctype asks the browser to use standards mode. The head contains document settings and a browser-tab title. The body contains visible content. Use one h1 per portfolio page and h2 for its main sections.

In your starter copy, open starter-code/index.html. Compare it to this minimal document before personalizing Home.
~~~
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Home | Developer Portfolio</title>
</head>
<body>
  <h1>My developer portfolio</h1>
  <p>Write a short introduction about yourself.</p>
  <ul><li>HTML</li><li>Git</li></ul>
  <a href="./projects.html">See my projects</a>
  <img src="../assets/placeholder.png" alt="Illustration of a laptop">
</body>
</html>
~~~
Open the repository root in VS Code and start Live Server. Open /starter-code/index.html in the preview, edit a paragraph, save, and check the browser. Create projects.html next to index.html before testing the project link. The lab explains how to move the pages to the root and adjust the image path before deploying.

Check your work
Confirm the tab title, headings, image, and Projects link. If an image is missing, check the folder and filename case. Use Format Document with Prettier to practice consistent indentation. `],
  ['Semantic HTML & Forms', `
Landmarks describe the purpose of a page region. Use header for the introduction, nav for navigation, main for the page's main content, section for a titled group, and footer for closing information. Keep the same navigation on Home, Projects, and Contact.

On Contact, match each label's for attribute to the field's id. type="email" gives the browser email validation and required asks for a value. This static lab form practices validation. It does not deliver messages. Use sample input.
~~~
<form action="./contact.html" method="get">
  <p><label for="name">Name</label>
  <input id="name" type="text" required></p>
  <p><label for="email">Email</label>
  <input id="email" type="email" required></p>
  <p><label for="message">Message</label>
  <textarea id="message" rows="5" required></textarea></p>
  <button type="submit">Check form</button>
</form>
~~~
Check your work
Click each label and verify that its field receives focus. Tab through the form, try a missing field and an invalid email, then try valid sample values. Open the Week 1 lab for deployment and submission steps. `],
];
