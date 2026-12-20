# Architecture — Layer Contracts

This repo enforces a strict 4-layer architecture. Every feature lives in all
four layers. Never collapse layers or skip one for brevity.

## The four layers

### 1. Route (`src/routes/modules/<feature>.routes.ts`)
- Declares HTTP verbs and paths only.
- Applies `authenticate` and `requireRole` middleware.
- Calls the matching controller function. Nothing else.

```ts
// Correct
router.get('/', authenticate, ctrl.list);
router.post('/', authenticate, requireRole('admin'), ctrl.create);
router.delete('/:id', authenticate, requireRole('admin'), ctrl.remove);
```

### 2. Controller (`src/controllers/<feature>.controller.ts`)
- Every handler is wrapped with `asyncHandler` from `src/middleware/asyncHandler.ts`.
- Calls exactly one service function per handler.
- Returns the result directly with `res.json(...)`.
- **No business logic, no Drizzle calls, no Zod parsing here.**

```ts
// Correct — src/controllers/department.controller.ts
export const list = asyncHandler(async (_req, res) => {
  const rows = await departmentService.list();
  res.json(rows);
});

// Wrong — business logic leaking into controller
export const create = asyncHandler(async (req, res) => {
  if (await departmentRepo.findByName(req.body.name)) {   // ← repo call in controller
    throw new AppError('Name taken', 409);
  }
  ...
});
```

### 3. Service (`src/services/<feature>.service.ts`)
- Owns business logic, validation of business rules, and orchestration across
  multiple repositories.
- Imports DTOs for typed input shapes.
- May call multiple repositories or other services.
- **Never calls `db` directly — always goes through repositories.**

```ts
// Correct — src/services/holiday.service.ts
import * as holidayRepo from '../repositories/holiday.repository';
import type { HolidayCreateInput } from '../dtos/holiday.dto';

export async function create(data: HolidayCreateInput, actorId: number | null) {
  return holidayRepo.create(data, actorId);
}
```

### 4. Repository (`src/repositories/<feature>.repository.ts`)
- Drizzle ORM queries only. No business logic.
- Returns raw DB rows or typed query results.
- One repository per domain entity.
- MongoDB repositories are named `<feature>.mongo.repository.ts`.

```ts
// Correct — src/repositories/department.repository.ts
export async function findAllActive() {
  return db
    .select({ id: departments.id, name: departments.name })
    .from(departments)
    .where(eq(departments.isActive, true))
    .orderBy(asc(departments.name));
}
```

## DTOs (`src/dtos/<feature>.dto.ts`)

DTOs live outside the four layers and are used by both controllers (for parsing
request bodies) and services (for typed function signatures).

Each DTO file contains:
1. A Zod schema for each request shape.
2. Exported TypeScript interfaces for input and response types.
3. `toInput(body)` — parses and validates using `bindAndValidate`.
4. `toResponse(row)` / `toResponseList(rows)` — shapes DB rows into API output.

```ts
// Pattern — src/dtos/holiday.dto.ts
const createBodySchema = z.object({ ... });

export interface HolidayCreateInput { ... }
export interface HolidayResponse { ... }

export function toCreateInput(body: unknown): HolidayCreateInput {
  const parsed = bindAndValidate(createBodySchema, body);
  return { ... };
}
```

## Naming conventions

| Layer | File name | Export style |
|---|---|---|
| Route | `<feature>.routes.ts` | `export default router` |
| Controller | `<feature>.controller.ts` | named exports (`export const list`, `export const create`, …) |
| Service | `<feature>.service.ts` | named async function exports |
| Repository | `<feature>.repository.ts` | named async function exports |
| DTO | `<feature>.dto.ts` | named exports (schema, interface, transform functions) |

- Feature names are **camelCase** in file names (`leaveBalance.routes.ts`).
- Route paths use **kebab-case** (`/leave-balances`, `/sign-in-domains`).
- Controller imports use `import * as ctrl from '...'` and `import * as fooService from '...'`.

## Registering a new module

Add the route to `src/routes/modules/index.ts`:

```ts
import fooRoutes from './foo.routes';
// ...
{ path: '/foo', router: fooRoutes },
```

## Utilities (`src/pkg/`)

Pure helper modules that have no Express dependency. Examples: `AppError`,
`validation`, `mailer`, `taxCalculator`, `weekUtil`. Add new utilities here
when logic is not tied to a single feature.
