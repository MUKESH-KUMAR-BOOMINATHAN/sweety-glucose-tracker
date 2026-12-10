# Sweety - Blood Glucose Tracker

A small web app where a diabetes patient records up to 4 blood glucose readings a day
and views daily and monthly reports.

**Stack:** Node.js + Express, PostgreSQL, React (Vite).

> Work in progress. Full install, run and test instructions will be added as the project is built.

## Database (PostgreSQL via Docker)

```bash
docker compose up -d db      # start PostgreSQL on localhost:5432
docker compose ps            # wait until the db service is "healthy"
docker compose down          # stop (data is kept in a volume)
```

## Server setup

```bash
cd server
npm install
cp .env.example .env         # then edit values (set a real JWT_SECRET)
npm run migrate              # creates the tables (safe to run repeatedly)
npm run dev                  # API on http://localhost:4000, check /api/health
```

To migrate the test database as well: `NODE_ENV=test npm run migrate`
(on Windows PowerShell: `$env:NODE_ENV="test"; npm run migrate`).

## API: authentication

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Create an account `{ name, email, password }`, logs the user in (201) |
| POST | `/api/auth/login` | Log in `{ email, password }`, sets an httpOnly cookie (200) |
| POST | `/api/auth/logout` | Clears the cookie (204) |
| GET | `/api/auth/me` | Current user, or 401 if not logged in |

Errors always look like `{ "error": { "message": "...", "field": "email" } }`.
Passwords are hashed with bcrypt; the login token is a JWT stored in an httpOnly cookie.

## Running the tests

Tests use a **separate database** (`sweety_test`, created by the Docker init script), so they never touch your real data.

```bash
docker compose up -d db      # database must be running
cd server
npm test                     # migrates the test DB, then runs all unit + integration tests
```

Make sure `TEST_DATABASE_URL` is set in `server/.env` (see `.env.example`).

## API: readings (login required)

| Method | Path | Description |
|---|---|---|
| GET | `/api/readings?page=1&limit=20&from=&to=` | Your readings, newest day first (paginated; `from`/`to` optional `YYYY-MM-DD`) |
| POST | `/api/readings` | Create `{ date, slot, value }` (201) |
| PUT | `/api/readings/:id` | Update your reading (200) |
| DELETE | `/api/readings/:id` | Delete your reading (204) |

`slot` is one of `morning_fasting`, `after_breakfast`, `after_lunch`, `after_dinner`.
`value` is a whole number from 40 to 600 (mg/dl). A reading that belongs to someone else returns 404.

| Rule | Message | Status |
|---|---|---|
| Value required | Please enter a glucose value. | 400 |
| Whole number 40-600 | Value must be between 40 and 600 mg/dl. | 400 |
| Date not in the future | Date cannot be in the future. | 400 |
| Max 4 readings per day | You can add only 4 readings per day. | 409 |
| One reading per slot per day | You already have an After lunch reading for this date. | 409 |

## API: reports (login required)

`GET /api/reports?date=YYYY-MM-DD` (date defaults to today; it cannot be in the future).

| Report | Date range (example: selected date 15 Oct 2026) |
|---|---|
| `daily` | the selected date: 15 Oct 2026 (also lists each reading with its slot) |
| `monthToDate` | 1st of the month to the selected date: 1 Oct - 15 Oct 2026 |
| `previousMonth` | the whole calendar month before: 1 Sep - 30 Sep 2026 |

Each report has `stats`: `{ count, highest, lowest, average }`. The average is rounded to 1 decimal.
With no readings, `count` is `0` and the other three are `null` (the UI shows an empty state).

## Demo data (seed script)

```bash
cd server
npm run seed
```

Creates a demo account with realistic readings for the **whole previous month and the current month up to today**, so every report has data on first login.

| | |
|---|---|
| Email | `demo@sweety.app` |
| Password | `Demo@1234` |

- Safe to run as often as you like: it resets the demo user's readings without creating duplicates, and never touches other users' data.
- The password is stored as a bcrypt hash, like any real account.
- Most days have all 4 readings; a few have fewer, and some have none, so you can see partial days and the empty state.
- The data is the same on every run, and a given date always gets the same readings.
- It refuses to run when `NODE_ENV=production`.

## Client (React + Vite)

```bash
cd client
npm install
npm run dev        # http://localhost:5173  (the API must be running on port 4000)
npm run build      # production build into client/dist
```

In development, Vite forwards every `/api` request to the Express server on port 4000
(see `client/vite.config.js`), so the page and the API share one origin. That is why the
login cookie works without any CORS setup.

Try it: start the database, the server (`cd server && npm run dev`) and the client, then log in
with the demo account from the seed script (`demo@sweety.app` / `Demo@1234`).

## Using the app

| Page | What you can do |
|---|---|
| **Readings** | Add a reading (date, time slot, value in mg/dl), edit or delete it, and page through the list. Validation messages appear under the field they belong to. |
| **Reports** | Pick a date to see the **Daily**, **Month to date** and **Previous month** reports (highest, lowest, average to 1 decimal, count), the day's readings with their slots, and a line chart of the month with a table view of the same data. |

The chart is loaded on demand (it is a separate file), so the rest of the app stays small.
