import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import {
  buildDailyRevenueSeries,
  calculateRevenueMetrics,
  calculateSubscriptionDaysRemaining,
  formatTzs,
  resolveSubscriptionStatus,
} from '../../lib/hotspotEngine';

interface OverviewTabProps {
  onSelectTab: (tab: string) => void;
}

export function OverviewTab({ onSelectTab }: OverviewTabProps) {
  const {
    operatorProfile,
    subscription,
    orders,
    vouchers,
    sessions,
    routers,
    accessPoints,
    pppoeSubscribers,
    supportTickets,
    disconnectSession,
  } = useHotspotStore();

  const metrics = useMemo(
    () => calculateRevenueMetrics(orders, vouchers, sessions),
    [orders, vouchers, sessions]
  );
  const dailySeries = useMemo(() => buildDailyRevenueSeries(orders, 7), [orders]);
  const activeSessions = sessions.filter((s) => s.status === 'Connected');
  const onlineAps = accessPoints.filter((a) => a.status === 'Online').length;
  const totalApClients = accessPoints.reduce((sum, a) => sum + a.connectedClients, 0);
  const activePppoe = pppoeSubscribers.filter((p) => p.status === 'Active').length;
  const openTickets = supportTickets.filter((t) => t.status !== 'Resolved').length;
  const isPlatformOwner = Boolean(operatorProfile?.isPlatformOwner);
  const subStatus = isPlatformOwner ? 'Active' : resolveSubscriptionStatus(subscription);
  const subDaysLeft = subscription ? calculateSubscriptionDaysRemaining(subscription.currentPeriodEnd) : 0;

  return (
    <div className="space-y-6">
      {/* Recognized Platform Owner / Account Strip */}
      {isPlatformOwner ? (
        <div className="bg-white border border-emerald-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="px-2 py-0.5 font-semibold rounded border bg-emerald-50 text-emerald-800 border-emerald-200">
              Mmiliki wa Mfumo (Owner)
            </span>
            <span className="font-semibold text-slate-950">
              {operatorProfile?.businessName || 'BandoLink.net'}
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-600">
              Wateja wananunua vocha kwenye <span className="font-mono font-semibold text-slate-900">/portal</span> au{' '}
              <span className="font-mono font-semibold text-slate-900">/app</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onSelectTab('plans')}
              className="text-xs font-semibold text-slate-800 hover:underline cursor-pointer"
            >
              Hariri Bei za Vifurushi →
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('vouchers')}
              className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
            >
              Tengeneza & Print Voucher →
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="font-semibold text-slate-950">
              {operatorProfile?.businessName || 'BandoLink.net'}
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-mono text-slate-700">
              {subscription?.planName || 'BandoLink Standard'} ({formatTzs(subscription?.monthlyFeeTzs || 15000)}/mwezi)
            </span>
            <span
              className={`px-2 py-0.5 font-semibold rounded border ${
                subStatus === 'Active'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : subStatus === 'Grace'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-red-50 text-red-800 border-red-200'
              }`}
            >
              {subStatus === 'Active'
                ? `Hai (${subDaysLeft} siku)`
                : subStatus === 'Grace'
                  ? `Majaribio (${subDaysLeft} siku)`
                  : 'Imeisha Muda'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('subscription')}
            className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
          >
            Lipia / Dhibiti Ada →
          </button>
        </div>
      )}

      {/* KPI Grid — Flat single-elevation hairline divider strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Jumla ya Mapato (Siku 7)</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-950">
            {formatTzs(metrics.totalRevenueTzs)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Leo: {formatTzs(metrics.todayRevenueTzs)} · Oda {metrics.paidOrdersCount} zimelipwa
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Voucher Zilizo Hai</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-950">
            {metrics.activeVouchers}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.usedVouchers} zimetumika · {vouchers.length} jumla
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Wateja Waliounganishwa</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-800">
            {metrics.connectedSessions + totalApClients}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Session {metrics.connectedSessions} za portal · {totalApClients} kwenye APs
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">MikroTik · APs · PPPoE</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-950">
            {routers.length} / {accessPoints.length} / {activePppoe}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            APs {onlineAps} hewani · Tiketi {openTickets} wazi
          </p>
        </div>
      </div>

      {/* Chart + Payment Provider Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-950">Mwenendo wa Mapato (Siku 7)</h2>
              <p className="text-xs text-slate-500">Mauzo yaliyothibitishwa kwa Shilingi ya Tanzania (TZS)</p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('payments')}
              className="text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap cursor-pointer"
            >
              Ripoti Kamili →
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="bandolinkRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#708494" stopOpacity={0.34} />
                    <stop offset="95%" stopColor="#708494" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#D1D4D7" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#73787C' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#73787C' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) => [formatTzs(Number(value ?? 0)), 'Mapato']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#D1D4D7',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenueTzs"
                  stroke="#5B6E7D"
                  strokeWidth={2.25}
                  fill="url(#bandolinkRev)"
                  isAnimationActive={false}
                  dot={{ r: 3.5, fill: '#5B6E7D', stroke: '#FFFFFF', strokeWidth: 2 }}
                  activeDot={{ r: 5, fill: '#465663', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-950">Mchanganuo kwa Mtandao</h2>
            <p className="text-xs text-slate-500 mt-0.5">Malipo yaliyokamilika kwa njia ya simu</p>

            <div className="mt-5 divide-y divide-slate-100">
              {Object.entries(metrics.byProvider).length === 0 ? (
                <p className="py-6 text-sm text-slate-500">Bado hakuna mauzo yaliyokamilika.</p>
              ) : (
                Object.entries(metrics.byProvider)
                  .sort((a, b) => b[1].totalTzs - a[1].totalTzs)
                  .map(([name, info]) => (
                    <div key={name} className="py-3 flex items-center justify-between text-sm">
                      <div>
                        <p className="font-medium text-slate-900">{name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">Miamala {info.count}</p>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {formatTzs(info.totalTzs)}
                      </span>
                    </div>
                  ))
              )}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSelectTab('pppoe')}
              className="py-2 px-3 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Wateja wa PPPoE
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('mikrotik')}
              className="py-2 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
            >
              MikroTik &amp; VPN
            </button>
          </div>
        </section>
      </div>

      {/* Active Sessions Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-950">Watumiaji Waliounganishwa Sasa</h2>
            <p className="text-xs text-slate-500">Session zinazoendelea kwenye MikroTik na Access Points</p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {activeSessions.length} hai
          </span>
        </div>

        {activeSessions.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            Hakuna mteja aliyeunganishwa kupitia portal kwa sasa.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-6 font-medium">Voucher</th>
                  <th className="py-3 px-4 font-medium">Kifurushi</th>
                  <th className="py-3 px-4 font-medium">IP / MAC</th>
                  <th className="py-3 px-4 font-medium">Router / AP</th>
                  <th className="py-3 px-4 font-medium">Kasi</th>
                  <th className="py-3 px-6 font-medium text-right">Hatua</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeSessions.map((ses) => (
                  <tr key={ses.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-mono font-semibold text-slate-900">{ses.voucherCode}</td>
                    <td className="py-3 px-4 text-slate-700">{ses.planName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      <div>{ses.clientIp}</div>
                      <div className="text-slate-400">{ses.clientMac}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      <div className="font-medium text-slate-900">{ses.routerName}</div>
                      <div className="text-slate-500">{ses.apName}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">{ses.speedLimit}</td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => disconnectSession(ses.id)}
                        className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                      >
                        Kata Mtandao
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
