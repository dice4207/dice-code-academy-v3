# Week 1 portfolio lab

1. Create a copy with **Use this template**, clone your copy, and open it in VS Code. If your instructor requests an upstream pull request, fork the template instead. Create a feature branch with `git switch -c week-1-portfolio`.
2. Start Live Server from the **repository root** so the starter page can load `../assets/placeholder.png`. Open `starter-code/index.html` in that preview. Build Home using the TODO comments. Add your own introduction, headings, and list.
3. Create `starter-code/projects.html` with a project description and meaningful links. Add matching navigation and landmarks to every page.
4. Build the Contact form in `starter-code/contact.html`. Pair each label's `for` attribute with the field's `id`. Use `type="email"` for email and a `textarea` for the message. Try keyboard navigation and invalid email using sample data. The static form does not send messages. Leave the practice fields without `name` attributes so their data is not added to the submission URL.
5. Work in at least four distinct commits. For Pages, move the three completed HTML files to the repository root. Change Home's image path to `./assets/placeholder.png`. Keep navigation relative, such as `./projects.html`. Retest from the root and commit the move.
6. Push with `git push -u origin week-1-portfolio`. Open a PR into `main` in your copy. Merge into your own `main` when ready. Under **Settings → Pages**, select **Deploy from a branch**, `main`, and `/(root)`. Follow your instructor's guidance on repository visibility.
7. Open the Pages URL and check all navigation, the image, and the form. Add the live URL to your README and PR description. Submit the PR URL in the academy.

## Acceptance criteria

- The work comes from a cloned template copy or fork, has at least four distinct commits, and has a pull request.
- All three pages use `header`, `nav`, `main`, and `footer`.
- Relative navigation and image paths work on the deployed site, and meaningful images have alt text.
- The contact form has a label for every field, a valid email input, and a message textarea.
- The GitHub Pages site loads and its live URL is listed in README.md.

## Automated grading

Run `npm test` before opening your pull request. The initial TODOs will fail until all three pages have working navigation and semantic landmarks, and Contact has labeled fields.

Open a pull request targeting `main` and complete the submission checklist. The Autograde Submission check runs when you open or update the pull request.
