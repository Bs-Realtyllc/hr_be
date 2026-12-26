import 'dotenv/config';
import { masterPool } from '../config/masterDb';
import { migrateMaster } from './migrateMaster';

migrateMaster()
  .then(() => masterPool.end())
  .catch((err) => {
    console.error('Master database migration failed:', err.cause?.message ?? err.message);
    process.exit(1);
  });
