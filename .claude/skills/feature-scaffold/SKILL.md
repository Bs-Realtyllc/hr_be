# Skill: Feature Scaffold

Scaffold a complete new feature module for this Express + Drizzle + Zod backend.
Follow the 4-layer architecture exactly as described in `.claude/rules/architecture.md`.

## Usage

The user will name the feature (e.g. "expense claims", "shift swap requests").
Derive the following from that name:
- `<Feature>` — PascalCase (e.g. `ExpenseClaim`)
- `<feature>` — camelCase (e.g. `expenseClaim`)
- `<feature-path>` — kebab-case route path (e.g. `expense-claims`)
- `<feature_table>` — snake_case DB table name (e.g. `expense_claims`)

## Steps

### 1. Read before writing
Before creating any file, read the golden examples to match the exact style:
- `src/routes/modules/leave.routes.ts`
- `src/controllers/department.controller.ts`
- `src/services/holiday.service.ts`
- `src/repositories/department.repository.ts`
- `src/dtos/holiday.dto.ts`

Also read `drizzle/schema.ts` (first 60 lines) to match the table definition style.

### 2. Schema — `drizzle/schema.ts`
Add the new table definition at the bottom of `drizzle/schema.ts`. Include:
- Standard columns: `id`, `createdAt`, `updatedAt`, `createdBy`, `updatedBy`
- FK index for every reference column
- Exported `type <Feature>` and `type New<Feature>`

Ask the user what domain-specific columns are needed if not specified.

### 3. DTO — `src/dtos/<feature>.dto.ts`
Create the DTO file with:
- Zod `createSchema` and `updateSchema`
- `<Feature>CreateInput` and `<Feature>Response` interfaces
- `toCreateInput(body: unknown)` using `bindAndValidate`
- `toResponse(row)` and `toResponseList(rows)`

### 4. Repository — `src/repositories/<feature>.repository.ts`
Implement the standard CRUD functions:
- `findAll()` — ordered list
- `findById(id: number)`
- `create(data: <Feature>CreateInput, actorId: number | null)`
- `update(id: number, data: Partial<...>, actorId: number | null)`
- `remove(id: number)`

Use Drizzle query builder only. Import table from `../../drizzle/schema`.

### 5. Service — `src/services/<feature>.service.ts`
Thin orchestration layer:
- Import `* as <feature>Repo` from the repository
- Import the DTO input types
- One exported async function per operation
- Apply business rules here (not in controllers, not in repositories)

### 6. Controller — `src/controllers/<feature>.controller.ts`
One `asyncHandler` per route:
- Parse input via DTO's `toInput()` function
- Call the matching service function
- Return with `res.json()` or `res.status(201).json()`

### 7. Route — `src/routes/modules/<feature>.routes.ts`
Standard CRUD routes:
```ts
router.get('/',    authenticate,                        ctrl.list);
router.get('/:id', authenticate,                        ctrl.getById);
router.post('/',   authenticate, requireRole('admin'),  ctrl.create);
router.put('/:id', authenticate, requireRole('admin'),  ctrl.update);
router.delete('/:id', authenticate, requireRole('admin'), ctrl.remove);
```
Adjust roles to fit the feature's access requirements.

### 8. Register the route — `src/routes/modules/index.ts`
Add to the modules array:
```ts
import <feature>Routes from './<feature>.routes';
// ...
{ path: '/<feature-path>', router: <feature>Routes },
```

### 9. Generate the migration
After the schema change, remind the user to run:
```bash
npm run db:generate
# review the generated SQL
npm run build && npm run migrate
```

### 10. Verify
After all files are created, run:
```bash
npm run build
```
Fix any TypeScript errors before reporting the scaffold as complete.

## What NOT to do
- Do not write business logic in controllers.
- Do not call `db` directly in services or controllers.
- Do not skip the DTO layer and use `req.body` directly.
- Do not add fields to the schema without a migration.
- Do not run `drizzle-kit push`.
