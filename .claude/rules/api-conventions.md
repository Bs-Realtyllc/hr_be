# API Conventions

## Authentication & authorisation

Every route **must** include `authenticate`. Protected routes also include
`requireRole`. Both are imported from `src/middleware/auth.ts`.

```ts
import { authenticate, requireRole } from '../../middleware/auth';

router.get('/',    authenticate,                                   ctrl.list);
router.post('/',   authenticate, requireRole('admin'),             ctrl.create);
router.put('/:id', authenticate, requireRole('admin', 'lead'),     ctrl.update);
```

Role hierarchy in this codebase: `admin` > `lead` > `employee` > `intern`.
When a route should be accessible to all authenticated users, `authenticate`
alone is sufficient.

The authenticated user is available as `(req as any).user` with shape
`{ id, email, role }`.

## Input validation

All `req.body`, `req.params`, and `req.query` values must be validated with
Zod before use. The pattern is:

```ts
// In the DTO file
import { z } from 'zod';
import { bindAndValidate, optionalNullable } from '../pkg/validation';

const createSchema = z.object({
  name: z.string().trim().min(1, 'name is required'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD'),
  note: optionalNullable(z.string()),
});

export function toCreateInput(body: unknown): CreateInput {
  const parsed = bindAndValidate(createSchema, body);
  return { name: parsed.name, date: parsed.date, note: parsed.note ?? null };
}

// In the controller
import { toCreateInput } from '../dtos/foo.dto';
export const create = asyncHandler(async (req, res) => {
  const input = toCreateInput(req.body);
  const result = await fooService.create(input, req.user.id);
  res.status(201).json(result);
});
```

`bindAndValidate` throws an `AppError(message, 400)` on failure, which the
global error handler catches and returns as `{ error: "..." }`.

## Error handling

Throw `AppError` for expected failures. The global `errorHandler` middleware
in `src/middleware/errorHandler.ts` handles it automatically.

```ts
import AppError from '../pkg/AppError';

// 400 by default
throw new AppError('Leave type key already exists');

// Custom status
throw new AppError('Not found', 404);
throw new AppError('Insufficient permissions', 403);
throw new AppError('Conflict', 409);
```

Never use `try/catch` in controllers — `asyncHandler` catches unhandled
promise rejections and passes them to `errorHandler`. Use `try/catch` in
services only when you need to handle a specific failure path.

The error handler already handles:
- Multer file upload errors (400)
- MySQL duplicate entry (`ER_DUP_ENTRY`) → 409 with a user-friendly message
- Everything else → 500 with `"Server error"`

## Response shape

- Success: `res.json(data)` — no wrapper envelope. Return the resource directly.
- Created: `res.status(201).json(data)`
- Deleted/no content: `res.status(204).send()`
- Error: handled automatically by `errorHandler` as `{ error: "message" }`

Always run response data through a `toResponse()` function from the DTO to
avoid accidentally leaking internal fields (e.g. password hashes, internal IDs).

## Route path conventions

- Plural nouns: `/employees`, `/leave-types`, `/sign-in-domains`
- kebab-case: `/leave-balances`, `/calendar-events`
- Sub-resources: `/leaves/:id/approve`, `/employees/:id/documents`
- Query params for filtering: `GET /leaves?year=2026&status=pending`

## OpenAPI spec

The spec at `docs/api/openapi.json` is generated with zod-to-openapi
from the `src/dtos/<module>.openapi.ts` files (registered in `src/openapi/modules.ts`).
After adding or changing routes, update the module's `.openapi.ts` and regenerate:

```bash
npm run generate:openapi
```

Commit the updated `docs/api/openapi.json` in the same PR as the route changes.

## TypeScript style

The tsconfig has `strict: false`. Even so, write explicit types on:
- All exported function parameters and return types in services and repositories.
- DTO interfaces and transform functions.

Avoid `any` in new code. Use `unknown` for unvalidated external input, then
narrow with Zod. Where `any` is unavoidable (e.g. `req.user`), cast at the
point of use rather than widening a whole function's signature.
