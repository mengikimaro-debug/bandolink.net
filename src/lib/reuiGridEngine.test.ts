import test from 'node:test';
import assert from 'node:assert/strict';
import { queryReuiGridRows, toggleReuiSort } from './reuiGridEngine';

interface SampleOrder {
  id: string;
  plan: string;
  amount: number;
  createdAt: string;
}

const ROWS: SampleOrder[] = [
  { id: 'BL001', plan: 'Saa 1', amount: 500, createdAt: '2026-06-01T08:00:00Z' },
  { id: 'BL002', plan: 'Saa 24', amount: 1000, createdAt: '2026-06-02T09:00:00Z' },
  { id: 'BL003', plan: 'Wiki 1', amount: 5000, createdAt: '2026-06-03T10:00:00Z' },
  { id: 'BL004', plan: 'Saa 3', amount: 700, createdAt: '2026-06-04T11:00:00Z' },
];

test('toggleReuiSort flips between desc and asc for same column and defaults to desc on new column', () => {
  const s1 = toggleReuiSort(null, 'amount');
  assert.deepEqual(s1, { key: 'amount', direction: 'desc' });
  const s2 = toggleReuiSort(s1, 'amount');
  assert.deepEqual(s2, { key: 'amount', direction: 'asc' });
  const s3 = toggleReuiSort(s2, 'createdAt');
  assert.deepEqual(s3, { key: 'createdAt', direction: 'desc' });
});

test('queryReuiGridRows filters by search query, sorts numerically, and paginates accurately', () => {
  const sorted = queryReuiGridRows({
    rows: ROWS,
    sort: { key: 'amount', direction: 'desc' },
    getSortValue: (row, key) => (key === 'amount' ? row.amount : row.createdAt),
    page: 1,
    pageSize: 2,
  });

  assert.equal(sorted.totalFiltered, 4);
  assert.equal(sorted.pageCount, 2);
  assert.equal(sorted.startIndex, 1);
  assert.equal(sorted.endIndex, 2);
  assert.deepEqual(
    sorted.items.map((r) => r.id),
    ['BL003', 'BL002']
  );

  const page2 = queryReuiGridRows({
    rows: ROWS,
    sort: { key: 'amount', direction: 'desc' },
    getSortValue: (row, key) => (key === 'amount' ? row.amount : row.createdAt),
    page: 2,
    pageSize: 2,
  });
  assert.deepEqual(
    page2.items.map((r) => r.id),
    ['BL004', 'BL001']
  );

  const searched = queryReuiGridRows({
    rows: ROWS,
    search: 'wiki',
    getSearchText: (row) => `${row.id} ${row.plan}`,
    page: 1,
    pageSize: 5,
  });
  assert.equal(searched.totalFiltered, 1);
  assert.equal(searched.items[0].id, 'BL003');
});

test('queryReuiGridRows returns clean empty bounds when no rows match', () => {
  const empty = queryReuiGridRows({
    rows: ROWS,
    search: 'nonexistent',
    getSearchText: (row) => row.plan,
    page: 3,
    pageSize: 10,
  });
  assert.equal(empty.totalFiltered, 0);
  assert.equal(empty.page, 1);
  assert.equal(empty.pageCount, 1);
  assert.equal(empty.startIndex, 0);
  assert.equal(empty.endIndex, 0);
  assert.deepEqual(empty.items, []);
});
