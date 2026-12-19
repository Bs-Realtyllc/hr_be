# Database & Migrations

## Schema (`drizzle/schema.ts`)

This is the **single source of truth** for all MySQL table definitions. The
Drizzle ORM client is generated from it.

- All tables export two types: `typeof table.$inferSelect` and `typeof table.$inferInsert`.
- Use `mysqlTable`, `varchar`, `int`, `timestamp`, `mysqlEnum`, `boolean`, `json`, `decimal` from `drizzle-orm/mysql-core`.
- Always add `createdAt` / `updatedAt` timestamps to new tables. Add `createdBy` / `updatedBy` FK references to `employees.id` on tables that track who made changes.
- Indexes live in the second argument array of `mysqlTable`. Add an index for every FK column.

```ts
// Pattern
export const fooTable = mysqlTable('foo', {
  id:        int().autoincrement().notNull(),
  name:      varchar({ length: 100 }).notNull(),
  employeeId: int('employee_id').references(() => employees.id, { onDelete: 'set null' }),
  createdBy: int('created_by').references(() => employees.id, { onDelete: 'set null' }),
  updatedBy: int('updated_by').references(() => employees.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { mode: 'date' }).defaultNow(),
  updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow().onUpdateNow(),
}, (table) => [
  primaryKey({ columns: [table.id], name: 'foo_id' }),
  index('idx_foo_employee').on(table.employeeId),
]);
export type Foo    = typeof fooTable.$inferSelect;
export type NewFoo = typeof fooTable.$inferInsert;
```

## Migration workflow

1. Edit `drizzle/schema.ts` with your change.
2. `npm run db:generate` — Drizzle introspects the schema diff and writes a new numbered `.sql` file under `drizzle/migrations/`.
3. Review the generated SQL carefully before committing — especially for destructive changes (column drops, type changes).
4. `npm run build && npm run migrate` — applies pending migrations.
5. Commit both `drizzle/schema.ts` and the new migration file together.

### NEVER do these

| Action | Why |
|---|---|
| `npx drizzle-kit push` | Bypasses the journal; breaks other environments |
| Hand-edit `drizzle/migrations/0000_baseline.sql` | It is the squashed history — treat it as immutable |
| Write raw SQL DDL in application code | All schema changes go through the migration system |
| Run any DDL against `access_log` or `operation_log` | These tables are range-partitioned; Drizzle doesn't know about partitions and will corrupt them |

## Seed data vs migrations

- **Bootstrap data** (required for the app to function on a fresh install) belongs in a migration, using `INSERT IGNORE`. See `drizzle/migrations/0001_seed_company.sql`.
- **Dev/test data** does not belong in migrations.
- **Never use `DELETE FROM` in a migration** — it is destructive and not idempotent.

## Querying patterns

Always use the typed Drizzle query builder. Avoid raw SQL except where the
query builder genuinely cannot express the operation.

```ts
// Select — explicit column list preferred over select *
db.select({ id: foo.id, name: foo.name })
  .from(fooTable)
  .where(eq(fooTable.isActive, true))
  .orderBy(asc(fooTable.name));

// Insert
db.insert(fooTable).values({ name, createdBy: actorId });

// Update
db.update(fooTable)
  .set({ name, updatedBy: actorId })
  .where(eq(fooTable.id, id));

// Delete (soft-delete preferred for user-facing data)
db.update(fooTable).set({ isActive: false }).where(eq(fooTable.id, id));
```

Imports for query helpers: `import { eq, and, or, asc, desc, inArray, isNull } from 'drizzle-orm'`.

## Partitioned tables (access_log, operation_log)

These are partitioned by `RANGE COLUMNS(created_at)`. Drizzle has no awareness
of the partitions. Rules:
- Never generate or apply a migration that touches these tables' structure.
- Partition maintenance runs via `npm run partitions:maintain` (calls `src/pkg/maintainLogPartitions.ts`).
- If you need to query them, use the normal Drizzle query builder — reads work fine.

## MongoDB (inbox only)

Inbox messages and DMs live in MongoDB. Models are in `src/db/mongo/`. The
connection is in `src/config/mongodb.ts`. Do not add new MongoDB collections
unless the feature genuinely requires document storage — default to MySQL.
