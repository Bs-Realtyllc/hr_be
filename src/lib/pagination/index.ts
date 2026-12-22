import type { PaginationParams, PaginatedResult, PageMeta } from './models';

export * from './models';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE     = 100;

// ── Parsing ───────────────────────────────────────────────────────────────────

/**
 * Extracts and validates pagination params from an Express req.query object.
 * Falls back to safe defaults; never throws.
 */
export function parsePaginationParams(query: Record<string, unknown>): PaginationParams {
  const page     = Math.max(1, parseInt(String(query.page     ?? '1'), 10)  || 1);
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, parseInt(String(query.pageSize ?? String(DEFAULT_PAGE_SIZE)), 10) || DEFAULT_PAGE_SIZE),
  );
  return { page, pageSize };
}

/**
 * Returns pagination params only when the caller explicitly requests a page
 * (i.e. `?page=N` is in the query). Returns null otherwise, signalling that
 * the endpoint should return all records without wrapping in `{ data, meta }`.
 *
 * Use this on list endpoints that the frontend currently fetches as plain
 * arrays. Add `?page=1` to a request when you want the paginated shape.
 */
export function parsePaginationParamsOptional(query: Record<string, unknown>): PaginationParams | null {
  if (query.page === undefined) return null;
  return parsePaginationParams(query);
}

// ── Drizzle helpers ───────────────────────────────────────────────────────────

/**
 * Converts pagination params to the limit/offset pair consumed by Drizzle's
 * .limit() and .offset() methods.
 */
export function toOffset(params: PaginationParams): { limit: number; offset: number } {
  return {
    limit:  params.pageSize,
    offset: (params.page - 1) * params.pageSize,
  };
}

// ── Result builder ────────────────────────────────────────────────────────────

/**
 * Wraps a data array and total count into the standard paginated response shape.
 *
 * Usage in a repository:
 *   const [rows, [{ count }]] = await Promise.all([dataQuery, countQuery]);
 *   return paginatedResult(rows, Number(count), params);
 */
export function paginatedResult<T>(
  data:   T[],
  total:  number,
  params: PaginationParams,
): PaginatedResult<T> {
  const meta: PageMeta = {
    total,
    page:       params.page,
    pageSize:   params.pageSize,
    totalPages: Math.ceil(total / params.pageSize),
  };
  return { data, meta };
}
