import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  Database,
  Lock,
  LogIn,
  LogOut,
  Router,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserPlus,
  Wifi,
} from 'lucide-react';
import { useHotspotStore } from '../context/HotspotStoreContext';
import { useLanguage } from '../context/LanguageContext';
import {
  buildHardwareSetupSummarySteps,
  detectHardwareBySerialPrefix,
  getDeviceSetupSteps,
  isValidSerialNumber,
  normalizeSerialNumber,
  validateDeviceSetupStep,
  type DeviceSetupStepNumber,
} from '../lib/hotspotEngine';
import type { ApVendor, GatewayDeviceType, SubscriptionTier } from '../lib/types';
import {
  Alert,
  AlertDescription,
  Button,
  Popover,
  PopoverDescription,
  PopoverHeader,
  PopoverItem,
  PopoverTitle,
  ReuiLanguagePopover,
  Stepper,
  type ReuiStepDefinition,
} from './reui';
import { resolveNextOpenPopoverId } from '../lib/reuiPopoverEngine';

interface AdminOnboardingGateProps {
  onNavigate: (path: string) => void;
  onDeviceLinked?: (info: { serialNumber: string; name: string; kind: 'router' | 'accessPoint' }) => void;
}

const GATEWAY_TYPES: GatewayDeviceType[] = [
  'MikroTik RouterOS',
  'OpenWrt / CoovaChilli',
  'pfSense / OPNsense',
  'Ubiquiti Gateway',
  'TP-Link Omada Gateway',
  'Ruijie Gateway',
  'Generic RADIUS NAS',
];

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

function resolveInitialTier(): SubscriptionTier {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tier')?.toLowerCase() === 'pro') return 'Pro';
  } catch {
    // ignore URL errors
  }
  return 'Standard';
}

function formatShortDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminOnboardingGate({ onNavigate, onDeviceLinked }: AdminOnboardingGateProps) {
  const {
    user,
    operatorProfile,
    savedAccounts,
    onboardingStage,
    settings,
    routers,
    accessPoints,
    signOutAdmin,
    registerOperator,
    loginOperator,
    linkDeviceToWorkspace,
  } = useHotspotStore();
  const { lang } = useLanguage();
  const isSw = lang === 'sw';

  const [entryTab, setEntryTab] = useState<'join' | 'login' | 'link'>('join');
  const [openTopbarPop, setOpenTopbarPop] = useState<string | null>(null);
  const [selectedTier, setSelectedTier] = useState<SubscriptionTier>(() => resolveInitialTier());

  function setTopbarPopOpen(id: string, nextOpen: boolean) {
    setOpenTopbarPop((prev) =>
      nextOpen ? resolveNextOpenPopoverId(prev, id) : prev === id ? null : prev
    );
  }

  // Sync URL ?tier= parameter if user came from Standard/Pro CTA button
  useEffect(() => {
    setSelectedTier(resolveInitialTier());
  }, []);

  // Account registration fields
  const [businessName, setBusinessName] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [registerBusy, setRegisterBusy] = useState(false);

  // Returning operator login fields
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Hardware link fields
  const [hardwareKind, setHardwareKind] = useState<'router' | 'accessPoint'>('router');
  const [serialInput, setSerialInput] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [deviceLocation, setDeviceLocation] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');
  const [deviceType, setDeviceType] = useState<GatewayDeviceType>('MikroTik RouterOS');
  const [apVendor, setApVendor] = useState<ApVendor>('Ubiquiti UniFi');
  const [deviceAddress, setDeviceAddress] = useState('192.168.88.1');
  const [deviceBizName, setDeviceBizName] = useState('');
  const [linkError, setLinkError] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);

  const normalizedSerial = useMemo(() => normalizeSerialNumber(serialInput), [serialInput]);
  const serialHint = useMemo(() => {
    if (!isValidSerialNumber(normalizedSerial)) return null;
    return detectHardwareBySerialPrefix(normalizedSerial);
  }, [normalizedSerial]);

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    if (businessName.trim().length < 2 || fullName.trim().length < 2) {
      setAuthError(
        isSw
          ? 'Jaza jina la biashara/hotspot na jina lako kamili.'
          : 'Enter your hotspot business name and full name.'
      );
      return;
    }
    if (phone.trim().length < 9) {
      setAuthError(
        isSw
          ? 'Weka namba sahihi ya simu ya biashara (mfano: 0754 123 456).'
          : 'Enter a valid business phone number (e.g. 0754 123 456).'
      );
      return;
    }
    if (!email.includes('@') || email.trim().length < 5) {
      setAuthError(isSw ? 'Weka barua pepe sahihi.' : 'Enter a valid email address.');
      return;
    }

    setRegisterBusy(true);
    try {
      const res = await registerOperator({
        businessName,
        fullName,
        phone,
        email,
        selectedTier,
      });
      if (!res.ok) {
        setAuthError(res.error || (isSw ? 'Usajili umeshindwa.' : 'Registration failed.'));
        return;
      }
      if (res.recognizedExisting) {
        setAuthNotice(
          isSw
            ? 'Akaunti yako imetambuliwa kutoka kwenye database! Taarifa na vifaa vyako vimerejeshwa.'
            : 'Your existing account was recognized from the database and your saved workspace was restored.'
        );
      }
    } finally {
      setRegisterBusy(false);
    }
  }

  async function handleReturningLogin(identifierOverride?: string) {
    const targetIdentifier = (identifierOverride ?? loginIdentifier).trim();
    setLoginError('');
    if (!targetIdentifier) {
      setLoginError(
        isSw
          ? 'Weka barua pepe au namba ya simu uliyosajilia awali.'
          : 'Enter the email or phone number you registered with.'
      );
      return;
    }
    setLoginBusy(true);
    try {
      const res = await loginOperator(targetIdentifier);
      if (!res.ok) {
        setLoginError(
          res.error ||
            (isSw
              ? 'Akaunti haijapatikana. Hakikisha barua pepe au namba ya simu ni sahihi.'
              : 'Account not found. Check your email or phone number, or register first.')
        );
      }
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLinkDeviceSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLinkError('');
    if (!isValidSerialNumber(normalizedSerial)) {
      setLinkError(
        isSw
          ? 'Weka Serial Number sahihi ya MikroTik au Access Point (herufi/namba 4–64, mfano: HE808492A1B).'
          : 'Enter a valid MikroTik or Access Point Serial Number (4–64 alphanumeric characters, e.g. HE808492A1B).'
      );
      return;
    }
    if (deviceName.trim().length < 2 || deviceLocation.trim().length < 2) {
      setLinkError(
        isSw
          ? 'Jaza jina la kifaa (mfano: MikroTik Sinza) na eneo.'
          : 'Enter a device name (e.g. Sinza MikroTik) and site location.'
      );
      return;
    }

    setLinkBusy(true);
    try {
      const res = await linkDeviceToWorkspace({
        kind: hardwareKind,
        serialNumber: normalizedSerial,
        name: deviceName.trim(),
        location: deviceLocation.trim(),
        ssid: wifiSsid.trim() || `${(deviceBizName || operatorProfile?.businessName || 'BandoLink').trim()}-WiFi`,
        deviceType: hardwareKind === 'router' ? serialHint?.suggestedDeviceType || deviceType : undefined,
        apVendor: hardwareKind === 'accessPoint' ? serialHint?.suggestedApVendor || apVendor : undefined,
        address: deviceAddress.trim() || '192.168.88.1',
        businessName: deviceBizName.trim() || operatorProfile?.businessName || undefined,
      });
      if (!res.ok) {
        setLinkError(res.error || (isSw ? 'Imeshindwa kuunganisha kifaa.' : 'Failed to link device.'));
        return;
      }
      onDeviceLinked?.({
        serialNumber: normalizedSerial,
        name: deviceName.trim(),
        kind: hardwareKind,
      });
    } finally {
      setLinkBusy(false);
    }
  }

  const isStepTwo = onboardingStage === 'needs_device';
  const operatorDisplayName =
    user?.displayName || operatorProfile?.fullName || user?.email || operatorProfile?.businessName || '';

  return (
    <div className="min-h-screen bg-[#14191E] text-[#F0F4F6] flex flex-col relative">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 60% at 80% 10%, rgba(112, 132, 148, 0.34) 0%, rgba(25, 31, 36, 0.92) 72%)',
        }}
      />
      {/* Top Bar — All Options Open in ReUI Pop Views */}
      <header className="relative z-30 border-b border-smoke-500/25 bg-[#192027]/92 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <Popover
            open={openTopbarPop === 'brand'}
            onOpenChange={(next) => setTopbarPopOpen('brand', next)}
            align="start"
            surface="dark"
            widthClassName="w-[290px]"
            ariaLabel={isSw ? 'Menyu ya BandoLink' : 'BandoLink menu'}
            trigger={({ open, toggle }) => (
              <button
                type="button"
                onClick={toggle}
                aria-haspopup="dialog"
                aria-expanded={open}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 -ml-2.5 rounded-lg text-lg font-bold tracking-tight text-[#F0F4F6] font-[var(--font-display)] transition-colors cursor-pointer ${
                  open ? 'bg-[#232D36]' : 'hover:bg-[#222A32]/70'
                }`}
              >
                <span>BandoLink.net</span>
                <ChevronDown
                  className={`w-4 h-4 text-smoke-300 transition-transform ${open ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
          >
            <PopoverHeader>
              <PopoverTitle>BandoLink.net</PopoverTitle>
              <PopoverDescription>
                {isSw ? 'Chagua ukurasa wa kwenda kwenye mfumo.' : 'Jump to another part of the platform.'}
              </PopoverDescription>
            </PopoverHeader>
            <div className="p-2 space-y-1">
              <PopoverItem
                icon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
                title={isSw ? 'Tovuti Kuu' : 'Main Website'}
                description={isSw ? 'Rudi kwenye ukurasa wa mwanzo.' : 'Return to public landing page.'}
                onClick={() => {
                  setOpenTopbarPop(null);
                  onNavigate('/');
                }}
              />
              <PopoverItem
                icon={<Smartphone className="w-3.5 h-3.5" aria-hidden="true" />}
                title={isSw ? 'App ya Mteja (PWA)' : 'Customer Account App'}
                description={isSw ? 'Fungua App ya wanunuzi wa Wi-Fi.' : 'Open the Wi-Fi customer app.'}
                onClick={() => {
                  setOpenTopbarPop(null);
                  onNavigate('/app');
                }}
              />
              <PopoverItem
                icon={<Wifi className="w-3.5 h-3.5" aria-hidden="true" />}
                title={isSw ? 'Captive Portal' : 'Captive Portal'}
                description={isSw ? 'Ukurasa wa kuingiza vocha na kulipa.' : 'Voucher redemption & USSD checkout.'}
                onClick={() => {
                  setOpenTopbarPop(null);
                  onNavigate('/portal');
                }}
              />
            </div>
          </Popover>

          <div className="flex items-center gap-2.5">
            <ReuiLanguagePopover
              surface="dark"
              open={openTopbarPop === 'lang'}
              onOpenChange={(next) => setTopbarPopOpen('lang', next)}
            />

            <Popover
              open={openTopbarPop === 'quick-nav'}
              onOpenChange={(next) => setTopbarPopOpen('quick-nav', next)}
              align="end"
              surface="dark"
              widthClassName="w-[290px]"
              ariaLabel={isSw ? 'Chaguo za Mfumo' : 'Workspace navigation'}
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    open
                      ? 'bg-[#232D36] border-ace-300/60 text-[#F0F4F6]'
                      : 'text-smoke-200 hover:text-[#F0F4F6] border-smoke-500/40 bg-[#14191E] hover:bg-[#222A32]'
                  }`}
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSw ? 'Tovuti & Chaguo' : 'Website & Links'}</span>
                  <ChevronDown
                    className={`w-3 h-3 opacity-70 transition-transform ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              )}
            >
              <PopoverHeader>
                <PopoverTitle>
                  {isStepTwo
                    ? isSw
                      ? 'Hatua 2: Unganisha Kifaa'
                      : 'Step 2: Link Hardware'
                    : isSw
                      ? 'Hatua 1: Jiunge au Ingia'
                      : 'Step 1: Join or Sign In'}
                </PopoverTitle>
                <PopoverDescription>
                  {isSw
                    ? 'Kuingia ni bure; unganisha MikroTik au AP kufungua dashibodi.'
                    : 'Login is free; link your MikroTik or AP to unlock the dashboard.'}
                </PopoverDescription>
              </PopoverHeader>
              <div className="p-2 space-y-1">
                {!isStepTwo ? (
                  <PopoverItem
                    icon={<Router className="w-3.5 h-3.5" aria-hidden="true" />}
                    title={isSw ? 'Link Kifaa Kwanza (Hatua 4)' : 'Link Hardware First (4 Steps)'}
                    description={isSw ? 'Anza kuunganisha MikroTik au AP mara moja.' : 'Jump straight to 4-step device setup.'}
                    onClick={() => {
                      setEntryTab('link');
                      setOpenTopbarPop(null);
                    }}
                  />
                ) : null}
                <PopoverItem
                  icon={<Smartphone className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={isSw ? 'App ya Mteja' : 'Customer App'}
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/app');
                  }}
                />
                <PopoverItem
                  icon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={isSw ? 'Rudi Tovuti Kuu' : 'Back to Website'}
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/');
                  }}
                />
              </div>
            </Popover>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-6 py-10 md:py-14">
        {/* 2-Step Progress Indicator */}
        <div className="max-w-2xl mx-auto mb-8">
          <div className="grid grid-cols-2 gap-3">
            <div
              className={`p-3.5 rounded-xl border flex items-center gap-3 ${
                isStepTwo
                  ? 'bg-ace-500/20 border-ace-300/50 text-ace-100'
                  : 'bg-[#1F272E] border-ace-300/60 text-[#F0F4F6]'
              }`}
            >
              <div className="w-7 h-7 rounded-full bg-ace-300 text-[#12181D] font-bold text-xs flex items-center justify-center shrink-0">
                {isStepTwo ? <CheckCircle2 className="w-4 h-4" /> : '1'}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">
                  {isSw ? 'Hatua 1: Jiunge / Ingia' : 'Step 1: Join / Sign In'}
                </p>
                <p className="text-[11px] text-smoke-300 truncate">
                  {isStepTwo
                    ? operatorDisplayName
                    : isSw
                      ? 'Sajili au ingia akaunti iliyopo'
                      : 'Register or sign into saved account'}
                </p>
              </div>
            </div>

            <div
              className={`p-3.5 rounded-xl border flex items-center gap-3 ${
                isStepTwo
                  ? 'bg-[#1F272E] border-ace-300/60 text-[#F0F4F6]'
                  : 'bg-[#22252A] border-smoke-500/30 text-smoke-300'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${
                  isStepTwo ? 'bg-ace-300 text-[#12181D]' : 'bg-smoke-700 text-smoke-200'
                }`}
              >
                2
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">
                  {isSw ? 'Hatua 2: Link MikroTik / AP' : 'Step 2: Link MikroTik / AP'}
                </p>
                <p className="text-[11px] text-smoke-400 truncate">
                  {isSw ? 'Unganisha kwa Serial Number' : 'Bind hardware by Serial Number'}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-2xl mx-auto bg-[#1D252C] border border-ace-400/30 rounded-2xl p-6 md:p-8 shadow-2xl">
          {!isStepTwo ? (
            <>
              <div className="mb-6">
                <p className="text-xs font-mono text-emerald-400 mb-1.5 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isSw
                      ? 'BandoLink.net · Akaunti ya Msimamizi (Login Bure)'
                      : 'BandoLink.net · Operator Account (Free Login)'}
                  </span>
                </p>
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#F0F4F6]">
                  {isSw
                    ? 'Jiunge, Ingia au Link MikroTik / AP Yako'
                    : 'Join, Sign In, or Link Your MikroTik / AP'}
                </h1>
                <p className="mt-2.5 text-sm md:text-[15px] text-[#BCC8D0] leading-relaxed">
                  {isSw
                    ? 'Kuingia na kujisajili ni bure — taarifa zako na vifaa vya MikroTik/AP vinahifadhiwa kwenye database ili ukitoka na kurudi mfumo ukutambue. Ada ya mwezi inatumika kwa uendeshaji wa mfumo pekee.'
                    : 'Joining and signing in are always free — your profile and MikroTik/AP hardware are saved so returning logins restore your setup. Monthly fees apply strictly to active system operations.'}
                </p>
              </div>

              {/* 3-Mode Switcher: Join (New) vs Sign In (Existing) vs Link Device First */}
              <div
                role="tablist"
                aria-label={isSw ? 'Njia ya kuanza' : 'Onboarding method'}
                className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-[#0C100F] border border-white/[0.08] rounded-xl mb-6"
              >
                <button
                  role="tab"
                  type="button"
                  aria-selected={entryTab === 'join'}
                  onClick={() => setEntryTab('join')}
                  className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    entryTab === 'join'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-[#9AA6A1] hover:text-[#EBF0EE]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSw ? 'Jiunge (Mpya)' : 'Join (New)'}</span>
                </button>
                <button
                  role="tab"
                  type="button"
                  aria-selected={entryTab === 'login'}
                  onClick={() => setEntryTab('login')}
                  className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    entryTab === 'login'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-[#9AA6A1] hover:text-[#EBF0EE]'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isSw ? 'Ingia (Akaunti Iliyopo)' : 'Sign In (Existing)'}
                    {savedAccounts.length > 0 ? ` (${savedAccounts.length})` : ''}
                  </span>
                </button>
                <button
                  role="tab"
                  type="button"
                  aria-selected={entryTab === 'link'}
                  onClick={() => setEntryTab('link')}
                  className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    entryTab === 'link'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-[#9AA6A1] hover:text-[#EBF0EE]'
                  }`}
                >
                  <Router className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSw ? 'Link Kifaa Kwanza' : 'Link Hardware First'}</span>
                </button>
              </div>

              {entryTab === 'join' ? (
                <div className="space-y-5">
                  <form onSubmit={handleRegisterSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="onb-biz" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                          {isSw ? 'Jina la Biashara / Hotspot' : 'Business / Hotspot Name'}
                        </label>
                        <input
                          id="onb-biz"
                          type="text"
                          value={businessName}
                          onChange={(e) => setBusinessName(e.target.value)}
                          placeholder={isSw ? 'Mfano: Kilimanjaro Wi-Fi' : 'e.g. Kilimanjaro Wi-Fi'}
                          className="w-full px-3.5 py-2.5 text-sm bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] placeholder:text-[#8A9893] focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                      <div>
                        <label htmlFor="onb-name" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                          {isSw ? 'Jina Lako Kamili' : 'Your Full Name'}
                        </label>
                        <input
                          id="onb-name"
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder={isSw ? 'Mfano: Juma Hassan' : 'e.g. Juma Hassan'}
                          className="w-full px-3.5 py-2.5 text-sm bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] placeholder:text-[#8A9893] focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="onb-phone" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                          {isSw ? 'Namba ya Simu ya Biashara' : 'Business Phone Number'}
                        </label>
                        <input
                          id="onb-phone"
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="0754 123 456"
                          className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] placeholder:text-[#8A9893] focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                      <div>
                        <label htmlFor="onb-email" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                          {isSw ? 'Barua Pepe (Email)' : 'Email Address'}
                        </label>
                        <input
                          id="onb-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="admin@hotspotyako.co.tz"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] placeholder:text-[#8A9893] focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                    </div>

                    {authNotice ? (
                      <p role="status" className="text-xs text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3.5 py-2.5">
                        {authNotice}
                      </p>
                    ) : null}

                    {authError ? (
                      <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3.5 py-2.5">
                        {authError}
                      </p>
                    ) : null}

                    <button
                      type="submit"
                      disabled={registerBusy}
                      className="w-full py-3 px-4 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>
                        {registerBusy
                          ? isSw
                            ? 'Inahifadhi Akaunti Kwenye Database...'
                            : 'Saving Account to Database...'
                          : isSw
                            ? 'Jiunge & Hifadhi Akaunti'
                            : 'Join & Save Account'}
                      </span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </form>
                </div>
              ) : entryTab === 'login' ? (
                <div className="space-y-5">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleReturningLogin();
                    }}
                    className="space-y-4"
                  >
                    <div>
                      <label htmlFor="onb-login-id" className="block text-xs font-medium text-[#D2DCE2] mb-1.5">
                        {isSw ? 'Barua Pepe au Namba ya Simu' : 'Registered Email or Phone Number'}
                      </label>
                      <input
                        id="onb-login-id"
                        type="text"
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="admin@hotspotyako.co.tz / 0754123456"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#F0F4F6] placeholder:text-[#8A9893] focus:outline-none focus:border-emerald-400"
                      />
                    </div>

                    {loginError ? (
                      <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3.5 py-2.5">
                        {loginError}
                      </p>
                    ) : null}

                    <button
                      type="submit"
                      disabled={loginBusy}
                      className="w-full py-3 px-4 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {loginBusy
                          ? isSw
                            ? 'Inatafuta Akaunti...'
                            : 'Signing In...'
                          : isSw
                            ? 'Ingia na Rejesha Mfumo Wangu'
                            : 'Sign In & Restore Workspace'}
                      </span>
                    </button>
                  </form>

                  {savedAccounts.length > 0 ? (
                    <div className="pt-2 border-t border-white/[0.08] space-y-2.5">
                      <p className="text-xs font-semibold text-[#C8D2CE] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                        <span>
                          {isSw
                            ? 'Akaunti Zilizohifadhiwa Kwenye Mfumo (Bofya Kuingia):'
                            : 'Saved Accounts Recognized on This Device (Click to Sign In):'}
                        </span>
                      </p>
                      <div className="space-y-2">
                        {savedAccounts.map((acc) => (
                          <button
                            key={acc.id}
                            type="button"
                            disabled={loginBusy}
                            onClick={() => handleReturningLogin(acc.email || acc.phone)}
                            className="w-full p-3.5 rounded-xl border border-white/[0.1] bg-[#0C100F] hover:border-emerald-400/60 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#F0F4F6] truncate">
                                {acc.businessName} — {acc.fullName}
                              </p>
                              <p className="text-[11px] font-mono text-[#9AA6A1] truncate">
                                {acc.email} · {acc.phone}
                              </p>
                              <p className="text-[11px] text-[#7F8C87] mt-0.5">
                                {acc.lastLogoutAt
                                  ? `${isSw ? 'Alitoka:' : 'Last out:'} ${formatShortDateTime(acc.lastLogoutAt)}`
                                  : `${isSw ? 'Alijiunga:' : 'Joined:'} ${formatShortDateTime(acc.joinedAt)}`}
                              </p>
                            </div>
                            <span className="text-xs font-semibold text-emerald-400 shrink-0">
                              {isSw ? 'Ingia →' : 'Sign In →'}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <HardwareLinkForm
                  isSw={isSw}
                  showBusinessNameField
                  hardwareKind={hardwareKind}
                  setHardwareKind={setHardwareKind}
                  serialInput={serialInput}
                  setSerialInput={setSerialInput}
                  serialHint={serialHint}
                  deviceName={deviceName}
                  setDeviceName={setDeviceName}
                  deviceLocation={deviceLocation}
                  setDeviceLocation={setDeviceLocation}
                  wifiSsid={wifiSsid}
                  setWifiSsid={setWifiSsid}
                  deviceType={deviceType}
                  setDeviceType={setDeviceType}
                  apVendor={apVendor}
                  setApVendor={setApVendor}
                  deviceAddress={deviceAddress}
                  setDeviceAddress={setDeviceAddress}
                  deviceBizName={deviceBizName}
                  setDeviceBizName={setDeviceBizName}
                  radiusHost={settings.radiusHost}
                  existingSerials={[
                    ...routers.map((r) => r.serialNumber),
                    ...accessPoints.map((a) => a.serialNumber || ''),
                  ]}
                  linkError={linkError}
                  linkBusy={linkBusy}
                  onSubmit={handleLinkDeviceSubmit}
                />
              )}
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4 mb-6">
                <div>
                  <p className="text-xs font-mono text-emerald-400 mb-1.5">
                    {isSw ? 'Hatua ya 2 kati ya 2 · Unganisha Kifaa' : 'Step 2 of 2 · Link Hardware'}
                  </p>
                  <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#EBF0EE]">
                    {isSw ? 'Unganisha MikroTik au Access Point Yako Kwanza' : 'Link Your MikroTik or Access Point First'}
                  </h1>
                  <p className="mt-2 text-sm text-[#9AA6A1] leading-relaxed">
                    {isSw
                      ? 'Akaunti yako imehifadhiwa! Sasa weka Serial Number ya MikroTik au Access Point yako ili mfumo uitambue na kuwasha Captive Portal pamoja na Dashibodi yako.'
                      : 'Your account is saved! Now enter your MikroTik router or Access Point Serial Number so the system recognizes your hardware and unlocks your Captive Portal & Dashboard.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={signOutAdmin}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#A9B5B0] hover:text-[#EBF0EE] border border-white/[0.1] rounded-lg shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSw ? 'Toka' : 'Sign Out'}</span>
                </button>
              </div>

              <div className="mb-5 p-3.5 rounded-xl bg-[#0C100F] border border-amber-400/30">
                <p className="text-xs font-semibold text-amber-300 flex items-center gap-1.5 mb-2">
                  <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {isSw
                      ? 'Mifumo Mingine Imefungwa Hadi Uunganishe Device:'
                      : 'Other System Options Stay Locked Until Hardware Is Linked:'}
                  </span>
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-[#9AA6A1]">
                  {[
                    isSw ? 'Captive Portal' : 'Captive Portal',
                    isSw ? 'Vifurushi & FUP' : 'Plans & FUP',
                    isSw ? 'Voucher & POS' : 'Vouchers & POS',
                    isSw ? 'PPPoE & Malipo' : 'PPPoE & Billing',
                  ].map((mod) => (
                    <div
                      key={mod}
                      className="px-2.5 py-1.5 rounded-md bg-[#161B20] border border-white/[0.06] flex items-center gap-1.5 opacity-80"
                    >
                      <Lock className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />
                      <span className="truncate">{mod}</span>
                    </div>
                  ))}
                </div>
              </div>

              <HardwareLinkForm
                isSw={isSw}
                showBusinessNameField={false}
                hardwareKind={hardwareKind}
                setHardwareKind={setHardwareKind}
                serialInput={serialInput}
                setSerialInput={setSerialInput}
                serialHint={serialHint}
                deviceName={deviceName}
                setDeviceName={setDeviceName}
                deviceLocation={deviceLocation}
                setDeviceLocation={setDeviceLocation}
                wifiSsid={wifiSsid}
                setWifiSsid={setWifiSsid}
                deviceType={deviceType}
                setDeviceType={setDeviceType}
                apVendor={apVendor}
                setApVendor={setApVendor}
                deviceAddress={deviceAddress}
                setDeviceAddress={setDeviceAddress}
                deviceBizName={deviceBizName}
                setDeviceBizName={setDeviceBizName}
                radiusHost={settings.radiusHost}
                existingSerials={[
                  ...routers.map((r) => r.serialNumber),
                  ...accessPoints.map((a) => a.serialNumber || ''),
                ]}
                linkError={linkError}
                linkBusy={linkBusy}
                onSubmit={handleLinkDeviceSubmit}
              />
            </>
          )}
        </div>
      </main>
    </div>
  );
}

interface HardwareLinkFormProps {
  isSw: boolean;
  showBusinessNameField: boolean;
  hardwareKind: 'router' | 'accessPoint';
  setHardwareKind: (v: 'router' | 'accessPoint') => void;
  serialInput: string;
  setSerialInput: (v: string) => void;
  serialHint: ReturnType<typeof detectHardwareBySerialPrefix> | null;
  deviceName: string;
  setDeviceName: (v: string) => void;
  deviceLocation: string;
  setDeviceLocation: (v: string) => void;
  wifiSsid: string;
  setWifiSsid: (v: string) => void;
  deviceType: GatewayDeviceType;
  setDeviceType: (v: GatewayDeviceType) => void;
  apVendor: ApVendor;
  setApVendor: (v: ApVendor) => void;
  deviceAddress: string;
  setDeviceAddress: (v: string) => void;
  deviceBizName: string;
  setDeviceBizName: (v: string) => void;
  radiusHost?: string;
  existingSerials?: string[];
  linkError: string;
  linkBusy: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function HardwareLinkForm({
  isSw,
  showBusinessNameField,
  hardwareKind,
  setHardwareKind,
  serialInput,
  setSerialInput,
  serialHint,
  deviceName,
  setDeviceName,
  deviceLocation,
  setDeviceLocation,
  wifiSsid,
  setWifiSsid,
  deviceType,
  setDeviceType,
  apVendor,
  setApVendor,
  deviceAddress,
  setDeviceAddress,
  deviceBizName,
  setDeviceBizName,
  radiusHost = 'radius.bandolink.net',
  existingSerials = [],
  linkError,
  linkBusy,
  onSubmit,
}: HardwareLinkFormProps) {
  const [setupStep, setSetupStep] = useState<DeviceSetupStepNumber>(1);
  const [stepError, setStepError] = useState('');
  const [setupConfirmed, setSetupConfirmed] = useState(false);

  const lang = isSw ? 'sw' : 'en';
  const steps = useMemo(() => getDeviceSetupSteps(lang, hardwareKind), [lang, hardwareKind]);
  const portalOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://bandolink.net';

  const setupChecklist = useMemo(
    () =>
      buildHardwareSetupSummarySteps({
        kind: hardwareKind,
        serialNumber: serialInput,
        deviceType: serialHint?.suggestedDeviceType || deviceType,
        apVendor: serialHint?.suggestedApVendor || apVendor,
        ssid: wifiSsid || `${(deviceBizName || 'BandoLink').trim()}-WiFi`,
        radiusHost,
        portalOrigin,
        lang,
      }),
    [apVendor, deviceBizName, deviceType, hardwareKind, lang, portalOrigin, radiusHost, serialHint, serialInput, wifiSsid]
  );

  function goToNextStep() {
    setStepError('');
    if (setupStep === 1) {
      setSetupStep(2);
      return;
    }
    const validation = validateDeviceSetupStep({
      step: setupStep,
      kind: hardwareKind,
      serialNumber: serialInput,
      deviceName,
      deviceLocation,
      existingSerials,
      lang,
    });
    if (!validation.valid) {
      setStepError(validation.error || '');
      return;
    }
    setSetupStep((prev) => (prev < 4 ? ((prev + 1) as DeviceSetupStepNumber) : 4));
  }

  function handleWizardSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStepError('');
    if (setupStep < 4) {
      goToNextStep();
      return;
    }
    const validation = validateDeviceSetupStep({
      step: 4,
      kind: hardwareKind,
      serialNumber: serialInput,
      deviceName,
      deviceLocation,
      existingSerials,
      setupConfirmed,
      lang,
    });
    if (!validation.valid) {
      setStepError(validation.error || '');
      return;
    }
    onSubmit(e);
  }

  const combinedError = stepError || linkError;
  const activeStepMeta = steps.find((s) => s.step === setupStep) || steps[0];
  const reuiSteps: ReuiStepDefinition[] = steps.map((s) => ({
    step: s.step,
    title: s.shortLabel,
  }));

  return (
    <form onSubmit={handleWizardSubmit} className="space-y-5">
      {/* Guided 4-Step Setup Progress Header — ReUI Stepper */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono font-semibold text-emerald-400">
            {isSw
              ? `Setup ya Kifaa · Hatua ${setupStep} / 4`
              : `Device Setup · Step ${setupStep} of 4`}
          </span>
          <span className="text-[#9AA6A1]">{activeStepMeta.subtitle}</span>
        </div>

        <Stepper
          steps={reuiSteps}
          activeStep={setupStep}
          canSelectStep={(s) => s <= setupStep}
          onStepSelect={(s) => {
            if (s <= setupStep) {
              setStepError('');
              setSetupStep(s as DeviceSetupStepNumber);
            }
          }}
        />
      </div>

      {/* Step 1: Hardware Type & OS/Vendor */}
      {setupStep === 1 ? (
        <div className="space-y-4">
          <div>
            <span className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
              {isSw ? 'Hatua 1: Chagua Aina ya Kifaa Unachounganisha' : 'Step 1: Choose Hardware Type to Link'}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setHardwareKind('router')}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  hardwareKind === 'router'
                    ? 'bg-emerald-500/12 border-emerald-400 text-[#EBF0EE]'
                    : 'bg-[#0C100F] border-white/[0.1] text-[#9AA6A1] hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-xs">
                  <Router className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  <span>MikroTik / Router Gateway</span>
                </div>
                <p className="mt-1 text-[11px] text-[#8E9B96]">RouterOS v6/v7, OpenWrt, pfSense, RADIUS</p>
              </button>

              <button
                type="button"
                onClick={() => setHardwareKind('accessPoint')}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  hardwareKind === 'accessPoint'
                    ? 'bg-emerald-500/12 border-emerald-400 text-[#EBF0EE]'
                    : 'bg-[#0C100F] border-white/[0.1] text-[#9AA6A1] hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-xs">
                  <Wifi className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  <span>Access Point (AP)</span>
                </div>
                <p className="mt-1 text-[11px] text-[#8E9B96]">UniFi, Omada, Ruijie, cAP, Cambium</p>
              </button>
            </div>
          </div>

          <div>
            {hardwareKind === 'router' ? (
              <>
                <label htmlFor="onb-gw-type" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                  {isSw ? 'Mfumo wa Router / Gateway' : 'Router / Gateway OS'}
                </label>
                <select
                  id="onb-gw-type"
                  value={deviceType}
                  onChange={(e) => setDeviceType(e.target.value as GatewayDeviceType)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] focus:outline-none focus:border-emerald-400"
                >
                  {GATEWAY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <>
                <label htmlFor="onb-ap-vendor" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                  {isSw ? 'Kampuni ya Access Point' : 'Access Point Vendor'}
                </label>
                <select
                  id="onb-ap-vendor"
                  value={apVendor}
                  onChange={(e) => setApVendor(e.target.value as ApVendor)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] focus:outline-none focus:border-emerald-400"
                >
                  {AP_VENDORS.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </div>
      ) : null}

      {/* Step 2: Serial Number & IP Verification */}
      {setupStep === 2 ? (
        <div className="space-y-4">
          <div>
            <label htmlFor="onb-serial" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
              {isSw ? 'Hatua 2: Serial Number ya Kifaa (Lazima)' : 'Step 2: Device Serial Number (Required)'}
            </label>
            <input
              id="onb-serial"
              type="text"
              value={serialInput}
              onChange={(e) => setSerialInput(e.target.value.toUpperCase())}
              placeholder={hardwareKind === 'router' ? 'HE808492A1B' : 'TP-EAP610-9910'}
              className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] placeholder:text-[#66736E] focus:outline-none focus:border-emerald-400"
            />
            <p className="mt-1.5 text-[11px] text-[#8E9B96]">
              {isSw
                ? 'Inapatikana chini ya kifaa, kwenye boksi, au ndani ya WinBox -> System -> RouterBOARD.'
                : 'Found on the bottom sticker, packaging box, or WinBox -> System -> RouterBOARD.'}
            </p>
            {serialHint ? (
              <div className="mt-2.5 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-400/30 flex items-center gap-2 text-xs text-emerald-200">
                <Cpu className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>
                  <strong>{serialHint.detectedVendor}</strong> — {serialHint.summary}
                </span>
              </div>
            ) : null}
          </div>

          <div>
            <label htmlFor="onb-ip" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
              {isSw ? 'IP / Cloud DDNS ya Kifaa (Hiari)' : 'Device IP / Cloud DDNS (Optional)'}
            </label>
            <input
              id="onb-ip"
              type="text"
              value={deviceAddress}
              onChange={(e) => setDeviceAddress(e.target.value)}
              placeholder="192.168.88.1"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] placeholder:text-[#66736E] focus:outline-none focus:border-emerald-400"
            />
          </div>
        </div>
      ) : null}

      {/* Step 3: Site Name, Location & Wi-Fi SSID */}
      {setupStep === 3 ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="onb-dev-name" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                {isSw ? 'Hatua 3: Jina la Kifaa / Tawi' : 'Step 3: Device / Site Name'}
              </label>
              <input
                id="onb-dev-name"
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder={hardwareKind === 'router' ? 'MikroTik RB4011 - Sinza' : 'TP-Link EAP610 - Ukumbi'}
                className="w-full px-3.5 py-2.5 text-sm bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] placeholder:text-[#66736E] focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label htmlFor="onb-dev-loc" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                {isSw ? 'Eneo / Mji' : 'Location / City'}
              </label>
              <input
                id="onb-dev-loc"
                type="text"
                value={deviceLocation}
                onChange={(e) => setDeviceLocation(e.target.value)}
                placeholder={isSw ? 'Mfano: Sinza Mori, Dar es Salaam' : 'e.g. Sinza Mori, Dar es Salaam'}
                className="w-full px-3.5 py-2.5 text-sm bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] placeholder:text-[#66736E] focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="onb-ssid" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                {isSw ? 'Jina la Wi-Fi (SSID)' : 'Wi-Fi Network Name (SSID)'}
              </label>
              <input
                id="onb-ssid"
                type="text"
                value={wifiSsid}
                onChange={(e) => setWifiSsid(e.target.value)}
                placeholder="BandoLink-Hotspot"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] placeholder:text-[#66736E] focus:outline-none focus:border-emerald-400"
              />
            </div>
            {showBusinessNameField ? (
              <div>
                <label htmlFor="onb-dev-biz" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                  {isSw ? 'Jina la Biashara Yako (Hiari)' : 'Your Business Name (Optional)'}
                </label>
                <input
                  id="onb-dev-biz"
                  type="text"
                  value={deviceBizName}
                  onChange={(e) => setDeviceBizName(e.target.value)}
                  placeholder="Sinza Fast Wi-Fi"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#1C1D22] border border-smoke-500/40 rounded-lg text-[#EBF0EE] placeholder:text-[#66736E] focus:outline-none focus:border-emerald-400"
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Step 4: Guided Setup Checklist, Summary & Final Link Confirmation */}
      {setupStep === 4 ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-[#0C100F] border border-white/[0.1] space-y-2 text-xs">
            <p className="font-semibold text-emerald-400">
              {isSw ? 'Muhtasari wa Kifaa Kinachounganishwa:' : 'Device Summary Ready for Setup:'}
            </p>
            <div className="grid grid-cols-2 gap-2 text-[#C8D2CE]">
              <div>
                <span className="text-[#7F8C87]">{isSw ? 'Aina:' : 'Hardware:'}</span>{' '}
                {hardwareKind === 'router'
                  ? serialHint?.suggestedDeviceType || deviceType
                  : serialHint?.suggestedApVendor || apVendor}
              </div>
              <div className="font-mono">
                <span className="text-[#7F8C87]">SN:</span> {normalizeSerialNumber(serialInput)}
              </div>
              <div>
                <span className="text-[#7F8C87]">{isSw ? 'Jina:' : 'Name:'}</span> {deviceName}
              </div>
              <div>
                <span className="text-[#7F8C87]">{isSw ? 'Eneo:' : 'Site:'}</span> {deviceLocation}
              </div>
              <div className="font-mono">
                <span className="text-[#7F8C87]">SSID:</span> {wifiSsid.trim() || 'BandoLink-WiFi'}
              </div>
              <div className="font-mono">
                <span className="text-[#7F8C87]">IP:</span> {deviceAddress || '192.168.88.1'}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#0C100F] border border-emerald-400/30 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F0F4F6]">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                {isSw
                  ? 'Hatua za Setup Kwenye Kifaa Chako (Baada ya Kuunganisha):'
                  : 'Hardware Setup Checklist (Applied Right After Linking):'}
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#A9B5B0]">
              {setupChecklist.map((line) => (
                <li key={line} className="leading-relaxed">
                  {line}
                </li>
              ))}
            </ul>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#161D24] border border-white/[0.1] text-xs text-[#C8D2CE] cursor-pointer">
            <input
              type="checkbox"
              checked={setupConfirmed}
              onChange={(e) => setSetupConfirmed(e.target.checked)}
              className="mt-0.5 rounded border-smoke-500 text-emerald-500 focus:ring-emerald-400"
            />
            <span>
              {isSw
                ? 'Nimethibitisha Serial Number ni sahihi na niko tayari kupokea skripti/URL ya setup ili kukamilisha muunganisho wa mfumo.'
                : 'I confirm the Serial Number is accurate and I am ready to receive the hardware setup script/URL to unlock the system.'}
            </span>
          </label>
        </div>
      ) : null}

      {combinedError ? (
        <Alert variant="destructive">
          <AlertDescription>{combinedError}</AlertDescription>
        </Alert>
      ) : null}

      {/* Step Navigation Buttons */}
      <div className="flex items-center justify-between gap-3 pt-1">
        {setupStep > 1 ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={linkBusy}
            onClick={() => {
              setStepError('');
              setSetupStep((prev) => (prev > 1 ? ((prev - 1) as DeviceSetupStepNumber) : 1));
            }}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{isSw ? 'Hatua ya Nyuma' : 'Back'}</span>
          </Button>
        ) : (
          <div />
        )}

        {setupStep < 4 ? (
          <Button
            type="button"
            variant="success"
            size="lg"
            onClick={goToNextStep}
            className="flex-1 sm:flex-initial"
          >
            <span>
              {setupStep === 1
                ? isSw
                  ? 'Hatua 2: Weka Serial →'
                  : 'Step 2: Enter Serial →'
                : setupStep === 2
                  ? isSw
                    ? 'Hatua 3: Eneo & Wi-Fi →'
                    : 'Step 3: Site & Wi-Fi →'
                  : isSw
                    ? 'Hatua 4: Kagua Setup →'
                    : 'Step 4: Review Setup →'}
            </span>
          </Button>
        ) : (
          <Button
            type="submit"
            variant="success"
            size="lg"
            disabled={linkBusy}
            className="flex-1 sm:flex-initial"
          >
            <span>
              {linkBusy
                ? isSw
                  ? 'Inaunganisha & Inaandaa Setup...'
                  : 'Linking & Preparing Setup...'
                : isSw
                  ? 'Kamilisha Setup & Unganisha Device'
                  : 'Complete Setup & Link Device'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </form>
  );
}


