import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import { calculateRevenueMetrics, formatTzs } from '../../lib/hotspotEngine';
import type { OrderStatus, PaymentOrder, PaymentProvider } from '../../lib/types';
import { Button, Card, DataGrid, type ReuiDataGridColumn } from '../reui';
import { SmsAutoGatewayPanel } from './SmsAutoGatewayPanel';

export function PaymentsTab() {
  const { orders, vouchers, sessions } = useHotspotStore();

  const [providerFilter, setProviderFilter] = useState<'ALL' | PaymentProvider>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');

  const metrics = useMemo(
    () => calculateRevenueMetrics(orders, vouchers, sessions),
    [orders, vouchers, sessions]
  );

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (providerFilter !== 'ALL' && o.provider !== providerFilter) return false;
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      return true;
    });
  }, [orders, providerFilter, statusFilter]);

  const columns = useMemo<
    ReuiDataGridColumn<PaymentOrder, 'createdAt' | 'customer' | 'planName' | 'voucherCode' | 'amountTzs' | 'status'>[]
  >(
    () => [
      {
        key: 'createdAt',
        header: 'Namba ya Oda',
        sortable: true,
        sortValue: (o) => new Date(o.createdAt).getTime() || 0,
        cell: (o) => (
          <div>
            <div className="font-mono font-semibold text-slate-900">{o.orderId}</div>
            <div className="text-xs text-slate-400 font-mono">
              {o.createdAt.slice(0, 16).replace('T', ' ')}
            </div>
          </div>
        ),
      },
      {
        key: 'customer',
        header: 'Mteja & Mtandao',
        sortable: true,
        sortValue: (o) => o.provider,
        cell: (o) => (
          <div>
            <div className="font-mono text-xs text-slate-800">{o.phone}</div>
            <div className="text-xs text-slate-500">{o.provider}</div>
          </div>
        ),
      },
      {
        key: 'planName',
        header: 'Kifurushi',
        sortable: true,
        sortValue: (o) => o.planName,
        cell: (o) => <span className="text-slate-700">{o.planName}</span>,
      },
      {
        key: 'voucherCode',
        header: 'Voucher',
        cell: (o) => (
          <span className="font-mono text-xs font-semibold text-slate-900">
            {o.voucherCode || '—'}
          </span>
        ),
      },
      {
        key: 'amountTzs',
        header: 'Kiasi (TZS)',
        align: 'right',
        sortable: true,
        sortValue: (o) => o.amountTzs,
        cell: (o) => (
          <span className="font-mono font-semibold tabular-nums text-slate-950 whitespace-nowrap">
            {formatTzs(o.amountTzs)}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Hali',
        sortable: true,
        sortValue: (o) => o.status,
        cell: (o) => (
          <span
            className={`text-xs font-semibold ${
              o.status === 'Paid'
                ? 'text-emerald-700'
                : o.status === 'Pending'
                  ? 'text-amber-700'
                  : 'text-red-700'
            }`}
          >
            {o.status === 'Paid' ? 'Imelipwa' : o.status === 'Pending' ? 'Inasubiri' : 'Imeshindwa'}
          </span>
        ),
      },
    ],
    []
  );

  function handleExportCsv() {
    const rows = [
      ['OrderID', 'Date', 'Phone', 'Provider', 'Plan', 'Amount_TZS', 'Status', 'Voucher'],
      ...filtered.map((o) => [
        o.orderId,
        o.createdAt,
        o.phone,
        o.provider,
        o.planName,
        String(o.amountTzs),
        o.status,
        o.voucherCode || '',
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bandolink-sales-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Sales Summary Strip — ReUI Card */}
      <Card
        surface="light"
        className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden"
      >
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Jumla ya Mauzo Yaliyothibitishwa</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-950">
            {formatTzs(metrics.totalRevenueTzs)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Miamala Iliyolipwa</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-800">
            {metrics.paidOrdersCount}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Inasubiri Uthibitisho (USSD)</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {metrics.pendingOrdersCount}
          </p>
        </div>
      </Card>

      {/* Personal SMS Auto-Gateway Configuration & Live Tester */}
      <SmsAutoGatewayPanel />

      {/* Transactions Ledger — ReUI DataGrid */}
      <DataGrid
        surface="light"
        title="Leja ya Malipo na Mauzo"
        description="Chuja kwa mtandao au hali, tafuta kwa namba ya oda au vocha, na panga safu."
        rows={filtered}
        getRowId={(o) => o.id}
        columns={columns}
        initialSort={{ key: 'createdAt', direction: 'desc' }}
        pageSize={8}
        searchable
        searchPlaceholder="Tafuta oda, simu au voucher..."
        searchAriaLabel="Tafuta muamala"
        getSearchText={(o) =>
          `${o.orderId} ${o.phone} ${o.provider} ${o.planName} ${o.voucherCode || ''}`
        }
        emptyTitle="Hakuna muamala unaolingana na utafutaji wako."
        toolbarExtra={
          <>
            <select
              aria-label="Chuja kwa mtandao"
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value as 'ALL' | PaymentProvider)}
              className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-slate-700"
            >
              <option value="ALL">Mitandao Yote</option>
              <option value="M-Pesa">M-Pesa</option>
              <option value="Mixx by Yas">Mixx by Yas</option>
              <option value="Airtel Money">Airtel Money</option>
              <option value="Halopesa">Halopesa</option>
              <option value="Cash">Cash</option>
            </select>

            <select
              aria-label="Chuja kwa hali"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | OrderStatus)}
              className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-slate-700"
            >
              <option value="ALL">Hali Zote</option>
              <option value="Paid">Imelipwa</option>
              <option value="Pending">Inasubiri</option>
              <option value="Failed">Imeshindwa</option>
            </select>

            <Button size="sm" variant="lightOutline" onClick={handleExportCsv}>
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pakua Ripoti (CSV)</span>
            </Button>
          </>
        }
      />
    </div>
  );
}
