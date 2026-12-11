# Sweety - Blood Glucose Tracker

Sweety is a small web app for a diabetes patient. After signing up, they record up to **4 blood glucose
readings a day** (one per time slot) and view **daily, month-to-date and monthly reports**.

**Stack:** Node.js + Express (API) · PostgreSQL · React + Vite (frontend) · Recharts · Jest + supertest (tests) · Docker

![Reports page with the monthly chart](docs/screenshots/05-reports-and-chart.png)

<details>
<summary>More screenshots</summary>

| | |
|---|---|
| ![Login](docs/screenshots/01-login.png) | ![Sign up](docs/screenshots/07-sign-up.png) |
| ![Readings list](docs/screenshots/02-readings-list.png) | ![Validation: value out of range](docs/screenshots/03-validation-value-range.png) |
| ![Validation: duplicate slot](docs/screenshots/04-validation-duplicate-slot.png) | ![Empty state](docs/screenshots/06-reports-empty-state.png) |

</details>

## Features

- **Sign up and log in.** Passwords are hashed with bcrypt. The login token is a JWT in an httpOnly cookie. Each user sees only their own readings.
- **Readings.** Add, view, edit and delete readings (date, time slot, value in mg/dl). The four slots are *Morning (fasting)*, *After breakfast*, *After lunch* and *After dinner*.
- **Validation** with clear messages, checked in the browser, on the server and by the database (see [Validation rules](#validation-rules)).
- **Reports.** The Reports page opens with the three required reports for the chosen date: **Daily**, **Month-to-date** and **Previous month**. Each shows the highest, lowest, average (1 decimal) and number of readings, with a friendly empty state, and the daily report lists each reading with its slot. Below them is a longer clinical summary (key findings, time-of-day breakdown, trend chart, day-by-day grid, print/save as PDF).
- **Doctor role (bonus).** Doctors sign up in the app with a secret invite code. Patients find a doctor by search and send a connection request; the doctor must accept it. A doctor sees only accepted patients, read-only. See [Doctor role](#doctor-role).
- **Bonus tasks done:** pagination on `GET /readings`, a line chart of the month (Recharts), Docker (`docker-compose.yml` starts the database, Redis *and* the app), the doctor role, Redis caching of report results and a BullMQ daily reminder job and React Testing Library tests for the reading form.

## Quick start (Docker, one command)

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) running.

```bash
docker compose up --build
```

Then open **http://localhost:4000** and log in with the demo account:

| | |
|---|---|
| Email | `demo@sweety.app` |
| Password | `Demo@1234` |

A demo doctor is created too. Log in as `doctor@sweety.app` / `Doctor@1234` to see the demo patient's report. To try doctor
sign-up, tick *I am a doctor* on the Sign up page and use the invite code `demo-doctor-invite`.

On start the app container applies the database migrations and loads the demo data (safe to repeat).
Stop with `Ctrl+C`; `docker compose down` removes the containers (the data stays in a Docker volume;
add `-v` to delete it too).

## Development setup (without the app container)

**Prerequisites:** Node.js **20.19 or newer** (or 22.12+; developed on 24), npm, and Docker (only for the PostgreSQL database).

### 1. Database

```bash
docker compose up -d db redis   # PostgreSQL 16 on :5432 and Redis on :6379
docker compose ps            # wait until it says "healthy"
```

This also creates a second database, `sweety_test`, used only by the tests.

### 2. Server (API on http://localhost:4000)

```bash
cd server
npm install
cp .env.example .env         # Windows PowerShell: Copy-Item .env.example .env
```

Open `server/.env` and set `JWT_SECRET` to a long random value (the file explains how). The database
settings already match `docker-compose.yml`. Then:

```bash
npm run migrate              # creates the tables (safe to run repeatedly)
npm run seed                 # optional: the demo user and sample readings
npm run dev                  # starts the API; check http://localhost:4000/api/health
```

### 3. Client (React app on http://localhost:5173)

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Vite forwards every `/api` request to the server on port 4000 (see `client/vite.config.js`), so the page
and the API look like one origin. That is why the login cookie works without any CORS setup.
`npm run build` creates the production build in `client/dist`.

## Running the tests

```bash
docker compose up -d db      # the database must be running
cd server
npm test
```

`npm test` first applies the migrations to the **test database** (`TEST_DATABASE_URL`, kept separate so
tests can empty its tables safely), then runs every test, one file at a time. It includes:

- **Unit tests:** validation rules and their exact messages, date handling and time zones, the report
  date ranges (checked for every day from 2024 to 2028), and the demo-data generator.
- **Integration tests:** real HTTP requests through Express to a real database. They cover signup and login,
  all five validation rules, editing, deleting, ownership (one user can never touch another's data),
  pagination, the reports, the seed script, and serving the built app.

### Frontend tests (React Testing Library)

```bash
cd client
npm test            # runs once; `npm run test:watch` re-runs on every save
```

These use [Vitest](https://vitest.dev/) with a pretend browser (jsdom), so they need no database, server or Redis.
`src/components/ReadingForm.test.jsx` renders the reading form and clicks and types like a user:

- the required, 40 to 600 whole-number and no-future-date rules show their exact messages, and nothing is sent when a rule fails;
- a valid reading is submitted as a number, the value box clears afterwards and the date and slot stay;
- the server's "already have an After lunch reading" and "only 4 readings per day" messages appear under the right field,
  and an error with no field (server down) shows as a general alert;
- the edit form is pre-filled, keeps the same rules, and Cancel saves nothing.

`client/scripts/run-vitest.mjs` exists only to start Vitest from the folder's real path. On Windows a terminal opened as
`d:\project` (lower-case drive) otherwise makes every test fail with `Cannot read properties of undefined (reading 'config')`.

## Environment variables

All variables the server reads are listed, with comments, in [`server/.env.example`](server/.env.example).

| Variable | Required | Purpose |
|---|---|---|
| `JWT_SECRET` | yes | Signs the login tokens. Use a long random value. |
| `DATABASE_URL` | yes | The development database. |
| `TEST_DATABASE_URL` | for tests | A **separate** database the tests may empty. |
| `PORT` | no (4000) | Port of the API. |
| `NODE_ENV` | no | `development`, `test` or `production`. |
| `CLIENT_ORIGIN` | no | Address of the React dev server (CORS). |
| `APP_TIMEZONE` | no (`Asia/Kolkata`) | What "today" means for the future-date rule and reports. |
| `COOKIE_SECURE` | no | `Secure` flag of the login cookie; defaults to on in production. |
| `DOCTOR_INVITE_CODE` | for doctor sign-up | Secret code that lets a doctor sign up. Empty = doctor sign-up is off. |
| `SEED_DEMO_DATA` | Docker only | When `true`, the container loads the demo data on start (set in `docker-compose.yml`). |
| `REDIS_URL` | no | Redis address (`redis://localhost:6379`). Empty = run without Redis. |
| `REMINDER_CRON` | no (`0 20 * * *`) | When the daily reminder job runs (cron syntax, in `APP_TIMEZONE`). Needs Redis. |
| `STATIC_DIR` | no | Folder with the built React app, served when present. |
| `ALLOW_DEMO_SEED` | no | Lets the seed script run when `NODE_ENV=production`. |

## Validation rules

| Rule | Message | Status | Where it is enforced |
|---|---|---|---|
| Value is required | Please enter a glucose value. | 400 | browser, API |
| Whole number from 40 to 600 | Value must be between 40 and 600 mg/dl. | 400 | browser, API, database `CHECK` |
| Date cannot be in the future | Date cannot be in the future. | 400 | browser, API |
| Maximum 4 readings per day | You can add only 4 readings per day. | 409 | API |
| One reading per slot per day | You already have an After lunch reading for this date. | 409 | API, database `UNIQUE` |

The first three can be checked from the input alone. The last two need the saved data, so the server checks
them and the form shows its message under the right field. The browser can always be bypassed, so the API
validates everything again, and the database enforces the important rules as a final safety net.

## API reference

Errors always look like `{ "error": { "message": "...", "field": "email" } }` (`field` only when it applies).

### Authentication

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Create an account `{ name, email, password }` and log in (201) |
| POST | `/api/auth/login` | Log in `{ email, password }`; sets the httpOnly cookie (200). Rate limited. |
| POST | `/api/auth/logout` | Clears the cookie (204) |
| GET | `/api/auth/me` | The current user, or 401 |

### Readings (login required)

| Method | Path | Description |
|---|---|---|
| GET | `/api/readings?page=1&limit=20&from=&to=` | Your readings, newest day first, paginated. `from` / `to` are optional `YYYY-MM-DD`. Returns `{ data, page, limit, total, totalPages }`. |
| POST | `/api/readings` | Create `{ date, slot, value }` (201) |
| PUT | `/api/readings/:id` | Update your reading (200) |
| DELETE | `/api/readings/:id` | Delete your reading (204) |

`slot` is one of `morning_fasting`, `after_breakfast`, `after_lunch`, `after_dinner`. A reading that belongs to
someone else returns 404.

### Profile (login required)

| Method | Path | Description |
|---|---|---|
| GET | `/api/profile` | Your profile `{ birthDate, age, heightCm, weightKg, bmi, targets }`, plus the standard `defaults` and the allowed `rules`. A new user gets empty details and the standard targets. |
| PUT | `/api/profile` | Save `{ birthDate, heightCm, weightKg, targets }` (200). Every field is optional; a missing target takes its standard value. `targets` holds `veryLow`, `low`, `fastingHigh`, `afterMealHigh`, `veryHigh`, `a1cGoal`, `inTargetGoal`. |

The Reports page uses these targets to decide what counts as low, in target or high.

### Reports (login required)

`GET /api/reports?date=YYYY-MM-DD` (the date defaults to today and cannot be in the future).

| Report | Date range (example: selected date 15 Oct 2026) |
|---|---|
| `daily` | the selected date: 15 Oct 2026 (also lists each reading with its slot) |
| `monthToDate` | the 1st of the month to the selected date: 1 Oct – 15 Oct 2026 |
| `previousMonth` | the whole previous calendar month: 1 Sep – 30 Sep 2026 |

Each report has `stats: { count, highest, lowest, average }`, with the average rounded to 1 decimal. With no
readings, `count` is `0` and the other three are `null`, and the UI shows a friendly empty state.

## Report caching (Redis)

`GET /api/reports` (also used for a doctor viewing a patient) is cached in Redis for up to an hour, under the key
`report:<userId>:<date>`. Adding, editing or deleting a reading clears **all** of that user's cached reports, so a report is
never stale. Other users' caches are untouched.

- It is optional. With `REDIS_URL` empty, or Redis down, reports are simply read from PostgreSQL: the cache never breaks a request.
- Try it: `docker compose up -d redis`, set `REDIS_URL=redis://localhost:6379` in `server/.env`, open a report, then
  `docker exec sweety-redis redis-cli keys '*'`. Editing a reading makes the key disappear.
- The tests use an in-memory stand-in for Redis (and one that always fails), so they need no Redis.

## Daily reminder job (BullMQ)

A background job that, once a day (default **8 PM** in `APP_TIMEZONE`), finds every patient with **fewer than 4 readings
today** and writes a log line for each:

```
[reminder] 2026-10-15: Bala <bala@example.com> has 2/4 readings today.
[reminder] 2026-10-15: 1 user(s) reminded.
```

- **How it works:** [BullMQ](https://docs.bullmq.io/) stores the schedule in Redis. The API process registers one repeating
  job and runs a worker for it (`server/src/jobs/reminders.js`). Restarting the server keeps a single schedule, not one per start.
- **It needs Redis.** With `REDIS_URL` empty the job is simply not started and the API works as usual.
- **Doctors are not reminded**, only patients.
- **Only a log line**, as the assignment suggests. A real version would send an email or push notification at that point.
- **Try it without waiting for 8 PM:** `npm run remind-now` (from `server/`) runs the check once and prints the lines.
  To watch the real schedule, start the server with `REMINDER_CRON="* * * * *"` (every minute) and `REDIS_URL` set.

## Doctor role

- A user is a `patient` (default) or a `doctor` (`users.role`, enforced by the database).
- **Doctors sign up in the app, with a secret invite code.** On the Sign up page, tick **I am a doctor** and enter the code. The
  admin sets the code in `DOCTOR_INVITE_CODE` and gives it only to real doctors. With no code configured, doctor sign-up is
  switched off. A wrong or missing code gets the same 403 and creates nothing, and the code is checked before the email, so it
  cannot be used to find out which emails are registered. Sign-up and login are rate limited against code guessing.
- **How an administrator invites a doctor.** There is one shared invite code per deployment, and nothing is generated per doctor.
  1. Pick a long random secret and set it as `DOCTOR_INVITE_CODE` (in `server/.env`, or in the shell or a `.env` file next to
     `docker-compose.yml`), then restart the server. The code never leaves the server.
  2. Give that code privately to each real doctor. They tick **I am a doctor** on the Sign up page and enter it.
  3. To stop new doctors signing up, empty the value or change it. Doctors who already have accounts are not affected.
  4. For a doctor who already has a normal account, use the admin shortcut `npm run make-doctor` (below), which needs no code.
  Not built: per-doctor referral codes, so the app does not record which doctor referred which. The admin knows who was given
  the code. See *Decisions and trade-offs* for why, and what a larger deployment would add.
- **Connecting is a two-step request, so both sides agree.**
  1. The patient opens **Profile > My doctors**, types a doctor's name or email in the **search bar** and presses **Send request**.
     (Search results show only a masked email such as `r***@mail.com`, and only doctors are ever listed.)
  2. The request is **pending**. Until the doctor answers, the doctor can see *nothing* of the patient's data.
  3. The doctor sees it on **My patients > Connection requests** and presses **Accept** or **Decline**.
  4. After **Accept** the doctor sees the patient's readings and reports. A patient can **Cancel** a pending request or
     **Stop sharing** at any time, which removes access at once. After a decline the patient may ask again.
- Connections live in the `doctor_patients` table with a `status` of `pending` or `accepted`. Only `accepted` gives access; anyone
  else, including a pending request, is a 404. Doctor access is read-only.
- Demo: `doctor@sweety.app` / `Doctor@1234` is already connected to the demo patient (an accepted connection). The Docker demo's invite code is
  `demo-doctor-invite`, so you can also try the doctor sign-up yourself (change it for anything real).
- An admin shortcut still exists for ops work: `npm run make-doctor -- doctor@example.com [patient@example.com]` (from `server/`)
  turns an existing account into a doctor and can link a patient as already accepted, without a request.

In the app a doctor lands on **My patients** and opens a patient's report: the same report the patient sees, including their own
glucose targets. It is read-only.

### Connection API for patients (patients only; doctors get 403)

| Method | Path | Description |
|---|---|---|
| GET | `/api/my-doctors/search?q=` | Find doctors by name or email (2+ characters, up to 10). Each has `status`: `null`, `pending` or `accepted`. |
| GET | `/api/my-doctors` | My connections: accepted doctors and pending requests |
| POST | `/api/my-doctors` | Ask a doctor to connect `{ doctorId }` (201, status `pending`). 404 if not a doctor, 409 if already asked or connected. |
| DELETE | `/api/my-doctors/:doctorId` | Cancel a pending request, or stop sharing (204) |

`POST /api/auth/register` also accepts `role` (`patient` or `doctor`) and, for a doctor, `inviteCode`.

### Doctor API (doctor login required; patients get 403)

| Method | Path | Description |
|---|---|---|
| GET | `/api/doctor/requests` | Pending connection requests from patients |
| POST | `/api/doctor/requests/:patientId/accept` | Accept a request (204). The patient then appears in the list below. |
| POST | `/api/doctor/requests/:patientId/decline` | Decline a request (204). It is deleted, so the patient may ask again. |
| GET | `/api/doctor/patients` | Accepted patients with reading count and last reading date |
| GET | `/api/doctor/patients/:id` | `{ patient, profile }` (body details and targets) |
| GET | `/api/doctor/patients/:id/readings?page=&limit=&from=&to=` | The patient's readings, paginated |
| GET | `/api/doctor/patients/:id/reports?date=` | The patient's daily / month-to-date / previous-month report |

## Project structure

```
.
├── docker-compose.yml        # PostgreSQL, Redis, and the whole app (docker compose up --build)
├── Dockerfile                # builds the React app, then serves it from the API
├── docs/screenshots/         # screenshots of the app
├── server/                   # Node.js + Express API
│   ├── src/
│   │   ├── app.js            # builds the Express app (middleware, routes)
│   │   ├── server.js         # starts it (and the reminder worker when Redis is configured)
│   │   ├── config.js         # reads and checks environment variables
│   │   ├── routes/           # HTTP only: auth, readings, reports, profile, doctor, my-doctors, health
│   │   ├── validation/       # input rules and their exact messages (zod)
│   │   ├── services/         # business rules and SQL
│   │   ├── middleware/       # requireAuth, requireDoctor / requirePatient, error handler
│   │   ├── cache/            # optional Redis report cache
│   │   ├── jobs/             # BullMQ daily reminder job
│   │   ├── utils/            # AppError, date helpers
│   │   └── db/               # connection pool, migrations (001-004), seed, make-doctor
│   └── tests/                # Jest: unit/ and integration/
└── client/                   # React app (Vite)
    ├── scripts/              # run-vitest.mjs (starts the tests; see Frontend tests)
    └── src/
        ├── api/              # the only code that talks to the server
        ├── context/          # who is logged in
        ├── components/       # forms, tables, charts, report pieces, navigation (+ their *.test.jsx)
        ├── pages/            # login, register, readings, reports, profile, doctor pages
        └── utils/            # validation, date and report helpers
```

The server keeps three layers apart on purpose: **routes** know about HTTP, **services** know about rules and SQL,
and the **database** enforces constraints. That is what makes each layer easy to test on its own.

## Notes

### Assumptions

- **"Today" uses a configured time zone** (`APP_TIMEZONE`, default `Asia/Kolkata`), not UTC. Using UTC would reject a
  reading entered after midnight in India as "in the future" for the first 5.5 hours of each day. The date box in the
  browser uses the computer's own time zone; if the two differ, the server's answer wins.
- **"Monthly" means the whole calendar month before the selected date's month.** For 15 Oct 2026 that is 1–30 Sep 2026.
  January looks back at December of the previous year, and leap years work.
- **Report dates cannot be in the future**, the same rule as for readings.
- **"Maximum 4 per day" is checked before "one per slot".** With exactly four slots, a full day would otherwise always say
  "duplicate", so this order shows the message the assignment asks for.
- **Editing a reading follows the same rules** as creating one, ignoring the reading itself (so changing only its value never
  clashes with its own slot).
- **The reminder runs once a day at a fixed time for everyone**, in the app's time zone, and counts readings for "today" in that
  zone. A patient who already logged 4 readings is skipped.
- **Cache invalidation clears every date of the user, not just the changed one.** A reading can move between dates, and the
  month-to-date and previous-month figures span many dates, so clearing all of a user's reports is the simple, safe choice.
- **Doctor sign-up is protected by a shared invite code, and patients choose their doctor.** The assignment does not say how
  doctors get accounts. A public "I am a doctor" button would let anyone read patient data, so a secret code (set by the
  administrator) guards it, and a doctor only sees patients who sent a request that the doctor accepted. This is simple and safe for a small
  deployment; a larger one would verify doctors individually (see below).
  Likewise, there are no per-doctor referral codes: one shared code is simple to run and enough for a small deployment, but it
  cannot show who referred whom. A larger deployment could issue a code per doctor (a `referral_code` and a `referred_by` column
  on `users`, checked at sign-up) to track referrals and to revoke one doctor's invitation without affecting the others.
- **Another user's reading returns 404, not 403**, so the app never confirms that it exists.
- **Emails are case-insensitive** and stored in lower case.
- **The value may be sent as a number or as a plain digit string** (`145` or `"145"`); decimals such as `145.5` are rejected.
- **Empty periods report `count: 0` and `null` for the other numbers**, not zeros, so the UI can show an empty state.
- **The chart connects the points across days with no reading**; the dots mark the real readings, and a table view of the
  same numbers is under the chart.
- **Demo data** is generated with seeded random numbers, so it is the same on every run.

### Design decisions

- **Plain SQL with `pg`** (no ORM) and numbered migration files, so the schema and queries are easy to read.
- **Rules in three places:** the API validates for friendly messages, and the database `CHECK` / `UNIQUE` constraints guarantee
  correctness even if a request races past the API check.
- **The login token is in an httpOnly cookie** (not localStorage), so page scripts cannot read it. It uses `SameSite=Lax`, is
  `Secure` in production, and login attempts are rate limited.
- **Login errors are identical** for an unknown email and a wrong password, and both take similar time.
- **Tests use a separate database** and refuse to run against anything that is not clearly a test database.
- **The chart is colour-blind safe** (the palette was validated) and has a table view, because some of its colours have low
  contrast on white.

### Roadmap: what would make Sweety more useful

These are the next steps that would help patients and their doctors most, in the order I would do them. None of them are built yet.

**1. Food and lifestyle logging, so the numbers have a reason**
- Log a meal against a reading: a photo or short note, plus an optional carbohydrate estimate. Today the app shows *that* lunch readings run high, but not *why*.
- Quick-pick lists of common foods and portions, so logging takes seconds. Also optional tags for exercise, illness, stress and missed medication.
- Diet insights in the report, worked out from the log: for example "readings after rice-based dinners average 38 mg/dl higher than after roti-based ones", or "your after-breakfast readings are lowest on days you walked". These are patterns in the patient's own data, shown as observations, not rules.
- A weekly summary that picks **one** realistic goal for the coming week (for example "log lunch on 5 days" or "swap one sugary drink"), rather than a long list of advice.

**2. Better reports for the doctor**
- Weekly and monthly summary emails or PDFs sent to the doctor before an appointment, so the visit starts from the data.
- A **pattern view**: all readings of one time slot laid over a typical day, to show when highs and lows cluster, plus flags for repeated lows at the same time of day.
- Notes the patient can attach to a period ("travelling", "new medicine from 3 Nov"), shown on the chart so a change in readings can be explained.
- Report tips for the patient: what is missing (no fasting readings for 4 days), and how complete logging makes the doctor's review more useful.

**3. Hospital and clinic integration**
- Export readings as **HL7 FHIR** `Observation` resources (blood glucose, LOINC `2339-0`) with a matching `Patient`, so a hospital system can import them. This is the standard most hospital software already understands.
- A patient-approved "share with my hospital" step, reusing the existing connect-and-accept flow, with an audit log of who viewed or exported what.
- Look at India's **ABDM / ABHA** health-record network for linking to a patient's existing records, and a CSV/PDF fallback for clinics that cannot take FHIR.
- Before any of this handles real patient data: a privacy review, encryption at rest, and a retention and deletion policy.

**4. An assistant for the patient (an AI agent, with limits)**
- Answers questions about the patient's own data in plain language ("why was Tuesday high?", "how did this month compare with last?") by reading their readings and food log.
- Drafts the pre-appointment summary for the patient to review and send, and suggests what to ask the doctor.
- Nudges that fit the patient: a reminder at the time they usually forget to log, and a gentle prompt after a very low or very high reading to recheck and, if it persists, contact their doctor.
- **Safety rules it must follow:** it never gives a diagnosis, never suggests changing a medicine or insulin dose, and shows the readings behind every statement. Anything serious is passed to the patient's doctor. A doctor can review what it said.

**5. Everyday improvements**
- A real reminder (push or WhatsApp/SMS) in place of today's log line, at a time each patient chooses.
- Support for **mmol/L** as well as mg/dl, and per-user time zones.
- Streaks and a calm weekly progress card (days logged, time in target compared with last week) to keep logging a habit.
- Optional import from a glucose meter or phone health app, so readings do not have to be typed.
- Lower-effort basics: password reset and email verification, more frontend tests, and a one-request chart endpoint to replace paging through readings.

## Troubleshooting

- **`docker compose` says it cannot connect:** start Docker Desktop and wait until it is running.
- **Port 4000 or 5432 is already in use:** stop the other program, or change the left-hand port number in `docker-compose.yml`.
- **The server exits with "Missing required environment variables":** you have not created `server/.env` (copy `.env.example`).
- **Tests complain about the database:** make sure `docker compose up -d db` is running and `TEST_DATABASE_URL` is set.
