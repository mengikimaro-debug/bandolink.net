export type ReuiSortDirection = 'asc' | 'desc';

export interface ReuiSortState<K extends string = string> {
  key: K;
  direction: ReuiSortDirection;
}

export interface ReuiGridQueryOptions<T, K extends string = string> {
  rows: T[];
  search?: string;
  getSearchText?: (row: T) => string;
  sort?: ReuiSortState<K> | null;
  getSortValue?: (row: T, key: K) => string | number;
  page?: number;
  pageSize?: number;
}

export interface ReuiGridPageResult<T> {
  items: T[];
  totalFiltered: number;
  page: number;
  pageCount: number;
  startIndex: number;
  endIndex: number;
}

export function toggleReuiSort<K extends string>(
  current: ReuiSortState<K> | null,
  key: K
): ReuiSortState<K> {
  if (!current || current.key !== key) {
    return { key, direction: 'desc' };
  }
  return {
    key,
    direction: current.direction === 'desc' ? 'asc' : 'desc',
  };
}

export function queryReuiGridRows<T, K extends string = string>(
  options: ReuiGridQueryOptions<T, K>
): ReuiGridPageResult<T> {
  const {
    rows,
    search = '',
    getSearchText,
    sort = null,
    getSortValue,
    page = 1,
    pageSize = 10,
  } = options;

  const q = search.trim().toLowerCase();
  let working =
    q && getSearchText
      ? rows.filter((row) => getSearchText(row).toLowerCase().includes(q))
      : [...rows];

  if (sort && getSortValue) {
    const dir = sort.direction === 'asc' ? 1 : -1;
    working = [...working].sort((a, b) => {
      const va = getSortValue(a, sort.key);
      const vb = getSortValue(b, sort.key);
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * dir;
      }
      return String(va).localeCompare(String(vb), undefined, { numeric: true }) * dir;
    });
  }

  const safeSize = Math.max(1, Math.floor(pageSize));
  const totalFiltered = working.length;
  const pageCount = Math.max(1, Math.ceil(totalFiltered / safeSize));
  const safePage = Math.max(1, Math.min(pageCount, Math.floor(page)));
  const startOffset = (safePage - 1) * safeSize;
  const items = working.slice(startOffset, startOffset + safeSize);

  return {
    items,
    totalFiltered,
    page: safePage,
    pageCount,
    startIndex: totalFiltered === 0 ? 0 : startOffset + 1,
    endIndex: Math.min(totalFiltered, startOffset + items.length),
  };
}
