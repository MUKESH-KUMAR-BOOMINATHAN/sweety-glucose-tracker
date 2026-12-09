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
