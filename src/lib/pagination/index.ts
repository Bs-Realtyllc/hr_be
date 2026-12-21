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

/** Every row on one page — for list calls made without page/pageSize. */
export const ALL_ROWS: PaginationParams = { page: 1, pageSize: 1_000_000 };

/**
 * Pagination is opt-in per request: returns undefined unless the caller sent
 * `page` or `pageSize`. Without them list endpoints keep answering with a plain
 * array of every row, which existing clients rely on; with them they answer
 * with `{ data, meta }`.
 */
export function requestedPagination(query: Record<string, unknown>): PaginationParams | undefined {
  return query.page === undefined && query.pageSize === undefined ? undefined : parsePaginationParams(query);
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
