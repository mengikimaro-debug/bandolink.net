import React, { useState } from 'react';
import {
  BarChart3,
  Cable,
  Check,
  ChevronDown,
  CreditCard,
  ExternalLink,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Package,
  Router,
  Settings,
  ShieldCheck,
  User,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { useHotspotStore } from '../context/HotspotStoreContext';
import { useLanguage } from '../context/LanguageContext';
import {
  calculateSubscriptionDaysRemaining,
  canAccessSystemModule,
  detectHardwareBySerialPrefix,
  isValidSerialNumber,
  normalizeSerialNumber,
  resolveSubscriptionStatus,
} from '../lib/hotspotEngine';
import type { ApVendor, GatewayDeviceType } from '../lib/types';
import { ADMIN_SHELL_COPY } from '../lib/i18n';
import { OverviewTab } from './admin/OverviewTab';
import { PlansTab } from './admin/PlansTab';
import { VouchersTab } from './admin/VouchersTab';
import { PppoeTab } from './admin/PppoeTab';
import { MikrotikTab } from './admin/MikrotikTab';
import { AccessPointsTab } from './admin/AccessPointsTab';
import { PaymentsTab } from './admin/PaymentsTab';
import { TeamTicketsTab } from './admin/TeamTicketsTab';
import { ResellersOwnerTab } from './admin/ResellersOwnerTab';
import { SubscriptionTab } from './admin/SubscriptionTab';
import { SettingsTab } from './admin/SettingsTab';
import { AdminOnboardingGate, HardwareLinkForm } from './AdminOnboardingGate';
import {
  Button,
  Popover,
  PopoverDescription,
  PopoverFooter,
  PopoverHeader,
  PopoverItem,
  PopoverTitle,
  ReuiLanguagePopover,
} from './reui';
import { resolveNextOpenPopoverId } from '../lib/reuiPopoverEngine';

interface AdminDashboardProps {
  onNavigate: (path: string) => void;
}

type AdminSection =
  | 'overview'
  | 'resellers'
  | 'plans'
  | 'vouchers'
  | 'pppoe'
  | 'mikrotik'
  | 'access-points'
  | 'payments'
  | 'team-tickets'
  | 'subscription'
  | 'settings';

const NAV_ICONS: Array<{ id: AdminSection; icon: React.ComponentType<{ className?: string }>; ownerOnly?: boolean }> = [
  { id: 'overview', icon: LayoutDashboard },
  { id: 'resellers', icon: ShieldCheck, ownerOnly: true },
  { id: 'plans', icon: Package },
  { id: 'vouchers', icon: KeyRound },
  { id: 'pppoe', icon: Cable },
  { id: 'mikrotik', icon: Router },
  { id: 'access-points', icon: Wifi },
  { id: 'payments', icon: BarChart3 },
  { id: 'team-tickets', icon: Users },
  { id: 'subscription', icon: CreditCard },
  { id: 'settings', icon: Settings },
];

export function AdminDashboard({ onNavigate }: AdminDashboardProps) {
  const {
    user,
    operatorProfile,
    subscription,
    onboardingStage,
    cloudSynced,
    loadingCloud,
    settings,
    routers,
    accessPoints,
    signOutAdmin,
    linkDeviceToWorkspace,
  } = useHotspotStore();
  const { lang } = useLanguage();
  const isSw = lang === 'sw';
  const copy = ADMIN_SHELL_COPY[lang];
  const [section, setSection] = useState<AdminSection>(() => {
    try {
      if (new URLSearchParams(window.location.search).get('tab') === 'subscription') {
        return 'subscription';
      }
    } catch {
      // ignore query errors
    }
    return 'overview';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openTopbarPop, setOpenTopbarPop] = useState<string | null>(null);
  const [lockedNotice, setLockedNotice] = useState('');

  function setTopbarPopOpen(id: string, nextOpen: boolean) {
    setOpenTopbarPop((prev) =>
      nextOpen ? resolveNextOpenPopoverId(prev, id) : prev === id ? null : prev
    );
  }
  const [justLinked, setJustLinked] = useState<{
    serialNumber: string;
    name: string;
    kind: 'router' | 'accessPoint';
  } | null>(null);

  // Device linking form state when logged in but no device is linked yet (onboardingStage === 'needs_device')
  const [hardwareKind, setHardwareKind] = useState<'router' | 'accessPoint'>('router');
  const [serialInput, setSerialInput] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [deviceLocation, setDeviceLocation] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');
  const [deviceType, setDeviceType] = useState<GatewayDeviceType>('MikroTik RouterOS');
  const [apVendor, setApVendor] = useState<ApVendor>('Ubiquiti UniFi');
  const [deviceAddress, setDeviceAddress] = useState('192.168.88.1');
  const [linkError, setLinkError] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);

  const normalizedSerial = normalizeSerialNumber(serialInput);
  const serialHint = isValidSerialNumber(normalizedSerial)
    ? detectHardwareBySerialPrefix(normalizedSerial)
    : null;

  const isPlatformOwner = Boolean(operatorProfile?.isPlatformOwner);
  const isLockedUntilDevice = !isPlatformOwner && onboardingStage === 'needs_device';

  const navItems = NAV_ICONS.filter((item) => !item.ownerOnly || isPlatformOwner).map((item) => ({
    ...item,
    label: copy.navLabels[item.id],
    locked: isPlatformOwner ? false : !canAccessSystemModule(onboardingStage, item.id),
  }));
  const activeNav = isLockedUntilDevice
    ? { id: 'link-device' as const, icon: Router, label: isSw ? 'Unganisha Device Kwanza' : 'Link Device First' }
    : navItems.find((n) => n.id === section) || navItems[0];

  function handleSelectSection(itemId: AdminSection, itemLabel: string) {
    if (!isPlatformOwner && !canAccessSystemModule(onboardingStage, itemId)) {
      setLockedNotice(
        isSw
          ? `Imefungwa: Baada ya kujiunga, unganisha Device yako (MikroTik / Access Point) kwanza ndipo "${itemLabel}" na chaguo zingine zifanye kazi.`
          : `Locked: After joining, link your Device (MikroTik / Access Point) first before "${itemLabel}" and other options can work.`
      );
      return;
    }
    setLockedNotice('');
    setSection(itemId);
  }

  async function handleMandatoryDeviceLink(e: React.FormEvent) {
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
        ssid: wifiSsid.trim() || `${(operatorProfile?.businessName || 'BandoLink').trim()}-WiFi`,
        deviceType: hardwareKind === 'router' ? serialHint?.suggestedDeviceType || deviceType : undefined,
        apVendor: hardwareKind === 'accessPoint' ? serialHint?.suggestedApVendor || apVendor : undefined,
        address: deviceAddress.trim() || '192.168.88.1',
        businessName: operatorProfile?.businessName || undefined,
      });
      if (!res.ok) {
        setLinkError(res.error || (isSw ? 'Imeshindwa kuunganisha kifaa.' : 'Failed to link device.'));
        return;
      }
      setLockedNotice('');
      setJustLinked({
        serialNumber: normalizedSerial,
        name: deviceName.trim(),
        kind: hardwareKind,
      });
      setSection(hardwareKind === 'accessPoint' ? 'access-points' : 'mikrotik');
    } finally {
      setLinkBusy(false);
    }
  }

  // Enforce mandatory Join / Sign In first before accessing Dashboard shell
  if (onboardingStage === 'needs_join') {
    return (
      <AdminOnboardingGate
        onNavigate={onNavigate}
        onDeviceLinked={(info) => {
          setJustLinked(info);
          setSection(info.kind === 'accessPoint' ? 'access-points' : 'mikrotik');
        }}
      />
    );
  }

  const primarySerial = justLinked?.serialNumber || routers[0]?.serialNumber || '';
  const operatorLabel = user?.displayName || user?.email || operatorProfile?.fullName || operatorProfile?.businessName || '';
  const subStatus = isPlatformOwner ? 'Active' : resolveSubscriptionStatus(subscription);
  const subDaysLeft = subscription ? calculateSubscriptionDaysRemaining(subscription.currentPeriodEnd) : 0;

  return (
    <div className="min-h-screen bg-[#ECEEEF] text-[#151B20] flex">
      {/* Desktop Sidebar (252px) */}
      <aside className="hidden lg:flex lg:flex-col w-[252px] shrink-0 bg-[#F4F6F8] border-r border-smoke-200 sticky top-0 h-screen overflow-y-auto no-print">
        <div className="h-16 px-6 flex items-center justify-between border-b border-smoke-200 bg-ace-900">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-lg font-bold tracking-tight text-[#F0F4F6] font-[var(--font-display)] whitespace-nowrap cursor-pointer"
          >
            {settings.businessName || 'BandoLink.net'}
          </button>
        </div>

        <nav aria-label={copy.navAriaLabel} className="flex-1 px-3 py-4 space-y-1">
          {isLockedUntilDevice ? (
            <div className="mb-2 px-3 py-2.5 text-sm font-semibold rounded-lg bg-ace-100 text-ace-900 border border-ace-200 flex items-center gap-3">
              <Router className="w-4 h-4 text-ace-700 shrink-0" />
              <span className="truncate">{isSw ? 'Unganisha Device' : 'Link Device'}</span>
            </div>
          ) : null}
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = !isLockedUntilDevice && section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-disabled={item.locked}
                onClick={() => handleSelectSection(item.id, item.label)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  item.locked
                    ? 'text-smoke-400 bg-smoke-100/60 opacity-75 hover:bg-amber-50 hover:text-amber-900'
                    : active
                      ? 'bg-ace-100 text-ace-900 font-semibold border border-ace-200'
                      : 'text-smoke-600 hover:text-ace-950 hover:bg-smoke-100'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      item.locked ? 'text-smoke-400' : active ? 'text-ace-700' : 'text-smoke-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.locked ? (
                  <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-smoke-200 space-y-2.5 bg-smoke-50">
          <button
            type="button"
            disabled={isLockedUntilDevice}
            onClick={() => onNavigate(primarySerial ? `/portal?sn=${encodeURIComponent(primarySerial)}` : '/portal')}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#F0F4F6] bg-ace-700 hover:bg-ace-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
          >
            {isLockedUntilDevice ? (
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isSw ? 'Muonekano wa Mteja (/portal)' : 'Customer Portal (/portal)'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="w-full py-1.5 text-xs text-smoke-600 hover:text-ace-900 transition-colors cursor-pointer"
          >
            {copy.backWebsiteBtn}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold text-slate-950">{settings.businessName || 'BandoLink.net'}</span>
              <button
                type="button"
                aria-label={copy.closeMenuAria}
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label={copy.mobileNavAriaLabel} className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = !isLockedUntilDevice && section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      handleSelectSection(item.id, item.label);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      item.locked
                        ? 'text-slate-400 opacity-75'
                        : active
                          ? 'bg-emerald-50 text-emerald-900 font-semibold'
                          : 'text-slate-600'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.locked ? <Lock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 space-y-2">
              <button
                type="button"
                disabled={isLockedUntilDevice}
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/portal');
                }}
                className="w-full py-2 text-xs font-semibold text-slate-800 bg-slate-100 disabled:opacity-50 rounded-lg"
              >
                {isSw ? 'Muonekano wa Mteja (/portal)' : 'Customer Portal (/portal)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/');
                }}
                className="w-full py-2 text-xs text-slate-600"
              >
                {copy.websiteShort}
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Breadcrumb Top Bar — All Options Open in ReUI Pop Views */}
        <header className="h-16 bg-white border-b border-smoke-200 px-6 flex items-center justify-between gap-4 no-print relative z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label={copy.openMenuAria}
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Quick Section Switcher ReUI Pop View */}
            <Popover
              open={openTopbarPop === 'sections'}
              onOpenChange={(next) => setTopbarPopOpen('sections', next)}
              align="start"
              surface="light"
              widthClassName="w-[300px]"
              ariaLabel={copy.navAriaLabel}
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  className={`flex items-center gap-2 text-sm min-w-0 px-2.5 py-1.5 -ml-2 rounded-lg transition-colors cursor-pointer ${
                    open ? 'bg-slate-100' : 'hover:bg-slate-100/80'
                  }`}
                >
                  <span className="text-slate-400 hidden sm:inline">{copy.dashboardBreadcrumb}</span>
                  <span className="text-slate-300 hidden sm:inline">/</span>
                  <h1 className="font-semibold text-slate-950 truncate">{activeNav.label}</h1>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              )}
            >
              <PopoverHeader surface="light">
                <PopoverTitle>{copy.dashboardBreadcrumb}</PopoverTitle>
                <PopoverDescription surface="light">
                  {isSw ? 'Chagua moduli ya kusimamia haraka.' : 'Switch directly to any workspace module.'}
                </PopoverDescription>
              </PopoverHeader>
              <div className="p-1.5 space-y-0.5 max-h-72 overflow-y-auto">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = !isLockedUntilDevice && section === item.id;
                  return (
                    <PopoverItem
                      key={item.id}
                      surface="light"
                      active={isActive}
                      icon={<Icon className="w-3.5 h-3.5" aria-hidden="true" />}
                      title={item.label}
                      trailing={
                        item.locked ? (
                          <Lock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                        ) : isActive ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                        ) : null
                      }
                      onClick={() => {
                        handleSelectSection(item.id, item.label);
                        setOpenTopbarPop(null);
                      }}
                    />
                  );
                })}
              </div>
            </Popover>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Owner Recognition or Subscription Status ReUI Pop View */}
            {isPlatformOwner ? (
              <Popover
                open={openTopbarPop === 'owner-role'}
                onOpenChange={(next) => setTopbarPopOpen('owner-role', next)}
                align="end"
                surface="light"
                widthClassName="w-[310px]"
                ariaLabel={isSw ? 'Hadhi ya Mmiliki wa Mfumo' : 'Platform Owner Status'}
                className="hidden md:inline-flex"
                trigger={({ open, toggle }) => (
                  <button
                    type="button"
                    onClick={toggle}
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span>{isSw ? 'Mmiliki wa Mfumo (Owner)' : 'Platform Owner'}</span>
                    <ChevronDown
                      className={`w-3 h-3 opacity-75 transition-transform ${open ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                )}
              >
                <PopoverHeader surface="light">
                  <PopoverTitle>
                    {isSw ? 'Akaunti ya Mmiliki wa Mfumo' : 'Platform Owner Account'}
                  </PopoverTitle>
                  <PopoverDescription surface="light">
                    {operatorProfile?.businessName || 'BandoLink.net'} · {isSw ? 'Mamlaka Kamili' : 'Full Control'}
                  </PopoverDescription>
                </PopoverHeader>
                <div className="p-3 text-xs text-slate-600 leading-relaxed space-y-1.5">
                  <p>
                    {isSw
                      ? 'Umeingia kama Mmiliki Mkuu wa seva hii. Huna ada ya mwezi na unaweza kubadilisha bei za vifurushi, kutoa voucher, na kupokea malipo ya wateja moja kwa moja.'
                      : 'You are signed in as the sole Platform Owner. Manage bundle prices, print vouchers, and collect customer payments directly.'}
                  </p>
                </div>
              </Popover>
            ) : (
              <Popover
                open={openTopbarPop === 'subscription'}
                onOpenChange={(next) => setTopbarPopOpen('subscription', next)}
                align="end"
                surface="light"
                widthClassName="w-[300px]"
                ariaLabel={copy.navLabels.subscription}
                className="hidden md:inline-flex"
                trigger={({ open, toggle }) => (
                  <button
                    type="button"
                    onClick={toggle}
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs tabular-nums font-semibold rounded-lg border transition-colors cursor-pointer ${
                      isLockedUntilDevice
                        ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                        : subStatus === 'Active'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                          : subStatus === 'Grace'
                            ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                            : 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
                    }`}
                  >
                    {isLockedUntilDevice ? <Lock className="w-3 h-3 text-amber-700" aria-hidden="true" /> : null}
                    <span>{subscription?.tier || 'Standard'}</span>
                    <span>·</span>
                    <span>
                      {subDaysLeft} {lang === 'sw' ? 'siku' : 'd'}
                    </span>
                    <ChevronDown
                      className={`w-3 h-3 opacity-75 transition-transform ${open ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                )}
              >
                <PopoverHeader surface="light">
                  <PopoverTitle>
                    {isSw ? 'Ada ya Mwezi ya Mfumo' : 'Monthly System Subscription'}
                  </PopoverTitle>
                  <PopoverDescription surface="light">
                    {subscription?.tier || 'Standard'} · {subStatus} · {subDaysLeft}{' '}
                    {isSw ? 'siku zimebaki' : 'days remaining'}
                  </PopoverDescription>
                </PopoverHeader>
                <div className="p-3 text-xs text-slate-600 leading-relaxed">
                  {isSw
                    ? 'Kuingia kwenye akaunti ni bure. Ada ya mwezi inawezesha Captive Portal, RADIUS, na PPPoE kufanya kazi bila kikomo.'
                    : 'Account login is always free. Monthly usage fee keeps Captive Portal, RADIUS, and PPPoE active.'}
                </div>
                <PopoverFooter surface="light">
                  <Button
                    size="sm"
                    variant="lightPrimary"
                    className="w-full"
                    onClick={() => {
                      handleSelectSection('subscription', copy.navLabels.subscription);
                      setOpenTopbarPop(null);
                    }}
                  >
                    <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isSw ? 'Simamia Ada ya Mwezi' : 'Manage Subscription'}</span>
                  </Button>
                </PopoverFooter>
              </Popover>
            )}

            {/* Language Switcher ReUI Pop View */}
            <ReuiLanguagePopover
              surface="light"
              open={openTopbarPop === 'lang'}
              onOpenChange={(next) => setTopbarPopOpen('lang', next)}
            />

            {/* Operator Account & Actions ReUI Pop View */}
            <Popover
              open={openTopbarPop === 'profile'}
              onOpenChange={(next) => setTopbarPopOpen('profile', next)}
              align="end"
              surface="light"
              widthClassName="w-[300px]"
              ariaLabel={isSw ? 'Akaunti ya Msimamizi' : 'Operator account'}
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    open
                      ? 'bg-slate-100 border-slate-400'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="w-7 h-7 rounded-md bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {(operatorLabel || 'OP').slice(0, 2).toUpperCase()}
                  </span>
                  <span className="hidden sm:block text-left min-w-0">
                    <span className="block text-xs font-semibold text-slate-900 truncate max-w-[140px]">
                      {operatorLabel || (isSw ? 'Mmiliki' : 'Owner')}
                    </span>
                    <span className="block text-[10px] text-emerald-700 leading-tight">
                      {isPlatformOwner
                        ? isSw
                          ? 'Mmiliki wa Mfumo'
                          : 'Platform Owner'
                        : user
                          ? loadingCloud
                            ? copy.syncingCloud
                            : cloudSynced
                              ? copy.cloudSynced
                              : copy.connected
                          : isSw
                            ? 'Database & Kifaa Hai'
                            : 'DB & Hardware Synced'}
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              )}
            >
              <PopoverHeader surface="light">
                <PopoverTitle>{operatorLabel || (isSw ? 'Mmiliki wa Mfumo' : 'Platform Owner')}</PopoverTitle>
                <PopoverDescription surface="light">
                  {routers.length} {isSw ? 'Router' : 'Router(s)'} · {accessPoints.length} AP
                </PopoverDescription>
              </PopoverHeader>
              <div className="p-2 space-y-1">
                <PopoverItem
                  surface="light"
                  disabled={isLockedUntilDevice}
                  icon={<ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={isSw ? 'Muonekano wa Mteja (/portal — Test)' : 'Customer Portal Preview (/portal)'}
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate(primarySerial ? `/portal?sn=${encodeURIComponent(primarySerial)}` : '/portal');
                  }}
                />
                <PopoverItem
                  surface="light"
                  icon={<User className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={isSw ? 'App ya Mteja (/app — Preview)' : 'Customer App Preview (/app)'}
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/app');
                  }}
                />
                <PopoverItem
                  surface="light"
                  icon={<Settings className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={copy.backWebsiteBtn}
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/');
                  }}
                />
              </div>
              <PopoverFooter surface="light">
                <Button
                  size="sm"
                  variant="lightOutline"
                  className="w-full text-rose-700 border-rose-200 hover:bg-rose-50"
                  onClick={() => {
                    setOpenTopbarPop(null);
                    void signOutAdmin();
                  }}
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copy.signOut}</span>
                </Button>
              </PopoverFooter>
            </Popover>
          </div>
        </header>

        {lockedNotice ? (
          <div
            role="alert"
            className="px-6 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 font-medium no-print"
          >
            <span className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>{lockedNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setLockedNotice('')}
              className="text-amber-800 hover:text-amber-950 font-semibold cursor-pointer"
            >
              {isSw ? 'Funga' : 'Dismiss'}
            </button>
          </div>
        ) : null}

        {!isPlatformOwner && !isLockedUntilDevice && subStatus === 'Expired' && section !== 'subscription' ? (
          <div className="px-6 py-2.5 bg-red-50 border-b border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs text-red-900 no-print">
            <span>
              {lang === 'sw'
                ? 'Ada ya kila mwezi ya kutumia mfumo (Captive Portal, RADIUS & PPPoE) imeisha muda. Kuingia kwenye akaunti bado ni bure, lakini uendeshaji wa portal umesitishwa hadi utakapolipia.'
                : 'Your monthly system usage fee (Captive Portal, RADIUS & PPPoE) has expired. Account login stays free, while portal operations are paused until renewed.'}
            </span>
            <button
              type="button"
              onClick={() => setSection('subscription')}
              className="font-semibold text-red-800 underline cursor-pointer"
            >
              {lang === 'sw' ? 'Lipia Ada Sasa →' : 'Pay Monthly Fee →'}
            </button>
          </div>
        ) : null}

        {justLinked ? (
          <div className="px-6 py-3 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950 no-print">
            <span>
              <strong>{justLinked.name}</strong> (SN: <span className="font-mono">{justLinked.serialNumber}</span>){' '}
              {lang === 'sw'
                ? 'imeunganishwa na mfumo! Nakili skripti ya .rsc au kiungo cha Captive Portal hapa chini.'
                : 'is now linked to the system! Copy your .rsc script or Captive Portal URL below.'}
            </span>
            <button
              type="button"
              onClick={() => setJustLinked(null)}
              className="text-emerald-800 hover:text-emerald-950 font-semibold cursor-pointer"
            >
              {lang === 'sw' ? 'Funga' : 'Dismiss'}
            </button>
          </div>
        ) : null}

        <main className="flex-1 p-6 max-w-[1360px] w-full mx-auto">
          {isLockedUntilDevice ? (
            <div className="max-w-3xl mx-auto space-y-6">
              <div className="bg-white border border-amber-300 rounded-xl p-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold mb-3">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isSw
                      ? 'Hatua ya Lazima Baada ya Kujiunga · Unganisha Device Kwanza'
                      : 'Mandatory Step After Joining · Link Your Device First'}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-950">
                  {isSw
                    ? 'Unganisha MikroTik au Access Point Yako Ili Chaguo Zingine Zifanye Kazi'
                    : 'Connect Your MikroTik or Access Point to Unlock All System Options'}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  {isSw
                    ? 'Umefanikiwa kujiunga! Ili Vifurushi, Voucher, PPPoE, Captive Portal, Malipo, Mawakala na Ada ya Mwezi vifanye kazi, lazima uunganishe (link) Device yako angalau moja hapa chini.'
                    : 'Your account is active! To unlock Bundles, Vouchers, PPPoE, Captive Portal, Payments, Operators, and Monthly Billing, you must link at least one hardware Device below.'}
                </p>
              </div>

              <div className="bg-[#1D252C] border border-ace-400/30 rounded-2xl p-6 md:p-8 text-[#F0F4F6] shadow-lg">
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
                  deviceBizName={operatorProfile?.businessName || ''}
                  setDeviceBizName={() => {}}
                  radiusHost={settings.radiusHost}
                  existingSerials={[
                    ...routers.map((r) => r.serialNumber),
                    ...accessPoints.map((a) => a.serialNumber || ''),
                  ]}
                  linkError={linkError}
                  linkBusy={linkBusy}
                  onSubmit={handleMandatoryDeviceLink}
                />
              </div>
            </div>
          ) : (
            <>
              {section === 'overview' ? (
                <OverviewTab onSelectTab={(next) => setSection(next as AdminSection)} />
              ) : null}
              {section === 'resellers' && isPlatformOwner ? <ResellersOwnerTab /> : null}
              {section === 'plans' ? <PlansTab /> : null}
              {section === 'vouchers' ? <VouchersTab /> : null}
              {section === 'pppoe' ? <PppoeTab /> : null}
              {section === 'mikrotik' ? <MikrotikTab /> : null}
              {section === 'access-points' ? <AccessPointsTab /> : null}
              {section === 'payments' ? <PaymentsTab /> : null}
              {section === 'team-tickets' ? <TeamTicketsTab /> : null}
              {section === 'subscription' ? <SubscriptionTab /> : null}
              {section === 'settings' ? <SettingsTab /> : null}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
