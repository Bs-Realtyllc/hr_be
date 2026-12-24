import mongoose, { model, type Model, type Schema } from 'mongoose';
import { MULTI_TENANT } from './tenancy';
import { currentTenant } from './tenantDb';

export const mongoUri = () => process.env.MONGODB_URI || 'mongodb://localhost:27017/hr_inbox';

export async function connectMongo() {
  await mongoose.connect(mongoUri());
}

/** Like mongoose's model(), but with MULTI_TENANT on it uses the current company's database. */
export function tenantModel<T>(name: string, schema: Schema<T>): Model<T> {
  if (!MULTI_TENANT) return model<T>(name, schema);

  const current = (): Model<T> => {
    // Same connections, different database.
    const db = mongoose.connection.useDb(currentTenant().mongoDb, { useCache: true });
    return (db.models[name] as Model<T>) ?? db.model<T>(name, schema);
  };
  return new Proxy(function () {} as unknown as Model<T>, {
    get(_target, prop) {
      const real = current() as any;
      const value = real[prop];
      return typeof value === 'function' ? value.bind(real) : value;
    },
    construct: (_target, args) => new (current() as any)(...args),
  });
}
