import { eq } from 'drizzle-orm';
import { db } from '../config/database';
import { payrollSettings, type TaxSlabSet } from '../../drizzle/schema';

export interface PayrollSettingsValues {
  pfEmployeeRate: number;
  pfEmployerRate: number;
  ssfEmployeeRate: number;
  ssfEmployerRate: number;
  taxSlabs: TaxSlabSet;
}

// Singleton row (id = 1) — migration 0035_pay_run_seed seeds it, so reads never need an insert branch.
export async function find(): Promise<(PayrollSettingsValues & { updatedAt: Date | null }) | null> {
  const [row] = await db.select().from(payrollSettings).orderBy(payrollSettings.id).limit(1);
  if (!row) return null;
  return {
    pfEmployeeRate: Number(row.pfEmployeeRate),
    pfEmployerRate: Number(row.pfEmployerRate),
    ssfEmployeeRate: Number(row.ssfEmployeeRate),
    ssfEmployerRate: Number(row.ssfEmployerRate),
    // mysql2 returns JSON columns parsed, but guard against a driver returning the raw string.
    taxSlabs: typeof row.taxSlabs === 'string' ? JSON.parse(row.taxSlabs) : row.taxSlabs,
    updatedAt: row.updatedAt ?? null,
  };
}

export async function update(data: PayrollSettingsValues, actorId: number | null) {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: payrollSettings.id })
      .from(payrollSettings)
      .orderBy(payrollSettings.id)
      .limit(1)
      .for('update');

    const values = {
      pfEmployeeRate: String(data.pfEmployeeRate),
      pfEmployerRate: String(data.pfEmployerRate),
      ssfEmployeeRate: String(data.ssfEmployeeRate),
      ssfEmployerRate: String(data.ssfEmployerRate),
      taxSlabs: data.taxSlabs,
      updatedBy: actorId,
    };
    if (row) {
      await tx.update(payrollSettings).set(values).where(eq(payrollSettings.id, row.id));
    } else {
      await tx.insert(payrollSettings).values({ id: 1, ...values });
    }
  });
}
