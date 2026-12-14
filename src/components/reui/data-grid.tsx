import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  queryReuiGridRows,
  toggleReuiSort,
  type ReuiSortState,
} from '../../lib/reuiGridEngine';
import {
  Card,
  CardFooter,
  CardHeader,
  CardHeading,
  CardTable,
  CardTitle,
  CardDescription,
  CardToolbar,
} from './card';
import { Button } from './button';

export interface ReuiDataGridColumn<T, K extends string = string> {
  key: K;
  header: string;
  align?: 'left' | 'right';
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  cell: (row: T) => React.ReactNode;
  headerClassName?: string;
  cellClassName?: string;
}

export interface ReuiDataGridProps<T, K extends string = string> {
  title?: string;
  description?: string;
  rows: T[];
  getRowId: (row: T) => string;
  columns: ReuiDataGridColumn<T, K>[];
  surface?: 'dark' | 'light';
  searchable?: boolean;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  getSearchText?: (row: T) => string;
  toolbarExtra?: React.ReactNode;
  initialSort?: ReuiSortState<K> | null;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  expandedRowId?: string | null;
  renderExpandedRow?: (row: T) => React.ReactNode;
  className?: string;
}

/**
 * ReUI DataGrid — structured searchable, sortable, paginated table inside ReUI Card anatomy.
 */
export function DataGrid<T, K extends string = string>({
  title,
  description,
  rows,
  getRowId,
  columns,
  surface = 'dark',
  searchable = true,
  searchPlaceholder = 'Search...',
  searchAriaLabel = 'Search table',
  getSearchText,
  toolbarExtra,
  initialSort = null,
  pageSize = 8,
  emptyTitle = 'No matching records',
  emptyDescription,
  emptyAction,
  expandedRowId = null,
  renderExpandedRow,
  className,
}: ReuiDataGridProps<T, K>) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<ReuiSortState<K> | null>(initialSort);
  const [page, setPage] = useState(1);

  const columnMap = useMemo(() => {
    const map = new Map<K, ReuiDataGridColumn<T, K>>();
    for (const col of columns) map.set(col.key, col);
    return map;
  }, [columns]);

  const pageResult = useMemo(
    () =>
      queryReuiGridRows<T, K>({
        rows,
        search,
        getSearchText,
        sort,
        getSortValue: (row, key) => {
          const col = columnMap.get(key);
          return col?.sortValue ? col.sortValue(row) : '';
        },
        page,
        pageSize,
      }),
    [columnMap, getSearchText, page, pageSize, rows, search, sort]
  );

  const isLight = surface === 'light';

  return (
    <Card surface={surface} data-slot="reui-data-grid" className={cn('overflow-hidden', className)}>
      {(title || description || searchable || toolbarExtra) ? (
        <CardHeader className={cn(isLight ? 'border-slate-200' : 'border-smoke-500/20')}>
          {(title || description) ? (
            <CardHeading>
              {title ? <CardTitle>{title}</CardTitle> : null}
              {description ? <CardDescription>{description}</CardDescription> : null}
            </CardHeading>
          ) : null}

          <CardToolbar className="w-full sm:w-auto justify-between sm:justify-end">
            {searchable && getSearchText ? (
              <div className="relative flex-1 sm:flex-initial min-w-[180px]">
                <Search
                  className={cn(
                    'w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none',
                    isLight ? 'text-slate-400' : 'text-smoke-400'
                  )}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label={searchAriaLabel}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={searchPlaceholder}
                  className={cn(
                    'w-full sm:w-56 h-8 pl-8 pr-3 rounded-lg border text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ace-300/60',
                    isLight
                      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                      : 'bg-[#14191E] border-smoke-500/35 text-[#F0F4F6] placeholder:text-smoke-400'
                  )}
                />
              </div>
            ) : null}
            {toolbarExtra}
          </CardToolbar>
        </CardHeader>
      ) : null}

      <CardTable>
        <table className="w-full text-left text-sm border-collapse">
          <thead
            className={cn(
              'text-xs border-b',
              isLight
                ? 'bg-slate-50 text-slate-500 border-slate-200'
                : 'bg-[#161C22] text-smoke-300 border-smoke-500/20'
            )}
          >
            <tr>
              {columns.map((col) => {
                const isSorted = sort?.key === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      'py-3 px-3.5 first:pl-5 last:pr-5 font-medium whitespace-nowrap',
                      col.align === 'right' ? 'text-right' : 'text-left',
                      col.headerClassName
                    )}
                  >
                    {col.sortable && col.sortValue ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSort((prev) => toggleReuiSort(prev, col.key));
                          setPage(1);
                        }}
                        className={cn(
                          'inline-flex items-center gap-1.5 font-medium cursor-pointer hover:opacity-100 transition-opacity',
                          col.align === 'right' ? 'flex-row-reverse' : '',
                          isSorted ? (isLight ? 'text-slate-900' : 'text-[#F0F4F6]') : ''
                        )}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sort?.direction === 'asc' ? (
                            <ArrowUp className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="w-3 h-3" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-50" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className={cn('divide-y', isLight ? 'divide-slate-100' : 'divide-smoke-500/15')}>
            {pageResult.items.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-10 px-5 text-center">
                  <p className={cn('text-sm font-medium', isLight ? 'text-slate-700' : 'text-smoke-200')}>
                    {emptyTitle}
                  </p>
                  {emptyDescription ? (
                    <p className={cn('mt-1 text-xs', isLight ? 'text-slate-500' : 'text-smoke-400')}>
                      {emptyDescription}
                    </p>
                  ) : null}
                  {emptyAction ? <div className="mt-3">{emptyAction}</div> : null}
                </td>
              </tr>
            ) : (
              pageResult.items.map((row) => {
                const rowId = getRowId(row);
                const isExpanded = expandedRowId === rowId && Boolean(renderExpandedRow);
                return (
                  <React.Fragment key={rowId}>
                    <tr
                      className={cn(
                        'transition-colors',
                        isLight ? 'hover:bg-slate-50/80' : 'hover:bg-[#202932]/70'
                      )}
                    >
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={cn(
                            'py-3 px-3.5 first:pl-5 last:pr-5 align-middle',
                            col.align === 'right' ? 'text-right' : 'text-left',
                            col.cellClassName
                          )}
                        >
                          {col.cell(row)}
                        </td>
                      ))}
                    </tr>
                    {isExpanded && renderExpandedRow ? (
                      <tr className={cn(isLight ? 'bg-slate-50' : 'bg-[#14191E]')}>
                        <td colSpan={columns.length} className="p-4">
                          {renderExpandedRow(row)}
                        </td>
                      </tr>
                    ) : null}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </CardTable>

      {pageResult.totalFiltered > 0 ? (
        <CardFooter
          className={cn(
            'text-xs',
            isLight
              ? 'border-slate-200 text-slate-500 bg-slate-50/40'
              : 'border-smoke-500/20 text-smoke-300 bg-[#161C22]/50'
          )}
        >
          <span className="font-mono tabular-nums">
            {pageResult.startIndex}–{pageResult.endIndex} / {pageResult.totalFiltered}
          </span>
          {pageResult.pageCount > 1 ? (
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant={isLight ? 'lightOutline' : 'outline'}
                disabled={pageResult.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
              <span className="px-2 font-mono tabular-nums">
                {pageResult.page} / {pageResult.pageCount}
              </span>
              <Button
                size="sm"
                variant={isLight ? 'lightOutline' : 'outline'}
                disabled={pageResult.page >= pageResult.pageCount}
                onClick={() => setPage((p) => Math.min(pageResult.pageCount, p + 1))}
                aria-label="Next page"
              >
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </CardFooter>
      ) : null}
    </Card>
  );
}
