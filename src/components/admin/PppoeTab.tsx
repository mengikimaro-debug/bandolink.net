import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import {
  formatTzs,
  generatePppoeMikrotikScript,
} from '../../lib/hotspotEngine';
import type { PppoeStatus } from '../../lib/types';

export function PppoeTab() {
  const {
    pppoeSubscribers,
    plans,
    routers,
    settings,
    addPppoeSubscriber,
    updatePppoeSubscriber,
    renewPppoeSubscriber,
    deletePppoeSubscriber,
  } = useHotspotStore();

  const pppoePlans = useMemo(() => {
    const filtered = plans.filter(
      (p) => p.serviceType === 'PPPoE' || p.serviceType === 'Both'
    );
    return filtered.length > 0 ? filtered : plans;
  }, [plans]);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [passwordHint, setPasswordHint] = useState('BL#••••');
  const [planId, setPlanId] = useState(pppoePlans[0]?.id || '');
  const [routerId, setRouterId] = useState(routers[0]?.id || '');
  const [staticIp, setStaticIp] = useState('');
  const [expiryDays, setExpiryDays] = useState('30');
  const [formError, setFormError] = useState('');
  const [formNotice, setFormNotice] = useState('');

  const [statusFilter, setStatusFilter] = useState<'All' | PppoeStatus>('All');
  const [routerFilter, setRouterFilter] = useState<string>('All');
  const [scriptRouterId, setScriptRouterId] = useState<string>(routers[0]?.id || '');
  const [copiedScript, setCopiedScript] = useState(false);

  const selectedScriptRouter = useMemo(
    () => routers.find((r) => r.id === scriptRouterId) || routers[0] || null,
    [routers, scriptRouterId]
  );

  const filteredSubscribers = useMemo(() => {
    return pppoeSubscribers.filter((sub) => {
      if (statusFilter !== 'All' && sub.status !== statusFilter) return false;
      if (routerFilter !== 'All' && sub.routerId !== routerFilter) return false;
      return true;
    });
  }, [pppoeSubscribers, routerFilter, statusFilter]);

  const activeCount = pppoeSubscribers.filter((s) => s.status === 'Active').length;
  const suspendedCount = pppoeSubscribers.filter((s) => s.status !== 'Active').length;
  const monthlyRecurringTzs = pppoeSubscribers
    .filter((s) => s.status === 'Active')
    .reduce((sum, s) => sum + s.monthlyPriceTzs, 0);

  const pppoeScript = useMemo(() => {
    if (!selectedScriptRouter) return '';
    return generatePppoeMikrotikScript({
      router: selectedScriptRouter,
      subscribers: pppoeSubscribers,
      plans,
      settings,
    });
  }, [plans, pppoeSubscribers, selectedScriptRouter, settings]);

  async function handleAddSubscriber(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setFormNotice('');

    const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (fullName.trim().length < 2) {
      setFormError('Weka jina kamili la mteja wa PPPoE.');
      return;
    }
    if (phone.trim().length < 9) {
      setFormError('Weka namba sahihi ya simu ya mteja.');
      return;
    }
    if (cleanUser.length < 3) {
      setFormError('Weka PPPoE username yenye angalau herufi 3 (mfano: neema.fiber).');
      return;
    }
    if (pppoeSubscribers.some((s) => s.username.toLowerCase() === cleanUser)) {
      setFormError(`Username "${cleanUser}" tayari inatumika.`);
      return;
    }

    const plan = pppoePlans.find((p) => p.id === planId) || pppoePlans[0];
    const router = routers.find((r) => r.id === routerId) || routers[0];
    if (!plan || !router) {
      setFormError('Hakikisha kuna kifurushi na MikroTik Router iliyosajiliwa.');
      return;
    }

    const days = Math.max(1, Math.min(365, Math.round(Number(expiryDays) || 30)));
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60_000).toISOString();

    await addPppoeSubscriber({
      fullName: fullName.trim(),
      phone: phone.trim(),
      username: cleanUser,
      passwordHint: passwordHint.trim() || 'BL#••••',
      planId: plan.id,
      planName: plan.name,
      speedLimit: plan.speedLimit,
      ...(plan.burstLimit ? { burstLimit: plan.burstLimit } : {}),
      fupLimitGb: plan.fupLimitGb || 0,
      dataUsedGb: 0,
      monthlyPriceTzs: plan.priceTzs,
      routerId: router.id,
      routerName: router.name,
      ...(staticIp.trim() ? { staticIp: staticIp.trim() } : {}),
      status: 'Active',
      expiresAt,
    });

    setFullName('');
    setPhone('');
    setUsername('');
    setStaticIp('');
    setFormNotice(`Mteja wa PPPoE "${cleanUser}" ameongezwa na kuingizwa kwenye skripti ya MikroTik.`);
  }

  function handleCopyScript() {
    void navigator.clipboard.writeText(pppoeScript);
    setCopiedScript(true);
    window.setTimeout(() => setCopiedScript(false), 1800);
  }

  function handleDownloadScript() {
    const slug = (selectedScriptRouter?.serialNumber || 'router').toLowerCase();
    const blob = new Blob([pppoeScript], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bandolink-pppoe-${slug}.rsc`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Wateja wa PPPoE</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-950">
            {pppoeSubscribers.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Akaunti za fiber / nyumbani / ofisi</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Wateja Hai (Active)</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-800">
            {activeCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Wanaendelea na huduma</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Waliositishwa / Kuisha</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {suspendedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Wanasubiri malipo au kurejeshwa</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Mapato ya Mwezi (MRR)</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-950">
            {formatTzs(monthlyRecurringTzs)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Kutoka akaunti zilizo hai</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Add PPPoE Subscriber Form */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-950">Sajili Mteja wa PPPoE</h2>
          <p className="mt-1 text-xs text-slate-500">
            Dhibiti wateja wa nyumbani na ofisini wenye kasi maalum (Queue/Burst/FUP) na tarehe ya kuisha.
          </p>

          <form onSubmit={handleAddSubscriber} className="mt-5 space-y-3.5" noValidate>
            <div>
              <label htmlFor="pppoe-name" className="block text-xs font-medium text-slate-700 mb-1">
                Jina la Mteja / Ofisi
              </label>
              <input
                id="pppoe-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Mfano: Neema Fiber Apartment"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pppoe-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  Namba ya Simu
                </label>
                <input
                  id="pppoe-phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="255754112233"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="pppoe-days" className="block text-xs font-medium text-slate-700 mb-1">
                  Siku za Kifurushi
                </label>
                <input
                  id="pppoe-days"
                  type="number"
                  min={1}
                  max={365}
                  value={expiryDays}
                  onChange={(e) => setExpiryDays(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pppoe-user" className="block text-xs font-medium text-slate-700 mb-1">
                  PPPoE Username
                </label>
                <input
                  id="pppoe-user"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="neema.fiber"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="pppoe-pass" className="block text-xs font-medium text-slate-700 mb-1">
                  Kumbukumbu ya Nywila
                </label>
                <input
                  id="pppoe-pass"
                  type="text"
                  value={passwordHint}
                  onChange={(e) => setPasswordHint(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pppoe-plan" className="block text-xs font-medium text-slate-700 mb-1">
                Kifurushi cha PPPoE / Kasi
              </label>
              <select
                id="pppoe-plan"
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              >
                {pppoePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {formatTzs(p.priceTzs)} ({p.speedLimit})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pppoe-router" className="block text-xs font-medium text-slate-700 mb-1">
                  MikroTik Router
                </label>
                <select
                  id="pppoe-router"
                  value={routerId}
                  onChange={(e) => setRouterId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                >
                  {routers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pppoe-ip" className="block text-xs font-medium text-slate-700 mb-1">
                  Static IP (Hiari)
                </label>
                <input
                  id="pppoe-ip"
                  type="text"
                  value={staticIp}
                  onChange={(e) => setStaticIp(e.target.value)}
                  placeholder="10.88.0.25"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            {formError ? <p role="alert" className="text-xs font-medium text-red-700">{formError}</p> : null}
            {formNotice ? <p role="status" className="text-xs font-medium text-emerald-800">{formNotice}</p> : null}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Ongeza Mteja wa PPPoE</span>
            </button>
          </form>
        </section>

        {/* PPPoE Subscribers Table */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-950">Orodha ya Wateja wa PPPoE</h2>
              <p className="text-xs text-slate-500">
                Sitisha akaunti kiotomatiki, ongeza siku +30, au hamisha secrets kwenye MikroTik
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Chuja kwa hali ya PPPoE"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'All' | PppoeStatus)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              >
                <option value="All">Hali Zote</option>
                <option value="Active">Hai (Active)</option>
                <option value="Suspended">Imesitishwa</option>
                <option value="Expired">Imeisha Muda</option>
              </select>
              <select
                aria-label="Chuja kwa MikroTik Router"
                value={routerFilter}
                onChange={(e) => setRouterFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              >
                <option value="All">Router Zote</option>
                {routers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-6 font-medium">Mteja &amp; Username</th>
                  <th className="py-3 px-4 font-medium">Kifurushi &amp; Kasi / FUP</th>
                  <th className="py-3 px-4 font-medium">Router / IP</th>
                  <th className="py-3 px-4 font-medium">Mwisho / Hali</th>
                  <th className="py-3 px-6 font-medium text-right">Hatua</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubscribers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                      Hakuna wateja wa PPPoE wanaolingana na kichujio hiki.
                    </td>
                  </tr>
                ) : (
                  filteredSubscribers.map((sub) => {
                    const expDate = new Date(sub.expiresAt).toLocaleDateString('sw-TZ', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    });
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-6">
                          <div className="font-semibold text-slate-900">{sub.fullName}</div>
                          <div className="text-xs font-mono text-slate-500">
                            {sub.username} · {sub.phone}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-xs font-medium text-slate-900">{sub.planName}</div>
                          <div className="text-xs font-mono text-slate-500 tabular-nums">
                            {formatTzs(sub.monthlyPriceTzs)} · {sub.speedLimit}
                            {sub.burstLimit ? ` (${sub.burstLimit})` : ''}
                          </div>
                          {sub.fupLimitGb > 0 ? (
                            <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                              FUP: {sub.dataUsedGb}GB / {sub.fupLimitGb}GB
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700">
                          <div className="font-medium text-slate-900 truncate max-w-[180px]">
                            {sub.routerName}
                          </div>
                          <div className="font-mono text-slate-500">
                            {sub.staticIp || 'Dynamic Pool'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <div className="font-mono text-slate-700">{expDate}</div>
                          <div
                            className={`font-semibold ${
                              sub.status === 'Active'
                                ? 'text-emerald-700'
                                : sub.status === 'Suspended'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {sub.status === 'Active'
                              ? 'Hai'
                              : sub.status === 'Suspended'
                                ? 'Imesitishwa'
                                : 'Imeisha Muda'}
                          </div>
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              title="Ongeza siku +30"
                              onClick={() => renewPppoeSubscriber(sub.id, 30)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md whitespace-nowrap cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" aria-hidden="true" />
                              <span>+30d</span>
                            </button>
                            <button
                              type="button"
                              title={sub.status === 'Active' ? 'Sitisha akaunti' : 'Washa akaunti'}
                              onClick={() =>
                                updatePppoeSubscriber(sub.id, {
                                  status: sub.status === 'Active' ? 'Suspended' : 'Active',
                                })
                              }
                              className="p-1.5 text-slate-600 hover:text-slate-950 hover:bg-slate-100 rounded-md cursor-pointer"
                              aria-label={
                                sub.status === 'Active'
                                  ? `Sitisha ${sub.username}`
                                  : `Washa ${sub.username}`
                              }
                            >
                              {sub.status === 'Active' ? (
                                <PauseCircle className="w-4 h-4 text-amber-700" />
                              ) : (
                                <PlayCircle className="w-4 h-4 text-emerald-700" />
                              )}
                            </button>
                            <button
                              type="button"
                              aria-label={`Futa ${sub.username}`}
                              onClick={() => deletePppoeSubscriber(sub.id)}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* MikroTik PPPoE Secrets & Profiles .rsc Generator */}
      {selectedScriptRouter ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Terminal className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-slate-950">
                  MikroTik PPPoE Secrets &amp; Profiles (.rsc)
                </h2>
                <p className="text-xs text-slate-500">
                  Bandika kwenye WinBox Terminal kuunda PPPoE Server, Profiles (na Burst/FUP), na Secrets za wateja wote
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Chagua Router ya Skripti ya PPPoE"
                value={selectedScriptRouter.id}
                onChange={(e) => setScriptRouterId(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              >
                {routers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.serialNumber})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                {copiedScript ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedScript ? 'Imenakiliwa' : 'Nakili'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadScript}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pakua .rsc</span>
              </button>
            </div>
          </div>

          <pre className="p-6 bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto max-h-[380px]">
            {pppoeScript}
          </pre>
        </section>
      ) : null}
    </div>
  );
}
