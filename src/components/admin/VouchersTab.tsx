import React, { useMemo, useState } from 'react';
import { Download, Printer, Search, Trash2 } from 'lucide-react';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import { formatTzs } from '../../lib/hotspotEngine';
import type { VoucherStatus } from '../../lib/types';

export function VouchersTab() {
  const { plans, vouchers, settings, createVoucher, createVoucherBatch, updateVoucherStatus, deleteVoucher } =
    useHotspotStore();

  const [mode, setMode] = useState<'batch' | 'single'>('batch');
  const [selectedPlanId, setSelectedPlanId] = useState(plans[0]?.id || '');
  const [prefix, setPrefix] = useState('BL');
  const [batchCount, setBatchCount] = useState('5');
  const [singleCode, setSingleCode] = useState('');
  const [formMessage, setFormMessage] = useState('');
  const [formError, setFormError] = useState('');

  const [statusFilter, setStatusFilter] = useState<'ALL' | VoucherStatus>('ALL');
  const [search, setSearch] = useState('');
  const [showPrintView, setShowPrintView] = useState(false);

  const filteredVouchers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.code.toLowerCase().includes(q) ||
        v.planName.toLowerCase().includes(q) ||
        (v.usedByPhone || '').toLowerCase().includes(q)
      );
    });
  }, [search, statusFilter, vouchers]);

  const activePrintable = useMemo(
    () => filteredVouchers.filter((v) => v.status === 'Active'),
    [filteredVouchers]
  );

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setFormMessage('');
    const planId = selectedPlanId || plans[0]?.id;
    if (!planId) {
      setFormError('Tafadhali tengeneza angalau kifurushi kimoja kwanza.');
      return;
    }

    if (mode === 'single') {
      const res = await createVoucher(singleCode, planId);
      if (!res.ok) {
        setFormError(res.error || 'Imeshindwa kutengeneza voucher.');
        return;
      }
      setSingleCode('');
      setFormMessage('Voucher imetengenezwa na iko tayari kutumika.');
    } else {
      const count = Math.max(1, Math.min(50, Number(batchCount) || 5));
      const created = await createVoucherBatch(prefix, count, planId);
      setFormMessage(`Voucher ${created.length} zimezalishwa kwa ufanisi.`);
    }
  }

  function handleDownloadCsv() {
    const rows = [
      ['Code', 'Plan', 'Price_TZS', 'Speed', 'Status', 'Phone', 'CreatedAt'],
      ...filteredVouchers.map((v) => [
        v.code,
        v.planName,
        String(v.priceTzs),
        v.speedLimit,
        v.status,
        v.usedByPhone || '',
        v.createdAt,
      ]),
    ];
    const csv = rows.map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bandolink-vouchers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Generator Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-950">Zalisha Voucher za Wi-Fi</h2>
            <p className="text-xs text-slate-500">
              Tengeneza voucher moja maalum au kundi la kadi za kuuza kwa wateja
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setMode('batch')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'batch' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
              }`}
            >
              Kwa Wingi (Batch)
            </button>
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'single' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
              }`}
            >
              Voucher Moja
            </button>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-4">
            <label htmlFor="vch-plan" className="block text-xs font-medium text-slate-700 mb-1">
              Kifurushi
            </label>
            <select
              id="vch-plan"
              value={selectedPlanId || plans[0]?.id || ''}
              onChange={(e) => setSelectedPlanId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatTzs(p.priceTzs)}
                </option>
              ))}
            </select>
          </div>

          {mode === 'batch' ? (
            <>
              <div className="lg:col-span-3">
                <label htmlFor="vch-prefix" className="block text-xs font-medium text-slate-700 mb-1">
                  Kiambishi (Prefix)
                </label>
                <input
                  id="vch-prefix"
                  type="text"
                  maxLength={6}
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                  placeholder="BL"
                  className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="lg:col-span-2">
                <label htmlFor="vch-count" className="block text-xs font-medium text-slate-700 mb-1">
                  Idadi (1–50)
                </label>
                <input
                  id="vch-count"
                  type="number"
                  min={1}
                  max={50}
                  value={batchCount}
                  onChange={(e) => setBatchCount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </>
          ) : (
            <div className="lg:col-span-5">
              <label htmlFor="vch-single" className="block text-xs font-medium text-slate-700 mb-1">
                Namba ya Voucher Maalum
              </label>
              <input
                id="vch-single"
                type="text"
                value={singleCode}
                onChange={(e) => setSingleCode(e.target.value.toUpperCase())}
                placeholder="Mfano: HOTEL-VIP-2026"
                className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>
          )}

          <div className="lg:col-span-3">
            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {mode === 'batch' ? 'Zalisha Kundi la Voucher' : 'Tengeneza Voucher'}
            </button>
          </div>
        </form>

        {formError ? <p role="alert" className="mt-3 text-xs font-medium text-red-700">{formError}</p> : null}
        {formMessage ? <p role="status" className="mt-3 text-xs font-medium text-emerald-800">{formMessage}</p> : null}
      </section>

      {/* Printable Voucher Cards Sheet (toggleable) */}
      {showPrintView ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-200 no-print">
            <div>
              <h3 className="text-base font-semibold text-slate-950">
                Kadi za Kuchapisha ({activePrintable.length} Voucher Hai)
              </h3>
              <p className="text-xs text-slate-500">Bofya Chapisha ili kutoa karatasi ya A4 au risiti ya kadi</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Chapisha Sasa</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPrintView(false)}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Funga
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {activePrintable.map((v) => (
              <div
                key={v.id}
                className="p-4 border border-dashed border-slate-400 rounded-lg bg-[#F8FAFC] flex flex-col justify-between"
              >
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">{settings.businessName}</span>
                  <span className="font-mono">{formatTzs(v.priceTzs)}</span>
                </div>
                <p className="my-3 text-center text-lg font-bold font-mono tracking-wider text-slate-950 bg-white border border-slate-200 rounded py-2">
                  {v.code}
                </p>
                <div className="text-[11px] text-slate-600 flex items-center justify-between">
                  <span>{v.planName}</span>
                  <span className="font-mono">Wi-Fi: {settings.wifiSsid}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Voucher Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', 'Active', 'Used', 'Revoked'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  statusFilter === st ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
                }`}
              >
                {st === 'ALL' ? 'Zote' : st === 'Active' ? 'Hai' : st === 'Used' ? 'Zimetumika' : 'Zimefutwa'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                aria-label="Tafuta voucher"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tafuta kodi au simu..."
                className="pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowPrintView((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Kadi za Kuchapisha</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-6 font-medium">Namba ya Voucher</th>
                <th className="py-3 px-4 font-medium">Kifurushi</th>
                <th className="py-3 px-4 font-medium text-right">Bei</th>
                <th className="py-3 px-4 font-medium">Hali</th>
                <th className="py-3 px-4 font-medium">Mteja / Muda</th>
                <th className="py-3 px-6 font-medium text-right">Hatua</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredVouchers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    Hakuna voucher inayolingana na chujio lako.
                  </td>
                </tr>
              ) : (
                filteredVouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-mono font-semibold text-slate-950">{v.code}</td>
                    <td className="py-3 px-4 text-slate-700">
                      <div>{v.planName}</div>
                      <div className="text-xs font-mono text-slate-400">{v.speedLimit}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatTzs(v.priceTzs)}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span
                        className={
                          v.status === 'Active'
                            ? 'text-emerald-700'
                            : v.status === 'Used'
                              ? 'text-slate-600'
                              : 'text-red-700'
                        }
                      >
                        {v.status === 'Active' ? 'Hai' : v.status === 'Used' ? 'Imetumika' : 'Imefutwa'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 font-mono">
                      {v.usedByPhone || v.expiresAt || '—'}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <div className="inline-flex items-center gap-3">
                        {v.status === 'Active' ? (
                          <button
                            type="button"
                            onClick={() => updateVoucherStatus(v.id, 'Revoked')}
                            className="text-xs font-medium text-amber-700 hover:underline cursor-pointer"
                          >
                            Sitisha
                          </button>
                        ) : null}
                        <button
                          type="button"
                          aria-label={`Futa voucher ${v.code}`}
                          onClick={() => deleteVoucher(v.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
