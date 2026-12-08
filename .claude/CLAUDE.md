# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> The root `CLAUDE.md` is **not** general dev guidance — it is the doc-generation
> prompt that `scripts/generate_docs_*.py` embed verbatim into every LLM call.
> Keep dev guidance here so it doesn't bloat those prompts. Follow the root file's
> rules only when editing `docs/` or the docs scripts/workflows.

## Commands

- `npm run dev` — run with `tsx watch index.ts` (port `6002` by default; Swagger UI at `/api/swagger`).
- `npm run build` — `tsc` into `dist/`, plus copies seed SQL and `drizzle/migrations` into `dist/`.
- `npm run db:generate` — generate a migration from a `drizzle/schema.ts` change.
- `npm run migrate` / `seed:roadmap` / `create-admin` run from `dist/`, so **build first**.
- `npm run generate:openapi` — builds, then writes `docs/api/openapi.json` from `dist/src/swagger`.

There is no test suite and no linter. `npx tsc --noEmit` is the check to run after changes
(`strict` is off, so it catches less than you might expect).

Startup exits early unless `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET` and
`TWO_FACTOR_ENCRYPTION_KEY` (64 hex chars) are set in `.env`. It also connects to MongoDB and
MinIO (MinIO failure is non-fatal).

## Architecture

Express + TypeScript (CommonJS), MySQL via Drizzle ORM, with MongoDB (Mongoose) used only
for inbox messages (`src/db/mongo/`) and Socket.IO for inbox real-time events (`src/ws/`).

Request flow per module, one file per layer:
`src/routes/modules/<x>.routes.ts` → `src/controllers/<x>.controller.ts` →
`src/services/<x>.service.ts` → `src/repositories/<x>.repository.ts`.

- **Routes** attach auth: `authenticate` (Bearer JWT → `req.user = { id, role, ... }`) and
  `requireRole('admin' | 'lead' | 'employee' | 'intern', ...)`. New route files must be
  registered in the `modules` array in `src/routes/modules/index.ts` (mounted under `/api`).
- **Controllers** are wrapped in `asyncHandler` and translate I/O through `src/dtos/<x>.dto.ts`
  (zod schemas validated via `bindAndValidate` in `src/pkg/validation.ts`, plus
  `toResponse`/`toResponseList` shapers).
- **Errors**: throw `new AppError(message, status)` (`src/pkg/AppError.ts`); `errorHandler`
  turns any `err.status` into `{ error }` JSON, and maps `ER_DUP_ENTRY` and Multer errors to 400.
- **Request context**: `trace` middleware sets up an `AsyncLocalStorage` context
  (`src/pkg/requestContext.ts`) with `traceId`/`employeeId`, which feeds the access and
  operation logs queued in `src/pkg/requestLogQueue.ts`.

Background jobs (Google Calendar webhook renewal, weekly reminders) start from `index.ts`.

## Database conventions

Full details are in `src/db/README.md`. The key points:

- `drizzle/schema.ts` is the single source of truth for every MySQL table. The app imports
  tables and row types from it (`../../drizzle/schema`). Change schema only there, then
  `npm run db:generate` and commit the generated SQL plus `meta/` snapshot/journal.
  Migrations must build on `0000_baseline.sql`. Deploy runs `migrate.js` as an explicit
  Drone step after the container starts.
- Drizzle keys are camelCase and DB columns are snake_case. **Existing endpoints return
  snake_case**: repositories alias every output key (e.g. `BASE_COLUMNS` in
  `employee.repository.ts`) and map snake_case input on writes. When you add a column,
  also add it to those column maps or the API won't expose or accept it. New modules use
  camelCase end to end.
- Self-joins use `alias()` from `drizzle-orm/mysql-core` (e.g. `manager = alias(employees, "manager")`).
- "Active" employee queries filter with `ACTIVE_ROSTER` (excludes `terminated`; `onboarding`
  is included).

## API docs

`src/swagger.ts` holds the **entire OpenAPI spec written by hand** (`apis: []`; routes carry no
JSDoc annotations). When adding or changing an endpoint, update its path entry there. Never
edit `docs/api/openapi.json` by hand. Summaries/descriptions belong in
`docs/api/descriptions.yaml`.

## Deploy

Drone (`.drone.yml`) builds `ghcr.io/bs-realtyllc/hr_be:<branch>` on pushes to `dev`/`main`
and deploys with `docker-compose.dev.yml` / `docker-compose.main.yml`. A GitHub Actions workflow
on pushes to `main` opens `automated-docs` PRs (see root `CLAUDE.md`).
