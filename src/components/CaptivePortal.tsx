import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Cpu,
  KeyRound,
  Loader2,
  LogOut,
  PhoneCall,
  RefreshCw,
  Router,
  Smartphone,
  UserPlus,
  Wifi,
  Zap,
} from 'lucide-react';
import { useHotspotStore } from '../context/HotspotStoreContext';
import { useLanguage } from '../context/LanguageContext';
import { PORTAL_COPY } from '../lib/i18n';
import {
  buildCaptiveAutoLoginPayload,
  detectHardwareBySerialPrefix,
  detectMobileProvider,
  formatTzs,
  identifyDeviceBySerial,
  isValidSerialNumber,
  normalizeSerialNumber,
  normalizeTanzanianPhone,
  parseCaptivePortalParams,
  resolveCaptivePortalAccess,
  resolveSubscriptionStatus,
} from '../lib/hotspotEngine';
import type {
  HotspotPlan,
  HotspotSession,
  PaymentOrder,
  PaymentProvider,
  PortalContextData,
} from '../lib/types';
import type { SmsPaymentInstructions } from '../lib/smsGatewayEngine';
import { MIKROTIK_RACK_BG } from './XenfiShowcaseSections';
import {
  Popover,
  PopoverDescription,
  PopoverHeader,
  PopoverItem,
  PopoverTitle,
  ReuiLanguagePopover,
} from './reui';
import { resolveNextOpenPopoverId } from '../lib/reuiPopoverEngine';

interface CaptivePortalProps {
  initialPlanId?: string;
  onNavigate: (path: string) => void;
  embedded?: boolean;
}

const PROVIDERS: PaymentProvider[] = ['M-Pesa', 'Mixx by Yas', 'Airtel Money', 'Halopesa'];

export function CaptivePortal({ initialPlanId, onNavigate, embedded = false }: CaptivePortalProps) {
  const {
    isAuthenticated,
    operatorProfile,
    subscription,
    plans,
    routers,
    accessPoints,
    settings,
    gatewayHealth,
    recordOrder,
    completeOrderAndConnect,
    redeemVoucher,
    disconnectSession,
    linkDeviceToWorkspace,
  } = useHotspotStore();
  const { lang } = useLanguage();
  const copy = PORTAL_COPY[lang];
  const isSw = lang === 'sw';

  const [portalContext, setPortalContext] = useState<PortalContextData | null>(null);

  const urlQueryParams = useMemo(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      return {
        resellerId: (sp.get('reseller') || sp.get('resellerId') || '').trim(),
        sn: (sp.get('sn') || sp.get('serial') || '').trim(),
      };
    } catch {
      return { resellerId: '', sn: '' };
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadPortalContext() {
      if (!urlQueryParams.resellerId && !urlQueryParams.sn) return;
      try {
        const qs = new URLSearchParams();
        if (urlQueryParams.resellerId) qs.set('reseller', urlQueryParams.resellerId);
        if (urlQueryParams.sn) qs.set('sn', urlQueryParams.sn);
        const res = await fetch(`/api/public/portal-context?${qs.toString()}`);
        const data = await res.json();
        if (!cancelled && res.ok && data?.context) {
          setPortalContext(data.context as PortalContextData);
        }
      } catch {
        // Ignore transient network errors and rely on store defaults
      }
    }
    void loadPortalContext();
    return () => {
      cancelled = true;
    };
  }, [urlQueryParams.resellerId, urlQueryParams.sn]);

  const effectivePlans = portalContext?.scope === 'reseller' ? portalContext.plans : plans;
  const effectiveRouters = portalContext?.scope === 'reseller' ? portalContext.routers : routers;
  const effectiveAps = portalContext?.scope === 'reseller' ? portalContext.accessPoints : accessPoints;
  const effectiveSettings = useMemo(
    () =>
      portalContext?.scope === 'reseller'
        ? {
            ...settings,
            businessName: portalContext.businessName,
            wifiSsid: portalContext.wifiSsid,
            supportPhone: portalContext.supportPhone,
            welcomeMessage: portalContext.welcomeMessage,
            captiveLoginUrl: portalContext.captiveLoginUrl,
          }
        : settings,
    [portalContext, settings]
  );

  const activePlans = useMemo(
    () => effectivePlans.filter((p) => p.active && p.serviceType !== 'PPPoE'),
    [effectivePlans]
  );
  const [tab, setTab] = useState<'buy' | 'voucher'>('buy');
  const [openTopbarPop, setOpenTopbarPop] = useState<string | null>(null);

  function setTopbarPopOpen(id: string, nextOpen: boolean) {
    setOpenTopbarPop((prev) =>
      nextOpen ? resolveNextOpenPopoverId(prev, id) : prev === id ? null : prev
    );
  }
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    initialPlanId || activePlans[0]?.id || ''
  );
  const [phone, setPhone] = useState('');
  const [provider, setProvider] = useState<PaymentProvider>('M-Pesa');
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [activeOrder, setActiveOrder] = useState<{
    order: PaymentOrder;
    plan: HotspotPlan;
    mode: string;
    message: string;
    paymentInstructions?: SmsPaymentInstructions;
  } | null>(null);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [copiedPayNumber, setCopiedPayNumber] = useState(false);

  const [voucherInput, setVoucherInput] = useState('');
  const [voucherError, setVoucherError] = useState('');
  const [voucherBusy, setVoucherBusy] = useState(false);

  const [connectedSession, setConnectedSession] = useState<HotspotSession | null>(null);
  const [wasAutoConnected, setWasAutoConnected] = useState(false);
  const [routerHandoffDone, setRouterHandoffDone] = useState(false);
  const [remainingText, setRemainingText] = useState('');

  const finalizingOrderRef = useRef<string | null>(null);
  const submittedSessionRef = useRef<string | null>(null);
  const autoLoginFormRef = useRef<HTMLFormElement | null>(null);

  const [quickLinkKind, setQuickLinkKind] = useState<'router' | 'accessPoint'>('router');
  const [quickSerial, setQuickSerial] = useState('');
  const [quickDeviceName, setQuickDeviceName] = useState('');
  const [quickLocation, setQuickLocation] = useState('');
  const [quickLinkError, setQuickLinkError] = useState('');
  const [quickLinkBusy, setQuickLinkBusy] = useState(false);

  const mikrotikParams = useMemo(
    () => parseCaptivePortalParams(window.location.search, effectiveSettings.captiveLoginUrl),
    [effectiveSettings.captiveLoginUrl]
  );

  const recognizedDevice = useMemo(() => {
    if (!mikrotikParams.serial) return null;
    return identifyDeviceBySerial(mikrotikParams.serial, effectiveRouters, effectiveAps);
  }, [effectiveAps, effectiveRouters, mikrotikParams.serial]);

  const subscriptionExpired =
    portalContext?.scope === 'reseller'
      ? !portalContext.operational
      : Boolean(subscription && resolveSubscriptionStatus(subscription) === 'Expired');

  const portalAccess = useMemo(
    () =>
      portalContext?.scope === 'reseller'
        ? portalContext.operational
          ? { ready: true as const }
          : { ready: false as const, reason: 'subscription_expired' as const }
        : resolveCaptivePortalAccess({
            hasUrlSerial: Boolean(mikrotikParams.serial),
            routersCount: routers.length,
            accessPointsCount: accessPoints.length,
            subscriptionExpired,
          }),
    [accessPoints.length, mikrotikParams.serial, portalContext, routers.length, subscriptionExpired]
  );

  const quickNormalizedSerial = useMemo(() => normalizeSerialNumber(quickSerial), [quickSerial]);
  const quickSerialHint = useMemo(() => {
    if (!isValidSerialNumber(quickNormalizedSerial)) return null;
    return detectHardwareBySerialPrefix(quickNormalizedSerial);
  }, [quickNormalizedSerial]);

  const activeLinkedDeviceSummary = useMemo(() => {
    if (recognizedDevice) {
      const label =
        recognizedDevice.kind === 'router' && recognizedDevice.router
          ? recognizedDevice.router.name
          : recognizedDevice.kind === 'accessPoint' && recognizedDevice.accessPoint
            ? recognizedDevice.accessPoint.name
            : recognizedDevice.hardwareHint.detectedVendor;
      const loc =
        recognizedDevice.router?.location || recognizedDevice.accessPoint?.location || '';
      return { name: label, serial: recognizedDevice.serialNumber, location: loc };
    }
    if (routers[0]) {
      return {
        name: routers[0].name,
        serial: routers[0].serialNumber,
        location: routers[0].location,
      };
    }
    if (accessPoints[0]) {
      return {
        name: accessPoints[0].name,
        serial: accessPoints[0].serialNumber || accessPoints[0].macAddress,
        location: accessPoints[0].location,
      };
    }
    return null;
  }, [accessPoints, recognizedDevice, routers]);

  async function handleQuickLinkSubmit(e: React.FormEvent) {
    e.preventDefault();
    setQuickLinkError('');
    if (!isValidSerialNumber(quickNormalizedSerial)) {
      setQuickLinkError(
        isSw
          ? 'Weka Serial Number sahihi ya MikroTik au Access Point (herufi/namba 4–64, mfano: HE808492A1B).'
          : 'Enter a valid MikroTik or Access Point Serial Number (4–64 alphanumeric characters, e.g. HE808492A1B).'
      );
      return;
    }
    setQuickLinkBusy(true);
    try {
      const res = await linkDeviceToWorkspace({
        kind: quickLinkKind,
        serialNumber: quickNormalizedSerial,
        name:
          quickDeviceName.trim() ||
          (quickSerialHint?.detectedVendor
            ? `${quickSerialHint.detectedVendor} (${quickNormalizedSerial.slice(-4)})`
            : `Hotspot ${quickNormalizedSerial.slice(-4)}`),
        location: quickLocation.trim() || 'Dar es Salaam',
        ssid: settings.wifiSsid || 'BandoLink-WiFi',
      });
      if (!res.ok) {
        setQuickLinkError(res.error || (isSw ? 'Imeshindwa kuunganisha kifaa.' : 'Failed to link device.'));
      }
    } finally {
      setQuickLinkBusy(false);
    }
  }

  const resolvedClientInfo = useMemo(() => {
    const routerName =
      recognizedDevice?.kind === 'router' && recognizedDevice.router
        ? recognizedDevice.router.name
        : recognizedDevice?.kind === 'accessPoint' && recognizedDevice.accessPoint
          ? recognizedDevice.accessPoint.routerName
          : undefined;
    const apName =
      recognizedDevice?.kind === 'accessPoint' && recognizedDevice.accessPoint
        ? recognizedDevice.accessPoint.name
        : undefined;
    return {
      mac: mikrotikParams.mac,
      ip: mikrotikParams.ip,
      deviceSerial: recognizedDevice?.serialNumber || mikrotikParams.serial,
      routerName,
      apName,
    };
  }, [mikrotikParams.ip, mikrotikParams.mac, mikrotikParams.serial, recognizedDevice]);

  const autoLoginPayload = useMemo(() => {
    if (!connectedSession) return null;
    return buildCaptiveAutoLoginPayload({
      linkLogin: mikrotikParams.linkLogin,
      linkOrig: mikrotikParams.linkOrig,
      voucherCode: connectedSession.voucherCode,
      hasExplicitRouterRedirect: mikrotikParams.hasExplicitRouterRedirect,
    });
  }, [connectedSession, mikrotikParams]);

  // Automatically submit credentials to MikroTik / Access Point captive login URL when arriving from a real router redirect
  useEffect(() => {
    if (!connectedSession || !autoLoginPayload?.shouldAutoSubmit) return;
    if (submittedSessionRef.current === connectedSession.id) return;
    submittedSessionRef.current = connectedSession.id;

    const timer = window.setTimeout(() => {
      if (autoLoginFormRef.current) {
        try {
          autoLoginFormRef.current.submit();
          setRouterHandoffDone(true);
        } catch {
          // User can tap the fallback router login button if the browser blocks iframe submission
        }
      }
    }, 150);

    return () => window.clearTimeout(timer);
  }, [autoLoginPayload, connectedSession]);

  useEffect(() => {
    if (initialPlanId && activePlans.some((p) => p.id === initialPlanId)) {
      setSelectedPlanId(initialPlanId);
      setTab('buy');
    } else if (!selectedPlanId && activePlans[0]) {
      setSelectedPlanId(activePlans[0].id);
    }
  }, [activePlans, initialPlanId, selectedPlanId]);

  useEffect(() => {
    if (!connectedSession) return;
    const updateTimer = () => {
      const diffMs = new Date(connectedSession.expiresAt).getTime() - Date.now();
      if (diffMs <= 0) {
        setRemainingText(copy.timeExpired);
        return;
      }
      const totalSec = Math.floor(diffMs / 1000);
      const hrs = Math.floor(totalSec / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      setRemainingText(
        `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      );
    };
    updateTimer();
    const timer = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timer);
  }, [connectedSession, copy.timeExpired]);

  const selectedPlan = activePlans.find((p) => p.id === selectedPlanId) || activePlans[0];

  const finalizePaymentAndAutoConnect = useCallback(
    async (order: PaymentOrder, plan: HotspotPlan, voucherCode: string) => {
      if (finalizingOrderRef.current === order.orderId) return;
      finalizingOrderRef.current = order.orderId;
      try {
        const { session } = await completeOrderAndConnect(
          order.orderId,
          voucherCode,
          plan,
          order.phone,
          resolvedClientInfo
        );
        setWasAutoConnected(true);
        setRouterHandoffDone(false);
        setVoucherInput(voucherCode);
        setActiveOrder(null);
        setConnectedSession(session);
      } finally {
        finalizingOrderRef.current = null;
      }
    },
    [completeOrderAndConnect, resolvedClientInfo]
  );

  const confirmSandboxAndConnect = useCallback(
    async (target: { order: PaymentOrder; plan: HotspotPlan; mode: string; message: string }) => {
      if (finalizingOrderRef.current === target.order.orderId) return;
      setConfirmingPayment(true);
      setOrderError('');
      try {
        const res = await fetch(
          `/api/payment/orders/${encodeURIComponent(target.order.orderId)}/simulate-callback`,
          { method: 'POST' }
        );
        const data = await res.json();
        if (!res.ok || !data.success || !data.order?.voucherCode) {
          setOrderError(data.message || copy.errors.confirmFailed);
          return;
        }
        const code = String(data.order.voucherCode);
        await finalizePaymentAndAutoConnect(target.order, target.plan, code);
      } catch {
        setOrderError(copy.errors.confirmException);
      } finally {
        setConfirmingPayment(false);
      }
    },
    [copy.errors.confirmException, copy.errors.confirmFailed, finalizePaymentAndAutoConnect]
  );

  // Automatic live polling for Selcom USSD callbacks + automatic instant connect in Sandbox mode
  useEffect(() => {
    if (!activeOrder || activeOrder.order.status !== 'Pending' || connectedSession) return;
    let cancelled = false;

    const pollOrderStatus = async () => {
      try {
        const res = await fetch(
          `/api/payment/orders/${encodeURIComponent(activeOrder.order.orderId)}`
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (
          !cancelled &&
          data.success &&
          data.order?.status === 'Paid' &&
          data.order?.voucherCode
        ) {
          await finalizePaymentAndAutoConnect(
            activeOrder.order,
            activeOrder.plan,
            String(data.order.voucherCode)
          );
        }
      } catch {
        // Keep polling while awaiting mobile money callback
      }
    };

    const pollInterval = window.setInterval(() => {
      void pollOrderStatus();
    }, 2000);

    // In Sandbox mode (when live Selcom keys aren't set), auto-complete USSD and auto-connect Wi-Fi seamlessly
    let sandboxTimer: number | undefined;
    if (activeOrder.mode === 'sandbox') {
      sandboxTimer = window.setTimeout(() => {
        if (!cancelled) {
          void confirmSandboxAndConnect(activeOrder);
        }
      }, 1500);
    }

    return () => {
      cancelled = true;
      window.clearInterval(pollInterval);
      if (sandboxTimer !== undefined) {
        window.clearTimeout(sandboxTimer);
      }
    };
  }, [activeOrder, confirmSandboxAndConnect, connectedSession, finalizePaymentAndAutoConnect]);

  function handlePhoneChange(value: string) {
    setPhone(value);
    if (value.replace(/[^\d]/g, '').length >= 4) {
      setProvider(detectMobileProvider(value));
    }
  }

  async function handleStartPayment(e: React.FormEvent) {
    e.preventDefault();
    setOrderError('');
    if (!selectedPlan) {
      setOrderError(copy.errors.noPlan);
      return;
    }
    const normalized = normalizeTanzanianPhone(phone);
    if (!normalized) {
      setOrderError(copy.errors.invalidPhone);
      return;
    }

    setOrderBusy(true);
    try {
      const res = await fetch('/api/payment/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          planId: selectedPlan.id,
          planName: selectedPlan.name,
          amountTzs: selectedPlan.priceTzs,
          phone: normalized,
          ...(portalContext?.resellerId ? { resellerId: portalContext.resellerId } : {}),
          ...(resolvedClientInfo.deviceSerial ? { deviceSerial: resolvedClientInfo.deviceSerial } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setOrderError(data.message || copy.errors.orderFailed);
        return;
      }
      const now = new Date().toISOString();
      const orderRecord: PaymentOrder = {
        id: `ord_${String(data.order.orderId).toLowerCase()}`,
        orderId: data.order.orderId,
        planId: selectedPlan.id,
        planName: selectedPlan.name,
        amountTzs: selectedPlan.priceTzs,
        phone: normalized,
        provider,
        status: 'Pending',
        ownerId: portalContext?.resellerId || 'portal-client',
        createdAt: now,
        updatedAt: now,
      };
      await recordOrder(orderRecord);
      setActiveOrder({
        order: orderRecord,
        plan: selectedPlan,
        mode: data.mode || 'sandbox',
        message: data.message,
        paymentInstructions: data.paymentInstructions,
      });
    } catch {
      setOrderError(copy.errors.networkError);
    } finally {
      setOrderBusy(false);
    }
  }

  async function handleRedeem(codeToUse?: string) {
    const targetCode = (codeToUse ?? voucherInput).trim().toUpperCase();
    setVoucherError('');
    setVoucherBusy(true);
    try {
      try {
        const res = await fetch('/api/public/redeem-voucher', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            code: targetCode,
            ...(portalContext?.resellerId ? { resellerId: portalContext.resellerId } : {}),
            ...(resolvedClientInfo.deviceSerial ? { deviceSerial: resolvedClientInfo.deviceSerial } : {}),
            ...(resolvedClientInfo.mac ? { clientMac: resolvedClientInfo.mac } : {}),
            ...(resolvedClientInfo.ip ? { clientIp: resolvedClientInfo.ip } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setVoucherError(data?.message || copy.errors.voucherRejected);
          return;
        }
        if (data?.scope === 'reseller' && data?.session) {
          setWasAutoConnected(false);
          setRouterHandoffDone(false);
          setConnectedSession(data.session as HotspotSession);
          return;
        }
      } catch {
        // Fallback to local store check if network fails on platform-scoped portal
      }

      const result = await redeemVoucher(targetCode, resolvedClientInfo);
      if (!result.ok || !result.session) {
        setVoucherError(result.message || copy.errors.voucherRejected);
        return;
      }
      setWasAutoConnected(false);
      setRouterHandoffDone(false);
      setConnectedSession(result.session);
    } finally {
      setVoucherBusy(false);
    }
  }

  async function handleDisconnect() {
    if (!connectedSession) return;
    await disconnectSession(connectedSession.id);
    submittedSessionRef.current = null;
    setConnectedSession(null);
    setWasAutoConnected(false);
    setRouterHandoffDone(false);
    setActiveOrder(null);
    setVoucherInput('');
  }

  const hiddenRouterBridge =
    connectedSession && autoLoginPayload?.shouldAutoSubmit ? (
      <div className="sr-only" aria-hidden="true">
        <iframe
          name="bandolink-router-auth-frame"
          title="Router Auto-Login Frame"
          className="hidden"
        />
        <form
          ref={autoLoginFormRef}
          method="POST"
          action={autoLoginPayload.actionUrl}
          target="bandolink-router-auth-frame"
        >
          <input type="hidden" name="username" value={autoLoginPayload.fields.username} />
          <input type="hidden" name="password" value={autoLoginPayload.fields.password} />
          <input type="hidden" name="dst" value={autoLoginPayload.fields.dst} />
          <input type="hidden" name="popup" value={autoLoginPayload.fields.popup} />
        </form>
      </div>
    ) : null;

  const portalBody = connectedSession ? (
    /* Connected Active Session View */
    <section className="max-w-xl mx-auto bg-[#15191C]/95 backdrop-blur-md border border-white/[0.09] rounded-xl p-8">
      <div className="flex items-center gap-3 text-emerald-400">
        <CheckCircle2 className="w-7 h-7 shrink-0" aria-hidden="true" />
        <div>
          {embedded ? (
            <h3 className="text-2xl font-bold text-[#EBF0EE]">{copy.connectedTitle}</h3>
          ) : (
            <h1 className="text-2xl font-bold text-[#EBF0EE]">{copy.connectedTitle}</h1>
          )}
          <p className="text-sm text-[#9AA6A1]">{connectedSession.planName}</p>
        </div>
      </div>

      {wasAutoConnected ? (
        <div
          role="status"
          className="mt-4 px-3.5 py-2.5 rounded-lg bg-emerald-500/12 border border-emerald-400/30 flex items-center gap-2.5 text-xs font-medium text-emerald-300"
        >
          <Zap className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>{copy.autoConnectedBadge}</span>
        </div>
      ) : null}

      <div className="mt-6 p-5 rounded-lg bg-[#101214] border border-white/[0.08] flex items-center justify-between">
        <div>
          <p className="text-xs text-[#A5B3BB]">{copy.remainingTime}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-emerald-400">
            {remainingText || '--:--:--'}
          </p>
        </div>
        <Clock className="w-8 h-8 text-[#7F8C87]" aria-hidden="true" />
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-4 text-sm border-t border-white/[0.08] pt-5">
        <div>
          <dt className="text-xs text-[#A5B3BB]">{copy.voucherCodeLabel}</dt>
          <dd className="mt-0.5 font-mono font-semibold text-[#EBF0EE]">
            {connectedSession.voucherCode}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#A5B3BB]">{copy.speedLabel}</dt>
          <dd className="mt-0.5 font-mono font-semibold text-[#EBF0EE]">
            {connectedSession.speedLimit}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#A5B3BB]">{copy.clientIpLabel}</dt>
          <dd className="mt-0.5 font-mono text-[#C7D2CE]">{connectedSession.clientIp}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#A5B3BB]">{copy.macLabel}</dt>
          <dd className="mt-0.5 font-mono text-[#C7D2CE]">{connectedSession.clientMac}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#A5B3BB]">{copy.gatewayLabel}</dt>
          <dd className="mt-0.5 text-[#C7D2CE]">{connectedSession.routerName}</dd>
        </div>
        <div>
          <dt className="text-xs text-[#A5B3BB]">{copy.apLabel}</dt>
          <dd className="mt-0.5 text-[#C7D2CE]">{connectedSession.apName}</dd>
        </div>
        {connectedSession.deviceSerial ? (
          <div className="col-span-2">
            <dt className="text-xs text-[#A5B3BB]">{copy.serialLabel}</dt>
            <dd className="mt-0.5 font-mono font-semibold text-emerald-400">
              {connectedSession.deviceSerial}
            </dd>
          </div>
        ) : null}
      </dl>

      <div className="mt-6 p-3.5 rounded-lg bg-[#101214] border border-white/[0.08] text-xs text-[#9AA6A1] space-y-2.5">
        <p>
          {routerHandoffDone ? copy.routerHandoffSent : copy.loginUrlLabel}{' '}
          <span className="font-mono text-[#EBF0EE] break-all">
            {mikrotikParams.linkLogin}
          </span>
        </p>
        {autoLoginPayload?.shouldAutoSubmit ? (
          <form method="POST" action={autoLoginPayload.actionUrl}>
            <input type="hidden" name="username" value={autoLoginPayload.fields.username} />
            <input type="hidden" name="password" value={autoLoginPayload.fields.password} />
            <input type="hidden" name="dst" value={autoLoginPayload.fields.dst} />
            <input type="hidden" name="popup" value={autoLoginPayload.fields.popup} />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 rounded-md transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{copy.routerHandoffFallbackBtn}</span>
            </button>
          </form>
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleDisconnect}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-red-300 bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>{copy.disconnectBtn}</span>
        </button>
        {!embedded ? (
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-4 py-2.5 text-sm font-medium text-[#EBF0EE] bg-white/[0.06] border border-white/15 hover:bg-white/[0.12] rounded-lg transition-colors cursor-pointer"
          >
            {copy.backHomeBtn}
          </button>
        ) : null}
      </div>
    </section>
  ) : !portalAccess.ready && portalAccess.reason === 'subscription_expired' ? (
    /* Active System Usage Paused Due to Expired Monthly System Fee or Owner Suspension */
    <div className="max-w-2xl mx-auto p-6 md:p-8 rounded-2xl bg-[#23262B]/95 border border-red-400/40 space-y-5">
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-red-500/15 border border-red-400/40 text-red-200 text-xs font-medium">
        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
        <span>
          {portalContext?.blockReason === 'suspended'
            ? isSw
              ? 'Huduma Imesitishwa kwa Muda'
              : 'Service Temporarily Suspended'
            : isSw
              ? 'Ada ya Mwezi ya Mfumo Imeisha'
              : 'Monthly System Fee Expired'}
        </span>
      </div>

      <div>
        <h3 className="text-xl md:text-2xl font-bold tracking-tight text-[#F0F4F6]">
          {portalContext?.blockReason === 'suspended'
            ? isSw
              ? `Mtandao wa ${effectiveSettings.businessName} Umesitishwa Kwa Muda`
              : `${effectiveSettings.businessName} Is Temporarily Suspended`
            : isSw
              ? 'Huduma ya Captive Portal Imesitishwa kwa Muda'
              : 'Captive Portal Service Temporarily Paused'}
        </h3>
        <p className="mt-2.5 text-sm text-smoke-300 leading-relaxed">
          {portalContext?.blockReason === 'suspended'
            ? isSw
              ? 'Wasiliana na mtoa huduma wa Wi-Fi hii au Mmiliki wa Mfumo.'
              : 'Please contact the Wi-Fi operator or Platform Owner.'
            : isSw
              ? 'Muda wa matumizi ya mfumo umekwisha. Mtoa huduma aingie kulipia ada ya mwezi kuwasha huduma.'
              : 'The monthly system period has ended. The operator can sign in to renew.'}
        </p>
      </div>

      <div className="pt-2 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/ingia')}
          className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#12181D] bg-ace-300 hover:bg-ace-200 rounded-xl transition-colors cursor-pointer"
        >
          <span>
            {isSw
              ? 'Ingia Kwenye Akaunti'
              : 'Operator Sign In'}
          </span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  ) : !portalAccess.ready ? (
    /* Mandatory Device Link Gate before Captive Portal Checkout is Activated */
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-6 p-6 md:p-7 rounded-2xl bg-[#23262B]/95 border border-smoke-500/35 space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-ace-500/20 border border-ace-400/40 text-ace-200 text-xs font-medium">
          <Router className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {isAuthenticated
              ? isSw
                ? 'Umeshajiunga — Unganisha Kifaa Kwanza'
                : 'Account Ready — Link Device First'
              : isSw
                ? 'Hakuna MikroTik / AP Iliyounganishwa Bado'
                : 'No MikroTik / AP Linked Yet'}
          </span>
        </div>

        <div>
          <h3 className="text-xl md:text-2xl font-bold tracking-tight text-[#F0F4F6]">
            {isAuthenticated
              ? isSw
                ? 'Unganisha Kifaa Chako Kwanza'
                : 'Link Your Hardware First'
              : isSw
                ? 'Unganisha MikroTik au Access Point Kuanza'
                : 'Link Your MikroTik or Access Point to Start'}
          </h3>
          <p className="mt-2.5 text-sm text-smoke-300 leading-relaxed">
            {isAuthenticated
              ? isSw
                ? `Akaunti ya ${operatorProfile?.businessName || 'biashara yako'} iko tayari. Weka Serial Number ya MikroTik au Access Point ili kuwasha Captive Portal.`
                : `${operatorProfile?.businessName || 'Your account'} is ready. Link your MikroTik or Access Point by Serial Number to enable this Captive Portal.`
              : isSw
                ? 'Ingia au unganisha MikroTik au Access Point yako kwa Serial Number kwanza ndipo wateja wanunue bando hapa.'
                : 'Sign in or link your MikroTik or Access Point by Serial Number first so Wi-Fi users can buy bundles here.'}
          </p>
        </div>

        <ul className="space-y-2.5 text-xs text-[#CFD9DF]">
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-ace-300 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {isSw
                ? 'Inatambua MikroTik, UniFi, Omada, Ruijie na Cambium kwa Serial Number.'
                : 'Recognizes MikroTik, UniFi, Omada, Ruijie, and Cambium by Serial Number.'}
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-ace-300 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {isSw
                ? 'Ukishaunganisha kifaa, Captive Portal hii inawaka papo hapo.'
                : 'Once linked, this Captive Portal activates immediately.'}
            </span>
          </li>
        </ul>

        <div className="pt-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/ingia')}
            className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#12181D] bg-ace-300 hover:bg-ace-200 rounded-xl transition-colors cursor-pointer"
          >
            {isAuthenticated ? (
              <Router className="w-4 h-4" aria-hidden="true" />
            ) : (
              <UserPlus className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {isSw
                ? 'Ingia au Jisajili'
                : 'Sign In or Register'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Inline Quick Link by Serial Number */}
      <div className="lg:col-span-6 p-6 md:p-7 rounded-2xl bg-[#1F272E]/95 border border-ace-400/40">
        <p className="text-xs font-medium text-ace-300 mb-1">
          {isSw ? 'Unganisha Kifaa Moja kwa Moja' : 'Direct Hardware Link'}
        </p>
        <h3 className="text-lg font-bold text-[#F0F4F6]">
          {isSw ? 'Link MikroTik au Access Point kwa Serial Number' : 'Link MikroTik or Access Point by Serial Number'}
        </h3>

        <form onSubmit={handleQuickLinkSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setQuickLinkKind('router')}
              className={`py-2.5 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                quickLinkKind === 'router'
                  ? 'bg-emerald-500/15 border-emerald-400 text-[#EBF0EE]'
                  : 'bg-[#101214] border-white/[0.1] text-[#9AA6A1]'
              }`}
            >
              <Router className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>MikroTik / Router</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickLinkKind('accessPoint')}
              className={`py-2.5 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                quickLinkKind === 'accessPoint'
                  ? 'bg-emerald-500/15 border-emerald-400 text-[#EBF0EE]'
                  : 'bg-[#101214] border-white/[0.1] text-[#9AA6A1]'
              }`}
            >
              <Wifi className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>Access Point (AP)</span>
            </button>
          </div>

          <div>
            <label htmlFor="portal-link-serial" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
              {isSw ? 'Serial Number ya MikroTik / AP' : 'MikroTik / AP Serial Number'}
            </label>
            <input
              id="portal-link-serial"
              type="text"
              value={quickSerial}
              onChange={(e) => setQuickSerial(e.target.value.toUpperCase())}
              placeholder={quickLinkKind === 'router' ? 'HE808492A1B' : 'TP-EAP610-9910'}
              className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-[#101214] border border-white/[0.12] rounded-lg text-[#EBF0EE] placeholder:text-[#8A9893] focus:outline-none focus:border-emerald-400"
            />
            {quickSerialHint ? (
              <p className="mt-1.5 text-[11px] text-emerald-300 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{quickSerialHint.detectedVendor}</span>
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="portal-link-name" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                {isSw ? 'Jina la Kifaa / Hotspot' : 'Device / Hotspot Name'}
              </label>
              <input
                id="portal-link-name"
                type="text"
                value={quickDeviceName}
                onChange={(e) => setQuickDeviceName(e.target.value)}
                placeholder={isSw ? 'Mfano: MikroTik Sinza' : 'e.g. Sinza MikroTik'}
                className="w-full px-3.5 py-2.5 text-sm bg-[#101214] border border-white/[0.12] rounded-lg text-[#EBF0EE] placeholder:text-[#8A9893] focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div>
              <label htmlFor="portal-link-loc" className="block text-xs font-medium text-[#C8D2CE] mb-1.5">
                {isSw ? 'Eneo' : 'Location'}
              </label>
              <input
                id="portal-link-loc"
                type="text"
                value={quickLocation}
                onChange={(e) => setQuickLocation(e.target.value)}
                placeholder={isSw ? 'Mfano: Sinza, DSM' : 'e.g. Sinza, DSM'}
                className="w-full px-3.5 py-2.5 text-sm bg-[#101214] border border-white/[0.12] rounded-lg text-[#EBF0EE] placeholder:text-[#8A9893] focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          {quickLinkError ? (
            <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              {quickLinkError}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={quickLinkBusy}
            className="w-full py-3 px-4 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <span>
              {quickLinkBusy
                ? isSw
                  ? 'Inaunganisha Kifaa...'
                  : 'Linking Device...'
                : isSw
                  ? 'Link Kifaa & Washa Captive Portal'
                  : 'Link Device & Activate Captive Portal'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  ) : (
    /* Captive Portal Purchase & Voucher Redemption Layout */
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Column: Intro + Package Picker */}
      <div className="lg:col-span-7 space-y-6">
        {!embedded ? (
          <div>
            <p className="text-xs font-medium text-emerald-400 mb-1.5">
              {copy.portalKicker} · {effectiveSettings.wifiSsid}
            </p>
            <h1
              className="text-2xl md:text-3xl font-bold tracking-tight text-[#EBF0EE]"
              style={{ textWrap: 'balance' }}
            >
              {copy.connectTitlePrefix} {effectiveSettings.businessName}
            </h1>
            <p className="mt-2 text-sm text-[#A7B3AE] leading-relaxed">
              {effectiveSettings.welcomeMessage}
            </p>
          </div>
        ) : null}
        {activeLinkedDeviceSummary ? (
          <div
            role="status"
            className="p-3 rounded-lg bg-emerald-500/12 border border-emerald-400/30 text-xs text-emerald-200"
          >
            <p className="font-semibold">
              {copy.deviceRecognized} {activeLinkedDeviceSummary.name}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-emerald-300">
              SN: {activeLinkedDeviceSummary.serial}
              {activeLinkedDeviceSummary.location ? ` · ${activeLinkedDeviceSummary.location}` : ''}
            </p>
          </div>
        ) : null}

              {/* Plan Selection Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {activePlans.map((plan) => {
                  const isSelected = selectedPlan?.id === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlanId(plan.id);
                        setTab('buy');
                      }}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-ace-500/22 border-ace-300 ring-1 ring-ace-300'
                          : 'bg-[#23262B]/92 border-smoke-500/30 hover:border-ace-400/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-[#F0F4F6]">{plan.name}</span>
                        <span className="text-sm font-bold tabular-nums text-ace-200 whitespace-nowrap">
                          {formatTzs(plan.priceTzs)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-smoke-300">
                        {plan.durationLabel} · {copy.speedPrefix} {plan.speedLimit} ·{' '}
                        {copy.devicePrefix} {plan.maxDevices}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Support & Instructions */}
              <div className="p-5 rounded-xl bg-[#23262B]/92 border border-smoke-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm">
                <div className="flex items-center gap-3">
                  <PhoneCall className="w-5 h-5 text-ace-300 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#F0F4F6]">{copy.needHelpTitle}</p>
                    <p className="text-xs text-smoke-300 tabular-nums">
                      {copy.needHelpDescPrefix}{' '}
                      <span className="font-medium text-[#F0F4F6]">{effectiveSettings.supportPhone}</span>
                    </p>
                  </div>
                </div>
                <span className="text-xs text-smoke-400">
                  {gatewayHealth.smsGatewayEnabled
                    ? 'SMS Auto-Gateway'
                    : gatewayHealth.selcomConfigured
                      ? copy.liveMode
                      : copy.sandboxMode}
                </span>
              </div>
            </div>

            {/* Right Column: Payment (Automatic without Voucher) / Normal Voucher Card */}
            <div className="lg:col-span-5 bg-[#1F272E]/95 backdrop-blur-md border border-ace-400/35 rounded-xl p-6">
              <div
                role="tablist"
                aria-label={copy.methodAriaLabel}
                className="grid grid-cols-2 gap-1 p-1 bg-[#161B20] border border-smoke-500/30 rounded-lg mb-6"
              >
                <button
                  role="tab"
                  type="button"
                  aria-selected={tab === 'buy'}
                  onClick={() => setTab('buy')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    tab === 'buy'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-[#9AA6A1] hover:text-[#EBF0EE]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{isSw ? 'Automatic (Bila Vocha)' : 'Auto-Connect (No Voucher)'}</span>
                </button>
                <button
                  role="tab"
                  type="button"
                  aria-selected={tab === 'voucher'}
                  onClick={() => setTab('voucher')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    tab === 'voucher'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-[#9AA6A1] hover:text-[#EBF0EE]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{isSw ? 'Ingiza Vocha (Kawaida)' : 'Enter Voucher'}</span>
                </button>
              </div>

              {tab === 'buy' ? (
                activeOrder ? (
                  <div className="space-y-4">
                    <div
                      role="status"
                      className="p-4 rounded-lg bg-emerald-500/12 border border-emerald-400/30 flex items-start gap-3"
                    >
                      <Loader2
                        className="w-5 h-5 text-emerald-400 animate-spin shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#EBF0EE]">
                          {activeOrder.mode === 'sms-gateway'
                            ? isSw
                              ? 'Tuma Pesa Kwenye Namba Hii Kuwasha Wi-Fi'
                              : 'Send Payment to This Number to Activate Wi-Fi'
                            : copy.autoConnectingTitle}
                        </p>
                        <p className="mt-1 text-xs text-[#C7D2CE] leading-relaxed">
                          {activeOrder.mode === 'sms-gateway'
                            ? isSw
                              ? 'Ukishatuma kiasi halisi hapa chini, mfumo utapokea SMS ya uthibitisho na kuwasha Wi-Fi yako kiotomatiki ndani ya sekunde chache.'
                              : 'Once you send the exact amount below, our SMS Auto-Gateway detects confirmation and connects your Wi-Fi automatically.'
                            : copy.autoConnectingSubtitle}
                        </p>
                      </div>
                    </div>

                    {activeOrder.mode === 'sms-gateway' && activeOrder.paymentInstructions ? (
                      <div className="p-4 rounded-lg bg-[#12181E] border border-emerald-400/35 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                              {activeOrder.paymentInstructions.recommendedLabel}
                            </p>
                            <p className="mt-0.5 text-xl font-bold font-mono tracking-tight text-[#F4F8F6]">
                              {activeOrder.paymentInstructions.recommendedNumber}
                            </p>
                            <p className="text-xs text-[#A7B3AE]">
                              {isSw ? 'Jina:' : 'Name:'}{' '}
                              <span className="font-semibold text-[#EBF0EE]">
                                {activeOrder.paymentInstructions.receiverName}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard
                                ?.writeText(activeOrder.paymentInstructions!.recommendedNumber)
                                .then(() => {
                                  setCopiedPayNumber(true);
                                  window.setTimeout(() => setCopiedPayNumber(false), 1800);
                                });
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-400/15 border border-emerald-400/35 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/25 cursor-pointer shrink-0"
                          >
                            {copiedPayNumber ? (
                              <>
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{isSw ? 'Imenakiliwa' : 'Copied'}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{isSw ? 'Nakili Namba' : 'Copy'}</span>
                              </>
                            )}
                          </button>
                        </div>

                        {activeOrder.paymentInstructions.allNumbers.length > 1 ? (
                          <div className="pt-2.5 border-t border-white/[0.08] space-y-1">
                            <p className="text-[11px] text-[#8E9B96]">
                              {isSw ? 'Au tumia mtandao mwingine:' : 'Or pay via another network:'}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {activeOrder.paymentInstructions.allNumbers.map((item) => (
                                <span
                                  key={`${item.provider}-${item.number}`}
                                  className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-[11px] font-mono text-[#D5DFDC]"
                                >
                                  {item.provider}: {item.number}
                                </span>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="p-4 rounded-lg bg-[#101214] border border-white/[0.08] space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#8E9B96]">
                        <span>{copy.orderNumber}</span>
                        <span className="font-mono font-semibold text-[#EBF0EE]">
                          {activeOrder.order.orderId}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#8E9B96]">
                        <span>{copy.packageLabel}</span>
                        <span className="font-medium text-[#EBF0EE]">
                          {activeOrder.order.planName}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#8E9B96]">
                        <span>{copy.amountLabel}</span>
                        <span className="font-semibold tabular-nums text-[#EBF0EE]">
                          {formatTzs(activeOrder.order.amountTzs)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#8E9B96]">
                        <span>
                          {copy.phoneProviderPrefix} ({activeOrder.order.provider})
                        </span>
                        <span className="tabular-nums text-[#EBF0EE]">{activeOrder.order.phone}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[#8E9B96] pt-2 border-t border-white/[0.08]">
                        <span>{copy.paymentStatus}</span>
                        <span className="font-semibold text-amber-300">
                          {activeOrder.mode === 'sms-gateway'
                            ? isSw
                              ? 'Inasubiri SMS ya Uthibitisho...'
                              : 'Waiting for SMS Confirmation...'
                            : copy.pendingUssdStatus}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {activeOrder.mode === 'sandbox' ? (
                        <button
                          type="button"
                          onClick={() => void confirmSandboxAndConnect(activeOrder)}
                          disabled={confirmingPayment}
                          className="w-full py-2.5 px-4 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                        >
                          {confirmingPayment ? copy.connecting : copy.confirmNowFastBtn}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setActiveOrder(null)}
                        className="w-full py-2 px-4 text-xs font-medium text-[#9AA6A1] hover:text-[#EBF0EE] cursor-pointer"
                      >
                        {copy.cancelOrSwitchBtn}
                      </button>
                    </div>

                    {orderError ? (
                      <p role="alert" className="text-sm text-red-400 font-medium">
                        {orderError}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <form onSubmit={handleStartPayment} className="space-y-4" noValidate>
                    {selectedPlan ? (
                      <div className="p-3.5 rounded-lg bg-[#101214] border border-white/[0.08] flex items-center justify-between">
                        <div>
                          <p className="text-xs text-[#8E9B96]">{copy.selectedPackage}</p>
                          <p className="text-sm font-semibold text-[#EBF0EE]">{selectedPlan.name}</p>
                        </div>
                        <span className="text-base font-bold tabular-nums text-emerald-400">
                          {formatTzs(selectedPlan.priceTzs)}
                        </span>
                      </div>
                    ) : null}

                    <div>
                      <label htmlFor="portal-phone" className="block text-xs font-medium text-[#C7D2CE] mb-1.5">
                        {copy.phoneInputLabel}
                      </label>
                      <input
                        id="portal-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => handlePhoneChange(e.target.value)}
                        placeholder="0754 123 456"
                        className="w-full px-3.5 py-2.5 text-sm tabular-nums bg-[#101214] text-[#EBF0EE] placeholder:text-[#6E7A75] border border-white/15 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400/25 focus:border-emerald-400"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#C7D2CE] mb-1.5">
                        {copy.networkSelectLabel}
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {PROVIDERS.map((net) => (
                          <button
                            key={net}
                            type="button"
                            onClick={() => setProvider(net)}
                            className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                              provider === net
                                ? 'bg-[#EBF0EE] text-slate-950 border-[#EBF0EE] font-semibold'
                                : 'bg-[#101214] text-[#C7D2CE] border-white/15 hover:border-white/30'
                            }`}
                          >
                            {net}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-start gap-2 text-xs text-[#9AA6A1] bg-[#101214]/80 border border-white/[0.06] rounded-lg px-3 py-2.5">
                      <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{copy.autoConnectHint}</span>
                    </div>

                    {orderError ? (
                      <p role="alert" className="text-sm text-red-400 font-medium">
                        {orderError}
                      </p>
                    ) : null}

                    <button
                      type="submit"
                      disabled={orderBusy}
                      className="w-full py-3 px-4 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      {orderBusy
                        ? copy.sendingUssd
                        : `${copy.payNowPrefix} ${selectedPlan ? formatTzs(selectedPlan.priceTzs) : ''} ${copy.payNowSuffix}`}
                    </button>
                  </form>
                )
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRedeem();
                  }}
                  className="space-y-4"
                  noValidate
                >
                  <div>
                    <label htmlFor="portal-voucher" className="block text-xs font-medium text-[#C7D2CE] mb-1.5">
                      {copy.voucherInputLabel}
                    </label>
                    <input
                      id="portal-voucher"
                      type="text"
                      value={voucherInput}
                      onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                      placeholder={copy.voucherPlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider bg-[#101214] text-[#EBF0EE] placeholder:text-[#6E7A75] border border-white/15 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400/25 focus:border-emerald-400"
                    />
                    <p className="mt-1.5 text-xs text-[#8E9B96]">
                      {copy.sampleVouchersPrefix}{' '}
                      <span className="font-mono text-[#D7E0DC]">BL-24H-8821</span>{' '}
                      {copy.sampleVouchersOr}{' '}
                      <span className="font-mono text-[#D7E0DC]">BL-1H-4490</span>
                    </p>
                  </div>

                  {voucherError ? (
                    <p role="alert" className="text-sm text-red-400 font-medium">
                      {voucherError}
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={voucherBusy}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    <Wifi className="w-4 h-4" aria-hidden="true" />
                    <span>{voucherBusy ? copy.connecting : copy.connectWifiBtn}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
  );

  if (embedded) {
    return (
      <div className="relative">
        {hiddenRouterBridge}
        {portalBody}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#14191E] text-[#F0F4F6] flex flex-col relative overflow-x-hidden">
      {/* Subtle MikroTik Hardware + Ace Smoke (40%) & Smoke Grey (20%) Ambient Background */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
        <img
          src={MIKROTIK_RACK_BG}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-20"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 85% 75% at 82% 20%, rgba(112, 132, 148, 0.44) 0%, rgba(26, 32, 38, 0.92) 72%)',
          }}
        />
        <div className="absolute inset-0 xenfi-grid-overlay opacity-75" />
      </div>

      {hiddenRouterBridge}

      {/* Top Bar — All Options Open in ReUI Pop Views */}
      <header className="relative z-30 bg-[#192027]/92 backdrop-blur-md border-b border-smoke-500/25">
        <div className="max-w-[1120px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand Navigation Pop View */}
          <Popover
            open={openTopbarPop === 'brand'}
            onOpenChange={(next) => setTopbarPopOpen('brand', next)}
            align="start"
            surface="dark"
            widthClassName="w-[280px]"
            ariaLabel={settings.businessName}
            trigger={({ open, toggle }) => (
              <button
                type="button"
                onClick={toggle}
                aria-haspopup="dialog"
                aria-expanded={open}
                className={`inline-flex items-center gap-2 px-2.5 py-1.5 -ml-2.5 rounded-lg text-sm font-semibold text-[#F0F4F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  open ? 'bg-[#232D36]' : 'hover:bg-[#222A32]/70'
                }`}
              >
                <ArrowLeft className="w-4 h-4 text-ace-300" aria-hidden="true" />
                <span>{effectiveSettings.businessName}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-smoke-300 transition-transform ${open ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
          >
            <PopoverHeader>
              <PopoverTitle>{effectiveSettings.businessName}</PopoverTitle>
              <PopoverDescription>
                {isSw ? 'Chagua ukurasa wa mfumo.' : 'Navigate across the platform.'}
              </PopoverDescription>
            </PopoverHeader>
            <div className="p-2 space-y-1">
              <PopoverItem
                icon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
                title={isSw ? 'Tovuti Kuu' : 'Main Website'}
                onClick={() => {
                  setOpenTopbarPop(null);
                  onNavigate('/');
                }}
              />
              <PopoverItem
                icon={<Smartphone className="w-3.5 h-3.5" aria-hidden="true" />}
                title={isSw ? 'App ya Mteja (PWA)' : 'Customer App'}
                onClick={() => {
                  setOpenTopbarPop(null);
                  onNavigate('/app');
                }}
              />
            </div>
          </Popover>

          {/* Wi-Fi SSID & Support Pop View */}
          <Popover
            open={openTopbarPop === 'network'}
            onOpenChange={(next) => setTopbarPopOpen('network', next)}
            align="center"
            surface="dark"
            widthClassName="w-[300px]"
            ariaLabel={isSw ? 'Taarifa za Wi-Fi na Msaada' : 'Wi-Fi & Support info'}
            className="hidden md:inline-flex"
            trigger={({ open, toggle }) => (
              <button
                type="button"
                onClick={toggle}
                aria-haspopup="dialog"
                aria-expanded={open}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-smoke-300 transition-colors cursor-pointer ${
                  open ? 'bg-[#232D36] text-[#F0F4F6]' : 'hover:bg-[#222A32]/70 hover:text-[#F0F4F6]'
                }`}
              >
                <Wifi className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>
                  SSID: <span className="font-mono text-[#F0F4F6]">{settings.wifiSsid}</span>
                </span>
                <ChevronDown
                  className={`w-3 h-3 opacity-70 transition-transform ${open ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
          >
            <PopoverHeader>
              <PopoverTitle>{settings.wifiSsid}</PopoverTitle>
              <PopoverDescription>
                {copy.supportPrefix} {settings.supportPhone}
              </PopoverDescription>
            </PopoverHeader>
            <div className="p-2 space-y-1">
              <PopoverItem
                icon={<PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />}
                title={`${isSw ? 'Piga Simu Msaada' : 'Call Support'}: ${settings.supportPhone}`}
                onClick={() => {
                  setOpenTopbarPop(null);
                  window.location.href = `tel:${settings.supportPhone}`;
                }}
              />
              <PopoverItem
                icon={<KeyRound className="w-3.5 h-3.5" aria-hidden="true" />}
                title={isSw ? 'Ingiza Msimbo wa Vocha' : 'Redeem Voucher Code'}
                onClick={() => {
                  setTab('voucher');
                  setOpenTopbarPop(null);
                }}
              />
            </div>
          </Popover>

          <div className="flex items-center gap-2 shrink-0">
            <ReuiLanguagePopover
              surface="dark"
              open={openTopbarPop === 'lang'}
              onOpenChange={(next) => setTopbarPopOpen('lang', next)}
            />

            <Popover
              open={openTopbarPop === 'customer-app'}
              onOpenChange={(next) => setTopbarPopOpen('customer-app', next)}
              align="end"
              surface="dark"
              widthClassName="w-[280px]"
              ariaLabel={isSw ? 'Chaguo za App ya Mteja' : 'Customer App options'}
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-[#F0F4F6] border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    open
                      ? 'bg-[#2B353F] border-ace-300'
                      : 'bg-[#222A32] hover:bg-[#2B353F] border-ace-400/35'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 text-ace-300 shrink-0" aria-hidden="true" />
                  <span>{isSw ? 'App ya Mteja' : 'Customer App'}</span>
                  <ChevronDown
                    className={`w-3 h-3 text-smoke-300 transition-transform ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              )}
            >
              <PopoverHeader>
                <PopoverTitle>{isSw ? 'App ya Mteja' : 'Customer App'}</PopoverTitle>
                <PopoverDescription>
                  {isSw ? 'Hifadhi vocha na fuatilia muda uliobaki.' : 'Save vouchers and track active time.'}
                </PopoverDescription>
              </PopoverHeader>
              <div className="p-2 space-y-1">
                <PopoverItem
                  icon={<Smartphone className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={isSw ? 'Fungua App ya Mteja' : 'Open Customer App'}
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/app');
                  }}
                />
                <PopoverItem
                  icon={<Wifi className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={isSw ? 'Jaribu Demo Papo Hapo' : 'Try Live Demo'}
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/app?autostart=1');
                  }}
                />
              </div>
            </Popover>

            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-[#12181D] bg-ace-300 hover:bg-ace-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSw ? 'Tovuti Kuu' : 'Website'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-[1120px] w-full mx-auto px-6 py-10">
        {portalBody}
      </main>
    </div>
  );
}

