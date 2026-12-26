import { mysqlTable, int, varchar, text, boolean, timestamp, mysqlEnum, primaryKey, unique } from 'drizzle-orm/mysql-core';

// The master database only lists companies and where each one's own database is.
// HR data never goes here; that lives in drizzle/schema.ts, one database per company.
export const tenants = mysqlTable('tenants', {
	id: int().autoincrement().notNull(),
	// Short name. Also the subdomain when each company has its own address.
	slug: varchar({ length: 30 }).notNull(),
	name: varchar({ length: 150 }).notNull(),
	// Address of the company's site, without a trailing slash. It also serves the API under /api.
	// Not used while all companies share one address (SHARED_SITE_URL in src/config/tenancy.ts).
	url: varchar({ length: 255 }).notNull(),
	dbHost: varchar('db_host', { length: 255 }).notNull(),
	dbPort: int('db_port').default(3306).notNull(),
	dbName: varchar('db_name', { length: 64 }).notNull(),
	dbUser: varchar('db_user', { length: 32 }).notNull(),
	// Encrypted with TENANT_SECRET_KEY (src/pkg/tenantSecret.ts), never plain text.
	dbPassword: text('db_password').notNull(),
	// MongoDB database for chat messages and tracker activity.
	mongoDb: varchar('mongo_db', { length: 63 }).notNull(),
	// Folder for uploads and object storage. Empty only for the original company, whose files
	// stay where they were before MULTI_TENANT existed.
	storageFolder: varchar('storage_folder', { length: 30 }).notNull(),
	// Start of the employee IDs people see: "GITGI-" gives GITGI-001.
	employeeCodePrefix: varchar('employee_code_prefix', { length: 12 }).notNull(),
	plan: mysqlEnum(['trial', 'pro', 'enterprise']).default('trial').notNull(),
	isActive: boolean('is_active').default(true).notNull(),
	createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow().onUpdateNow().notNull(),
}, (table) => [
	primaryKey({ columns: [table.id], name: 'tenants_id' }),
	unique('uq_tenants_slug').on(table.slug),
	// Two companies must never point at the same database.
	unique('uq_tenants_database').on(table.dbHost, table.dbPort, table.dbName),
	unique('uq_tenants_mongo_db').on(table.mongoDb),
	unique('uq_tenants_storage_folder').on(table.storageFolder),
]);
export type Tenant = typeof tenants.$inferSelect;
export type NewTenant = typeof tenants.$inferInsert;
