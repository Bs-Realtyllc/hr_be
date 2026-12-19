export interface PaginationParams {
  /** 1-indexed current page */
  page: number;
  /** Records per page — capped at 100 */
  pageSize: number;
}

export interface PageMeta {
  total:      number;
  page:       number;
  pageSize:   number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: PageMeta;
}
