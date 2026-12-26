import { AsyncLocalStorage } from "node:async_hooks";
import type { TenantConnection } from "../config/tenantDb";

export interface RequestContext {
  traceId: string;
  employeeId?: number;
  /** The company this work belongs to. Only set when MULTI_TENANT is on. */
  tenant?: TenantConnection;
  /** Nothing in the request said which company; `tenant` is only the default. */
  tenantAssumed?: boolean;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();
export const getContext = () => requestContext.getStore();

/** Runs work that has no HTTP request (sockets, jobs, log writes) for one company. */
export function runAsTenant<T>(tenant: TenantConnection | undefined, fn: () => T): T {
  if (!tenant) return fn();
  return requestContext.run({ traceId: "-", tenant }, fn);
}
