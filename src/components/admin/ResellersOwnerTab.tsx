import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CalendarPlus,
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  Wifi,
} from 'lucide-react';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import { formatTzs } from '../../lib/hotspotEngine';
import type { OwnerResellerSummary, ResellerEffectiveStatus } from '../../lib/types';

interface OwnerResellersTotals {
  totalResellers: number;
  activeCount: number;
  suspendedCount: number;
  expiredCount: number;
  totalPlatformFeeRevenueTzs: number;
  totalResellersRevenueTzs: number;
  totalLiveConnectedUsers: number;
}

export function ResellersOwnerTab() {
  const { ownerToken } = useHotspotStore();
  const [resellers, setResellers] = useState<OwnerResellerSummary[]>([]);
  const [totals, setTotals] = useState<OwnerResellersTotals>({
    totalResellers: 0,
    activeCount: 0,
    suspendedCount: 0,
    expiredCount: 0,
    totalPlatformFeeRevenueTzs: 0,
    totalResellersRevenueTzs: 0,
    totalLiveConnectedUsers: 0,
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ResellerEffectiveStatus>('ALL');
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  const loadResellers = useCallback(async () => {
    setErrorMsg('');
    try {
      const res = await fetch('/api/owner/resellers', {
        headers: ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {},
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.message || 'Imeshindwa kupakia orodha ya waendeshaji.');
        return;
      }
      setResellers(Array.isArray(data.resellers) ? data.resellers : []);
      if (data.totals) setTotals(data.totals);
    } catch {
      setErrorMsg('Tatizo la mtandao wakati wa kupakia waendeshaji.');
    } finally {
      setLoading(false);
    }
  }, [ownerToken]);

  useEffect(() => {
    void loadResellers();
    const timer = window.setInterval(() => {
      void loadResellers();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [loadResellers]);

  async function patchReseller(
    id: string,
    payload: {
      suspendedByOwner?: boolean;
      suspensionReason?: string;
      extendDays?: number;
      tier?: 'Standard' | 'Pro';
    },
    successText: string
  ) {
    setBusyId(id);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const res = await fetch(`/api/owner/resellers/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.reseller) {
        setErrorMsg(data?.message || 'Imeshindwa kusasisha akaunti ya mwendeshaji.');
        return;
      }
      setNoticeMsg(successText);
      await loadResellers();
    } catch {
      setErrorMsg('Tatizo la mtandao.');
    } finally {
      setBusyId(null);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resellers.filter((r) => {
      if (statusFilter !== 'ALL' && r.effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        r.businessName.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q)
      );
    });
  }, [resellers, search, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 mb-1">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Mamlaka Kuu ya Mmiliki wa Mfumo</span>
          </div>
          <h2 className="text-lg font-bold text-slate-950">
            Wamiliki wa Wi-Fi, Mawakala &amp; Watumiaji wa Bill ({totals.totalResellers})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Fuatilia mauzo, vifaa walivyounganisha, watumiaji walio hewani, sitisha akaunti, au ongeza muda wa ada ya mfumo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadResellers()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Onyesha Upya</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Jumla ya Akaunti</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-950">
            {totals.totalResellers}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Hai: <span className="font-semibold text-emerald-700">{totals.activeCount}</span> · Sitishwa:{' '}
            <span className="font-semibold text-rose-700">{totals.suspendedCount}</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Watumiaji Hewani</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">
            {totals.totalLiveConnectedUsers}
          </p>
          <p className="mt-1 text-xs text-slate-500">Wateja waliounganishwa sasa</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Mauzo ya Wi-Fi</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-950">
            {formatTzs(totals.totalResellersRevenueTzs)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Jumla ya mauzo yote ya wateja wao</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Ada za Mfumo Zilizokusanywa</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">
            {formatTzs(totals.totalPlatformFeeRevenueTzs)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Mapato yako ya ada ya mwezi</p>
        </div>
      </div>

      {noticeMsg ? (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {noticeMsg}
        </div>
      ) : null}
      {errorMsg ? (
        <div role="alert" className="px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
          {errorMsg}
        </div>
      ) : null}

      {/* Filter + Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tafuta jina, biashara, simu au email..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'Active', 'Grace', 'Expired', 'Suspended'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st === 'ALL' ? 'Wote' : st}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-700">Hakuna mwendeshaji aliyesajiliwa bado</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Wamiliki wa Wi-Fi na mawakala wanapojisajili kupitia /jisajili, akaunti na mapato yao yote yataonekana hapa.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 pr-3">Biashara &amp; Mmiliki</th>
                  <th className="py-2.5 pr-3">Aina</th>
                  <th className="py-2.5 pr-3">Mapato (Jumla / Leo)</th>
                  <th className="py-2.5 pr-3">Hewani Sasa</th>
                  <th className="py-2.5 pr-3">Ada &amp; Hali</th>
                  <th className="py-2.5 text-right">Udhibiti wa Mmiliki</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-3">
                      <p className="font-bold text-slate-950">{r.businessName}</p>
                      <p className="text-slate-600">
                        {r.fullName} · <span className="tabular-nums">{r.phone}</span>
                      </p>
                      <p className="text-[11px] text-slate-400">{r.email}</p>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                        <Wifi className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {r.role === 'Billing Operator'
                            ? 'Mfumo wa Bill'
                            : r.role === 'WiFi Operator'
                              ? 'Mmiliki Wi-Fi'
                              : 'Wakala wa Vocha'}
                        </span>
                      </span>
                    </td>
                    <td className="py-3 pr-3 tabular-nums">
                      <p className="font-bold text-slate-900">{formatTzs(r.totalRevenueTzs)}</p>
                      <p className="text-[11px] text-emerald-700">Leo: {formatTzs(r.todayRevenueTzs)}</p>
                    </td>
                    <td className="py-3 pr-3 tabular-nums">
                      <span className="font-bold text-emerald-700">{r.connectedUsersCount}</span>
                      <span className="text-slate-400"> · {r.routersCount + r.accessPointsCount} kifaa</span>
                      {r.routers.length + r.accessPoints.length > 0 ? (
                        <p className="text-[10px] text-slate-500 mt-0.5 truncate max-w-[180px]">
                          SN:{' '}
                          {[
                            ...r.routers.map((rt) => rt.serialNumber),
                            ...r.accessPoints.map((ap) => ap.serialNumber || ap.id),
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-semibold ${
                          r.effectiveStatus === 'Suspended'
                            ? 'bg-red-50 text-red-700'
                            : r.effectiveStatus === 'Expired'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {r.effectiveStatus}
                      </span>
                      <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                        {r.tier} · {r.daysRemaining}d · Ada: {formatTzs(r.totalFeesPaidTzs)}
                      </p>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() =>
                            void patchReseller(
                              r.id,
                              { extendDays: 30, suspendedByOwner: false },
                              `${r.businessName} imeongezewa siku 30 na kuwashwa.`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>+30 Siku</span>
                        </button>

                        {r.suspendedByOwner ? (
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() =>
                              void patchReseller(
                                r.id,
                                { suspendedByOwner: false },
                                `${r.businessName} imewashwa tena.`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 text-white hover:bg-slate-800 font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Washa</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() =>
                              void patchReseller(
                                r.id,
                                {
                                  suspendedByOwner: true,
                                  suspensionReason: 'Imesitishwa na Mmiliki wa Mfumo.',
                                },
                                `${r.businessName} imesitishwa.`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-50 text-rose-700 hover:bg-rose-100 font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Sitisha</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
