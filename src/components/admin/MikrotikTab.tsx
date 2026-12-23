import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Plus,
  Search,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useHotspotStore } from '../../context/HotspotStoreContext';
import {
  buildHardwareSetupSummarySteps,
  detectHardwareBySerialPrefix,
  GATEWAY_DEVICE_TYPES,
  generateCaptiveLoginHtml,
  generateGatewayConfig,
  generateWireguardOnboardScript,
  getDeviceSetupSteps,
  identifyDeviceBySerial,
  isValidSerialNumber,
  normalizeSerialNumber,
  validateDeviceSetupStep,
  type DeviceSetupStepNumber,
} from '../../lib/hotspotEngine';
import type {
  GatewayDeviceType,
  IdentifiedDeviceResult,
  MikrotikInspectResult,
  MikrotikRouter,
  OwnerResellerSummary,
} from '../../lib/types';

export function MikrotikTab() {
  const {
    operatorProfile,
    ownerToken,
    routers,
    accessPoints,
    plans,
    settings,
    addRouter,
    updateRouter,
    deleteRouter,
  } = useHotspotStore();
  const isPlatformOwner = Boolean(operatorProfile?.isPlatformOwner);

  const [resellers, setResellers] = useState<OwnerResellerSummary[]>([]);
  const [targetOwnerId, setTargetOwnerId] = useState<string>('self');
  const [selectedRouterId, setSelectedRouterId] = useState<string>(routers[0]?.id || '');
  const [scriptView, setScriptView] = useState<'rsc' | 'wireguard' | 'loginHtml'>('rsc');
  const [radiusSecretInput, setRadiusSecretInput] = useState('BandoLinkRadius2026');
  const [copied, setCopied] = useState(false);

  // Serial Number lookup state
  const [serialLookupInput, setSerialLookupInput] = useState('');
  const [serialLookupError, setSerialLookupError] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [identifiedResult, setIdentifiedResult] = useState<{
    local: IdentifiedDeviceResult;
    lastSeenAt?: string;
    portalUrl: string;
  } | null>(null);

  // Add gateway / router form
  const [name, setName] = useState('');
  const [deviceType, setDeviceType] = useState<GatewayDeviceType>('MikroTik RouterOS');
  const [serialNumber, setSerialNumber] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [apiPort, setApiPort] = useState('8729');
  const [useTls, setUseTls] = useState(true);
  const [username, setUsername] = useState('bandolink-api');
  const [routerOsVersion, setRouterOsVersion] = useState<'v7' | 'v6'>('v7');
  const [hotspotInterface, setHotspotInterface] = useState('bridge-hotspot');
  const [hotspotSubnet, setHotspotSubnet] = useState('10.5.50.0/24');
  const [captiveLoginUrl, setCaptiveLoginUrl] = useState(settings.captiveLoginUrl);
  const [wireguardEnabled, setWireguardEnabled] = useState(true);
  const [wireguardIp, setWireguardIp] = useState('10.88.0.20/24');
  const [setupStep, setSetupStep] = useState<DeviceSetupStepNumber>(1);
  const [setupConfirmed, setSetupConfirmed] = useState(false);
  const [formError, setFormError] = useState('');
  const [formNotice, setFormNotice] = useState('');

  // TLS/API Live Inspect state
  const [inspecting, setInspecting] = useState(false);
  const [inspectResult, setInspectResult] = useState<MikrotikInspectResult | null>(null);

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
      // Non-fatal if offline
    }
  }, [isPlatformOwner, ownerToken]);

  useEffect(() => {
    void loadOwnerResellers();
  }, [loadOwnerResellers]);

  const clientRouters = useMemo(
    () =>
      resellers.flatMap((r) =>
        (r.routers || []).map((rtr) => ({
          ...rtr,
          _resellerId: r.id,
          _clientBusiness: r.businessName,
          _clientOwner: r.fullName,
        }))
      ),
    [resellers]
  );

  const allRoutersCombined = useMemo<Array<MikrotikRouter & { _resellerId?: string; _clientBusiness?: string }>>(
    () => [...routers, ...clientRouters],
    [clientRouters, routers]
  );

  const selectedRouter = useMemo(
    () => allRoutersCombined.find((r) => r.id === selectedRouterId) || allRoutersCombined[0] || null,
    [allRoutersCombined, selectedRouterId]
  );

  const portalOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://bandolink.net';

  const generatedConfig = useMemo(() => {
    if (!selectedRouter) return '';
    return generateGatewayConfig({
      router: selectedRouter,
      settings,
      plans,
      portalOrigin,
      radiusSecret: radiusSecretInput,
    });
  }, [plans, portalOrigin, radiusSecretInput, selectedRouter, settings]);

  const generatedWireguard = useMemo(() => {
    if (!selectedRouter) return '';
    return generateWireguardOnboardScript({
      router: selectedRouter,
      settings,
      portalOrigin,
    });
  }, [portalOrigin, selectedRouter, settings]);

  const generatedHtml = useMemo(
    () =>
      generateCaptiveLoginHtml({
        portalUrl: `${portalOrigin}/portal`,
        businessName: settings.businessName,
        deviceSerial: selectedRouter?.serialNumber,
      }),
    [portalOrigin, selectedRouter?.serialNumber, settings.businessName]
  );

  const selectedConfigLabel = useMemo(() => {
    const dt = selectedRouter?.deviceType || 'MikroTik RouterOS';
    if (dt === 'MikroTik RouterOS') return 'RouterOS (.rsc)';
    if (dt === 'OpenWrt / CoovaChilli') return 'CoovaChilli (.conf)';
    if (dt === 'pfSense / OPNsense') return 'pfSense / OPNsense';
    return 'RADIUS / Portal Config';
  }, [selectedRouter?.deviceType]);

  async function handleSerialIdentify(e: React.FormEvent) {
    e.preventDefault();
    setSerialLookupError('');
    const normalized = normalizeSerialNumber(serialLookupInput);
    if (!isValidSerialNumber(normalized)) {
      setSerialLookupError('Weka Serial Number sahihi (herufi/namba 4–64, mfano: HE808492A1B au EAP-225O4412).');
      setIdentifiedResult(null);
      return;
    }

    setLookupBusy(true);
    try {
      const local = identifyDeviceBySerial(normalized, routers, accessPoints);
      let lastSeenAt: string | undefined;
      let portalUrl = `${portalOrigin}/portal?sn=${normalized}`;

      try {
        const res = await fetch(`/api/devices/identify?sn=${encodeURIComponent(normalized)}`);
        if (res.ok) {
          const data = await res.json();
          if (data?.lastCheckin?.lastSeenAt) {
            lastSeenAt = String(data.lastCheckin.lastSeenAt);
          }
          if (data?.portalUrl) {
            portalUrl = `${portalOrigin}/portal?sn=${normalized}`;
          }
        }
      } catch {
        // Local identification still succeeds even if server check-in is empty
      }

      setIdentifiedResult({ local, lastSeenAt, portalUrl });
      if (local.found && local.kind === 'router' && local.router) {
        setSelectedRouterId(local.router.id);
        setInspectResult(null);
      }
    } finally {
      setLookupBusy(false);
    }
  }

  function handlePrefillFromSerial() {
    if (!identifiedResult) return;
    const { serialNumber: sn, hardwareHint } = identifiedResult.local;
    setSerialNumber(sn);
    setDeviceType(hardwareHint.suggestedDeviceType);
    if (!name.trim()) {
      setName(`${hardwareHint.detectedVendor} — ${sn.slice(-6)}`);
    }
    setSetupStep(2);
    setFormError('');
    setFormNotice(`Serial Number ${sn} (${hardwareHint.detectedVendor}) imejazwa kwenye Hatua 2 ya Setup.`);
  }

  const routerWizardSteps = useMemo(() => getDeviceSetupSteps('sw', 'router'), []);
  const liveSerialHint = useMemo(() => {
    const clean = normalizeSerialNumber(serialNumber);
    return isValidSerialNumber(clean) ? detectHardwareBySerialPrefix(clean) : null;
  }, [serialNumber]);
  const routerSetupChecklist = useMemo(
    () =>
      buildHardwareSetupSummarySteps({
        kind: 'router',
        serialNumber,
        deviceType,
        ssid: settings.wifiSsid,
        radiusHost: settings.radiusHost,
        portalOrigin,
        lang: 'sw',
      }),
    [deviceType, portalOrigin, serialNumber, settings.radiusHost, settings.wifiSsid]
  );

  function handleRouterNextStep() {
    setFormError('');
    if (setupStep === 1) {
      setSetupStep(2);
      return;
    }
    const serialPool = allRoutersCombined.map((r) => r.serialNumber);
    if (setupStep === 2) {
      const check = validateDeviceSetupStep({
        step: 2,
        kind: 'router',
        serialNumber,
        deviceName: name,
        deviceLocation: location,
        existingSerials: serialPool,
        lang: 'sw',
      });
      if (!check.valid) {
        setFormError(check.error || '');
        return;
      }
      if (address.trim().length < 3) {
        setFormError('Weka IP au Cloud DDNS ya kifaa (mfano: 192.168.88.1) kabla ya kuendelea.');
        return;
      }
      const portNum = Number(apiPort);
      if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
        setFormError('Weka namba sahihi ya port (mfano: 8729 kwa API-SSL au 443 kwa HTTPS).');
        return;
      }
      setSetupStep(3);
      return;
    }
    if (setupStep === 3) {
      const check = validateDeviceSetupStep({
        step: 3,
        kind: 'router',
        serialNumber,
        deviceName: name,
        deviceLocation: location,
        existingSerials: serialPool,
        lang: 'sw',
      });
      if (!check.valid) {
        setFormError(check.error || '');
        return;
      }
      setSetupStep(4);
    }
  }

  async function handleAddRouter(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setFormNotice('');

    if (setupStep < 4) {
      handleRouterNextStep();
      return;
    }

    const cleanSerial = normalizeSerialNumber(serialNumber);
    const stepCheck = validateDeviceSetupStep({
      step: 4,
      kind: 'router',
      serialNumber: cleanSerial,
      deviceName: name,
      deviceLocation: location,
      existingSerials: allRoutersCombined.map((r) => r.serialNumber),
      setupConfirmed,
      lang: 'sw',
    });
    if (!stepCheck.valid) {
      setFormError(stepCheck.error || 'Kamilisha hatua zote za setup kwanza.');
      return;
    }
    if (address.trim().length < 3) {
      setFormError('Weka anwani ya IP/DDNS ya kifaa.');
      return;
    }
    const portNum = Number(apiPort);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      setFormError('Weka namba sahihi ya port (mfano: 8729 kwa API-SSL au 443 kwa HTTPS).');
      return;
    }

    if (isPlatformOwner && targetOwnerId !== 'self') {
      try {
        const res = await fetch(`/api/owner/resellers/${encodeURIComponent(targetOwnerId)}/devices`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {}),
          },
          body: JSON.stringify({
            kind: 'router',
            name: name.trim(),
            deviceType,
            serialNumber: cleanSerial,
            location: location.trim(),
            address: address.trim(),
            apiPort: portNum,
            useTls,
            username: username.trim() || 'bandolink-api',
            routerOsVersion,
            hotspotInterface: hotspotInterface.trim() || 'bridge-hotspot',
            hotspotSubnet: hotspotSubnet.trim() || '10.5.50.0/24',
            captiveLoginUrl: `${portalOrigin}/portal?reseller=${encodeURIComponent(targetOwnerId)}&sn=${cleanSerial}`,
            wireguardEnabled,
            wireguardIp: wireguardEnabled ? wireguardIp.trim() || '10.88.0.20/24' : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.device) {
          setFormError(data?.message || 'Imeshindwa kuhifadhi router ya mteja.');
          return;
        }
        await loadOwnerResellers();
        setSelectedRouterId(data.device.id);
        setName('');
        setSerialNumber('');
        setLocation('');
        setAddress('');
        setSetupConfirmed(false);
        setSetupStep(1);
        setFormNotice(
          `Router "${data.device.name}" (SN: ${data.device.serialNumber}) imeongezwa kwenye akaunti ya ${data.reseller?.businessName || 'mteja'}!`
        );
      } catch {
        setFormError('Tatizo la mtandao wakati wa kuhifadhi kifaa cha mteja.');
      }
      return;
    }

    const created = await addRouter({
      name: name.trim(),
      deviceType,
      serialNumber: cleanSerial,
      location: location.trim(),
      address: address.trim(),
      apiPort: portNum,
      useTls,
      username: username.trim() || 'bandolink-api',
      routerOsVersion,
      hotspotInterface: hotspotInterface.trim() || 'bridge-hotspot',
      hotspotSubnet: hotspotSubnet.trim() || '10.5.50.0/24',
      captiveLoginUrl: captiveLoginUrl.trim() || settings.captiveLoginUrl,
      radiusSecretHint: 'BL-RAD-••••',
      wireguardEnabled,
      wireguardIp: wireguardEnabled ? wireguardIp.trim() || '10.88.0.20/24' : undefined,
      status: 'Configured',
    });

    setSelectedRouterId(created.id);
    setName('');
    setSerialNumber('');
    setLocation('');
    setAddress('');
    setSetupConfirmed(false);
    setSetupStep(1);
    setFormNotice(
      `Setup imekamilika! "${created.name}" (SN: ${created.serialNumber}) imeunganishwa — pakua skripti ya .rsc au WireGuard VPN kulia/chini.`
    );
  }

  async function handleDeleteClientRouter(resellerId: string, deviceId: string) {
    try {
      const res = await fetch(
        `/api/owner/resellers/${encodeURIComponent(resellerId)}/devices/router/${encodeURIComponent(deviceId)}`,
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

  async function handleInspectSelected() {
    if (!selectedRouter) return;
    setInspecting(true);
    setInspectResult(null);
    try {
      const res = await fetch('/api/mikrotik/inspect', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          address: selectedRouter.address,
          port: selectedRouter.apiPort,
          useTls: selectedRouter.useTls,
        }),
      });
      const data = await res.json();
      if (data.success && data.result) {
        const result = data.result as MikrotikInspectResult;
        setInspectResult(result);
        if (result.reachable) {
          await updateRouter(selectedRouter.id, {
            status: 'Online',
            ...(result.certFingerprint ? { certFingerprint: result.certFingerprint } : {}),
          });
        }
      } else {
        setInspectResult({
          reachable: false,
          mode: 'live-tls',
          address: selectedRouter.address,
          port: selectedRouter.apiPort,
          message: data.message || 'Haikuweza kukagua kifaa.',
        });
      }
    } catch {
      setInspectResult({
        reachable: false,
        mode: 'live-tls',
        address: selectedRouter.address,
        port: selectedRouter.apiPort,
        message: 'Hitilafu ya mtandao wakati wa kuwasiliana na server ya ukaguzi.',
      });
    } finally {
      setInspecting(false);
    }
  }

  function getActiveScriptContent() {
    if (scriptView === 'wireguard') return generatedWireguard;
    if (scriptView === 'loginHtml') return generatedHtml;
    return generatedConfig;
  }

  function handleCopyCode() {
    void navigator.clipboard.writeText(getActiveScriptContent());
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  function handleDownloadFile() {
    const content = getActiveScriptContent();
    const dt = selectedRouter?.deviceType || 'MikroTik RouterOS';
    const ext = dt === 'MikroTik RouterOS' ? 'rsc' : dt === 'OpenWrt / CoovaChilli' ? 'conf' : 'txt';
    const snSlug = (selectedRouter?.serialNumber || selectedRouter?.id || 'gateway').toLowerCase();
    const filename =
      scriptView === 'wireguard'
        ? `bandolink-wireguard-${snSlug}.rsc`
        : scriptView === 'rsc'
          ? `bandolink-${snSlug}.${ext}`
          : 'login.html';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {isPlatformOwner ? (
        <section className="bg-emerald-950 text-emerald-50 border border-emerald-800 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-emerald-300">
              Mmiliki Mkuu wa Mfumo · MikroTik &amp; Gateways Zisizo na Kikomo
            </p>
            <p className="text-xs text-emerald-100/90 mt-0.5">
              Unaweza kuongeza MikroTik nyingi kadri unavyotaka — za kwako mwenyewe au za wateja/resellers wako ({routers.length} zako · {clientRouters.length} za wateja).
            </p>
          </div>
          <span className="text-xs font-mono font-semibold bg-emerald-900/90 border border-emerald-700 px-3 py-1.5 rounded-lg text-emerald-200">
            Jumla: {allRoutersCombined.length} (Unlimited)
          </span>
        </section>
      ) : null}

      {/* Universal Serial Number Device Recognition Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              Tambua Kifaa Chochote kwa Serial Number
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Ingiza Serial Number ya MikroTik yoyote, OpenWrt, pfSense, UniFi, Omada, Ruijie au Access Point yoyote kuthibitisha utambulisho wake na URL yake ya Captive Portal.
            </p>
          </div>

          <form onSubmit={handleSerialIdentify} className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto" noValidate>
            <label htmlFor="serial-lookup" className="sr-only">
              Serial Number ya Kifaa
            </label>
            <input
              id="serial-lookup"
              type="text"
              value={serialLookupInput}
              onChange={(e) => setSerialLookupInput(e.target.value.toUpperCase())}
              placeholder="Mfano: HE808492A1B au EAP-225O4412"
              className="px-3.5 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg sm:w-72 focus:outline-none focus:border-emerald-700"
            />
            <button
              type="submit"
              disabled={lookupBusy}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lookupBusy ? 'Inatambua...' : 'Tambua Serial'}</span>
            </button>
          </form>
        </div>

        {serialLookupError ? (
          <p role="alert" className="mt-3 text-xs font-medium text-red-700">
            {serialLookupError}
          </p>
        ) : null}

        {identifiedResult ? (
          <div
            role="status"
            className={`mt-4 p-4 rounded-lg border text-xs flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              identifiedResult.local.found
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          >
            <div className="space-y-1">
              <p className="font-semibold">
                {identifiedResult.local.found
                  ? `Kifaa Kimetambuliwa (${identifiedResult.local.kind === 'router' ? 'Gateway / Router' : 'Access Point'}) — SN: ${identifiedResult.local.serialNumber}`
                  : `Serial Number Mpya: ${identifiedResult.local.serialNumber} · ${identifiedResult.local.hardwareHint.detectedVendor}`}
              </p>
              <p className="text-slate-700">{identifiedResult.local.hardwareHint.summary}</p>
              <p className="font-mono text-[11px] text-slate-600 break-all">
                Portal URL: {identifiedResult.portalUrl}
                {identifiedResult.lastSeenAt ? ` · Check-in ya mwisho: ${identifiedResult.lastSeenAt}` : ''}
              </p>
            </div>

            {!identifiedResult.local.found ? (
              <button
                type="button"
                onClick={handlePrefillFromSerial}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Jaza Fomu ya Usajili
              </button>
            ) : null}
          </div>
        ) : null}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Add Universal Gateway / MikroTik Router Step-by-Step Setup */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-950">Sajili MikroTik / Gateway (Setup &amp; Step)</h2>
            <span className="text-xs font-mono font-semibold text-emerald-700">
              Hatua {setupStep}/4
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Fuata hatua 4 za setup kuunganisha MikroTik (v6/v7), OpenWrt, pfSense, au Gateway yoyote ya RADIUS.
          </p>

          {/* Stepper Bar */}
          <div className="mt-4 grid grid-cols-4 gap-1.5" role="list" aria-label="Hatua za setup ya router">
            {routerWizardSteps.map((st) => {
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

          <form onSubmit={handleAddRouter} className="mt-5 space-y-3.5" noValidate>
            {setupStep === 1 ? (
              <>
                {isPlatformOwner ? (
                  <div>
                    <label htmlFor="rtr-owner-scope" className="block text-xs font-medium text-slate-700 mb-1">
                      Kifaa hiki ni cha nani? (Umiliki)
                    </label>
                    <select
                      id="rtr-owner-scope"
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
                  <label htmlFor="rtr-type" className="block text-xs font-medium text-slate-700 mb-1">
                    Hatua 1: Aina ya Kifaa (Gateway / NAS)
                  </label>
                  <select
                    id="rtr-type"
                    value={deviceType}
                    onChange={(e) => {
                      const nextType = e.target.value as GatewayDeviceType;
                      setDeviceType(nextType);
                      if (nextType === 'MikroTik RouterOS') {
                        setApiPort(useTls ? '8729' : '8728');
                      } else {
                        setApiPort(useTls ? '443' : '80');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  >
                    {GATEWAY_DEVICE_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="rtr-os" className="block text-xs font-medium text-slate-700 mb-1">
                    Toleo la Mfumo (RouterOS / OS)
                  </label>
                  <select
                    id="rtr-os"
                    value={routerOsVersion}
                    onChange={(e) => setRouterOsVersion(e.target.value as 'v7' | 'v6')}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  >
                    <option value="v7">RouterOS v7 / Kisasa</option>
                    <option value="v6">RouterOS v6 (Legacy)</option>
                  </select>
                </div>
              </>
            ) : null}

            {setupStep === 2 ? (
              <>
                <div>
                  <label htmlFor="rtr-serial" className="block text-xs font-medium text-slate-700 mb-1">
                    Hatua 2: Serial Number ya Kifaa (Utambulisho Mkuu / NAS-ID)
                  </label>
                  <input
                    id="rtr-serial"
                    type="text"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value.toUpperCase())}
                    placeholder="Mfano: HE808492A1B au OWRT-9988-TZ1"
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

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label htmlFor="rtr-addr" className="block text-xs font-medium text-slate-700 mb-1">
                      IP / Cloud DDNS
                    </label>
                    <input
                      id="rtr-addr"
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="192.168.88.1 au xxxx.sn.mynetname.net"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="rtr-port" className="block text-xs font-medium text-slate-700 mb-1">
                      API / Web Port
                    </label>
                    <input
                      id="rtr-port"
                      type="number"
                      value={apiPort}
                      onChange={(e) => setApiPort(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useTls}
                    onChange={(e) => {
                      setUseTls(e.target.checked);
                      if (deviceType === 'MikroTik RouterOS') {
                        setApiPort(e.target.checked ? '8729' : '8728');
                      } else {
                        setApiPort(e.target.checked ? '443' : '80');
                      }
                    }}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  <span>Tumia muunganisho uliosimbwa kwa TLS (API-SSL / HTTPS)</span>
                </label>
              </>
            ) : null}

            {setupStep === 3 ? (
              <>
                <div>
                  <label htmlFor="rtr-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Hatua 3: Jina la Kifaa / Tawi
                  </label>
                  <input
                    id="rtr-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Mfano: MikroTik hEX — Kariakoo"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label htmlFor="rtr-loc" className="block text-xs font-medium text-slate-700 mb-1">
                    Eneo / Tawi
                  </label>
                  <input
                    id="rtr-loc"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Mfano: Kariakoo Mtaa wa Aggrey"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="rtr-iface" className="block text-xs font-medium text-slate-700 mb-1">
                      Hotspot Interface
                    </label>
                    <input
                      id="rtr-iface"
                      type="text"
                      value={hotspotInterface}
                      onChange={(e) => setHotspotInterface(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="rtr-subnet" className="block text-xs font-medium text-slate-700 mb-1">
                      Hotspot Subnet
                    </label>
                    <input
                      id="rtr-subnet"
                      type="text"
                      value={hotspotSubnet}
                      onChange={(e) => setHotspotSubnet(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="rtr-user" className="block text-xs font-medium text-slate-700 mb-1">
                      API / Admin User
                    </label>
                    <input
                      id="rtr-user"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="rtr-login-url" className="block text-xs font-medium text-slate-700 mb-1">
                      Captive Login URL
                    </label>
                    <input
                      id="rtr-login-url"
                      type="text"
                      value={captiveLoginUrl}
                      onChange={(e) => setCaptiveLoginUrl(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wireguardEnabled}
                      onChange={(e) => setWireguardEnabled(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-700"
                    />
                    <span>Unganisha kwa WireGuard Cloud VPN (bila Public IP)</span>
                  </label>
                  {wireguardEnabled ? (
                    <div>
                      <label htmlFor="rtr-wg-ip" className="block text-[11px] font-medium text-slate-600 mb-1">
                        WireGuard Tunnel IP
                      </label>
                      <input
                        id="rtr-wg-ip"
                        type="text"
                        value={wireguardIp}
                        onChange={(e) => setWireguardIp(e.target.value)}
                        placeholder="10.88.0.20/24"
                        className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                  ) : null}
                </div>
              </>
            ) : null}

            {setupStep === 4 ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  <p className="font-semibold text-slate-900">Hatua 4: Kagua Setup &amp; Thibitisha Kifaa</p>
                  <p className="text-slate-700">
                    <strong>{name}</strong> · {deviceType} ({routerOsVersion})
                  </p>
                  <p className="font-mono text-emerald-800">
                    SN: {normalizeSerialNumber(serialNumber)} · {address}:{apiPort}
                  </p>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-900 text-slate-100 text-xs space-y-1.5">
                  <p className="font-semibold text-emerald-400">Hatua za Setup Baada ya Kuhifadhi:</p>
                  {routerSetupChecklist.map((stepLine) => (
                    <p key={stepLine} className="text-slate-300 leading-relaxed">
                      {stepLine}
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
                    Nimethibitisha Serial Number ni sahihi na nitabandika skripti ya setup kwenye router baada ya kuhifadhi.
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
                  onClick={handleRouterNextStep}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer"
                >
                  <span>
                    {setupStep === 1
                      ? 'Hatua 2: Serial & IP'
                      : setupStep === 2
                        ? 'Hatua 3: Mtandao & VPN'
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
                  <span>Kamilisha Setup &amp; Hifadhi</span>
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Registered Gateways List & Live TLS Test */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-950">MikroTik &amp; Gateways Zilizosajiliwa</h2>
              <p className="text-xs text-slate-500">Kila kifaa kinatambuliwa na BandoLink.net kwa Serial Number yake</p>
            </div>
            <span className="text-xs font-mono text-slate-600 tabular-nums">{routers.length} vifaa</span>
          </div>

          <div className="divide-y divide-slate-100">
            {routers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Bado haujasajili kifaa chochote. Tumia fomu kushoto kuongeza MikroTik au Gateway yako ya kwanza.
              </div>
            ) : (
              routers.map((rtr) => {
                const isSelected = selectedRouter?.id === rtr.id;
                const dt = rtr.deviceType || 'MikroTik RouterOS';
                return (
                  <div
                    key={rtr.id}
                    className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                      isSelected ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRouterId(rtr.id);
                        setInspectResult(null);
                      }}
                      className="text-left flex-1 cursor-pointer min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-slate-950">{rtr.name}</span>
                        <span className="text-xs text-slate-500">· {dt}</span>
                        {isPlatformOwner ? (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            Za Kwangu
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs font-mono text-emerald-800">
                        SN: {rtr.serialNumber}
                        {rtr.wireguardEnabled && rtr.wireguardIp ? ` · WG: ${rtr.wireguardIp}` : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {rtr.location} · <span className="font-mono">{rtr.address}:{rtr.apiPort}</span> · Interface:{' '}
                        <span className="font-mono">{rtr.hotspotInterface}</span>
                      </p>
                      {rtr.certFingerprint ? (
                        <p className="mt-1 text-[11px] font-mono text-slate-400 truncate max-w-md">
                          TLS: {rtr.certFingerprint}
                        </p>
                      ) : null}
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          rtr.status === 'Online'
                            ? 'text-emerald-700'
                            : rtr.status === 'Configured'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }`}
                      >
                        {rtr.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRouterId(rtr.id);
                          setInspectResult(null);
                        }}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {isSelected ? 'Imechaguliwa' : 'Chagua'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Futa kifaa ${rtr.name}`}
                        onClick={() => deleteRouter(rtr.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {isPlatformOwner && clientRouters.length > 0 ? (
            <div className="border-t border-slate-200">
              <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  MikroTik za Wateja / Resellers ({clientRouters.length})
                </span>
                <span className="text-[11px] text-slate-500">Zinasimamiwa chini ya udhibiti wako</span>
              </div>
              <div className="divide-y divide-slate-100">
                {clientRouters.map((rtr) => {
                  const isSelected = selectedRouter?.id === rtr.id;
                  return (
                    <div
                      key={`${rtr._resellerId}-${rtr.id}`}
                      className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isSelected ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRouterId(rtr.id);
                          setInspectResult(null);
                        }}
                        className="text-left flex-1 cursor-pointer min-w-0"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-950 text-sm">{rtr.name}</span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">
                            Mteja: {rtr._clientBusiness}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-mono text-emerald-800">
                          SN: {rtr.serialNumber} · {rtr.address}:{rtr.apiPort}
                        </p>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRouterId(rtr.id);
                            setInspectResult(null);
                          }}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {isSelected ? 'Imechaguliwa' : 'Skripti (.rsc)'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Futa router ya mteja ${rtr.name}`}
                          onClick={() => void handleDeleteClientRouter(rtr._resellerId, rtr.id)}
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

          {selectedRouter ? (
            <div className="p-5 bg-slate-50 border-t border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    Ukaguzi wa Moja kwa Moja: {selectedRouter.name} ({selectedRouter.serialNumber})
                  </p>
                  <p className="text-xs text-slate-500">
                    Pima kama port ({selectedRouter.apiPort}) na cheti cha TLS vinapatikana mtandaoni
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleInspectSelected}
                  disabled={inspecting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>{inspecting ? 'Inakagua...' : 'Pima Muunganisho / TLS'}</span>
                </button>
              </div>

              {inspectResult ? (
                <div
                  role="status"
                  className={`p-4 rounded-lg border text-xs space-y-2 ${
                    inspectResult.reachable
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-amber-50 border-amber-200 text-amber-950'
                  }`}
                >
                  <p className="font-semibold">{inspectResult.message}</p>
                  {inspectResult.certFingerprint ? (
                    <p className="font-mono break-all">Fingerprint: {inspectResult.certFingerprint}</p>
                  ) : null}
                  {inspectResult.checklist && inspectResult.checklist.length > 0 ? (
                    <ul className="list-disc pl-4 space-y-1 text-amber-900">
                      {inspectResult.checklist.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>

      {/* Auto-Config Script & Captive login.html Generator */}
      {selectedRouter ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Terminal className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-950 truncate">
                  Usanidi wa {selectedRouter.deviceType || 'MikroTik RouterOS'} — {selectedRouter.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Inaunganisha Serial Number <span className="font-mono text-slate-800">{selectedRouter.serialNumber}</span> kama NAS-Identifier na kwenye Captive Portal URL
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setScriptView('rsc')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                    scriptView === 'rsc' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {selectedConfigLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setScriptView('wireguard')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                    scriptView === 'wireguard' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  WireGuard VPN (.rsc)
                </button>
                <button
                  type="button"
                  onClick={() => setScriptView('loginHtml')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                    scriptView === 'loginHtml' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Captive login.html
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Imenakiliwa' : 'Nakili'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadFile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pakua Faili</span>
              </button>
            </div>
          </div>

          {scriptView === 'rsc' ? (
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
              <label htmlFor="rsc-secret" className="text-xs font-medium text-slate-700 whitespace-nowrap">
                RADIUS Secret ya Usanidi (haihifadhiwi wingu):
              </label>
              <input
                id="rsc-secret"
                type="text"
                value={radiusSecretInput}
                onChange={(e) => setRadiusSecretInput(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md max-w-xs w-full focus:outline-none focus:border-emerald-700"
              />
            </div>
          ) : scriptView === 'wireguard' ? (
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              Inaunda tunnel ya <span className="font-mono text-slate-900">wg-bandolink</span> (RouterOS v7) bila kuhitaji Public IP au Port Forwarding — bandika kwenye WinBox Terminal.
            </div>
          ) : null}

          <pre className="p-6 bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto max-h-[420px]">
            {getActiveScriptContent()}
          </pre>
        </section>
      ) : null}
    </div>
  );
}
