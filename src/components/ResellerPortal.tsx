import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Package,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  Router,
  Search,
  ShieldAlert,
  Terminal,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  detectHardwareBySerialPrefix,
  formatTzs,
  GATEWAY_DEVICE_TYPES,
  generateCaptiveLoginHtml,
  generateGatewayConfig,
  generateWireguardOnboardScript,
  getVendorApGuide,
  normalizeSerialNumber,
  SUBSCRIPTION_TIERS,
} from '../lib/hotspotEngine';
import { buildResellerDailyRevenueSeries, isLiveConnectedSession } from '../lib/resellerEngine';
import type {
  ApPortalMode,
  ApVendor,
  GatewayDeviceType,
  HotspotPlan,
  ResellerAccount,
  ResellerRole,
  SerialHardwareHint,
  SubscriptionTier,
} from '../lib/types';

const AP_VENDORS: ApVendor[] = [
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

function getRoleLabelSw(role: ResellerRole): string {
  if (role === 'Billing Operator') return 'Mfumo wa Bill Pekee';
  if (role === 'WiFi Operator') return 'Mmiliki wa Wi-Fi';
  return 'Wakala wa Vocha';
}

interface ResellerPortalProps {
  onNavigate: (path: string) => void;
  defaultRole?: ResellerRole;
  defaultAuthMode?: 'login' | 'register';
}

type ResellerTab = 'overview' | 'plans' | 'vouchers' | 'devices' | 'billing';

export function ResellerPortal({ onNavigate, defaultRole, defaultAuthMode }: ResellerPortalProps) {
  const [reseller, setReseller] = useState<ResellerAccount | null>(null);
  const [authToken, setAuthToken] = useState<string>('');
  const [checkingSession, setCheckingSession] = useState(true);

  const [authMode, setAuthMode] = useState<'login' | 'register'>(defaultAuthMode || 'login');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [regRole, setRegRole] = useState<ResellerRole>(defaultRole || 'WiFi Operator');
  const [regFullName, setRegFullName] = useState('');
  const [regBusinessName, setRegBusinessName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regTier, setRegTier] = useState<SubscriptionTier>('Standard');

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<ResellerTab>('overview');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [copiedPortalUrl, setCopiedPortalUrl] = useState(false);

  // Plan editor state
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planName, setPlanName] = useState('');
  const [planDurationLabel, setPlanDurationLabel] = useState('Saa 24');
  const [planDurationMinutes, setPlanDurationMinutes] = useState(1440);
  const [planPriceTzs, setPlanPriceTzs] = useState(1000);
  const [planSpeedLimit, setPlanSpeedLimit] = useState('8M/8M');
  const [planMaxDevices, setPlanMaxDevices] = useState(1);
  const [planBusy, setPlanBusy] = useState(false);

  // Voucher generator state
  const [voucherPlanId, setVoucherPlanId] = useState('');
  const [voucherCount, setVoucherCount] = useState(5);
  const [voucherPrefix, setVoucherPrefix] = useState('BL');
  const [voucherBusy, setVoucherBusy] = useState(false);

  // Device link, serial identification & setup state
  const [deviceKind, setDeviceKind] = useState<'router' | 'ap'>('router');
  const [deviceName, setDeviceName] = useState('');
  const [deviceSerial, setDeviceSerial] = useState('');
  const [deviceLocation, setDeviceLocation] = useState('');
  const [routerDeviceType, setRouterDeviceType] = useState<GatewayDeviceType>('MikroTik RouterOS');
  const [routerOsVersion, setRouterOsVersion] = useState<'v7' | 'v6'>('v7');
  const [routerAddress, setRouterAddress] = useState('192.168.88.1');
  const [routerHotspotInterface, setRouterHotspotInterface] = useState('bridge-hotspot');
  const [routerHotspotSubnet, setRouterHotspotSubnet] = useState('10.5.50.0/24');
  const [routerWireguardEnabled, setRouterWireguardEnabled] = useState(true);
  const [apVendor, setApVendor] = useState<ApVendor>('Ubiquiti UniFi');
  const [apModel, setApModel] = useState('');
  const [apPortalMode, setApPortalMode] = useState<ApPortalMode>('Standalone Captive Portal');
  const [apVlanId, setApVlanId] = useState(0);
  const [apMacAddress, setApMacAddress] = useState('');
  const [serialLookupBusy, setSerialLookupBusy] = useState(false);
  const [serialLookupNote, setSerialLookupNote] = useState<{
    hint: SerialHardwareHint;
    registered: boolean;
    lastSeenAt?: string;
  } | null>(null);
  const [selectedSetupTarget, setSelectedSetupTarget] = useState<{ kind: 'router' | 'ap'; id: string } | null>(null);
  const [setupScriptMode, setSetupScriptMode] = useState<'gateway' | 'wireguard' | 'loginhtml'>('gateway');
  const [copiedSetupArtifact, setCopiedSetupArtifact] = useState('');
  const [checkinBusy, setCheckinBusy] = useState(false);
  const [deviceBusy, setDeviceBusy] = useState(false);

  const [setBizName, setSetBizName] = useState('');
  const [setWifiSsid, setSetWifiSsid] = useState('');
  const [setSupportPhone, setSetSupportPhone] = useState('');
  const [setWelcomeMsg, setSetWelcomeMsg] = useState('');
  const [settingsBusy, setSettingsBusy] = useState(false);

  // Subscription billing state
  const [payTier, setPayTier] = useState<SubscriptionTier>('Standard');
  const [payMonths, setPayMonths] = useState(1);
  const [payPhone, setPayPhone] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  const authHeaders = useCallback(
    (extra: Record<string, string> = {}): Record<string, string> => ({
      ...extra,
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const syncFormFieldsFromReseller = useCallback((acc: ResellerAccount) => {
    setSetBizName(acc.settings.businessName || acc.businessName);
    setSetWifiSsid(acc.settings.wifiSsid || '');
    setSetSupportPhone(acc.settings.supportPhone || acc.phone);
    setSetWelcomeMsg(acc.settings.welcomeMessage || '');
    setPayTier(acc.subscription.tier);
    setPayPhone((prev) => prev || acc.phone);
    setVoucherPlanId((prev) => (prev && acc.plans.some((p) => p.id === prev) ? prev : acc.plans[0]?.id || ''));
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch('/api/resellers/session', {
        credentials: 'same-origin',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (res.ok && data?.authenticated && data?.reseller) {
        setReseller(data.reseller);
        syncFormFieldsFromReseller(data.reseller);
      } else {
        setReseller(null);
      }
    } catch {
      // keep existing UI state on transient offline glitch
    } finally {
      setCheckingSession(false);
    }
  }, [authHeaders, syncFormFieldsFromReseller]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  // Live poll every 6s while logged in so live earnings & connected Wi-Fi users update automatically
  useEffect(() => {
    if (!reseller) return;
    const timer = window.setInterval(() => {
      void refreshSession();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [refreshSession, reseller]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const mode = params.get('mode');
      const role = params.get('role');
      const tier = params.get('tier');
      if (mode === 'register') setAuthMode('register');
      else if (mode === 'login') setAuthMode('login');
      else if (defaultAuthMode) setAuthMode(defaultAuthMode);
      if (role === 'billing') setRegRole('Billing Operator');
      else if (role === 'wifi' || role === 'operator') setRegRole('WiFi Operator');
      else if (defaultRole) setRegRole(defaultRole);
      if (tier === 'Pro') setRegTier('Pro');
    } catch {
      // ignore query errors
    }
  }, [defaultAuthMode, defaultRole]);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/resellers/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: loginIdentifier.trim(), password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data?.reseller) {
        setAuthError(data?.message || 'Imeshindwa kuingia. Hakikisha email/simu na nenosiri.');
        return;
      }
      if (data.token) setAuthToken(String(data.token));
      setReseller(data.reseller);
      syncFormFieldsFromReseller(data.reseller);
      setLoginPassword('');
      setNotice(`Karibu tena, ${data.reseller.businessName}! Data zako zote zimepatikana.`);
    } catch {
      setAuthError('Tatizo la mtandao. Jaribu tena.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/resellers/register', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: regFullName.trim(),
          businessName: regBusinessName.trim(),
          role: regRole,
          phone: regPhone.trim(),
          email: regEmail.trim(),
          password: regPassword,
          selectedTier: regTier,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.reseller) {
        setAuthError(data?.message || 'Imeshindwa kusajili akaunti.');
        return;
      }
      if (data.token) setAuthToken(String(data.token));
      setReseller(data.reseller);
      syncFormFieldsFromReseller(data.reseller);
      setRegPassword('');
      setNotice(
        `Akaunti ya ${data.reseller.businessName} imefunguliwa na siku 7 za majaribio! Data zako zinahifadhiwa moja kwa moja.`
      );
    } catch {
      setAuthError('Tatizo la mtandao. Jaribu tena.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    try {
      await fetch('/api/resellers/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
      });
    } catch {
      // ignore network error
    }
    setAuthToken('');
    setReseller(null);
    setNotice('');
    setActionError('');
  }

  const metrics = reseller?.metrics;
  const isSuspended = metrics?.effectiveStatus === 'Suspended';
  const isExpired = metrics?.effectiveStatus === 'Expired';
  const isBlocked = Boolean(isSuspended || isExpired);

  const primarySerial = reseller?.routers[0]?.serialNumber || reseller?.accessPoints[0]?.serialNumber || '';
  const dedicatedPortalPath = reseller
    ? primarySerial
      ? `/portal?reseller=${encodeURIComponent(reseller.id)}&sn=${encodeURIComponent(primarySerial)}`
      : `/portal?reseller=${encodeURIComponent(reseller.id)}`
    : '/portal';
  const dedicatedPortalUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${dedicatedPortalPath}` : dedicatedPortalPath;

  const liveSessions = useMemo(
    () => (reseller?.sessions || []).filter((s) => isLiveConnectedSession(s)),
    [reseller?.sessions]
  );

  const revenueSeries = useMemo(
    () => (reseller ? buildResellerDailyRevenueSeries(reseller, 7) : []),
    [reseller]
  );

  async function savePlansList(nextPlans: HotspotPlan[], successMsg: string) {
    setActionError('');
    setPlanBusy(true);
    try {
      const res = await fetch('/api/resellers/plans', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ plans: nextPlans }),
      });
      const data = await res.json();
      if (!res.ok || !data?.reseller) {
        setActionError(data?.message || 'Imeshindwa kuhifadhi vifurushi.');
        return false;
      }
      setReseller(data.reseller);
      setNotice(successMsg);
      return true;
    } catch {
      setActionError('Tatizo la mtandao wakati wa kuhifadhi vifurushi.');
      return false;
    } finally {
      setPlanBusy(false);
    }
  }

  async function handlePlanSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reseller) return;
    if (planName.trim().length < 2 || planPriceTzs < 50 || planDurationMinutes < 5) {
      setActionError('Weka jina la kifurushi, muda (dakika >= 5), na bei (>= TZS 50).');
      return;
    }
    const nowIso = new Date().toISOString();
    const id = editingPlanId || `plan-${Date.now().toString(36)}`;
    const nextPlan: HotspotPlan = {
      id,
      name: planName.trim(),
      serviceType: 'Hotspot',
      durationMinutes: Math.round(planDurationMinutes),
      durationLabel: planDurationLabel.trim() || `${Math.round(planDurationMinutes)} dk`,
      priceTzs: Math.round(planPriceTzs),
      speedLimit: planSpeedLimit.trim() || '6M/6M',
      maxDevices: Math.max(1, Math.round(planMaxDevices || 1)),
      active: true,
      ownerId: reseller.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const nextList = editingPlanId
      ? reseller.plans.map((p) => (p.id === editingPlanId ? nextPlan : p))
      : [...reseller.plans, nextPlan];

    const ok = await savePlansList(
      nextList,
      editingPlanId ? `Kifurushi "${nextPlan.name}" kimesasishwa.` : `Kifurushi "${nextPlan.name}" kimeongezwa.`
    );
    if (ok) {
      setEditingPlanId(null);
      setPlanName('');
      setPlanDurationLabel('Saa 24');
      setPlanDurationMinutes(1440);
      setPlanPriceTzs(1000);
      setPlanSpeedLimit('8M/8M');
      setPlanMaxDevices(1);
    }
  }

  async function handleGenerateVouchers(e: React.FormEvent) {
    e.preventDefault();
    if (!reseller) return;
    setActionError('');
    setVoucherBusy(true);
    try {
      const res = await fetch('/api/resellers/vouchers', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          planId: voucherPlanId || reseller.plans[0]?.id,
          count: voucherCount,
          prefix: voucherPrefix,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.reseller) {
        setActionError(data?.message || 'Imeshindwa kutengeneza vocha.');
        return;
      }
      setReseller(data.reseller);
      setNotice(`Vocha mpya ${data.created?.length || voucherCount} zimetengenezwa tayari kwa kuuza au kuprint.`);
    } catch {
      setActionError('Tatizo la mtandao wakati wa kutengeneza vocha.');
    } finally {
      setVoucherBusy(false);
    }
  }

  async function handleDeleteVoucher(voucherId: string) {
    setActionError('');
    try {
      const res = await fetch(`/api/resellers/vouchers/${encodeURIComponent(voucherId)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (res.ok && data?.reseller) {
        setReseller(data.reseller);
      } else {
        setActionError(data?.message || 'Imeshindwa kufuta vocha.');
      }
    } catch {
      setActionError('Tatizo la mtandao.');
    }
  }

  async function handleIdentifySerial() {
    const cleanSn = normalizeSerialNumber(deviceSerial);
    if (cleanSn.length < 4) {
      setActionError('Weka Serial Number ya angalau herufi au namba 4 kuitambua.');
      return;
    }
    setActionError('');
    setSerialLookupBusy(true);
    try {
      const res = await fetch(`/api/devices/identify?sn=${encodeURIComponent(cleanSn)}`);
      const data = await res.json();
      if (!res.ok || !data?.hardwareHint) {
        setActionError(data?.message || 'Imeshindwa kutambua Serial Number.');
        return;
      }
      const hint = data.hardwareHint as SerialHardwareHint;
      setSerialLookupNote({
        hint,
        registered: Boolean(data.registered),
        lastSeenAt: data.lastCheckin?.lastSeenAt,
      });
      setRouterDeviceType(hint.suggestedDeviceType);
      setApVendor(hint.suggestedApVendor);
      if (!apModel.trim()) setApModel(hint.detectedVendor);
      if (!deviceName.trim()) {
        setDeviceName(
          deviceKind === 'router' ? `${hint.detectedVendor} (${cleanSn.slice(-4)})` : `AP ${hint.suggestedApVendor} (${cleanSn.slice(-4)})`
        );
      }
    } catch {
      setActionError('Tatizo la mtandao wakati wa kutambua Serial Number.');
    } finally {
      setSerialLookupBusy(false);
    }
  }

  async function handleTestSerialCheckin(serialNumber: string) {
    setActionError('');
    setCheckinBusy(true);
    try {
      const res = await fetch(`/api/devices/checkin?sn=${encodeURIComponent(serialNumber)}`);
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setActionError(data?.message || 'Imeshindwa kuthibitisha Check-In ya Serial Number.');
        return;
      }
      await refreshSession();
      setNotice(`Serial Number ${data.serialNumber} imethibitishwa hewani (Online) na kuunganishwa na Portal.`);
    } catch {
      setActionError('Tatizo la mtandao wakati wa kuthibitisha Check-In.');
    } finally {
      setCheckinBusy(false);
    }
  }

  async function handleAddDevice(e: React.FormEvent) {
    e.preventDefault();
    setActionError('');
    setDeviceBusy(true);
    try {
      const payload =
        deviceKind === 'router'
          ? {
              kind: 'router',
              name: deviceName.trim(),
              serialNumber: deviceSerial.trim(),
              location: deviceLocation.trim(),
              deviceType: routerDeviceType,
              routerOsVersion,
              address: routerAddress.trim(),
              hotspotInterface: routerHotspotInterface.trim(),
              hotspotSubnet: routerHotspotSubnet.trim(),
              wireguardEnabled: routerWireguardEnabled,
            }
          : {
              kind: 'ap',
              name: deviceName.trim(),
              serialNumber: deviceSerial.trim(),
              location: deviceLocation.trim(),
              vendor: apVendor,
              model: apModel.trim(),
              portalMode: apPortalMode,
              vlanId: apVlanId,
              macAddress: apMacAddress.trim(),
              ssid: setWifiSsid.trim(),
            };

      const res = await fetch('/api/resellers/devices', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.reseller) {
        setActionError(data?.message || 'Imeshindwa kusajili kifaa.');
        return;
      }
      setReseller(data.reseller);
      if (data.device?.id) {
        setSelectedSetupTarget({
          kind: data.deviceKind === 'ap' ? 'ap' : 'router',
          id: data.device.id,
        });
      }
      setDeviceName('');
      setDeviceSerial('');
      setDeviceLocation('');
      setApModel('');
      setApMacAddress('');
      setSerialLookupNote(null);
      setNotice('Kifaa kimeunganishwa kwa Serial Number! Setup kamili ya mfumo iko tayari upande wa kulia.');
    } catch {
      setActionError('Tatizo la mtandao.');
    } finally {
      setDeviceBusy(false);
    }
  }

  async function handleRemoveDevice(kind: 'router' | 'ap', id: string) {
    setActionError('');
    try {
      const res = await fetch(`/api/resellers/devices/${kind}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (res.ok && data?.reseller) {
        setReseller(data.reseller);
        if (selectedSetupTarget?.kind === kind && selectedSetupTarget?.id === id) {
          setSelectedSetupTarget(null);
        }
      }
    } catch {
      setActionError('Tatizo la mtandao.');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setActionError('');
    setSettingsBusy(true);
    try {
      const res = await fetch('/api/resellers/settings', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          businessName: setBizName,
          wifiSsid: setWifiSsid,
          supportPhone: setSupportPhone,
          welcomeMessage: setWelcomeMsg,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.reseller) {
        setActionError(data?.message || 'Imeshindwa kuhifadhi mipangilio.');
        return;
      }
      setReseller(data.reseller);
      setNotice('Mipangilio ya Hotspot yako imehifadhiwa.');
    } catch {
      setActionError('Tatizo la mtandao.');
    } finally {
      setSettingsBusy(false);
    }
  }

  async function handleDisconnectClient(sessionId: string) {
    setActionError('');
    try {
      const res = await fetch(`/api/resellers/sessions/${encodeURIComponent(sessionId)}/disconnect`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (res.ok && data?.reseller) {
        setReseller(data.reseller);
        setNotice('Mtumiaji amekatwa mtandao.');
      } else {
        setActionError(data?.message || 'Imeshindwa kukata muunganisho.');
      }
    } catch {
      setActionError('Tatizo la mtandao.');
    }
  }

  async function handlePaySubscription(e: React.FormEvent) {
    e.preventDefault();
    setActionError('');
    setPayBusy(true);
    try {
      const res = await fetch('/api/resellers/subscription/pay', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          tier: payTier,
          months: payMonths,
          phone: payPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.reseller) {
        setActionError(data?.message || 'Malipo ya ada ya mfumo hayakukamilika.');
        return;
      }
      setReseller(data.reseller);
      setNotice(data.message || 'Malipo ya ada ya mfumo yamefanikiwa.');
    } catch {
      setActionError('Tatizo la mtandao wakati wa kulipia ada ya mfumo.');
    } finally {
      setPayBusy(false);
    }
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#14191E] text-[#F0F4F6] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <RefreshCw className="w-7 h-7 text-ace-300 animate-spin mx-auto" aria-hidden="true" />
          <p className="text-sm text-smoke-300">Inakagua akaunti yako...</p>
        </div>
      </div>
    );
  }

  // ==================== Account Login & Register Gate ====================
  if (!reseller) {
    return (
      <div className="min-h-screen bg-[#14191E] text-[#F0F4F6] flex flex-col">
        <header className="border-b border-smoke-500/25 bg-[#192027]">
          <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#F0F4F6] hover:text-ace-200 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-ace-300" aria-hidden="true" />
              <span>BandoLink.net</span>
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-ace-500/15 border border-ace-400/35 text-xs font-medium text-ace-200">
              <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Akaunti ya Mfumo wa Bill &amp; Wi-Fi</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F0F4F6]">
              Unganisha MikroTik au Access Point kwa Serial Number
            </h1>
            <p className="text-sm text-smoke-300 leading-relaxed">
              Ingia au fungua akaunti kuunganisha vifaa vyako, kupata setup scripts, na kusimamia wateja wako muda wote.
            </p>

            <div className="p-4 rounded-xl bg-[#1B2229] border border-smoke-500/25 space-y-2.5 text-xs text-smoke-200">
              <p className="font-semibold text-[#F0F4F6]">Ndani ya Akaunti Yako:</p>
              <ul className="space-y-2 text-smoke-300">
                <li>1. Unganisha MikroTik au Access Point kwa Serial Number upate setup yako.</li>
                <li>2. Kiungo chako cha Captive Portal kwa wateja kununua bando au kuingiza vocha.</li>
                <li>3. Mapato ya moja kwa moja, kuchapisha vocha, na wateja walio hewani.</li>
                <li>4. Ada ya mfumo ni {formatTzs(SUBSCRIPTION_TIERS.Standard.monthlyFeeTzs)}/mwezi baada ya siku 7 za majaribio.</li>
              </ul>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-[#1B2229] border border-ace-400/30 p-6 sm:p-8">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#14191E] border border-smoke-500/25 mb-6">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`py-2.5 px-3 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  authMode === 'login' ? 'bg-ace-300 text-[#12181D]' : 'text-smoke-300 hover:text-white'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ingia (Tayari Nina Akaunti)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
                className={`py-2.5 px-3 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  authMode === 'register' ? 'bg-ace-300 text-[#12181D]' : 'text-smoke-300 hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Fungua Akaunti Mpya</span>
              </button>
            </div>

            {authMode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label htmlFor="reseller-login-id" className="block text-xs font-medium text-smoke-200 mb-1.5">
                    Barua Pepe au Namba ya Simu
                  </label>
                  <input
                    id="reseller-login-id"
                    type="text"
                    required
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="mfano: juma@wifi.co.tz au 0754123456"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#14191E] border border-smoke-500/35 rounded-lg text-[#F0F4F6] placeholder:text-smoke-400 focus:outline-none focus:border-ace-300"
                  />
                </div>
                <div>
                  <label htmlFor="reseller-login-pass" className="block text-xs font-medium text-smoke-200 mb-1.5">
                    Nenosiri (Password)
                  </label>
                  <input
                    id="reseller-login-pass"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Weka nenosiri lako"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#14191E] border border-smoke-500/35 rounded-lg text-[#F0F4F6] placeholder:text-smoke-400 focus:outline-none focus:border-ace-300"
                  />
                </div>

                {authError ? (
                  <p role="alert" className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                    {authError}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 px-4 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-[#0F171A] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>{authBusy ? 'Inaingia...' : 'Ingia Kwenye Dashibodi Yangu'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div>
                  <span className="block text-xs font-medium text-smoke-200 mb-1.5">Chagua Aina ya Matumizi</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setRegRole('Billing Operator')}
                      className={`p-3 rounded-lg border text-left cursor-pointer transition-colors ${
                        regRole === 'Billing Operator'
                          ? 'bg-emerald-500/20 border-emerald-300 text-[#F0F4F6]'
                          : 'bg-[#14191E] border-smoke-500/30 text-smoke-300'
                      }`}
                    >
                      <p className="text-xs font-bold">Mfumo wa Bill Pekee</p>
                      <p className="text-[11px] text-smoke-400 mt-0.5">Unganisha MikroTik/AP yako kwa Serial Number</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegRole('WiFi Operator')}
                      className={`p-3 rounded-lg border text-left cursor-pointer transition-colors ${
                        regRole === 'WiFi Operator'
                          ? 'bg-ace-500/20 border-ace-300 text-[#F0F4F6]'
                          : 'bg-[#14191E] border-smoke-500/30 text-smoke-300'
                      }`}
                    >
                      <p className="text-xs font-bold">Mmiliki wa Wi-Fi</p>
                      <p className="text-[11px] text-smoke-400 mt-0.5">Uza bando na vocha kwa wateja wako</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegRole('Reseller')}
                      className={`p-3 rounded-lg border text-left cursor-pointer transition-colors ${
                        regRole === 'Reseller'
                          ? 'bg-ace-500/20 border-ace-300 text-[#F0F4F6]'
                          : 'bg-[#14191E] border-smoke-500/30 text-smoke-300'
                      }`}
                    >
                      <p className="text-xs font-bold">Wakala wa Vocha</p>
                      <p className="text-[11px] text-smoke-400 mt-0.5">Simamia vocha na mauzo ya wateja</p>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="reg-fullname" className="block text-xs font-medium text-smoke-200 mb-1.5">
                      Jina Kamili
                    </label>
                    <input
                      id="reg-fullname"
                      type="text"
                      required
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      placeholder="mfano: Asha Ally"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#14191E] border border-smoke-500/35 rounded-lg text-[#F0F4F6] focus:outline-none focus:border-ace-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-bizname" className="block text-xs font-medium text-smoke-200 mb-1.5">
                      Jina la Biashara / Hotspot Wi-Fi
                    </label>
                    <input
                      id="reg-bizname"
                      type="text"
                      required
                      value={regBusinessName}
                      onChange={(e) => setRegBusinessName(e.target.value)}
                      placeholder="mfano: Sinza Fast Wi-Fi"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#14191E] border border-smoke-500/35 rounded-lg text-[#F0F4F6] focus:outline-none focus:border-ace-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="reg-phone" className="block text-xs font-medium text-smoke-200 mb-1.5">
                      Namba ya Simu
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="0754123456"
                      className="w-full px-3.5 py-2.5 text-sm tabular-nums bg-[#14191E] border border-smoke-500/35 rounded-lg text-[#F0F4F6] focus:outline-none focus:border-ace-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-medium text-smoke-200 mb-1.5">
                      Barua Pepe
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="asha@wifi.co.tz"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#14191E] border border-smoke-500/35 rounded-lg text-[#F0F4F6] focus:outline-none focus:border-ace-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="reg-pass" className="block text-xs font-medium text-smoke-200 mb-1.5">
                      Nenosiri (angalau herufi 6)
                    </label>
                    <input
                      id="reg-pass"
                      type="password"
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="******"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#14191E] border border-smoke-500/35 rounded-lg text-[#F0F4F6] focus:outline-none focus:border-ace-300"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-tier" className="block text-xs font-medium text-smoke-200 mb-1.5">
                      Mpango wa Ada ya Mwezi
                    </label>
                    <select
                      id="reg-tier"
                      value={regTier}
                      onChange={(e) => setRegTier(e.target.value === 'Pro' ? 'Pro' : 'Standard')}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#14191E] border border-smoke-500/35 rounded-lg text-[#F0F4F6] focus:outline-none focus:border-ace-300"
                    >
                      <option value="Standard">
                        Standard · {formatTzs(SUBSCRIPTION_TIERS.Standard.monthlyFeeTzs)}/mwezi
                      </option>
                      <option value="Pro">
                        Pro ISP · {formatTzs(SUBSCRIPTION_TIERS.Pro.monthlyFeeTzs)}/mwezi
                      </option>
                    </select>
                  </div>
                </div>

                {authError ? (
                  <p role="alert" className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                    {authError}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 px-4 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-[#0F171A] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>{authBusy ? 'Inafungua Akaunti...' : 'Fungua Akaunti Yangu (Siku 7 Majaribio)'}</span>
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ==================== Authenticated Billing / Wi-Fi / Reseller Dashboard ====================
  const navTabs: Array<{ id: ResellerTab; label: string; icon: React.ComponentType<{ className?: string }>; locked?: boolean }> = [
    { id: 'overview', label: 'Muhtasari (Live)', icon: LayoutDashboard },
    { id: 'plans', label: 'Vifurushi & Bei', icon: Package, locked: isBlocked },
    { id: 'vouchers', label: 'Vocha & Print', icon: KeyRound, locked: isBlocked },
    { id: 'devices', label: 'Router / AP & Setup', icon: Router, locked: isBlocked },
    { id: 'billing', label: 'Ada ya Mfumo', icon: CreditCard },
  ];

  const activeVouchers = reseller.vouchers.filter((v) => v.status === 'Active');
  const portalOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://bandolink.net';
  const liveSerialHint = deviceSerial.trim().length >= 3 ? detectHardwareBySerialPrefix(deviceSerial) : null;

  const resolvedSetupRouter =
    selectedSetupTarget?.kind === 'router'
      ? reseller.routers.find((r) => r.id === selectedSetupTarget.id) || null
      : selectedSetupTarget?.kind === 'ap'
        ? null
        : reseller.routers[0] || null;
  const resolvedSetupAp =
    selectedSetupTarget?.kind === 'ap'
      ? reseller.accessPoints.find((ap) => ap.id === selectedSetupTarget.id) || null
      : !resolvedSetupRouter
        ? reseller.accessPoints[0] || null
        : null;

  const activeSetupArtifact = (() => {
    if (!resolvedSetupRouter) return '';
    if (setupScriptMode === 'wireguard') {
      return generateWireguardOnboardScript({
        router: resolvedSetupRouter,
        settings: reseller.settings,
        portalOrigin,
      });
    }
    if (setupScriptMode === 'loginhtml') {
      return generateCaptiveLoginHtml({
        portalUrl: `${portalOrigin}/portal`,
        businessName: reseller.settings.businessName || reseller.businessName,
        deviceSerial: resolvedSetupRouter.serialNumber,
        resellerId: reseller.id,
      });
    }
    return generateGatewayConfig({
      router: resolvedSetupRouter,
      settings: reseller.settings,
      plans: reseller.plans,
      portalOrigin,
      resellerId: reseller.id,
    });
  })();

  const activeApSteps = resolvedSetupAp
    ? getVendorApGuide(
        resolvedSetupAp.vendor,
        resolvedSetupAp,
        reseller.routers.find((r) => r.id === resolvedSetupAp.routerId) || reseller.routers[0],
        portalOrigin,
        reseller.id
      )
    : [];

  const activeApPortalUrl = resolvedSetupAp
    ? `${portalOrigin}/portal?reseller=${encodeURIComponent(reseller.id)}&sn=${encodeURIComponent(
        normalizeSerialNumber(resolvedSetupAp.serialNumber || resolvedSetupAp.id)
      )}`
    : dedicatedPortalUrl;

  function downloadTextArtifact(filename: string, content: string) {
    try {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setActionError('Imeshindwa kupakua faili kwenye kivinjari hiki.');
    }
  }

  return (
    <div className="min-h-screen bg-[#ECEEEF] text-[#151B20] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-smoke-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-sm font-bold text-slate-950 hover:text-emerald-700 cursor-pointer whitespace-nowrap"
          >
            BandoLink.net
          </button>
          <span className="text-slate-300">/</span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-950 truncate">{reseller.businessName}</p>
            <p className="text-[11px] text-slate-500 truncate">
              {getRoleLabelSw(reseller.role)} · {reseller.fullName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border tabular-nums ${
              isSuspended
                ? 'bg-red-50 text-red-800 border-red-200'
                : isExpired
                  ? 'bg-red-50 text-red-800 border-red-200'
                  : metrics?.effectiveStatus === 'Grace'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            <span>{metrics?.effectiveStatus}</span>
            <span>·</span>
            <span>{metrics?.daysRemaining ?? 0} siku</span>
          </span>

          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(dedicatedPortalUrl).then(() => {
                setCopiedPortalUrl(true);
                window.setTimeout(() => setCopiedPortalUrl(false), 1800);
              });
            }}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            {copiedPortalUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedPortalUrl ? 'Kiungo Kimenakiliwa' : 'Nakili Kiungo cha Wateja'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate(dedicatedPortalPath)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Portal ya Wateja</span>
          </button>

          <button
            type="button"
            onClick={() => void refreshSession()}
            title="Onyesha Upya"
            className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Toka</span>
          </button>
        </div>
      </header>

      {/* Suspension / Expiry Banner */}
      {isSuspended ? (
        <div className="bg-red-600 text-white px-6 py-3 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 font-medium">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Akaunti yako imesitishwa kwa muda na Mmiliki wa Mfumo ({reseller.suspensionReason || 'Wasiliana na Mmiliki wa BandoLink'}). Wateja hawawezi kuunganishwa hadi iwashwe tena.
            </span>
          </div>
        </div>
      ) : isExpired ? (
        <div className="bg-amber-600 text-white px-6 py-3 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Ada yako ya mwezi ya mfumo imeisha! Kuingia kwenye dashibodi ni bure, lakini mauzo na vocha zimesimama hadi ulipie ada ya mfumo.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('billing')}
            className="px-3 py-1.5 rounded-md bg-white text-amber-950 text-xs font-bold cursor-pointer"
          >
            Lipia Ada Sasa →
          </button>
        </div>
      ) : null}

      {/* Main Content */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Notices */}
        {notice ? (
          <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 flex items-center justify-between gap-3 no-print">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice('')} className="font-semibold underline cursor-pointer">
              Funga
            </button>
          </div>
        ) : null}
        {actionError ? (
          <div role="alert" className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-xs sm:text-sm text-red-900 flex items-center justify-between gap-3 no-print">
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError('')} className="font-semibold underline cursor-pointer">
              Funga
            </button>
          </div>
        ) : null}

        {/* 4 Live KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Mapato Jumla (Mauzo Yako)</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-950">
              {formatTzs(metrics?.totalRevenueTzs || 0)}
            </p>
            <p className="mt-1 text-xs text-emerald-700 tabular-nums">
              Leo: {formatTzs(metrics?.todayRevenueTzs || 0)} ({metrics?.paidOrdersCount || 0} miamala)
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Watumiaji Hewani Sasa Hivi</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
              {metrics?.connectedUsersCount || 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Wanaotumia Wi-Fi muda huu ({reseller.routers.length} Router · {reseller.accessPoints.length} AP)
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Vocha Hai / Zilizotumika</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-950">
              {metrics?.activeVouchersCount || 0}{' '}
              <span className="text-sm font-normal text-slate-400">/ {metrics?.usedVouchersCount || 0}</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">Jumla ya vocha {reseller.vouchers.length}</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Ada ya Mfumo ({reseller.subscription.tier})</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-950">
              {metrics?.daysRemaining ?? 0} Siku
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Hali: <span className="font-semibold text-slate-800">{metrics?.effectiveStatus}</span> ·{' '}
              {formatTzs(reseller.subscription.monthlyFeeTzs)}/mwezi
            </p>
          </div>
        </section>

        {/* Tabs Navigation */}
        <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 no-print">
          {navTabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.locked) {
                    setActionError('Huduma hii imefungwa hadi akaunti iwashwe au ada ya mfumo ilipiwe.');
                    return;
                  }
                  setActiveTab(t.id);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  t.locked
                    ? 'bg-slate-100 text-slate-400'
                    : active
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{t.label}</span>
                {t.locked ? <Lock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </nav>

        {/* ================= TAB 1: LIVE OVERVIEW ================= */}
        {activeTab === 'overview' ? (
          <div className="space-y-6">
            {/* Onboarding CTA if no router or AP connected by Serial Number yet */}
            {reseller.routers.length + reseller.accessPoints.length === 0 ? (
              <div className="bg-slate-900 text-white border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-emerald-300">Hatua ya Kwanza</p>
                  <p className="text-sm font-bold">
                    Unganisha MikroTik Router au Access Point Yako kwa Serial Number
                  </p>
                  <p className="text-xs text-slate-300">
                    Ingiza Serial Number ya kifaa chako upate Setup kamili ya mfumo (`.rsc`, WireGuard, `login.html`, au External Captive Portal ya AP) papo hapo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('devices')}
                  className="px-4 py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
                >
                  Unganisha Kifaa &amp; Pata Setup →
                </button>
              </div>
            ) : null}

            {/* Dedicated Customer Link Callout */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold text-emerald-700">Kiungo Chako Maalum cha Wateja (Captive Portal)</p>
                <p className="text-xs sm:text-sm font-mono text-slate-800 break-all">{dedicatedPortalUrl}</p>
                <p className="text-xs text-slate-500">
                  Mteja akifungua kiungo hiki anaweza kununua bando moja kwa moja (automatic bila vocha) au kuingiza vocha uliyomuuzia — na mapato yanaingia kwenye dashibodi hii mara moja.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(dedicatedPortalUrl).then(() => {
                      setCopiedPortalUrl(true);
                      window.setTimeout(() => setCopiedPortalUrl(false), 1800);
                    });
                  }}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  {copiedPortalUrl ? 'Imenakiliwa!' : 'Nakili Kiungo'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(dedicatedPortalPath)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Fungua Portal →
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* 7-Day Earnings Chart */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="text-sm font-bold text-slate-950">Mwenendo wa Mapato (Siku 7)</h2>
                <p className="text-xs text-slate-500 mb-4">Kila mauzo ya automatic na vocha zilizouzwa mtandaoni.</p>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip formatter={(val) => [formatTzs(Number(val ?? 0)), 'Mapato']} />
                      <Bar dataKey="revenueTzs" fill="#059669" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Live Connected Users Table */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-950">Watumiaji Walio Hewani Sasa ({liveSessions.length})</h2>
                    <p className="text-xs text-slate-500">Wateja waliounganishwa na Wi-Fi yako muda huu.</p>
                  </div>
                  <Users className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                </div>

                {liveSessions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center border border-dashed border-slate-200 rounded-lg">
                    Hakuna mtumiaji aliye hewani kwa sasa. Shiriki kiungo chako cha Portal au uza vocha.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="py-2 pr-3">Vocha / Msimbo</th>
                          <th className="py-2 pr-3">Kifurushi</th>
                          <th className="py-2 pr-3">Kifaa / IP</th>
                          <th className="py-2 pr-3">Inaisha</th>
                          <th className="py-2 text-right">Hatua</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {liveSessions.map((ses) => (
                          <tr key={ses.id}>
                            <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">{ses.voucherCode}</td>
                            <td className="py-2.5 pr-3 text-slate-700">{ses.planName}</td>
                            <td className="py-2.5 pr-3 font-mono text-slate-600">
                              {ses.clientIp} · {ses.speedLimit}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-slate-500">
                              {new Date(ses.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => void handleDisconnectClient(ses.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 text-rose-700 hover:bg-rose-100 font-semibold cursor-pointer"
                              >
                                <WifiOff className="w-3 h-3" aria-hidden="true" />
                                <span>Kata</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Recent Paid Orders */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-sm font-bold text-slate-950 mb-3">Miamala ya Hivi Karibuni ({reseller.orders.length})</h2>
              {reseller.orders.length === 0 ? (
                <p className="text-xs text-slate-500">Bado hakuna muamala wa malipo uliorekodiwa kwenye akaunti yako.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Oda</th>
                        <th className="py-2 pr-3">Kifurushi</th>
                        <th className="py-2 pr-3">Simu</th>
                        <th className="py-2 pr-3">Mtandao</th>
                        <th className="py-2 pr-3">Kiasi</th>
                        <th className="py-2">Muda</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reseller.orders.slice(0, 15).map((ord) => (
                        <tr key={ord.id}>
                          <td className="py-2 pr-3 font-semibold text-slate-900 tabular-nums">{ord.orderId}</td>
                          <td className="py-2 pr-3 text-slate-700">{ord.planName}</td>
                          <td className="py-2 pr-3 text-slate-600 tabular-nums">{ord.phone}</td>
                          <td className="py-2 pr-3 text-slate-600">{ord.provider}</td>
                          <td className="py-2 pr-3 font-bold text-emerald-700 tabular-nums">{formatTzs(ord.amountTzs)}</td>
                          <td className="py-2 text-slate-500 tabular-nums">
                            {new Date(ord.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* ================= TAB 2: PLANS & PRICES ================= */}
        {activeTab === 'plans' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handlePlanSubmit} className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-slate-950">
                {editingPlanId ? 'Hariri Kifurushi' : 'Ongeza Kifurushi Kipya'}
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jina la Kifurushi</label>
                <input
                  type="text"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="mfano: Masaa 12"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Bei (TZS)</label>
                  <input
                    type="number"
                    min={50}
                    value={planPriceTzs}
                    onChange={(e) => setPlanPriceTzs(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Muda (Dakika)</label>
                  <input
                    type="number"
                    min={5}
                    value={planDurationMinutes}
                    onChange={(e) => setPlanDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Lebo ya Muda</label>
                  <input
                    type="text"
                    value={planDurationLabel}
                    onChange={(e) => setPlanDurationLabel(e.target.value)}
                    placeholder="Saa 24"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kasi (Speed)</label>
                  <input
                    type="text"
                    value={planSpeedLimit}
                    onChange={(e) => setPlanSpeedLimit(e.target.value)}
                    placeholder="8M/8M"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Idadi ya Vifaa (Devices)</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={planMaxDevices}
                  onChange={(e) => setPlanMaxDevices(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={planBusy}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>{planBusy ? 'Inahifadhi...' : editingPlanId ? 'Hifadhi Mabadiliko' : 'Ongeza Kifurushi'}</span>
                </button>
                {editingPlanId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPlanId(null);
                      setPlanName('');
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Ghairi
                  </button>
                ) : null}
              </div>
            </form>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-sm font-bold text-slate-950 mb-4">Vifurushi Vyako ({reseller.plans.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {reseller.plans.map((p) => (
                  <div key={p.id} className="p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-slate-950">{p.name}</p>
                        <span className="text-sm font-bold text-emerald-700 tabular-nums">{formatTzs(p.priceTzs)}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {p.durationLabel} · {p.speedLimit} · Vifaa {p.maxDevices}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPlanId(p.id);
                          setPlanName(p.name);
                          setPlanPriceTzs(p.priceTzs);
                          setPlanDurationMinutes(p.durationMinutes);
                          setPlanDurationLabel(p.durationLabel);
                          setPlanSpeedLimit(p.speedLimit);
                          setPlanMaxDevices(p.maxDevices);
                        }}
                        className="px-2.5 py-1 rounded border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Hariri Bei
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void savePlansList(
                            reseller.plans.filter((item) => item.id !== p.id),
                            `Kifurushi "${p.name}" kimeondolewa.`
                          )
                        }
                        className="px-2.5 py-1 rounded border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        Futa
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {/* ================= TAB 3: VOUCHERS & PRINT ================= */}
        {activeTab === 'vouchers' ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 no-print">
              <form onSubmit={handleGenerateVouchers} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-950">Tengeneza Vocha za Kuuza / Kuprint</h2>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Chagua Kifurushi</label>
                  <select
                    value={voucherPlanId}
                    onChange={(e) => setVoucherPlanId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {reseller.plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatTzs(p.priceTzs)} ({p.durationLabel})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Idadi ya Vocha (1–50)</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={voucherCount}
                      onChange={(e) => setVoucherCount(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Herufi za Mwanzo (Prefix)</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={voucherPrefix}
                      onChange={(e) => setVoucherPrefix(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={voucherBusy || reseller.plans.length === 0}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {voucherBusy ? 'Inatengeneza...' : 'Tengeneza Vocha'}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    disabled={activeVouchers.length === 0}
                    className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" />
                    <span>Print Vocha ({activeVouchers.length})</span>
                  </button>
                </div>
              </form>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="text-sm font-bold text-slate-950 mb-3">Orodha ya Vocha ({reseller.vouchers.length})</h2>
                {reseller.vouchers.length === 0 ? (
                  <p className="text-xs text-slate-500">Hujatengeneza vocha bado. Tumia fomu upande wa kushoto kutengeneza.</p>
                ) : (
                  <div className="overflow-x-auto max-h-96">
                    <table className="w-full text-xs text-left">
                      <thead className="border-b border-slate-200 text-slate-500">
                        <tr>
                          <th className="py-2 pr-3">Msimbo</th>
                          <th className="py-2 pr-3">Kifurushi</th>
                          <th className="py-2 pr-3">Bei</th>
                          <th className="py-2 pr-3">Hali</th>
                          <th className="py-2 text-right">Futa</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reseller.vouchers.slice(0, 60).map((v) => (
                          <tr key={v.id}>
                            <td className="py-2 pr-3 font-mono font-bold text-slate-900">{v.code}</td>
                            <td className="py-2 pr-3 text-slate-700">{v.planName}</td>
                            <td className="py-2 pr-3 font-mono">{formatTzs(v.priceTzs)}</td>
                            <td className="py-2 pr-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  v.status === 'Active'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {v.status === 'Active' ? 'Hai' : 'Imetumika'}
                              </span>
                            </td>
                            <td className="py-2 text-right">
                              <button
                                type="button"
                                onClick={() => void handleDeleteVoucher(v.id)}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                aria-label={`Futa ${v.code}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Printable A4 Voucher Cards Sheet */}
            {activeVouchers.length > 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex items-center justify-between mb-4 no-print">
                  <p className="text-xs font-semibold text-slate-600">Muonekano wa Vocha za Kuprint (Karatasi)</p>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Print Sasa</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {activeVouchers.slice(0, 40).map((v) => (
                    <div key={v.id} className="border-2 border-dashed border-slate-300 rounded-lg p-3 text-center space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {reseller.settings.wifiSsid || reseller.businessName}
                      </p>
                      <p className="text-sm font-bold font-mono tracking-wider text-slate-950">{v.code}</p>
                      <p className="text-xs font-semibold text-emerald-700">
                        {v.planName} · {formatTzs(v.priceTzs)}
                      </p>
                      <p className="text-[10px] text-slate-500">Msaada: {reseller.settings.supportPhone}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ================= TAB 4: SERIAL CONNECT, SETUP & SETTINGS ================= */}
        {activeTab === 'devices' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Connect Router/AP by Serial Number + Connected List */}
            <div className="lg:col-span-5 space-y-6">
              <form onSubmit={handleAddDevice} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-950">
                    Unganisha MikroTik au Access Point kwa Serial Number
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ingiza Serial Number ya kifaa chako kisha upate Setup kamili ya mfumo papo hapo.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDeviceKind('router')}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                      deviceKind === 'router' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    MikroTik / Gateway
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeviceKind('ap')}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                      deviceKind === 'ap' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    Access Point (AP)
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Serial Number ya Kifaa</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={deviceSerial}
                      onChange={(e) => {
                        setDeviceSerial(e.target.value.toUpperCase());
                        setSerialLookupNote(null);
                      }}
                      placeholder="mfano: HE808492A1B au U6PRO9921"
                      className="flex-1 min-w-0 px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={serialLookupBusy || deviceSerial.trim().length < 4}
                      onClick={() => void handleIdentifySerial()}
                      className="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <Search className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{serialLookupBusy ? 'Inakagua...' : 'Tambua'}</span>
                    </button>
                  </div>
                  {serialLookupNote ? (
                    <div
                      className={`mt-2 p-2.5 rounded-lg border text-xs ${
                        serialLookupNote.registered
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <p className="font-semibold">{serialLookupNote.hint.detectedVendor}</p>
                      <p className="mt-0.5 text-[11px]">{serialLookupNote.hint.summary}</p>
                      {serialLookupNote.registered ? (
                        <p className="mt-1 text-[11px] font-semibold">
                          Tahadhari: Serial hii tayari ipo kwenye akaunti moja — hakikisha ni kifaa chako.
                        </p>
                      ) : null}
                      {serialLookupNote.lastSeenAt ? (
                        <p className="mt-1 text-[11px] font-mono">
                          Ilionekana hewani: {new Date(serialLookupNote.lastSeenAt).toLocaleString()}
                        </p>
                      ) : null}
                    </div>
                  ) : liveSerialHint ? (
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      Utambuzi: <span className="font-semibold text-slate-700">{liveSerialHint.detectedVendor}</span>
                    </p>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Jina la Kifaa</label>
                    <input
                      type="text"
                      required
                      value={deviceName}
                      onChange={(e) => setDeviceName(e.target.value)}
                      placeholder={deviceKind === 'router' ? 'mfano: MikroTik Kuu' : 'mfano: UniFi Ghorofa 1'}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Eneo / Tawi</label>
                    <input
                      type="text"
                      value={deviceLocation}
                      onChange={(e) => setDeviceLocation(e.target.value)}
                      placeholder="mfano: Sinza Mori"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                {deviceKind === 'router' ? (
                  <div className="space-y-3 pt-1 border-t border-slate-100">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Aina ya Gateway</label>
                        <select
                          value={routerDeviceType}
                          onChange={(e) => setRouterDeviceType(e.target.value as GatewayDeviceType)}
                          className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          {GATEWAY_DEVICE_TYPES.map((dt) => (
                            <option key={dt} value={dt}>
                              {dt}
                            </option>
                          ))}
                        </select>
                      </div>
                      {routerDeviceType === 'MikroTik RouterOS' ? (
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Toleo la RouterOS</label>
                          <select
                            value={routerOsVersion}
                            onChange={(e) => setRouterOsVersion(e.target.value === 'v6' ? 'v6' : 'v7')}
                            className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="v7">RouterOS v7 (WireGuard Ready)</option>
                            <option value="v6">RouterOS v6 (Legacy)</option>
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">IP / DDNS Host</label>
                          <input
                            type="text"
                            value={routerAddress}
                            onChange={(e) => setRouterAddress(e.target.value)}
                            className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Hotspot Interface</label>
                        <input
                          type="text"
                          value={routerHotspotInterface}
                          onChange={(e) => setRouterHotspotInterface(e.target.value)}
                          placeholder="bridge-hotspot"
                          className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Hotspot Subnet</label>
                        <input
                          type="text"
                          value={routerHotspotSubnet}
                          onChange={(e) => setRouterHotspotSubnet(e.target.value)}
                          placeholder="10.5.50.0/24"
                          className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={routerWireguardEnabled}
                        onChange={(e) => setRouterWireguardEnabled(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Washa WireGuard Cloud VPN (bila kuhitaji Static Public IP)</span>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-100">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Kampuni ya AP</label>
                        <select
                          value={apVendor}
                          onChange={(e) => setApVendor(e.target.value as ApVendor)}
                          className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          {AP_VENDORS.map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Model (Hiari)</label>
                        <input
                          type="text"
                          value={apModel}
                          onChange={(e) => setApModel(e.target.value)}
                          placeholder="mfano: U6-Pro / EAP225"
                          className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Mfumo wa Portal ya AP</label>
                      <select
                        value={apPortalMode}
                        onChange={(e) =>
                          setApPortalMode(
                            e.target.value === 'Bridge Behind Gateway'
                              ? 'Bridge Behind Gateway'
                              : 'Standalone Captive Portal'
                          )
                        }
                        className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Standalone Captive Portal">Standalone Captive Portal (AP moja kwa moja bila MikroTik)</option>
                        <option value="Bridge Behind Gateway">Bridge Mode (Nyuma ya MikroTik / Gateway)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">VLAN ID (0 = Untagged)</label>
                        <input
                          type="number"
                          min={0}
                          max={4094}
                          value={apVlanId}
                          onChange={(e) => setApVlanId(Number(e.target.value) || 0)}
                          className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">MAC Address (Hiari)</label>
                        <input
                          type="text"
                          value={apMacAddress}
                          onChange={(e) => setApMacAddress(e.target.value.toUpperCase())}
                          placeholder="74:AC:B9:11:22:33"
                          className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={deviceBusy}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {deviceBusy ? 'Inaunganisha Kifaa...' : 'Unganisha Kifaa & Tengeneza Setup'}
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-950">
                    Vifaa Vyako ({reseller.routers.length + reseller.accessPoints.length})
                  </h3>
                  <span className="text-[11px] text-slate-500">Bofya kifaa kupata Setup</span>
                </div>

                {reseller.routers.length + reseller.accessPoints.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                    Bado hujaunganisha kifaa. Weka Serial Number hapo juu kupata script na setup yako.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {reseller.routers.map((r) => {
                      const isSelected = resolvedSetupRouter?.id === r.id;
                      return (
                        <div
                          key={r.id}
                          className={`p-3 rounded-lg border flex items-center justify-between gap-2 text-xs transition-colors ${
                            isSelected ? 'border-emerald-600 bg-emerald-50/50' : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedSetupTarget({ kind: 'router', id: r.id })}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  r.status === 'Online' ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              />
                              <p className="font-bold text-slate-900 truncate">{r.name}</p>
                            </div>
                            <p className="font-mono text-[11px] text-slate-600 mt-0.5 truncate">
                              SN: {r.serialNumber} · {r.deviceType || 'MikroTik RouterOS'} · {r.status}
                            </p>
                          </button>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedSetupTarget({ kind: 'router', id: r.id })}
                              className="px-2 py-1 rounded bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Setup
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemoveDevice('router', r.id)}
                              className="text-rose-600 hover:underline font-semibold cursor-pointer"
                            >
                              Ondoa
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {reseller.accessPoints.map((ap) => {
                      const isSelected = resolvedSetupAp?.id === ap.id;
                      return (
                        <div
                          key={ap.id}
                          className={`p-3 rounded-lg border flex items-center justify-between gap-2 text-xs transition-colors ${
                            isSelected ? 'border-emerald-600 bg-emerald-50/50' : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedSetupTarget({ kind: 'ap', id: ap.id })}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  ap.status === 'Online' ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              />
                              <p className="font-bold text-slate-900 truncate">
                                {ap.name} ({ap.vendor})
                              </p>
                            </div>
                            <p className="font-mono text-[11px] text-slate-600 mt-0.5 truncate">
                              SN: {ap.serialNumber} · {ap.portalMode || 'Standalone Captive Portal'}
                            </p>
                          </button>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedSetupTarget({ kind: 'ap', id: ap.id })}
                              className="px-2 py-1 rounded bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Setup
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemoveDevice('ap', ap.id)}
                              className="text-rose-600 hover:underline font-semibold cursor-pointer"
                            >
                              Ondoa
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Complete System Setup Viewer + Hotspot Portal Settings */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Setup Kamili ya Mfumo (Kwa Serial Number)</span>
                    </div>
                    <h2 className="text-sm font-bold text-slate-950 mt-0.5">
                      {resolvedSetupRouter
                        ? `${resolvedSetupRouter.name} — SN: ${resolvedSetupRouter.serialNumber}`
                        : resolvedSetupAp
                          ? `${resolvedSetupAp.name} (${resolvedSetupAp.vendor}) — SN: ${resolvedSetupAp.serialNumber}`
                          : 'Chagua au Sajili Kifaa Kupata Setup'}
                    </h2>
                  </div>

                  {resolvedSetupRouter || resolvedSetupAp ? (
                    <button
                      type="button"
                      disabled={checkinBusy}
                      onClick={() =>
                        void handleTestSerialCheckin(
                          resolvedSetupRouter?.serialNumber || resolvedSetupAp?.serialNumber || ''
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      <Radio className={`w-3.5 h-3.5 ${checkinBusy ? 'animate-pulse' : ''}`} aria-hidden="true" />
                      <span>{checkinBusy ? 'Inakagua...' : 'Thibitisha Serial Check-In'}</span>
                    </button>
                  ) : null}
                </div>

                {resolvedSetupRouter ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <p className="text-[11px] text-slate-500">NAS-Identifier (SN)</p>
                        <p className="font-mono font-bold text-slate-900 truncate">{resolvedSetupRouter.serialNumber}</p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <p className="text-[11px] text-slate-500">RADIUS Server</p>
                        <p className="font-mono font-bold text-slate-900 truncate">
                          {reseller.settings.radiusHost}:{reseller.settings.radiusAuthPort}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <p className="text-[11px] text-slate-500">Hali ya Kifaa</p>
                        <p className="font-mono font-bold text-emerald-700 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{resolvedSetupRouter.status}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSetupScriptMode('gateway')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          setupScriptMode === 'gateway'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        1. {resolvedSetupRouter.deviceType === 'MikroTik RouterOS' ? 'RouterOS (.rsc)' : 'Gateway Config'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSetupScriptMode('wireguard')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          setupScriptMode === 'wireguard'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        2. WireGuard Cloud VPN (.rsc)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSetupScriptMode('loginhtml')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          setupScriptMode === 'loginhtml'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        3. login.html (Captive Redirect)
                      </button>
                    </div>

                    <pre className="p-4 rounded-xl bg-[#11171C] text-[#D8E5EB] text-[11px] leading-relaxed font-mono overflow-x-auto max-h-80 border border-slate-800">
                      <code>{activeSetupArtifact}</code>
                    </pre>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(activeSetupArtifact).then(() => {
                            setCopiedSetupArtifact(setupScriptMode);
                            window.setTimeout(() => setCopiedSetupArtifact(''), 1800);
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        {copiedSetupArtifact === setupScriptMode ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedSetupArtifact === setupScriptMode ? 'Imenakiliwa!' : 'Nakili Setup'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          downloadTextArtifact(
                            setupScriptMode === 'loginhtml'
                              ? 'login.html'
                              : setupScriptMode === 'wireguard'
                                ? `bandolink-wg-${resolvedSetupRouter.serialNumber}.rsc`
                                : `bandolink-${resolvedSetupRouter.serialNumber}.rsc`,
                            activeSetupArtifact
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {setupScriptMode === 'loginhtml' ? 'Pakua login.html' : 'Pakua Script (.rsc)'}
                        </span>
                      </button>
                    </div>
                  </>
                ) : resolvedSetupAp ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                        <p className="text-[11px] text-slate-500">External Captive Portal URL</p>
                        <p className="font-mono font-semibold text-slate-900 break-all">{activeApPortalUrl}</p>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(activeApPortalUrl).then(() => {
                              setCopiedSetupArtifact('ap-url');
                              window.setTimeout(() => setCopiedSetupArtifact(''), 1800);
                            });
                          }}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          <span>{copiedSetupArtifact === 'ap-url' ? 'Imenakiliwa!' : 'Nakili URL ya Portal'}</span>
                        </button>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                        <p className="text-[11px] text-slate-500">Mipangilio ya RADIUS &amp; NAS-ID</p>
                        <p className="font-mono text-slate-800">Host: {reseller.settings.radiusHost}</p>
                        <p className="font-mono text-slate-800">
                          Auth: {reseller.settings.radiusAuthPort} · Acct: {reseller.settings.radiusAcctPort}
                        </p>
                        <p className="font-mono font-bold text-emerald-700">NAS-ID: {resolvedSetupAp.serialNumber}</p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-bold text-slate-900">
                        Hatua za Kuunganisha {resolvedSetupAp.vendor} ({resolvedSetupAp.portalMode || 'Standalone Captive Portal'})
                      </p>
                      <ol className="space-y-2">
                        {activeApSteps.map((step, idx) => (
                          <li key={idx} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 flex gap-2.5">
                            <span className="font-mono font-bold text-emerald-700 shrink-0">{idx + 1}.</span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                ) : (
                  <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl space-y-2">
                    <Router className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
                    <p className="text-xs font-semibold text-slate-700">
                      Bado hakuna MikroTik au Access Point iliyounganishwa
                    </p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Jaza Serial Number ya kifaa chako upande wa kushoto (mfano <span className="font-mono">HE808492A1B</span> au <span className="font-mono">U6PRO1024</span>) ili mfumo utengeneze script ya RouterOS, WireGuard, `login.html`, au mwongozo wa AP moja kwa moja.
                    </p>
                  </div>
                )}
              </div>

              <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-950">Mipangilio ya Wi-Fi Hotspot Yako</h2>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Jina la Biashara / Hotspot</label>
                  <input
                    type="text"
                    value={setBizName}
                    onChange={(e) => setSetBizName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Jina la Wi-Fi (SSID)</label>
                    <input
                      type="text"
                      value={setWifiSsid}
                      onChange={(e) => setSetWifiSsid(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Namba ya Msaada</label>
                    <input
                      type="text"
                      value={setSupportPhone}
                      onChange={(e) => setSetSupportPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Ujumbe wa Karibu Kwenye Portal</label>
                  <textarea
                    rows={2}
                    value={setWelcomeMsg}
                    onChange={(e) => setSetWelcomeMsg(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={settingsBusy}
                  className="py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  {settingsBusy ? 'Inahifadhi...' : 'Hifadhi Mipangilio'}
                </button>
              </form>
            </div>
          </div>
        ) : null}

        {/* ================= TAB 5: MONTHLY SYSTEM FEE (ADA YA MFUMO) ================= */}
        {activeTab === 'billing' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handlePaySubscription} className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-950">Lipia Ada ya Kutumia Mfumo (Kila Mwezi)</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Kuingia kwenye akaunti ni bure. Ada ya mwezi inawezesha kuunganisha MikroTik / AP yako kwa Serial Number, kutoa vocha, na wateja kulipa kwa simu.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPayTier('Standard')}
                  className={`p-4 rounded-xl border text-left cursor-pointer ${
                    payTier === 'Standard' ? 'border-emerald-600 bg-emerald-50/70' : 'border-slate-200'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900">Standard</p>
                  <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                    {formatTzs(SUBSCRIPTION_TIERS.Standard.monthlyFeeTzs)} / mo
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{SUBSCRIPTION_TIERS.Standard.maxRoutersLabelSw}</p>
                </button>
                <button
                  type="button"
                  onClick={() => setPayTier('Pro')}
                  className={`p-4 rounded-xl border text-left cursor-pointer ${
                    payTier === 'Pro' ? 'border-emerald-600 bg-emerald-50/70' : 'border-slate-200'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900">Pro ISP</p>
                  <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                    {formatTzs(SUBSCRIPTION_TIERS.Pro.monthlyFeeTzs)} / mo
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{SUBSCRIPTION_TIERS.Pro.maxRoutersLabelSw}</p>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Muda (Miezi)</label>
                  <select
                    value={payMonths}
                    onChange={(e) => setPayMonths(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value={1}>Mwezi 1</option>
                    <option value={3}>Miezi 3</option>
                    <option value={6}>Miezi 6</option>
                    <option value={12}>Mwaka 1 (Miezi 12)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Namba ya Simu ya Kulipia</label>
                  <input
                    type="tel"
                    required
                    value={payPhone}
                    onChange={(e) => setPayPhone(e.target.value)}
                    placeholder="0754123456"
                    className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Jumla ya Ada:</span>
                <span className="text-base font-bold text-slate-950 tabular-nums">
                  {formatTzs(SUBSCRIPTION_TIERS[payTier].monthlyFeeTzs * payMonths)}
                </span>
              </div>

              <button
                type="submit"
                disabled={payBusy || isSuspended}
                className="w-full py-3 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                {payBusy ? 'Inathibitisha Malipo...' : 'Lipa Ada ya Mfumo Sasa'}
              </button>
            </form>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-sm font-bold text-slate-950 mb-3">Historia ya Malipo ya Ada ({reseller.invoices.length})</h2>
              {reseller.invoices.length === 0 ? (
                <p className="text-xs text-slate-500">Bado hujalipia ankara ya ada ya mfumo (upo kwenye kipindi cha majaribio).</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Ankara</th>
                        <th className="py-2 pr-3">Mpango</th>
                        <th className="py-2 pr-3">Kiasi</th>
                        <th className="py-2">Hali</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reseller.invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="py-2.5 pr-3 font-semibold text-slate-900 tabular-nums">{inv.invoiceNumber}</td>
                          <td className="py-2.5 pr-3 text-slate-700">{inv.tier}</td>
                          <td className="py-2.5 pr-3 font-bold text-emerald-700 tabular-nums">{formatTzs(inv.amountTzs)}</td>
                          <td className="py-2.5 text-emerald-700 font-semibold">{inv.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
