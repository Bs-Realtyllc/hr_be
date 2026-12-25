import 'dotenv/config';
import mongoose from 'mongoose';
import { masterPool } from '../config/masterDb';
import { connectMongo } from '../config/mongodb';
import { closeTenantDbs } from '../config/tenantDb';
import { createCompany } from '../services/tenantProvisioning.service';

// Creates a new company with its own empty database and one admin.
const [slug, name, adminName, adminEmail] = process.argv.slice(2);

if (!slug || !name || !adminName || !adminEmail) {
  console.error('Usage: npm run master:create -- <slug> "<Company name>" "<Admin name>" <admin email>');
  process.exit(1);
}

(async () => {
  await connectMongo();
  const created = await createCompany({ slug, name, adminName, adminEmail });
  console.log(`Created "${name}" as ${slug} (id ${created.id}) → database ${created.database}`);
  console.log(`Site: ${created.url}`);
  console.log(`Admin login: ${adminEmail}`);
  console.log(`First password (shown only once, change it after logging in): ${created.adminPassword}`);
  await Promise.all([closeTenantDbs(), masterPool.end(), mongoose.disconnect()]);
})().catch((err) => {
  console.error('Could not create the company:', err.cause?.message ?? err.message);
  process.exit(1);
});
