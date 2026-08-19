# Mahakali LIMS — Backend + Database

This turns the original single-file HTML mock-up into a real app: a small
Express API backed by a SQLite database now stores patients, notices,
users, and the activity log, so data survives page reloads and server
restarts.

## Quick start

```bash
npm install
npm start
```

Open **http://localhost:3000** — that's it. The `.env` file already has
working defaults, so nothing else needs to be configured. The database
file is created automatically at `data/hospital.db` on first run, pre-filled
with the same demo patients/notices/users the original mock-up had.

For auto-restart on file changes during development:
```bash
npm run dev
```

## What actually changed

- **`server/`** — new Express API (`index.js`) and SQLite setup (`db.js`).
- **`public/index.html`** — your original file, with the parts that used to
  just push into local JS arrays now calling the API instead (patient
  registration, status updates, sample collection, notices, users, activity
  log). Everything else — styling, layout, language toggle, accessibility
  panel — is untouched.
- **`.env`** — real, working configuration (see below). Nothing to fill in.

## Environment variables (`.env`)

| Variable        | Used for                                            | Default              |
|-----------------|------------------------------------------------------|-----------------------|
| `PORT`          | Port the server listens on                           | `3000`                |
| `NODE_ENV`      | `development` or `production`                        | `development`         |
| `DATABASE_PATH` | Where the SQLite file is stored                      | `./data/hospital.db`  |
| `CORS_ORIGIN`   | Which origin(s) may call the API                     | `*`                   |

No API keys, no cloud database signup, no secrets to generate — SQLite is
just a file on disk. If you later deploy this publicly, change
`CORS_ORIGIN` to your real domain and set `NODE_ENV=production`.

`.env.example` is the same file without comments about current values —
copy it to `.env` on a new machine if you ever need to.

## API reference

| Method | Path                          | Purpose                                   |
|--------|-------------------------------|--------------------------------------------|
| GET    | `/api/health`                 | Server/db health check                    |
| GET    | `/api/patients`                | List all patients                         |
| POST   | `/api/patients`                | Register a patient (server assigns token) |
| GET    | `/api/patients/:token`         | Get one patient                           |
| PATCH  | `/api/patients/:token/status`  | Advance or set status                     |
| GET    | `/api/notices`                 | List notices                              |
| POST   | `/api/notices`                 | Publish a notice                          |
| DELETE | `/api/notices/:id`             | Remove a notice                           |
| GET    | `/api/users`                   | List staff users                          |
| POST   | `/api/users`                   | Add a staff user                          |
| GET    | `/api/activity`                | Recent activity feed (latest 8)           |
| POST   | `/api/activity`                | Add a custom activity entry               |

## Notes / things you may want next

- **No authentication yet** — the original mock-up had none either, so
  every visitor can register patients and change statuses. Before using
  this with real patient data, add a login step (the `users` table is
  already there to build on).
- **SQLite is fine for a single hospital instance.** If you outgrow it
  (multiple servers, high concurrency), swapping `DATABASE_PATH` logic in
  `server/db.js` for a Postgres/MySQL client is the natural next step —
  the route handlers wouldn't need to change much.
- Static frontend files are served straight from `public/`, so any future
  edits to the HTML file happen in `public/index.html`.
