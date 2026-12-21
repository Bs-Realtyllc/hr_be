# Database layer

```
src/db/
├── migrate.ts              Runner: applies pending drizzle-kit migrations
├── mongo/                   Mongoose models (inbox messages live in MongoDB)
└── create-admin.ts         One-off script: create an admin employee account
```

## Schema changes

Schema is managed by [drizzle-kit](https://orm.drizzle.team/kit-docs/overview), not
hand-written SQL:

1. Edit the table definition in `drizzle/schema.ts`.
2. Run `npm run db:generate` — this diffs against the last snapshot and writes a new
   numbered SQL file into `drizzle/migrations/`.
3. Review the generated SQL, commit it.
4. On deploy, Drone runs `migrate.js` as an explicit step against the running
   container (`docker compose exec app node dist/src/db/migrate.js`) — after the
   container starts, not baked into its `CMD` — so the migration output (and any
   failure) shows directly in the Drone build log instead of only `docker logs`.
   It applies any migrations in `drizzle/migrations/` not yet recorded in the
   `__drizzle_migrations` tracking table.

`drizzle/schema.ts` is the single definition of every MySQL table: drizzle-kit
diffs it to generate migrations, and the app imports its tables and row types
from it directly (`import { employees, NewEmployee } from '../../drizzle/schema'`).
When adding or changing a table, edit only that file.

Drizzle keys are camelCase (`employeeId`); DB columns stay snake_case (`employee_id`).

- **Existing endpoints** still speak snake_case to the frontend. Their repositories keep
  that shape explicitly: reads list their output keys (`select({ employee_id: t.employeeId })`,
  or a per-file `<table>Columns` object for whole rows), and writes map incoming fields
  (`.values({ employeeId: data.employee_id })`). When adding a column to one of these
  tables, add it to those lists too if the endpoint should expose or accept it.
- **New code** uses camelCase end to end (schema, repository, API, frontend) — no mapping.

`drizzle/migrations/0000_baseline.sql` creates the whole schema from scratch; every
later migration should only add, alter or drop on top of it.

## Resetting migrations to a single baseline

Only while no database holds data worth keeping:

1. Save the hand-written tail of the current `0000_baseline.sql` (everything after the
   "Hand-written below" comment: the log-table partitions).
2. `rm -rf drizzle/migrations && npx drizzle-kit generate --name baseline`.
3. Paste that tail back at the end of the new `0000_baseline.sql`, separated by a
   statement-breakpoint line. `drizzle-kit` never emits it, and without it `npm run migrate`
   fails because the log tables aren't partitioned.
4. Drop every database that ran the old migrations before deploying (their
   `__drizzle_migrations` rows no longer match the journal), then
   `npm run build && npm run migrate` and the seeds below.

## Partitioned log tables

`access_log` and `operation_log` are `PARTITION BY RANGE COLUMNS(created_at)`, five buckets
per calendar month (`p_YYYY_MM_01/08/15/22/29`, UTC), created by hand-written SQL at the end of `0000_baseline.sql`.
Retention is 3 full months plus the current one; old months go by `DROP PARTITION`, not `DELETE`.

- There is no catch-all partition, so a row with no matching partition fails to insert.
  `src/pkg/maintainLogPartitions.ts` keeps the partitions current. It runs at the end of
  `npm run migrate`, at app startup, and daily at 03:30 UTC (node-cron, in-process).
- Drizzle doesn't know about the partitions. Never run `drizzle-kit push`, and check that any
  generated migration touching these tables doesn't try to rebuild them.
- Every unique key must include `created_at` (hence PK `(id, created_at)`), and partitioned
  tables can't have foreign keys.
- When querying these tables, filter on `created_at` so MySQL only reads the matching partitions.

## Scripts

- `npm run migrate` — applies pending migrations from `drizzle/migrations/`.
- `npm run partitions:maintain -- [--dry-run] [--date=YYYY-MM-DD]` — runs the log
  partition maintenance by hand (`--date` pretends today is that date).
- `npm run db:generate` — generates a new migration file from a `drizzle/schema.ts` change.
- `npm run create-admin -- "Full Name" "email@company.com" "Password123"` — creates an
  admin employee account directly (bypasses seed data).

## Seed data (fresh installs only)

After running migrations on a brand-new database, load the reference/lookup data that
the application expects at runtime.  This step is **not** needed if you restored from a
production dump — that dump already contains this data.

```bash
# Bikram Sambat calendar (2080-2090) + Nepal payroll_settings defaults
mysql -u <user> -p <dbname> < src/db/seed/payroll_seed.sql
```

To restore the dev data (every table except the log tables, exported from the dev database
on 2026-12-17, dummy accounts and credentials included), load it into a freshly migrated DB:

```bash
npm run seed:dev            # uses the DB in .env, asks before overwriting
npm run seed:dev -- --yes   # no prompt
```

It already contains the BS calendar and `payroll_settings`, so `payroll_seed.sql` isn't needed
after it. It empties each table before inserting, so re-running replaces the data rather than
duplicating it.

Seed files live in `src/db/seed/` and are safe to re-run if you're unsure whether they've been applied.

## History

Prior to drizzle-kit, this repo used a hand-written SQL migration system
(`schema.sql` + `migrations/*.sql`, applied by a custom runner). It was retired after
drizzle-kit's `0000_baseline.sql` was seeded from a live introspection of production,
making it a complete, accurate replacement — including for fresh installs. The old
files are still visible in git history if you need the reasoning behind a past schema
change (e.g. `git log --all -- src/db/migrations`).
