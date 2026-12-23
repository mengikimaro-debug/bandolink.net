import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Plus,
  Trash2,
  Wifi,
} from 'lucide-react';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import {
  buildHardwareSetupSummarySteps,
  detectHardwareBySerialPrefix,
  getDeviceSetupSteps,
  getVendorApGuide,
  isValidSerialNumber,
  MAC_REGEX,
  normalizeSerialNumber,
  validateDeviceSetupStep,
  type DeviceSetupStepNumber,
} from '../../lib/hotspotEngine';
import type { AccessPoint, ApBand, ApPortalMode, ApStatus, ApVendor, OwnerResellerSummary } from '../../lib/types';

const VENDORS: ApVendor[] = [
  'Ubiquiti UniFi',
  'TP-Link Omada',
  'MikroTik cAP/wAP',
  'Ruijie Reyee',
  'Cambium',
  'Grandstream GWN',
  'Aruba / Cisco Meraki',
  'OpenWrt AP',
  'Tenda',
  'Other',
];

const BANDS: ApBand[] = ['Wi-Fi 6', 'Dual-Band', '5GHz', '2.4GHz'];

export function AccessPointsTab() {
  const {
    operatorProfile,
    ownerToken,
    accessPoints,
    routers,
    settings,
    addAccessPoint,
    updateAccessPoint,
    deleteAccessPoint,
  } = useHotspotStore();
  const isPlatformOwner = Boolean(operatorProfile?.isPlatformOwner);

  const [resellers, setResellers] = useState<OwnerResellerSummary[]>([]);
  const [targetOwnerId, setTargetOwnerId] = useState<string>('self');
  const [selectedApId, setSelectedApId] = useState<string>(accessPoints[0]?.id || '');
  const [copiedPortal, setCopiedPortal] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [vendor, setVendor] = useState<ApVendor>('Ubiquiti UniFi');
  const [model, setModel] = useState('UniFi U6-Lite');
  const [serialNumber, setSerialNumber] = useState('');
  const [portalMode, setPortalMode] = useState<ApPortalMode>('Standalone Captive Portal');
  const [routerId, setRouterId] = useState(routers[0]?.id || '');
  const [macAddress, setMacAddress] = useState('');
  const [ipAddress, setIpAddress] = useState('10.5.50.10');
  const [ssid, setSsid] = useState(settings.wifiSsid);
  const [band, setBand] = useState<ApBand>('Wi-Fi 6');
  const [channel, setChannel] = useState('Auto');
  const [vlanId, setVlanId] = useState('0');
  const [location, setLocation] = useState('');
  const [setupStep, setSetupStep] = useState<DeviceSetupStepNumber>(1);
  const [setupConfirmed, setSetupConfirmed] = useState(false);
  const [formError, setFormError] = useState('');
  const [formNotice, setFormNotice] = useState('');

  const portalOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://bandolink.net';

  const loadOwnerResellers = useCallback(async () => {
    if (!isPlatformOwner) return;
    try {
      const res = await fetch('/api/owner/resellers', {
        headers: ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {},
      });
      const data = await res.json();
      if (res.ok && data?.success && Array.isArray(data.resellers)) {
        setResellers(data.resellers);
      }
    } catch {
      // Ignore network errors
    }
  }, [isPlatformOwner, ownerToken]);

  useEffect(() => {
    void loadOwnerResellers();
  }, [loadOwnerResellers]);

  const clientAps = useMemo(
    () =>
      resellers.flatMap((r) =>
        (r.accessPoints || []).map((ap) => ({
          ...ap,
          _resellerId: r.id,
          _clientBusiness: r.businessName,
        }))
      ),
    [resellers]
  );

  const allApsCombined = useMemo<Array<AccessPoint & { _resellerId?: string; _clientBusiness?: string }>>(
    () => [...accessPoints, ...clientAps],
    [accessPoints, clientAps]
  );

  const selectedAp = useMemo(
    () => allApsCombined.find((a) => a.id === selectedApId) || allApsCombined[0] || null,
    [allApsCombined, selectedApId]
  );

  const linkedRouter = useMemo(
    () => (selectedAp ? routers.find((r) => r.id === selectedAp.routerId) : undefined),
    [routers, selectedAp]
  );

  const setupSteps = useMemo(() => {
    if (!selectedAp) return [];
    return getVendorApGuide(selectedAp.vendor, selectedAp, linkedRouter, portalOrigin);
  }, [linkedRouter, portalOrigin, selectedAp]);

  const selectedApPortalUrl = useMemo(() => {
    if (!selectedAp) return '';
    const sn = normalizeSerialNumber(selectedAp.serialNumber || selectedAp.id);
    if (selectedAp._resellerId) {
      return `${portalOrigin}/portal?reseller=${encodeURIComponent(selectedAp._resellerId)}&sn=${sn}`;
    }
    return `${portalOrigin}/portal?sn=${sn}`;
  }, [portalOrigin, selectedAp]);

  async function handleCopyPortalUrl() {
    if (!selectedApPortalUrl) return;
    try {
      await navigator.clipboard.writeText(selectedApPortalUrl);
      setCopiedPortal(true);
      window.setTimeout(() => setCopiedPortal(false), 1800);
    } catch {
      setCopiedPortal(false);
    }
  }

  const apWizardSteps = useMemo(() => getDeviceSetupSteps('sw', 'accessPoint'), []);
  const liveSerialHint = useMemo(() => {
    const clean = normalizeSerialNumber(serialNumber);
    return isValidSerialNumber(clean) ? detectHardwareBySerialPrefix(clean) : null;
  }, [serialNumber]);
  const apSetupChecklist = useMemo(
    () =>
      buildHardwareSetupSummarySteps({
        kind: 'accessPoint',
        serialNumber,
        apVendor: vendor,
        ssid: ssid || settings.wifiSsid,
        radiusHost: settings.radiusHost,
        portalOrigin,
        lang: 'sw',
      }),
    [portalOrigin, serialNumber, settings.radiusHost, settings.wifiSsid, ssid, vendor]
  );

  function handleApNextStep() {
    setFormError('');
    if (setupStep === 1) {
      setSetupStep(2);
      return;
    }
    const apSerialPool = allApsCombined.map((a) => a.serialNumber || '');
    if (setupStep === 2) {
      const check = validateDeviceSetupStep({
        step: 2,
        kind: 'accessPoint',
        serialNumber,
        deviceName: name,
        deviceLocation: location,
        existingSerials: apSerialPool,
        lang: 'sw',
      });
      if (!check.valid) {
        setFormError(check.error || '');
        return;
      }
      if (!MAC_REGEX.test(macAddress.trim().toUpperCase())) {
        setFormError('Weka MAC address sahihi ya Access Point (mfano: 74:AC:B9:41:2E:10) ili kuendelea.');
        return;
      }
      setSetupStep(3);
      return;
    }
    if (setupStep === 3) {
      const check = validateDeviceSetupStep({
        step: 3,
        kind: 'accessPoint',
        serialNumber,
        deviceName: name,
        deviceLocation: location,
        existingSerials: apSerialPool,
        requireMac: true,
        macAddress,
        lang: 'sw',
      });
      if (!check.valid) {
        setFormError(check.error || '');
        return;
      }
      if (model.trim().length < 2) {
        setFormError('Weka modeli ya Access Point (mfano: UniFi U6-Lite).');
        return;
      }
      setSetupStep(4);
    }
  }

  async function handleAddAp(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setFormNotice('');

    if (setupStep < 4) {
      handleApNextStep();
      return;
    }

    const cleanSerial = normalizeSerialNumber(serialNumber);
    const stepCheck = validateDeviceSetupStep({
      step: 4,
      kind: 'accessPoint',
      serialNumber: cleanSerial,
      deviceName: name,
      deviceLocation: location,
      existingSerials: allApsCombined.map((a) => a.serialNumber || ''),
      requireMac: true,
      macAddress,
      setupConfirmed,
      lang: 'sw',
    });
    if (!stepCheck.valid) {
      setFormError(stepCheck.error || 'Kamilisha hatua zote za setup kwanza.');
      return;
    }

    const isStandalone = portalMode === 'Standalone Captive Portal';
    const targetRouterId = isStandalone ? 'standalone' : routerId || routers[0]?.id;
    const parentRouter = isStandalone ? undefined : routers.find((r) => r.id === targetRouterId);
    if (!isStandalone && !parentRouter && targetOwnerId === 'self') {
      setFormError('Chagua Gateway inayoiongoza au badili hali kuwa "Standalone Captive Portal".');
      return;
    }
    if (model.trim().length < 2) {
      setFormError('Jaza modeli ya Access Point.');
      return;
    }
    const cleanMac = macAddress.trim().toUpperCase();

    if (isPlatformOwner && targetOwnerId !== 'self') {
      try {
        const res = await fetch(`/api/owner/resellers/${encodeURIComponent(targetOwnerId)}/devices`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {}),
          },
          body: JSON.stringify({
            kind: 'accessPoint',
            name: name.trim(),
            vendor,
            model: model.trim(),
            serialNumber: cleanSerial,
            portalMode,
            routerId: isStandalone ? 'standalone' : parentRouter?.id || 'standalone',
            macAddress: cleanMac,
            ipAddress: ipAddress.trim() || '10.5.50.10',
            ssid: ssid.trim() || settings.wifiSsid,
            band,
            channel: channel.trim() || 'Auto',
            vlanId: Math.max(0, Math.min(4094, Number(vlanId) || 0)),
            location: location.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.device) {
          setFormError(data?.message || 'Imeshindwa kuhifadhi AP ya mteja.');
          return;
        }
        await loadOwnerResellers();
        setSelectedApId(data.device.id);
        setName('');
        setSerialNumber('');
        setMacAddress('');
        setLocation('');
        setSetupConfirmed(false);
        setSetupStep(1);
        setFormNotice(
          `Access Point "${data.device.name}" (SN: ${data.device.serialNumber}) imeongezwa kwa ${data.reseller?.businessName || 'mteja'}!`
        );
      } catch {
        setFormError('Tatizo la mtandao wakati wa kuhifadhi AP ya mteja.');
      }
      return;
    }

    const created = await addAccessPoint({
      name: name.trim(),
      vendor,
      model: model.trim(),
      serialNumber: cleanSerial,
      portalMode,
      routerId: isStandalone ? 'standalone' : parentRouter!.id,
      routerName: isStandalone ? 'Standalone Captive Portal' : parentRouter!.name,
      macAddress: cleanMac,
      ipAddress: ipAddress.trim() || '10.5.50.10',
      ssid: ssid.trim() || settings.wifiSsid,
      band,
      channel: channel.trim() || 'Auto',
      vlanId: Math.max(0, Math.min(4094, Number(vlanId) || 0)),
      location: location.trim(),
      connectedClients: 0,
      status: 'Online',
    });

    setSelectedApId(created.id);
    setName('');
    setSerialNumber('');
    setMacAddress('');
    setLocation('');
    setSetupConfirmed(false);
    setSetupStep(1);
    setFormNotice(
      isStandalone
        ? `Setup imekamilika! "${created.name}" (SN: ${created.serialNumber}) imeunganishwa kupitia External Captive Portal.`
        : `Setup imekamilika! "${created.name}" (SN: ${created.serialNumber}) imeunganishwa na ${parentRouter!.name}.`
    );
  }

  async function handleDeleteClientAp(resellerId: string, deviceId: string) {
    try {
      const res = await fetch(
        `/api/owner/resellers/${encodeURIComponent(resellerId)}/devices/accessPoint/${encodeURIComponent(deviceId)}`,
        {
          method: 'DELETE',
          headers: ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {},
        }
      );
      if (res.ok) {
        await loadOwnerResellers();
      }
    } catch {
      // ignore transient error
    }
  }

  async function handleCycleStatus(apId: string, current: ApStatus) {
    const next: ApStatus = current === 'Online' ? 'Maintenance' : current === 'Maintenance' ? 'Offline' : 'Online';
    await updateAccessPoint(apId, { status: next });
  }

  return (
    <div className="space-y-6">
      {isPlatformOwner ? (
        <section className="bg-emerald-950 text-emerald-50 border border-emerald-800 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-emerald-300">
              Mmiliki Mkuu wa Mfumo · Access Points Zisizo na Kikomo
            </p>
            <p className="text-xs text-emerald-100/90 mt-0.5">
              Weka Access Points nyingi kadri unavyotaka — za kwako mwenyewe au za wateja/resellers wako ({accessPoints.length} zako · {clientAps.length} za wateja).
            </p>
          </div>
          <span className="text-xs font-mono font-semibold bg-emerald-900/90 border border-emerald-700 px-3 py-1.5 rounded-lg text-emerald-200">
            Jumla: {allApsCombined.length} APs (Unlimited)
          </span>
        </section>
      ) : null}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Add Access Point Step-by-Step Setup */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-950">Unganisha AP (Setup &amp; Step)</h2>
            <span className="text-xs font-mono font-semibold text-emerald-700">
              Hatua {setupStep}/4
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Fuata hatua 4 za setup kuunganisha Access Point yoyote (Standalone Captive Portal au Bridge Mode).
          </p>

          <div className="mt-4 grid grid-cols-4 gap-1.5" role="list" aria-label="Hatua za setup ya Access Point">
            {apWizardSteps.map((st) => {
              const done = st.step < setupStep;
              const active = st.step === setupStep;
              return (
                <button
                  key={st.step}
                  type="button"
                  disabled={st.step > setupStep}
                  onClick={() => {
                    if (st.step <= setupStep) {
                      setFormError('');
                      setSetupStep(st.step);
                    }
                  }}
                  className={`p-2 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-950 cursor-pointer'
                      : done
                        ? 'bg-slate-50 border-emerald-300 text-emerald-800 cursor-pointer hover:bg-emerald-50/60'
                        : 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center gap-1 text-[11px] font-mono font-semibold">
                    {done ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-700 shrink-0" aria-hidden="true" />
                    ) : (
                      <span>0{st.step}</span>
                    )}
                    <span className="truncate">{st.shortLabel}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleAddAp} className="mt-5 space-y-3.5" noValidate>
            {setupStep === 1 ? (
              <>
                {isPlatformOwner ? (
                  <div>
                    <label htmlFor="ap-owner-scope" className="block text-xs font-medium text-slate-700 mb-1">
                      Access Point hii ni ya nani? (Umiliki)
                    </label>
                    <select
                      id="ap-owner-scope"
                      value={targetOwnerId}
                      onChange={(e) => setTargetOwnerId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-emerald-50/70 border border-emerald-300 rounded-lg focus:outline-none focus:border-emerald-700 font-medium text-slate-900"
                    >
                      <option value="self">Za Kwangu Mwenyewe (Mmiliki wa Mfumo)</option>
                      {resellers.map((r) => (
                        <option key={r.id} value={r.id}>
                          Mteja / Reseller: {r.businessName} ({r.fullName})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                <div>
                  <label htmlFor="ap-mode" className="block text-xs font-medium text-slate-700 mb-1">
                    Hatua 1: Njia ya Muunganisho (Portal Mode)
                  </label>
                  <select
                    id="ap-mode"
                    value={portalMode}
                    onChange={(e) => setPortalMode(e.target.value as ApPortalMode)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  >
                    <option value="Standalone Captive Portal">Standalone Captive Portal (Moja kwa moja)</option>
                    <option value="Bridge Behind Gateway">Bridge Mode (Nyuma ya MikroTik / Gateway)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ap-vendor" className="block text-xs font-medium text-slate-700 mb-1">
                      Kampuni (Vendor)
                    </label>
                    <select
                      id="ap-vendor"
                      value={vendor}
                      onChange={(e) => setVendor(e.target.value as ApVendor)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    >
                      {VENDORS.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ap-model" className="block text-xs font-medium text-slate-700 mb-1">
                      Modeli
                    </label>
                    <input
                      id="ap-model"
                      type="text"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder="EAP225-Outdoor"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                {portalMode === 'Bridge Behind Gateway' ? (
                  <div>
                    <label htmlFor="ap-router" className="block text-xs font-medium text-slate-700 mb-1">
                      Gateway / MikroTik Inayoiongoza
                    </label>
                    <select
                      id="ap-router"
                      value={routerId || routers[0]?.id || ''}
                      onChange={(e) => setRouterId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    >
                      {routers.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} (SN: {r.serialNumber})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </>
            ) : null}

            {setupStep === 2 ? (
              <>
                <div>
                  <label htmlFor="ap-serial" className="block text-xs font-medium text-slate-700 mb-1">
                    Hatua 2: Serial Number ya Access Point (NAS-ID)
                  </label>
                  <input
                    id="ap-serial"
                    type="text"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value.toUpperCase())}
                    placeholder="Mfano: G1RJ88442211 au U6L-74AC8810"
                    className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                  {liveSerialHint ? (
                    <div className="mt-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-900">
                      <Cpu className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                      <span>
                        <strong>{liveSerialHint.detectedVendor}</strong> — {liveSerialHint.summary}
                      </span>
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ap-mac" className="block text-xs font-medium text-slate-700 mb-1">
                      MAC Address
                    </label>
                    <input
                      id="ap-mac"
                      type="text"
                      value={macAddress}
                      onChange={(e) => setMacAddress(e.target.value.toUpperCase())}
                      placeholder="74:AC:B9:41:2E:10"
                      className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="ap-ip" className="block text-xs font-medium text-slate-700 mb-1">
                      IP ya Usimamizi
                    </label>
                    <input
                      id="ap-ip"
                      type="text"
                      value={ipAddress}
                      onChange={(e) => setIpAddress(e.target.value)}
                      placeholder="10.5.50.10"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>
              </>
            ) : null}

            {setupStep === 3 ? (
              <>
                <div>
                  <label htmlFor="ap-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Hatua 3: Jina la Access Point
                  </label>
                  <input
                    id="ap-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Mfano: AP-04 Ghorofa ya Pili"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label htmlFor="ap-loc" className="block text-xs font-medium text-slate-700 mb-1">
                    Eneo Ilipofungwa
                  </label>
                  <input
                    id="ap-loc"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Mfano: Block B — Korido ya Juu"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label htmlFor="ap-ssid" className="block text-xs font-medium text-slate-700 mb-1">
                      Jina la Wi-Fi (SSID)
                    </label>
                    <input
                      id="ap-ssid"
                      type="text"
                      value={ssid}
                      onChange={(e) => setSsid(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="ap-vlan" className="block text-xs font-medium text-slate-700 mb-1">
                      VLAN ID
                    </label>
                    <input
                      id="ap-vlan"
                      type="number"
                      min={0}
                      max={4094}
                      value={vlanId}
                      onChange={(e) => setVlanId(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ap-band" className="block text-xs font-medium text-slate-700 mb-1">
                      Masafa (Band)
                    </label>
                    <select
                      id="ap-band"
                      value={band}
                      onChange={(e) => setBand(e.target.value as ApBand)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    >
                      {BANDS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ap-channel" className="block text-xs font-medium text-slate-700 mb-1">
                      Channel
                    </label>
                    <input
                      id="ap-channel"
                      type="text"
                      value={channel}
                      onChange={(e) => setChannel(e.target.value)}
                      placeholder="Ch 6 / 36"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>
              </>
            ) : null}

            {setupStep === 4 ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <p className="font-semibold text-slate-900">Hatua 4: Kagua Setup ya Access Point</p>
                  <p className="text-slate-700">
                    <strong>{name}</strong> · {vendor} {model}
                  </p>
                  <p className="font-mono text-emerald-800">
                    SN: {normalizeSerialNumber(serialNumber)} · MAC: {macAddress.toUpperCase()}
                  </p>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-900 text-slate-100 text-xs space-y-1.5">
                  <p className="font-semibold text-emerald-400">Mwongozo wa Setup Kwenye {vendor}:</p>
                  {apSetupChecklist.map((line) => (
                    <p key={line} className="text-slate-300 leading-relaxed">
                      {line}
                    </p>
                  ))}
                </div>

                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                  <input
                    type="checkbox"
                    checked={setupConfirmed}
                    onChange={(e) => setSetupConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-emerald-700"
                  />
                  <span>
                    Nimethibitisha Serial &amp; MAC ni sahihi na niko tayari kuweka External Captive Portal URL kwenye Access Point.
                  </span>
                </label>
              </div>
            ) : null}

            {formError ? <p role="alert" className="text-xs font-medium text-red-700">{formError}</p> : null}
            {formNotice ? <p role="status" className="text-xs font-medium text-emerald-800">{formNotice}</p> : null}

            <div className="flex items-center justify-between gap-2 pt-1">
              {setupStep > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setFormError('');
                    setSetupStep((prev) => (prev > 1 ? ((prev - 1) as DeviceSetupStepNumber) : 1));
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Nyuma</span>
                </button>
              ) : (
                <div />
              )}

              {setupStep < 4 ? (
                <button
                  type="button"
                  onClick={handleApNextStep}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer"
                >
                  <span>
                    {setupStep === 1
                      ? 'Hatua 2: Serial & MAC'
                      : setupStep === 2
                        ? 'Hatua 3: Eneo & Wi-Fi'
                        : 'Hatua 4: Kagua Setup'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Kamilisha Setup &amp; Unganisha AP</span>
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Access Points Inventory Table */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-950">Access Points Zilizounganishwa</h2>
              <p className="text-xs text-slate-500">
                Bofya AP yoyote kupata External Captive Portal URL (kwa Serial Number) au mwongozo wa Bridge Mode
              </p>
            </div>
            <span className="text-xs font-mono text-slate-600 tabular-nums">{accessPoints.length} APs</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-5 font-medium">Access Point &amp; Serial</th>
                  <th className="py-3 px-4 font-medium">Hali ya Portal / SSID</th>
                  <th className="py-3 px-4 font-medium">IP / MAC</th>
                  <th className="py-3 px-4 font-medium text-right">Wateja</th>
                  <th className="py-3 px-4 font-medium">Hali</th>
                  <th className="py-3 px-5 font-medium text-right">Hatua</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accessPoints.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      Hakuna Access Point iliyosajiliwa bado.
                    </td>
                  </tr>
                ) : (
                  accessPoints.map((ap) => {
                    const isSelected = selectedAp?.id === ap.id;
                    const isStandalone = ap.portalMode === 'Standalone Captive Portal';
                    return (
                      <tr
                        key={ap.id}
                        className={isSelected ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'}
                      >
                        <td className="py-3.5 px-5">
                          <button
                            type="button"
                            onClick={() => setSelectedApId(ap.id)}
                            className="text-left cursor-pointer"
                          >
                            <div className="font-semibold text-slate-950">{ap.name}</div>
                            <div className="text-xs text-slate-500">
                              {ap.vendor} · {ap.model}
                            </div>
                            {ap.serialNumber ? (
                              <div className="text-[11px] font-mono text-emerald-800 mt-0.5">
                                SN: {ap.serialNumber}
                              </div>
                            ) : null}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <div className="font-medium text-slate-800">
                            {isStandalone ? 'Standalone Captive Portal' : ap.routerName}
                          </div>
                          <div className="font-mono text-slate-500">
                            {ap.ssid} {ap.vlanId > 0 ? `· VLAN ${ap.vlanId}` : '· Untagged'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                          <div>{ap.ipAddress}</div>
                          <div className="text-slate-400">{ap.macAddress}</div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {ap.connectedClients}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <button
                            type="button"
                            onClick={() => handleCycleStatus(ap.id, ap.status)}
                            className={`font-semibold hover:underline cursor-pointer ${
                              ap.status === 'Online'
                                ? 'text-emerald-700'
                                : ap.status === 'Maintenance'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {ap.status}
                          </button>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            aria-label={`Futa Access Point ${ap.name}`}
                            onClick={() => deleteAccessPoint(ap.id)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {isPlatformOwner && clientAps.length > 0 ? (
            <div className="border-t border-slate-200">
              <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Access Points za Wateja / Resellers ({clientAps.length})
                </span>
                <span className="text-[11px] text-slate-500">Bofya kupata URL ya Captive Portal ya mteja</span>
              </div>
              <div className="divide-y divide-slate-100">
                {clientAps.map((ap) => {
                  const isSelected = selectedAp?.id === ap.id;
                  return (
                    <div
                      key={`${ap._resellerId}-${ap.id}`}
                      className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                        isSelected ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedApId(ap.id)}
                        className="text-left cursor-pointer min-w-0 flex-1"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-950 text-sm">{ap.name}</span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">
                            Mteja: {ap._clientBusiness}
                          </span>
                        </div>
                        <p className="text-xs font-mono text-slate-600 mt-0.5">
                          SN: {ap.serialNumber || ap.id} · SSID: {ap.ssid} · {ap.ipAddress}
                        </p>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedApId(ap.id)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {isSelected ? 'Imechaguliwa' : 'Portal URL'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Futa AP ya mteja ${ap.name}`}
                          onClick={() => void handleDeleteClientAp(ap._resellerId, ap.id)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {/* Vendor-Specific AP Provisioning Guide + External Captive Portal URL */}
      {selectedAp ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <BookOpen className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-slate-950">
                  Mwongozo wa {selectedAp.name} ({selectedAp.vendor}) —{' '}
                  {selectedAp.portalMode === 'Standalone Captive Portal'
                    ? 'External Captive Portal'
                    : 'Bridge Mode'}
                </h2>
                <p className="text-xs text-slate-500">
                  SN: <span className="font-mono text-slate-800">{selectedAp.serialNumber || selectedAp.id}</span> · Modeli:{' '}
                  {selectedAp.model} · Band: {selectedAp.band} ({selectedAp.channel}) · Eneo: {selectedAp.location}
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-600">
              <Wifi className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              <span>{selectedAp.ssid}</span>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-950 text-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-slate-400">
                External Captive Portal URL &amp; NAS-Identifier (Serial Number):
              </p>
              <p className="mt-1 text-xs font-mono text-emerald-400 break-all">
                {selectedApPortalUrl}
              </p>
              <p className="mt-1 text-[11px] font-mono text-slate-300">
                RADIUS: {settings.radiusHost} · Auth {settings.radiusAuthPort} / Acct {settings.radiusAcctPort} · NAS-ID:{' '}
                {selectedAp.serialNumber || selectedAp.id}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyPortalUrl}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-950 bg-white hover:bg-slate-100 rounded-lg shrink-0 cursor-pointer"
            >
              {copiedPortal ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedPortal ? 'Imenakiliwa' : 'Nakili Portal URL'}</span>
            </button>
          </div>

          <ol className="space-y-3">
            {setupSteps.map((step, idx) => (
              <li key={step} className="flex items-start gap-3 text-sm text-slate-700">
                <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-900 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
