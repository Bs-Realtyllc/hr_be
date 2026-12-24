import { db } from "../config/database";
import { accessLog, NewAccessLog, NewOperationLog, operationLog } from "../../drizzle/schema";
import { MULTI_TENANT } from "../config/tenancy";
import type { TenantConnection } from "../config/tenantDb";
import { getContext, runAsTenant, type RequestContext } from "./requestContext";

interface EnqueueOperationType {
  status: "success" | "failure";
  operation: string;
  metadata: Record<string, unknown>;
}

const MAX_QUEUE_SIZE = 100;
const FLUSH_INTERVAL_MS = 1_000;

// The queue is shared, so every row remembers whose database it belongs in.
interface Queued<T> {
  tenant?: TenantConnection;
  row: T;
}

let accessQueue: Queued<NewAccessLog>[] = [];
let operationQueue: Queued<NewOperationLog>[] = [];
let flushTimer: NodeJS.Timeout | null = null;

function scheduleFlush() {
  if (accessQueue.length >= MAX_QUEUE_SIZE || operationQueue.length >= MAX_QUEUE_SIZE) {
    void flush();
    return;
  }
  if (!flushTimer) flushTimer = setTimeout(() => void flush(), FLUSH_INTERVAL_MS);
}

// created_at is set here rather than left to the column default: drizzle writes datetime Dates
// as UTC, which is what the partition boundaries (see maintainLogPartitions.ts) are in,
// whereas CURRENT_TIMESTAMP would depend on the MySQL session time zone.
export function enqueueAccessLog(entry: NewAccessLog, tenant?: TenantConnection) {
  if (MULTI_TENANT && !tenant) return; // no company, so no database to log to
  accessQueue.push({ tenant, row: { createdAt: new Date(), ...entry } });
  scheduleFlush();
}

export function enqueueOperationLog(entry: EnqueueOperationType, ctx: RequestContext | undefined = getContext()) {
  if (MULTI_TENANT && !ctx?.tenant) return;

  operationQueue.push({
    tenant: ctx?.tenant,
    row: {
      traceId: ctx?.traceId ?? '-',
      employeeId: ctx?.employeeId ?? null,
      operation: entry.operation,
      status: entry.status,
      metadata: entry.metadata,
      createdAt: new Date(),
    },
  });
  scheduleFlush();
}

/** Writes each company's rows to its own database; one failing doesn't affect the others. */
async function writeByTenant<T>(batch: Queued<T>[], label: string, insert: (rows: T[]) => Promise<unknown>) {
  const groups = new Map<number | undefined, Queued<T>[]>();
  for (const item of batch) {
    const group = groups.get(item.tenant?.id);
    if (group) group.push(item);
    else groups.set(item.tenant?.id, [item]);
  }
  for (const group of groups.values()) {
    try {
      await runAsTenant(group[0].tenant, () => insert(group.map((item) => item.row)));
    } catch (err) {
      console.error(`Failed to flush ${label} log batch:`, err);
    }
  }
}

async function flush() {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (accessQueue.length === 0 && operationQueue.length === 0) return;

  const accessBatch = accessQueue;
  const operationBatch = operationQueue;
  accessQueue = [];
  operationQueue = [];

  await writeByTenant(accessBatch, "access", async (rows) => db.insert(accessLog).values(rows));
  await writeByTenant(operationBatch, "operation", async (rows) => db.insert(operationLog).values(rows));
}

async function shutdown() {
  await flush();
  process.exit(0);
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);