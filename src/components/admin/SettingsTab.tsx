import React, { useEffect, useState } from 'react';
import { Activity, Save, Zap } from 'lucide-react';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import type { LeadStatus } from '../../lib/types';

export function SettingsTab() {
  const { settings, routers, gatewayHealth, leads, saveSettings, updateLeadStatus } = useHotspotStore();

  const [businessName, setBusinessName] = useState(settings.businessName);
  const [wifiSsid, setWifiSsid] = useState(settings.wifiSsid);
  const [supportPhone, setSupportPhone] = useState(settings.supportPhone);
  const [captiveLoginUrl, setCaptiveLoginUrl] = useState(settings.captiveLoginUrl);
  const [radiusHost, setRadiusHost] = useState(settings.radiusHost);
  const [radiusAuthPort, setRadiusAuthPort] = useState(String(settings.radiusAuthPort));
  const [radiusAcctPort, setRadiusAcctPort] = useState(String(settings.radiusAcctPort));
  const [welcomeMessage, setWelcomeMessage] = useState(settings.welcomeMessage);
  const [offlineThresholdMinutes, setOfflineThresholdMinutes] = useState(
    String(settings.offlineThresholdMinutes || 5)
  );

  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setBusinessName(settings.businessName);
    setWifiSsid(settings.wifiSsid);
    setSupportPhone(settings.supportPhone);
    setCaptiveLoginUrl(settings.captiveLoginUrl);
    setRadiusHost(settings.radiusHost);
    setRadiusAuthPort(String(settings.radiusAuthPort));
    setRadiusAcctPort(String(settings.radiusAcctPort));
    setWelcomeMessage(settings.welcomeMessage);
    setOfflineThresholdMinutes(String(settings.offlineThresholdMinutes || 5));
  }, [settings]);

  const onlineRoutersCount = routers.filter((r) => r.status === 'Online').length;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSavedNotice('');
    if (businessName.trim().length < 2 || wifiSsid.trim().length < 1) {
      setError('Jaza jina la biashara na jina la Wi-Fi (SSID).');
      return;
    }
    await saveSettings({
      businessName: businessName.trim(),
      wifiSsid: wifiSsid.trim(),
      supportPhone: supportPhone.trim() || '+255 754 000 112',
      captiveLoginUrl: captiveLoginUrl.trim() || 'http://hotspot.bandolink.net/login',
      radiusHost: radiusHost.trim() || 'radius.bandolink.net',
      radiusAuthPort: Number(radiusAuthPort) || 1812,
      radiusAcctPort: Number(radiusAcctPort) || 1813,
      welcomeMessage: welcomeMessage.trim() || 'Karibu kwenye Wi-Fi yenye kasi.',
      offlineThresholdMinutes: Math.max(1, Math.min(1440, Number(offlineThresholdMinutes) || 5)),
    });
    setSavedNotice('Mipangilio ya Captive Portal na RADIUS imehifadhiwa.');
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Branding & RADIUS Settings Form */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-950">Mipangilio ya Captive Portal &amp; RADIUS</h2>
          <p className="mt-1 text-xs text-slate-500">
            Taarifa hizi hutumika kwenye ukurasa wa wateja (auto-connect), kadi za voucher, na skripti ya MikroTik / Access Points.
          </p>

          <form onSubmit={handleSave} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-biz" className="block text-xs font-medium text-slate-700 mb-1">
                  Jina la Biashara / Brand
                </label>
                <input
                  id="set-biz"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="set-ssid" className="block text-xs font-medium text-slate-700 mb-1">
                  Wi-Fi SSID Kuu
                </label>
                <input
                  id="set-ssid"
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  Simu ya Msaada kwa Wateja
                </label>
                <input
                  id="set-phone"
                  type="text"
                  value={supportPhone}
                  onChange={(e) => setSupportPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="set-login-url" className="block text-xs font-medium text-slate-700 mb-1">
                  Captive Login URL (Router)
                </label>
                <input
                  id="set-login-url"
                  type="text"
                  value={captiveLoginUrl}
                  onChange={(e) => setCaptiveLoginUrl(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="set-rad-host" className="block text-xs font-medium text-slate-700 mb-1">
                  RADIUS Server Host / IP
                </label>
                <input
                  id="set-rad-host"
                  type="text"
                  value={radiusHost}
                  onChange={(e) => setRadiusHost(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="set-rad-auth" className="block text-xs font-medium text-slate-700 mb-1">
                  Auth Port
                </label>
                <input
                  id="set-rad-auth"
                  type="number"
                  value={radiusAuthPort}
                  onChange={(e) => setRadiusAuthPort(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="set-rad-acct" className="block text-xs font-medium text-slate-700 mb-1">
                  Acct Port
                </label>
                <input
                  id="set-rad-acct"
                  type="number"
                  value={radiusAcctPort}
                  onChange={(e) => setRadiusAcctPort(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="set-welcome" className="block text-xs font-medium text-slate-700 mb-1">
                  Ujumbe wa Karibu Kwenye Captive Portal
                </label>
                <textarea
                  id="set-welcome"
                  rows={2}
                  value={welcomeMessage}
                  onChange={(e) => setWelcomeMessage(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label htmlFor="set-offline-threshold" className="block text-xs font-medium text-slate-700 mb-1">
                  Muda wa Ukaguzi wa Router (Dakika)
                </label>
                <input
                  id="set-offline-threshold"
                  type="number"
                  min={1}
                  max={1440}
                  value={offlineThresholdMinutes}
                  onChange={(e) => setOfflineThresholdMinutes(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            {error ? <p role="alert" className="text-xs font-medium text-red-700">{error}</p> : null}
            {savedNotice ? <p role="status" className="text-xs font-medium text-emerald-800">{savedNotice}</p> : null}

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Hifadhi Mipangilio</span>
            </button>
          </form>
        </section>

        {/* Right Column: Captive Portal Auto-Connect + Server Environment Readiness */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Zap className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-slate-950">Captive Portal Auto-Connect</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Mteja akilipa kupitia M-Pesa, Mixx by Yas, Airtel Money au Halopesa, Wi-Fi huunganishwa kiotomatiki moja kwa moja kwenye Captive Portal — hakuna haja ya kusubiri wala kutegemea SMS.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs text-emerald-950">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <span className="font-semibold">Ufuatiliaji Hai wa Routers</span>
              </div>
              <span className="font-mono font-semibold text-emerald-800">
                {onlineRoutersCount}/{routers.length} Online
              </span>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-950">Muunganisho wa Captive Portal &amp; Router</h2>
              <p className="mt-1 text-xs text-slate-500">
                Mipangilio yote ya MikroTik, Access Points, na RADIUS inasimamiwa moja kwa moja hapa kwenye dashibodi bila kuhitaji environment variables.
              </p>
            </div>

            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">Malipo ya Simu (Auto-Connect)</dt>
                <dd className="font-semibold text-xs text-emerald-700">
                  {gatewayHealth.selcomConfigured ? 'Imewashwa (Live)' : 'Tayari (Captive Portal)'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">Utambuzi wa Serial Number</dt>
                <dd className="font-semibold text-xs text-emerald-700">Inafanya Kazi</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">Usanidi wa MikroTik / AP</dt>
                <dd className="font-semibold text-xs text-slate-700">Skripti ya .rsc &amp; RADIUS</dd>
              </div>
            </dl>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-slate-900">Router Check-in Endpoint:</p>
              <p className="font-mono break-all">/api/devices/checkin?sn=SERIAL_NUMBER</p>
            </div>
          </section>
        </div>
      </div>

      {/* Incoming Setup Leads from Public Website */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-950">Maombi ya Usanidi Kutoka Tovuti</h2>
            <p className="text-xs text-slate-500">Wateja walioomba msaada wa kuunganisha MikroTik na Access Points</p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">{leads.length} maombi</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-6 font-medium">Jina &amp; Biashara</th>
                <th className="py-3 px-4 font-medium">Mawasiliano</th>
                <th className="py-3 px-4 font-medium">Idadi ya APs</th>
                <th className="py-3 px-6 font-medium text-right">Hali</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leads.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-sm text-slate-500">
                    Hakuna maombi mapya kwa sasa.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6">
                      <div className="font-semibold text-slate-900">{lead.name}</div>
                      <div className="text-xs text-slate-500">{lead.business}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700">{lead.contact}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{lead.apCount}</td>
                    <td className="py-3 px-6 text-right">
                      <select
                        aria-label={`Badili hali ya ombi la ${lead.name}`}
                        value={lead.status}
                        onChange={(e) => updateLeadStatus(lead.id, e.target.value as LeadStatus)}
                        className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                      >
                        <option value="New">Jipya</option>
                        <option value="Contacted">Tumewasiliana</option>
                        <option value="Closed">Limekamilika</option>
                      </select>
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
