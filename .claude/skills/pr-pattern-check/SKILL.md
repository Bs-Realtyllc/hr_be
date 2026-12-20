# Skill: PR Pattern Check

Review the current branch diff against this repo's invariants before opening
a pull request. Catch violations early rather than in review.

## Steps

### 1. Get the diff
```bash
git diff main...HEAD --name-only        # files changed
git diff main...HEAD                    # full diff
git log --oneline main...HEAD           # commits in this branch
```

### 2. Check each invariant

Work through these checks. Report each as PASS, FAIL, or N/A.

**[ ] Routes: every handler is guarded**
- Every `router.get/post/put/delete` call must have `authenticate`.
- Any route that isn't open to all authenticated users must also have `requireRole`.
- Fail if any route handler has zero middleware.

**[ ] Controllers: no logic leaking in**
- Controller files should only contain `asyncHandler` wrappers.
- Flag any controller that imports from `repositories/`, calls `db`, or contains
  conditional logic beyond `if (!result) throw new AppError(...)`.

**[ ] Repositories: no business logic**
- Repository files should only contain Drizzle query builder calls.
- Flag any repository that imports from `services/` or contains non-query logic.

**[ ] Input validation: Zod on all req.body usage**
- Any access to `req.body`, `req.params`, or `req.query` must go through a
  `bindAndValidate` call in a DTO, not raw access in the controller or service.

**[ ] Error handling: AppError not raw res.status**
- Controllers and services should throw `AppError`, not call `res.status(4xx).json(...)` directly.
  (The error handler middleware handles all error responses.)

**[ ] Schema changes have a migration**
- If `drizzle/schema.ts` is modified, a new numbered migration file must also
  be present in `drizzle/migrations/` and registered in `meta/_journal.json`.

**[ ] New module is registered**
- If a new `*.routes.ts` file was added, check that it's imported and registered
  in `src/routes/modules/index.ts`.

**[ ] No `drizzle-kit push` or raw DDL**
- No `drizzle-kit push` calls anywhere in scripts or docs.
- No raw `CREATE TABLE`, `ALTER TABLE`, or `DROP TABLE` SQL outside of migration files.

**[ ] TypeScript builds clean**
```bash
npm run build
```
Report any type errors found.

**[ ] OpenAPI spec is up to date**
- If any routes were added or changed, check whether `docs/api/openapi.json`
  was also updated. If not, note it as a reminder (not a hard failure).

### 3. Report

Produce a summary table:

| Check | Status | Detail |
|---|---|---|
| Routes guarded | ✅ PASS | — |
| Controllers clean | ❌ FAIL | `src/controllers/foo.controller.ts:12` calls `db` directly |
| ... | | |

Then list any **required fixes** (hard failures) separately from **reminders**
(soft warnings like a stale OpenAPI spec).

Do not open the PR until all hard failures are resolved.
