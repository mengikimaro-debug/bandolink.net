import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import {
  formatDuration,
  formatMikrotikRateLimit,
  formatTzs,
} from '../../lib/hotspotEngine';
import type { HotspotPlan, PlanServiceType } from '../../lib/types';

export function PlansTab() {
  const { plans, savePlan, deletePlan } = useHotspotStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [serviceType, setServiceType] = useState<PlanServiceType>('Hotspot');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [priceTzs, setPriceTzs] = useState('500');
  const [speedLimit, setSpeedLimit] = useState('5M/5M');
  const [maxDevices, setMaxDevices] = useState('1');
  const [burstLimit, setBurstLimit] = useState('');
  const [burstThreshold, setBurstThreshold] = useState('');
  const [burstTime, setBurstTime] = useState('');
  const [fupLimitGb, setFupLimitGb] = useState('');
  const [fupThrottleSpeed, setFupThrottleSpeed] = useState('');
  const [active, setActive] = useState(true);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  function resetForm() {
    setEditingId(null);
    setName('');
    setServiceType('Hotspot');
    setDurationMinutes('60');
    setPriceTzs('500');
    setSpeedLimit('5M/5M');
    setMaxDevices('1');
    setBurstLimit('');
    setBurstThreshold('');
    setBurstTime('');
    setFupLimitGb('');
    setFupThrottleSpeed('');
    setActive(true);
    setError('');
  }

  function startEdit(plan: HotspotPlan) {
    setEditingId(plan.id);
    setName(plan.name);
    setServiceType(plan.serviceType || 'Hotspot');
    setDurationMinutes(String(plan.durationMinutes));
    setPriceTzs(String(plan.priceTzs));
    setSpeedLimit(plan.speedLimit);
    setMaxDevices(String(plan.maxDevices));
    setBurstLimit(plan.burstLimit || '');
    setBurstThreshold(plan.burstThreshold || '');
    setBurstTime(plan.burstTime || '');
    setFupLimitGb(typeof plan.fupLimitGb === 'number' && plan.fupLimitGb > 0 ? String(plan.fupLimitGb) : '');
    setFupThrottleSpeed(plan.fupThrottleSpeed || '');
    setActive(plan.active);
    setError('');
    setSavedNotice('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSavedNotice('');

    const mins = Number(durationMinutes);
    const price = Number(priceTzs);
    const devices = Number(maxDevices);
    const parsedFup = fupLimitGb.trim() ? Number(fupLimitGb) : 0;

    if (name.trim().length < 2) {
      setError('Weka jina la kifurushi lenye angalau herufi 2.');
      return;
    }
    if (!Number.isFinite(mins) || mins < 5) {
      setError('Weka muda halali kwa dakika (angalau dakika 5).');
      return;
    }
    if (!Number.isFinite(price) || price < 100) {
      setError('Weka bei halali ya TZS (angalau TZS 100).');
      return;
    }
    if (!speedLimit.trim()) {
      setError('Weka kasi ya intaneti (mfano: 5M/5M).');
      return;
    }
    if (!Number.isFinite(parsedFup) || parsedFup < 0) {
      setError('Weka kikomo halali cha FUP kwa GB (au acha wazi kwa Unlimited).');
      return;
    }

    const id = editingId || `plan-${Date.now().toString(36)}`;
    await savePlan(
      {
        id,
        name: name.trim(),
        serviceType,
        durationMinutes: Math.round(mins),
        durationLabel: formatDuration(Math.round(mins)),
        priceTzs: Math.round(price),
        speedLimit: speedLimit.trim(),
        maxDevices: Math.max(1, Math.min(50, Math.round(devices || 1))),
        ...(burstLimit.trim() ? { burstLimit: burstLimit.trim() } : {}),
        ...(burstThreshold.trim() ? { burstThreshold: burstThreshold.trim() } : {}),
        ...(burstTime.trim() ? { burstTime: burstTime.trim() } : {}),
        ...(parsedFup > 0 ? { fupLimitGb: Math.round(parsedFup) } : {}),
        ...(fupThrottleSpeed.trim() ? { fupThrottleSpeed: fupThrottleSpeed.trim() } : {}),
        active,
      },
      Boolean(editingId)
    );

    setSavedNotice(editingId ? 'Kifurushi kimesasishwa.' : 'Kifurushi kipya kimeongezwa kwenye mfumo na skripti za MikroTik.');
    resetForm();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Add / Edit Plan Form */}
      <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-950">
          {editingId ? 'Hariri Kifurushi' : 'Ongeza Kifurushi Kipya'}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Sanidi vifurushi vya Hotspot au PPPoE pamoja na Burst Speed na Fair Usage Policy (FUP).
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
          <div>
            <label htmlFor="plan-name" className="block text-xs font-medium text-slate-700 mb-1">
              Jina la Kifurushi
            </label>
            <input
              id="plan-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mfano: Kifurushi cha Masaa 12"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label htmlFor="plan-service" className="block text-xs font-medium text-slate-700 mb-1">
              Aina ya Huduma
            </label>
            <select
              id="plan-service"
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value as PlanServiceType)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
            >
              <option value="Hotspot">Hotspot (Captive Portal &amp; Voucher)</option>
              <option value="PPPoE">PPPoE (Fiber / Nyumbani / Ofisi)</option>
              <option value="Both">Zote (Hotspot + PPPoE)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="plan-price" className="block text-xs font-medium text-slate-700 mb-1">
                Bei (TZS)
              </label>
              <input
                id="plan-price"
                type="number"
                min={100}
                step={100}
                value={priceTzs}
                onChange={(e) => setPriceTzs(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label htmlFor="plan-minutes" className="block text-xs font-medium text-slate-700 mb-1">
                Muda (Dakika)
              </label>
              <input
                id="plan-minutes"
                type="number"
                min={5}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="plan-speed" className="block text-xs font-medium text-slate-700 mb-1">
                Kasi (MikroTik Rate)
              </label>
              <input
                id="plan-speed"
                type="text"
                value={speedLimit}
                onChange={(e) => setSpeedLimit(e.target.value)}
                placeholder="5M/5M"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label htmlFor="plan-devices" className="block text-xs font-medium text-slate-700 mb-1">
                Idadi ya Vifaa
              </label>
              <input
                id="plan-devices"
                type="number"
                min={1}
                max={20}
                value={maxDevices}
                onChange={(e) => setMaxDevices(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          {/* Burst Speed & Fair Usage Policy (FUP) Controls */}
          <div className="pt-2 border-t border-slate-200 space-y-3">
            <p className="text-xs font-semibold text-slate-800">Burst Speed &amp; Fair Usage Policy (FUP)</p>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="plan-burst-limit" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Burst Limit
                </label>
                <input
                  id="plan-burst-limit"
                  type="text"
                  value={burstLimit}
                  onChange={(e) => setBurstLimit(e.target.value)}
                  placeholder="10M/10M"
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="plan-burst-thresh" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Threshold
                </label>
                <input
                  id="plan-burst-thresh"
                  type="text"
                  value={burstThreshold}
                  onChange={(e) => setBurstThreshold(e.target.value)}
                  placeholder="4M/4M"
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="plan-burst-time" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Burst Time
                </label>
                <input
                  id="plan-burst-time"
                  type="text"
                  value={burstTime}
                  onChange={(e) => setBurstTime(e.target.value)}
                  placeholder="12s/12s"
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="plan-fup-gb" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Kikomo cha FUP (GB)
                </label>
                <input
                  id="plan-fup-gb"
                  type="number"
                  min={0}
                  value={fupLimitGb}
                  onChange={(e) => setFupLimitGb(e.target.value)}
                  placeholder="Mfano: 50"
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="plan-fup-speed" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Kasi Baada ya FUP
                </label>
                <input
                  id="plan-fup-speed"
                  type="text"
                  value={fupThrottleSpeed}
                  onChange={(e) => setFupThrottleSpeed(e.target.value)}
                  placeholder="2M/2M"
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
            />
            <span>Washa kifurushi hiki (Hai)</span>
          </label>

          {error ? (
            <p role="alert" className="text-xs font-medium text-red-700">
              {error}
            </p>
          ) : null}
          {savedNotice ? (
            <p role="status" className="text-xs font-medium text-emerald-800">
              {savedNotice}
            </p>
          ) : null}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{editingId ? 'Hifadhi Mabadiliko' : 'Ongeza Kifurushi'}</span>
            </button>
            {editingId ? (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Ghairi
              </button>
            ) : null}
          </div>
        </form>
      </section>

      {/* Plans Table */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-950">Orodha ya Vifurushi (Hotspot &amp; PPPoE)</h2>
            <p className="text-xs text-slate-500">Vifurushi {plans.length} vilivyosajiliwa · Inajumuisha Burst Speed &amp; FUP</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-6 font-medium">Kifurushi</th>
                <th className="py-3 px-4 font-medium">Muda</th>
                <th className="py-3 px-4 font-medium">Kasi / Burst / FUP</th>
                <th className="py-3 px-4 font-medium text-right">Bei (TZS)</th>
                <th className="py-3 px-4 font-medium">Hali</th>
                <th className="py-3 px-6 font-medium text-right">Hatua</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {plans.map((plan) => (
                <tr key={plan.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-6">
                    <div className="font-semibold text-slate-900">{plan.name}</div>
                    <div className="text-xs text-slate-500">
                      {plan.serviceType || 'Hotspot'} · <span className="font-mono text-slate-400">{plan.id}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">{plan.durationLabel}</td>
                  <td className="py-3.5 px-4 text-xs text-slate-700">
                    <div className="font-mono">{formatMikrotikRateLimit(plan)}</div>
                    <div className="text-[11px] text-slate-500">
                      Vifaa {plan.maxDevices}x
                      {plan.fupLimitGb && plan.fupLimitGb > 0
                        ? ` · FUP ${plan.fupLimitGb}GB → ${plan.fupThrottleSpeed || '2M/2M'}`
                        : ' · Unlimited'}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-950 whitespace-nowrap">
                    {formatTzs(plan.priceTzs)}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium">
                    <span className={plan.active ? 'text-emerald-700' : 'text-slate-400'}>
                      {plan.active ? 'Hai' : 'Imezimwa'}
                    </span>
                  </td>
                  <td className="py-3.5 px-6 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Hariri ${plan.name}`}
                        onClick={() => startEdit(plan)}
                        className="p-1.5 text-slate-600 hover:text-slate-950 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Futa ${plan.name}`}
                        onClick={() => deletePlan(plan.id)}
                        className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

