import type { Config } from 'drizzle-kit';

// Migrations for the master database (the list of companies). Company databases use drizzle.config.ts.
export default {
  schema: './drizzle/master/schema.ts',
  out: './drizzle/master/migrations',
  dialect: 'mysql',
} satisfies Config;
