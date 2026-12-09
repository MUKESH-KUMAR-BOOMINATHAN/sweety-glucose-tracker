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
