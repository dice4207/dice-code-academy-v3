# Dice Jones Code Academy — MERN V3

A runnable **development starter** for an online coding academy. React + Vite frontend; Node + Express API; MongoDB data models; Stripe Checkout integration (configuration required). No secrets or node_modules included.

## Quick start

Prerequisites: Node.js 20+, npm, and a running local MongoDB instance (or a MongoDB Atlas URI).

1. Copy `server/.env.example` to `server/.env`.
2. Set `MONGODB_URI` and a random `JWT_SECRET` of at least 32 characters. Keep the .env file private.
3. In the project root run `npm install` then `npm run install:all`.
4. Run `npm run dev` and visit http://localhost:5173.
5. Create an account. To grant *your own account* instructor access, run `cd server && node src/promote.js you@example.com` then sign out and sign in again.

## Free course browser test

From the project root, with dependencies and Chrome installed, run:

```powershell
npm.cmd run test:starter --prefix client
```

The test starts its own local frontend and checks the course at desktop and phone widths. It covers completion, saved progress, review retries, and the password visibility controls. It runs without MongoDB or payment credentials.

## Capstone browser test

With the client and server dependencies, Chrome, and MongoDB installed, run this from the project root:

```powershell
npm.cmd run test:capstone --prefix client
```

If `mongod` is outside your PATH, set `ACADEMY_MONGOD` to the executable path before running the test. It starts its own temporary database and API, builds the frontend in a temporary directory, and checks enrolled access, the Week 8 download, project submission, instructor review, revision history, and Stripe webhook handling for delayed success, retries, failures, partial refunds, and full refunds.

## Enroll a pilot student

Ask the pilot student to register, then use the server's configured academy database to grant that account self-paced access:

```powershell
npm.cmd run enroll:pilot --prefix server -- student@example.com
```

Replace the example email with their registration email. The student can reload the academy to see the enrolled lessons. This grants course access without a checkout or payment record. Existing self-paced and mentorship plans are preserved.

## Cohort 1 enrollment and launch

- Open `/#enroll` to preview the application page. Applications are saved in MongoDB, with one record per email for Cohort 1.
- Sign in as an instructor and open `/#cohort-launch` to review applications and plan the four weeks before a Monday start. The planning date and checklist are stored in that browser.
- Open **Private review notes** on an application to record or clear an instructor-only note. Saving a note leaves the application status as selected.
- **Draft follow-up email** opens a prefilled message in the instructor’s email app for editing and sending.
- After sending, use **Record follow-up sent** to save the latest contact time. Review status is selected separately.
- Open **Previous follow-ups** on an application to see earlier recorded contact times, most recent first.
- Open **Review status history** to see recorded transitions and their timestamps, most recent first.
- Set a **Next follow-up date** and choose **Due today or overdue** under **Filter by follow-up** to see upcoming work as it becomes due in Central time. Recording a sent follow-up clears the saved date. **No follow-up recorded** shows applications with no recorded outreach.
- Choose **Oldest first** under **Sort applications** to review the earliest matching applications first.
- **Due follow-ups** opens with the earliest due dates first. Applications with the same due date are ordered by when they arrived.
- Choose **Upcoming** under **Filter by follow-up** to see dates after today in Central time, earliest first.
- The application page shows 10 planned seats and $799 Mentorship tuition, including the $50 application fee. The $299 Self-Paced price also includes the fee. Before opening paid enrollment, confirm the public start date, how instructional units are measured for each track, and when inactivity constitutes notice of withdrawal. Provide the required cancellation notice with the enrollment agreement.
- TaskFlow is shown using a local screenshot. Update the showcase when a hosted demo is available.

## Account email

Student accounts require email verification before sign-in, including existing student accounts. Students open the 30-minute link and enter their Academy password to finish. Existing instructor accounts continue to use instructor sign-in.

**Forgot password?** sends a one-time reset link to verified email addresses. The link expires after 30 minutes. Setting a new password invalidates earlier sign-in sessions.

Set `PUBLIC_URL` to the Academy’s HTTPS origin and `ACADEMY_EMAIL_FROM` to an address verified in SendGrid. Store a SendGrid API key with **Mail Send** permission as the API service secret `SENDGRID_API_KEY`. See [SendGrid API keys](https://www.twilio.com/docs/sendgrid/ui/account-and-settings/api-keys). For a local test with a loopback URL, leave the key unset and set `ACADEMY_EMAIL_OUTBOX` to a private directory outside the repository. Open the verification link in the captured JSON email file. The existing `ACADEMY_SMTP_*` variables also support SMTP delivery when the SendGrid key and outbox are unset.

## Payment setup

Create **two one-time Stripe Prices** in your Stripe account: one for self-paced and one for mentorship. Set `STRIPE_SECRET_KEY`, `STRIPE_PRICE_SELF`, `STRIPE_PRICE_MENTORED`, and `STRIPE_WEBHOOK_SECRET` in `server/.env`. The API key is needed to create Checkout Sessions; signature verification uses the webhook secret independently. Forward `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and `charge.refunded` events to `POST /api/payments/webhook`. Configure `PUBLIC_URL` to your actual site origin for success/cancel redirects. **Never** put Stripe keys or database credentials in client code. Test in Stripe test mode before enabling live payments.

The local checkout-session unit test does not contact Stripe and needs no API keys:

```powershell
npm.cmd run test:payments --prefix server
```

## Firebase Hosting and Cloud Run deployment

Public cohort applications and checkout are closed by default. Keep `ACADEMY_PUBLIC_ENROLLMENT_ENABLED` false during private testing and while the approval and enrollment materials are pending. Existing enrolled and instructor accounts retain access. Enable public enrollment only after confirming applicable Wisconsin school and program approval and reviewing the published offer, catalog, enrollment terms, cancellation notice, privacy disclosure, and refund process. Checkout also requires configured prices, a Stripe API key, and a webhook signing secret.

The repository includes a Firebase Hosting rewrite for `/api/**` to a Cloud Run service named `dice-academy-api` in `us-central1`. The root `Dockerfile` packages the API and the client modules it imports at runtime. `.firebaserc` selects the existing `dice-jones-academy` Google Cloud project as the staging default. Use a separate project for production.

Before a public launch:

1. Sign in to Firebase and Google Cloud, choose separate staging and production projects, and enable billing for Cloud Run. Create MongoDB Atlas databases and store their connection URIs in Google Secret Manager. Do not use the local `server/.env` in a deployment.
2. For staging, set Cloud Run secrets for `MONGODB_URI`, `JWT_SECRET`, the Stripe **test** secret key, both Stripe **test** price IDs, and (after creating the endpoint in step 4) the Stripe test webhook signing secret. Add the SendGrid Mail Send key in Secret Manager and expose it as `SENDGRID_API_KEY` on the Cloud Run service. Set `ACADEMY_EMAIL_FROM` to the verified sender address, `NODE_ENV=production`, and `PUBLIC_URL=https://STAGING_PROJECT_ID.web.app`. Use the Firebase Hosting origin for `PUBLIC_URL` so account email links open the Academy frontend. Grant the Cloud Run service identity access only to the required secrets. [Cloud Run secret setup](https://docs.cloud.google.com/run/docs/configuring/services/secrets)

   Then deploy the API from the repository root:

   ```powershell
   gcloud run deploy dice-academy-api --source . --project PROJECT_ID --region us-central1 --allow-unauthenticated
   ```

   Use the staging project ID in place of `PROJECT_ID`. The webhook secret can be added after initial deployment; until then, webhook requests return 503.
3. Build the frontend and deploy Firebase Hosting:

   ```powershell
   npm.cmd run build --prefix client
   firebase.cmd deploy --only hosting --project STAGING_PROJECT_ID
   ```

4. In the Stripe **test** account, register `https://STAGING_PROJECT_ID.web.app/api/payments/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and `charge.refunded`. Save its signing secret in Secret Manager, attach it to the staging Cloud Run service, and verify the deployed health route and both checkout plans.
5. Open `https://STAGING_PROJECT_ID.web.app/api/health` and check for `{"ok":true}`. Register a test student with an inbox you control. Confirm sign-in is blocked until verification, the email link opens the staging site, and sign-in succeeds after verification. Test **Forgot password?** on the same account and confirm the reset link also opens staging.
6. After staging passes, repeat in the separate production project using **live** Stripe keys, live prices, and a live webhook endpoint at `https://PRODUCTION_PROJECT_ID.web.app/api/payments/webhook`. Create the one-time Academy prices only after confirming the course tax treatment. Keep the test price IDs in staging.

Cloud Run requires a billing-enabled Google Cloud project. Stripe Tax is not enabled in the Academy Checkout code yet; do not assume tax is collected until the business confirms its registrations and tax behavior. Keep test keys and prices in staging so visitors to the production site cannot mistake test checkout for live enrollment.

### Verify the staging release

From the Academy app directory, build the client and run the read-only smoke test against the deployed staging site.

```powershell
npm.cmd run build --prefix client
npm.cmd run test:staging --prefix client
```

The test compares the deployed homepage and assets to the local build, checks API health and sign-in requirements, and opens the free course in mobile Chrome. Set `ACADEMY_STAGING_ORIGIN` to check a different HTTPS preview origin.

After deploying, open **Actions → Academy staging smoke test → Run workflow** in GitHub to run the same checks from a clean checkout. Changes to the smoke test or its workflow also trigger it on `main`. Select the ref that matches the deployed frontend when running manually.

For Academy pull requests and pushes to `main`, **Academy checks** runs the server tests, free course, and capstone, including the production build. GitHub Actions supplies a temporary local MongoDB service for the capstone.

Successful runs on `main` attach an **academy-hosting-<commit>** artifact for 14 days. It contains the exact `dist/` files the capstone tested, a `COMMIT` file, and `SHA256SUMS`. After extracting the artifact, run `sha256sum -c SHA256SUMS` from its root on a machine with that command available.

The same run attaches **academy-api-<commit>**, with the commit, checksum, and `source.tar.gz` for Cloud Run. GitHub Actions builds the Docker image from that archive and checks that it starts and responds to `/api/health` using the temporary MongoDB service before uploading the artifact.

To verify staging without rebuilding, enter the **Academy checks** run ID in the staging smoke workflow's `artifact_run_id` field. Locally, set `ACADEMY_STAGING_ARTIFACT` to the extracted artifact folder and run `npm.cmd run test:staging --prefix client`. Both paths verify the artifact checksums before comparing the homepage and its entry assets with staging.

## Features

- Free no-login HTML lesson with retries, hints, and sandboxed HTML preview
- Registration/login, bcrypt password hashing, HTTP-only signed JWT session cookie, role checks
- 8-week roadmap, instructor-authored lessons, student progress in MongoDB
- Student project submissions, instructor feedback, instructor stats
- Cohort creation, Wednesday 90-minute workshops and Friday 60-minute office hours, maximum 10 seats per cohort, student join and meeting link
- Stripe Checkout server sessions and verified webhook fulfillment
- Responsive React student and instructor views

## Important launch limitations / production checklist

This is an **MVP development starter, not a production-ready paid school**. In particular:

- **Capacity operations:** cohort joins use an atomic MongoDB capacity counter with rollback on failed seat insertion. Before production, add transactional reservation/reconciliation and test concurrent joins, cancellations, and payment failures.
- **Payments & cohort capacity:** payment grants mentorship plan but does not reserve a cohort seat. Before selling limited seats, implement an atomic seat hold/booking workflow and refund/waitlist policy.
- **Stripe webhook:** checkout requests are recorded before creating the hosted session, and signed events can link that record if the webhook arrives before checkout finishes saving. Fulfillment matches the session, user, and plan and is safe to retry. Events handle delayed payment success and failure and full refunds; partial refunds preserve access. New Stripe grants are tracked separately from manual pilot grants so refunds restore any remaining entitlement. Legacy paid accounts without entitlement history retain their existing plan after a refund for safe manual review. Add operational reconciliation for missed fulfillment and disputes, and configure all required event types in Stripe.
- **Security:** state-changing API requests require a matching CSRF cookie and `X-CSRF-Token` header. Deploy with HTTPS so session and CSRF cookies use secure transport. Broader abuse controls, audit logs and backups remain launch work. Keep the client and API same-origin or configure CORS carefully.
- **Course delivery:** 29 enrolled lessons start with VS Code, the terminal, Git, GitHub, and Hello World, then build toward a MERN task dashboard. Each week includes guided examples and checks. Instructors can publish supplemental lessons alongside them. Pilot the lessons and review assessment needs before selling the course.

- **Live sessions:** meeting links are entered manually; video calls, meeting times, attendance, reminders, calendar invitations and recordings are not integrated.
- **Student safety:** submission links must use HTTPS and are shown to instructors with the destination hostname. Instructors can privately flag a submission for follow-up; this is a manual review aid, not automated content moderation. Never execute untrusted student code on the backend.
- **Legal/operations:** publish privacy policy, terms, refund policy, accessibility review, instructor availability, and clarify that completion certificates are not accredited qualifications.
- **Database:** use a managed production MongoDB service with proper backups and least-privilege credentials.

## TaskFlow labs (Weeks 2–8)

The enrolled roadmap links to a milestone overview and individual labs with source trees, downloadable SVG diagrams, and instructions. Each Monday has a separate GitHub template at `dice4207/mern-bootcamp-week-02` through `dice4207/mern-bootcamp-week-08`. The Week 3 assertions are expected to report failures until students implement the function stubs. The Week 8 template is the deployment path for the TaskFlow capstone.

Each starter has an Autograde Submission workflow and pull request checklist. MongoDB grading in Weeks 7 and 8 uses a disposable local database. The [instructor code review reply](docs/instructor-code-review.md) is available for GitHub Saved Replies.

Submit the public GitHub pull request URL for any of the eight weekly projects to see the starter's grading result in the Academy. The dashboard checks GitHub after submission and records the result for the current commit. It checks again for several minutes while the run starts or finishes. If you push a fix or return later, use **Refresh GitHub result** to check again. GitHub reports the outcome of the repository's workflow. Instructor feedback and certificate eligibility are handled through the existing review process.

## About the supplied `8-Week.zip`

Enrolled students can download the supplemental MERN task tracker example from the Week 8 roadmap. The archive is in `server/resources` and is served through the authenticated lesson API. It runs as a separate local app with its own database and test accounts. Use the Week 8 GitHub template for the TaskFlow capstone.
