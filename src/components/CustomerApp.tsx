import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  Headphones,
  History,
  Home,
  KeyRound,
  Loader2,
  LogOut,
  MessageCircle,
  PhoneCall,
  Receipt,
  RefreshCw,
  Send,
  Smartphone,
  Ticket,
  User,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useHotspotStore } from '../context/HotspotStoreContext';
import { LanguageToggle, useLanguage } from '../context/LanguageContext';
import {
  detectMobileProvider,
  formatTzs,
  isValidVoucherCode,
  normalizeTanzanianPhone,
} from '../lib/hotspotEngine';
import {
  buildCustomerReceiptText,
  computeCustomerStats,
  createDemoCustomerAccount,
  findCustomerByPhone,
  formatCountdownHms,
  hashCustomerPin,
  isCustomerSessionActive,
  sanitizeCustomerAccountForClient,
  validateCustomerPin,
  validateCustomerRegistration,
  verifyCustomerPin,
} from '../lib/customerAppEngine';
import type { SmsPaymentInstructions } from '../lib/smsGatewayEngine';
import type {
  CustomerAccount,
  CustomerOrderRecord,
  CustomerSessionRecord,
  CustomerSupportMessage,
  CustomerVoucherRecord,
  HotspotPlan,
  PaymentOrder,
  PaymentProvider,
  PortalContextData,
} from '../lib/types';
import { CustomerAuthView } from './CustomerAuthView';
import { PWAInstallButton } from './PWAInstallButton';
import {
  Alert,
  AlertContent,
  AlertDescription,
  AlertIcon,
  AlertToolbar,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardHeading,
  CardTitle,
  DataGrid,
  Input,
  Label,
  Popover,
  PopoverDescription,
  PopoverFooter,
  PopoverHeader,
  PopoverItem,
  PopoverTitle,
  ReuiLanguagePopover,
  Textarea,
  type ReuiDataGridColumn,
} from './reui';
import { resolveNextOpenPopoverId } from '../lib/reuiPopoverEngine';

interface CustomerAppProps {
  onNavigate: (path: string, planId?: string) => void;
}

type CustomerTab = 'home' | 'bundles' | 'vouchers' | 'history' | 'account';

const ACTIVE_CUSTOMER_KEY = 'bandolink_customer_active_v1';
const CUSTOMER_REGISTRY_KEY = 'bandolink_customer_registry_v1';
const PROVIDERS: PaymentProvider[] = ['M-Pesa', 'Mixx by Yas', 'Airtel Money', 'Halopesa'];

function readLocalCustomerRegistry(): CustomerAccount[] {
  try {
    const raw = window.localStorage.getItem(CUSTOMER_REGISTRY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((c) => c && c.id) : [];
  } catch {
    return [];
  }
}

function writeLocalCustomerRegistry(list: CustomerAccount[]) {
  try {
    window.localStorage.setItem(CUSTOMER_REGISTRY_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalActiveCustomer(): CustomerAccount | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_CUSTOMER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CustomerAccount;
    return parsed?.id ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalActiveCustomer(account: CustomerAccount | null) {
  try {
    if (!account) {
      window.localStorage.removeItem(ACTIVE_CUSTOMER_KEY);
    } else {
      window.localStorage.setItem(ACTIVE_CUSTOMER_KEY, JSON.stringify(account));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function CustomerApp({ onNavigate }: CustomerAppProps) {
  const {
    plans,
    routers,
    settings,
    recordOrder,
    completeOrderAndConnect,
    redeemVoucher,
    disconnectSession,
    addSupportTicket,
  } = useHotspotStore();
  const { lang } = useLanguage();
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
    if (!urlQueryParams.resellerId && !urlQueryParams.sn) return;
    let cancelled = false;
    async function loadContext() {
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
        // ignore network errors
      }
    }
    void loadContext();
    return () => {
      cancelled = true;
    };
  }, [urlQueryParams.resellerId, urlQueryParams.sn]);

  const effectivePlans = portalContext?.scope === 'reseller' ? portalContext.plans : plans;
  const activePlans = useMemo(
    () => effectivePlans.filter((p) => p.active && p.serviceType !== 'PPPoE'),
    [effectivePlans]
  );

  const [savedCustomers, setSavedCustomers] = useState<CustomerAccount[]>(() =>
    readLocalCustomerRegistry()
  );
  const [account, setAccount] = useState<CustomerAccount | null>(() => {
    const existing = readLocalActiveCustomer();
    if (existing) return existing;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return createDemoCustomerAccount(settings.wifiSsid || 'BandoLink-WiFi');
    }
    return null;
  });

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [activeTab, setActiveTab] = useState<CustomerTab>('home');
  const [openTopbarPop, setOpenTopbarPop] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [statusBanner, setStatusBanner] = useState<string>('');

  function setTopbarPopOpen(id: string, nextOpen: boolean) {
    setOpenTopbarPop((prev) =>
      nextOpen ? resolveNextOpenPopoverId(prev, id) : prev === id ? null : prev
    );
  }

  // Bundles tab state
  const [selectedPlanId, setSelectedPlanId] = useState<string>(activePlans[0]?.id || '');
  const [payPhone, setPayPhone] = useState<string>(account?.phone || '');
  const [payProvider, setPayProvider] = useState<PaymentProvider>(
    account?.preferredProvider || 'M-Pesa'
  );
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState('');
  const [pendingOrder, setPendingOrder] = useState<{
    orderId: string;
    plan: HotspotPlan;
    phone: string;
    provider: PaymentProvider;
    mode: string;
    message: string;
    paymentInstructions?: SmsPaymentInstructions;
  } | null>(null);
  const [confirmingOrder, setConfirmingOrder] = useState(false);
  const [copiedSmsPayNum, setCopiedSmsPayNum] = useState(false);
  const finalizingRef = useRef<string | null>(null);

  // Vouchers tab state
  const [voucherCodeInput, setVoucherCodeInput] = useState('');
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [voucherError, setVoucherError] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // History tab state
  const [historyFilter, setHistoryFilter] = useState<'all' | 'paid'>('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [copiedReceiptId, setCopiedReceiptId] = useState<string | null>(null);

  // Account tab state
  const [editName, setEditName] = useState(account?.fullName || '');
  const [editPhone, setEditPhone] = useState(account?.phone || '');
  const [editEmail, setEditEmail] = useState(account?.email || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [profileError, setProfileError] = useState('');

  const [supportSubject, setSupportSubject] = useState('');
  const [supportBody, setSupportBody] = useState('');
  const [supportSending, setSupportSending] = useState(false);
  const [supportNotice, setSupportNotice] = useState('');
  const [supportError, setSupportError] = useState('');

  // Keep selectedPlanId valid if plans update
  useEffect(() => {
    if (!selectedPlanId && activePlans[0]) {
      setSelectedPlanId(activePlans[0].id);
    }
  }, [activePlans, selectedPlanId]);

  // Sync edit fields & payment phone when account loads/changes
  useEffect(() => {
    if (account) {
      setPayPhone((prev) => prev || account.phone || '');
      if (account.phone) {
        setPayProvider(detectMobileProvider(account.phone));
      }
      setEditName(account.fullName || '');
      setEditPhone(account.phone || '');
      setEditEmail(account.email || '');
    }
  }, [account?.id]);

  // Live 1-second tick for active countdown
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const persistCustomerState = useCallback(async (next: CustomerAccount, syncRemote = true) => {
    const sanitized = sanitizeCustomerAccountForClient(next);
    setAccount(sanitized);
    writeLocalActiveCustomer(sanitized);

    setSavedCustomers((prev) => {
      const existingIndex = prev.findIndex((c) => c.id === next.id || (c.phone && c.phone === next.phone));
      const storedEntry = existingIndex >= 0 ? { ...prev[existingIndex], ...next } : next;
      const updated =
        existingIndex >= 0
          ? prev.map((c, idx) => (idx === existingIndex ? storedEntry : c))
          : [storedEntry, ...prev];
      writeLocalCustomerRegistry(updated);
      return updated;
    });

    if (syncRemote) {
      try {
        await fetch('/api/customers/sync', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customer: sanitized }),
        });
      } catch {
        // Local storage already persisted; server sync retries on next action
      }
    }
  }, []);

  // Auth handlers
  const handleCustomerRegister = useCallback(
    async (input: { fullName: string; phone: string; pin: string; email?: string }) => {
      setAuthError('');
      const validation = validateCustomerRegistration(input, lang);
      if (!validation.ok || !validation.normalizedPhone) {
        setAuthError(validation.error || (isSw ? 'Taarifa si sahihi.' : 'Invalid details.'));
        return;
      }

      setAuthBusy(true);
      try {
        const res = await fetch('/api/customers/register', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: input.fullName.trim(),
            phone: validation.normalizedPhone,
            pin: input.pin.trim(),
            email: input.email?.trim() || '',
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.customer) {
          setAuthError(data?.message || (isSw ? 'Imeshindwa kufungua akaunti.' : 'Could not create account.'));
          return;
        }
        const registered: CustomerAccount = {
          ...data.customer,
          pinHash: hashCustomerPin(input.pin.trim(), validation.normalizedPhone),
        };
        await persistCustomerState(registered, false);
        setPayPhone(registered.phone);
        setPayProvider(registered.preferredProvider);
        setStatusBanner(
          data.recognizedExisting
            ? isSw
              ? `Karibu tena, ${registered.fullName}! Akaunti yako imetambulika.`
              : `Welcome back, ${registered.fullName}! Your account was recognized.`
            : isSw
              ? `Karibu ${registered.fullName}! Akaunti yako ya mteja imefunguliwa.`
              : `Welcome ${registered.fullName}! Your customer account is ready.`
        );
        setActiveTab('home');
      } catch {
        // Offline / fallback registration into local registry
        const nowIso = new Date().toISOString();
        const fallbackAccount: CustomerAccount = {
          id: `cust_local_${Date.now().toString(36)}`,
          fullName: input.fullName.trim(),
          phone: validation.normalizedPhone,
          email: input.email?.trim().toLowerCase() || undefined,
          authMethod: 'phone-pin',
          pinHash: hashCustomerPin(input.pin.trim(), validation.normalizedPhone),
          preferredProvider: validation.provider || 'M-Pesa',
          orders: [],
          vouchers: [],
          activeSession: null,
          supportMessages: [],
          joinedAt: nowIso,
          lastLoginAt: nowIso,
          updatedAt: nowIso,
        };
        await persistCustomerState(fallbackAccount, false);
        setPayPhone(fallbackAccount.phone);
        setActiveTab('home');
      } finally {
        setAuthBusy(false);
      }
    },
    [isSw, lang, persistCustomerState]
  );

  const handleCustomerLogin = useCallback(
    async (phoneInput: string, pinInput: string) => {
      setAuthError('');
      const cleanPhone = phoneInput.trim();
      const cleanPin = pinInput.trim();
      if (!cleanPhone) {
        setAuthError(isSw ? 'Weka namba yako ya simu.' : 'Enter your phone number.');
        return;
      }
      if (!validateCustomerPin(cleanPin)) {
        setAuthError(isSw ? 'Weka PIN yako yenye tarakimu 4.' : 'Enter your 4-digit PIN.');
        return;
      }

      setAuthBusy(true);
      try {
        const res = await fetch('/api/customers/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: cleanPhone, pin: cleanPin }),
        });
        const data = await res.json();
        if (res.ok && data?.customer) {
          const loggedIn: CustomerAccount = {
            ...data.customer,
            pinHash: hashCustomerPin(cleanPin, data.customer.phone),
          };
          await persistCustomerState(loggedIn, false);
          setPayPhone(loggedIn.phone);
          setPayProvider(loggedIn.preferredProvider);
          setStatusBanner(
            isSw
              ? `Karibu tena, ${loggedIn.fullName}!`
              : `Welcome back, ${loggedIn.fullName}!`
          );
          setActiveTab('home');
          return;
        }

        // Check local registry fallback if server restarted / offline
        const localMatch = findCustomerByPhone(savedCustomers, cleanPhone);
        if (localMatch && verifyCustomerPin(cleanPin, localMatch.phone, localMatch.pinHash)) {
          await persistCustomerState(
            { ...localMatch, lastLoginAt: new Date().toISOString() },
            true
          );
          setActiveTab('home');
          return;
        }

        setAuthError(
          data?.message ||
            (isSw
              ? 'Namba ya simu au PIN si sahihi. Hakikisha umesajili akaunti kwanza.'
              : 'Invalid phone number or PIN. Make sure you have created an account first.')
        );
      } catch {
        const localMatch = findCustomerByPhone(savedCustomers, cleanPhone);
        if (localMatch && verifyCustomerPin(cleanPin, localMatch.phone, localMatch.pinHash)) {
          await persistCustomerState(
            { ...localMatch, lastLoginAt: new Date().toISOString() },
            false
          );
          setActiveTab('home');
          return;
        }
        setAuthError(
          isSw
            ? 'Imeshindwa kuwasiliana na seva. Jaribu tena.'
            : 'Could not reach server. Please try again.'
        );
      } finally {
        setAuthBusy(false);
      }
    },
    [isSw, persistCustomerState, savedCustomers]
  );

  const handleSignOut = useCallback(async () => {
    const currentId = account?.id;
    writeLocalActiveCustomer(null);
    setAccount(null);
    setPendingOrder(null);
    setStatusBanner('');
    setActiveTab('home');
    if (currentId) {
      try {
        await fetch('/api/customers/logout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customerId: currentId }),
        });
      } catch {
        // Ignore network error on logout
      }
    }
  }, [account?.id]);

  // Complete a paid order and immediately activate Wi-Fi session for this customer
  const finalizeCustomerOrder = useCallback(
    async (orderId: string, voucherCode: string, plan: HotspotPlan, phone: string, provider: PaymentProvider) => {
      if (!account) return;
      if (finalizingRef.current === orderId) return;
      finalizingRef.current = orderId;
      try {
        const now = new Date();
        const nowIso = now.toISOString();
        const expiresIso = new Date(now.getTime() + plan.durationMinutes * 60 * 1000).toISOString();

        // Sync with main HotspotStore so operator sees the sale & active session too
        let sessionFromStore = null;
        try {
          const result = await completeOrderAndConnect(orderId, voucherCode, plan, phone, {
            routerName: routers[0]?.name || 'BandoLink-Gateway-01',
            apName: settings.wifiSsid || 'BandoLink-WiFi',
          });
          sessionFromStore = result.session;
        } catch {
          // Proceed with customer session record even if store sync throws
        }

        const newOrder: CustomerOrderRecord = {
          id: `cord_${orderId.toLowerCase()}`,
          orderId,
          planId: plan.id,
          planName: plan.name,
          durationLabel: plan.durationLabel,
          speedLimit: plan.speedLimit,
          amountTzs: plan.priceTzs,
          phone,
          provider,
          status: 'Paid',
          voucherCode,
          createdAt: nowIso,
        };

        const newVoucher: CustomerVoucherRecord = {
          code: voucherCode,
          planName: plan.name,
          speedLimit: plan.speedLimit,
          durationMinutes: plan.durationMinutes,
          status: 'Used',
          savedAt: nowIso,
          expiresAt: expiresIso,
        };

        const newSession: CustomerSessionRecord = {
          id: sessionFromStore?.id || `csess_${Date.now().toString(36)}`,
          voucherCode,
          planName: plan.name,
          speedLimit: plan.speedLimit,
          clientIp: sessionFromStore?.clientIp || `10.5.50.${20 + (Date.now() % 200)}`,
          clientMac: sessionFromStore?.clientMac || '8C:AE:4C:91:20:4F',
          hotspotSsid: settings.wifiSsid || 'BandoLink-WiFi',
          routerName: routers[0]?.name || 'BandoLink-Gateway-01',
          status: 'Connected',
          startedAt: nowIso,
          expiresAt: sessionFromStore?.expiresAt || expiresIso,
        };

        const updatedAccount: CustomerAccount = {
          ...account,
          phone: account.phone || phone,
          preferredProvider: provider,
          orders: [newOrder, ...account.orders.filter((o) => o.orderId !== orderId)].slice(0, 100),
          vouchers: [newVoucher, ...account.vouchers.filter((v) => v.code !== voucherCode)].slice(0, 100),
          activeSession: newSession,
          updatedAt: nowIso,
        };

        await persistCustomerState(updatedAccount, true);
        setPendingOrder(null);
        setConfirmingOrder(false);
        setStatusBanner(
          isSw
            ? `Malipo yamefanikiwa! Umeunganishwa na ${plan.name} (Vocha: ${voucherCode}).`
            : `Payment confirmed! Connected to ${plan.name} (Voucher: ${voucherCode}).`
        );
        setActiveTab('home');
      } finally {
        finalizingRef.current = null;
      }
    },
    [account, completeOrderAndConnect, isSw, persistCustomerState, routers, settings.wifiSsid]
  );

  // Trigger simulated callback on pending order
  const handleConfirmPendingOrder = useCallback(async () => {
    if (!pendingOrder || confirmingOrder) return;
    setConfirmingOrder(true);
    setPayError('');
    try {
      const res = await fetch(`/api/payment/orders/${pendingOrder.orderId}/simulate-callback`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok || !data?.order?.voucherCode) {
        setPayError(data?.message || (isSw ? 'Imeshindwa kuthibitisha malipo.' : 'Could not confirm payment.'));
        setConfirmingOrder(false);
        return;
      }
      await finalizeCustomerOrder(
        pendingOrder.orderId,
        data.order.voucherCode,
        pendingOrder.plan,
        pendingOrder.phone,
        pendingOrder.provider
      );
    } catch {
      setPayError(isSw ? 'Tatizo la mtandao wakati wa kuthibitisha.' : 'Network error confirming payment.');
      setConfirmingOrder(false);
    }
  }, [confirmingOrder, finalizeCustomerOrder, isSw, pendingOrder]);

  // Poll live order status (for SMS Auto-Gateway) and auto-complete only in Sandbox mode
  useEffect(() => {
    if (!pendingOrder) return;
    let cancelled = false;

    const pollStatus = async () => {
      try {
        const res = await fetch(`/api/payment/orders/${encodeURIComponent(pendingOrder.orderId)}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && data.success && data.order?.status === 'Paid' && data.order?.voucherCode) {
          await finalizeCustomerOrder(
            pendingOrder.orderId,
            String(data.order.voucherCode),
            pendingOrder.plan,
            pendingOrder.phone,
            pendingOrder.provider
          );
        }
      } catch {
        // Keep polling while waiting for SMS payment confirmation
      }
    };

    const pollInterval = window.setInterval(() => {
      void pollStatus();
    }, 2000);

    let sandboxTimer: number | undefined;
    if (pendingOrder.mode === 'sandbox') {
      sandboxTimer = window.setTimeout(() => {
        if (!cancelled) {
          void handleConfirmPendingOrder();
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
  }, [finalizeCustomerOrder, pendingOrder, handleConfirmPendingOrder]);

  async function handleStartBundlePurchase(e: React.FormEvent) {
    e.preventDefault();
    setPayError('');
    const plan = activePlans.find((p) => p.id === selectedPlanId) || activePlans[0];
    if (!plan) {
      setPayError(isSw ? 'Chagua kifurushi cha Wi-Fi.' : 'Select a Wi-Fi bundle.');
      return;
    }
    const normalizedPhone = normalizeTanzanianPhone(payPhone);
    if (!normalizedPhone) {
      setPayError(
        isSw
          ? 'Weka namba sahihi ya simu ya Tanzania (mfano: 0754123456).'
          : 'Enter a valid Tanzanian phone number (e.g. 0754123456).'
      );
      return;
    }

    setPayBusy(true);
    try {
      const res = await fetch('/api/payment/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: plan.id,
          planName: plan.name,
          amountTzs: plan.priceTzs,
          phone: normalizedPhone,
          ...(portalContext?.resellerId ? { resellerId: portalContext.resellerId } : {}),
          ...(urlQueryParams.sn ? { deviceSerial: urlQueryParams.sn } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.order?.orderId) {
        setPayError(data?.message || (isSw ? 'Imeshindwa kutuma ombi la malipo.' : 'Failed to initiate payment.'));
        return;
      }

      const detectedProv = (data.order.provider as PaymentProvider) || payProvider;
      const storeOrder: PaymentOrder = {
        id: `ord_${data.order.orderId.toLowerCase()}`,
        orderId: data.order.orderId,
        planId: plan.id,
        planName: plan.name,
        amountTzs: plan.priceTzs,
        phone: normalizedPhone,
        provider: detectedProv,
        status: 'Pending',
        ownerId: 'customer-app',
        createdAt: data.order.createdAt,
        updatedAt: data.order.createdAt,
      };
      void recordOrder(storeOrder);

      setPendingOrder({
        orderId: data.order.orderId,
        plan,
        phone: normalizedPhone,
        provider: detectedProv,
        mode: data.mode || 'sandbox',
        message: data.message,
        paymentInstructions: data.paymentInstructions,
      });
    } catch {
      setPayError(isSw ? 'Imeshindwa kuwasiliana na seva ya malipo.' : 'Could not contact payment server.');
    } finally {
      setPayBusy(false);
    }
  }

  async function handleRedeemVoucherSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!account) return;
    setVoucherError('');
    const code = voucherCodeInput.trim().toUpperCase();
    if (!isValidVoucherCode(code)) {
      setVoucherError(
        isSw
          ? 'Weka msimbo sahihi wa vocha (mfano: BL-24HR-9042).'
          : 'Enter a valid voucher code (e.g. BL-24HR-9042).'
      );
      return;
    }

    setVoucherBusy(true);
    try {
      let apiRes: { ok: boolean; session?: any; message?: string } | null = null;
      try {
        const netRes = await fetch('/api/public/redeem-voucher', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            customerPhone: account.phone,
            ...(portalContext?.resellerId ? { resellerId: portalContext.resellerId } : {}),
            ...(urlQueryParams.sn ? { deviceSerial: urlQueryParams.sn } : {}),
          }),
        });
        const netData = await netRes.json();
        if (!netRes.ok) {
          setVoucherError(netData?.message || (isSw ? 'Vocha imekataliwa.' : 'Voucher rejected.'));
          return;
        }
        if (netData?.scope === 'reseller' && netData?.session) {
          apiRes = { ok: true, session: netData.session };
        }
      } catch {
        // fallback below
      }

      const res =
        apiRes ||
        (await redeemVoucher(code, {
          routerName: routers[0]?.name || 'BandoLink-Gateway-01',
          apName: portalContext?.wifiSsid || settings.wifiSsid || 'BandoLink-WiFi',
        }));

      if (res.ok && res.session) {
        const nowIso = new Date().toISOString();
        const newSession: CustomerSessionRecord = {
          id: res.session.id,
          voucherCode: res.session.voucherCode,
          planName: res.session.planName,
          speedLimit: res.session.speedLimit,
          clientIp: res.session.clientIp,
          clientMac: res.session.clientMac,
          hotspotSsid: settings.wifiSsid || 'BandoLink-WiFi',
          routerName: res.session.routerName,
          status: 'Connected',
          startedAt: nowIso,
          expiresAt: res.session.expiresAt,
        };
        const updatedVouchers: CustomerVoucherRecord[] = [
          {
            code: res.session.voucherCode,
            planName: res.session.planName,
            speedLimit: res.session.speedLimit,
            durationMinutes: 60,
            status: 'Used',
            savedAt: nowIso,
            expiresAt: res.session.expiresAt,
          },
          ...account.vouchers.filter((v) => v.code !== res.session!.voucherCode),
        ];
        await persistCustomerState(
          {
            ...account,
            vouchers: updatedVouchers,
            activeSession: newSession,
            updatedAt: nowIso,
          },
          true
        );
        setVoucherCodeInput('');
        setStatusBanner(
          isSw
            ? `Vocha ${code} imekubaliwa! Intaneti yako ipo hewani.`
            : `Voucher ${code} redeemed! Your internet is now active.`
        );
        setActiveTab('home');
        return;
      }

      // Check if it is an unused voucher already saved inside this customer's wallet
      const ownVoucher = account.vouchers.find(
        (v) => v.code.toUpperCase() === code && v.status === 'Active'
      );
      if (ownVoucher) {
        const now = new Date();
        const nowIso = now.toISOString();
        const expiresIso = new Date(now.getTime() + ownVoucher.durationMinutes * 60 * 1000).toISOString();
        const newSession: CustomerSessionRecord = {
          id: `csess_${Date.now().toString(36)}`,
          voucherCode: ownVoucher.code,
          planName: ownVoucher.planName,
          speedLimit: ownVoucher.speedLimit,
          clientIp: '10.5.50.77',
          clientMac: '8C:AE:4C:91:20:4F',
          hotspotSsid: settings.wifiSsid || 'BandoLink-WiFi',
          routerName: routers[0]?.name || 'BandoLink-Gateway-01',
          status: 'Connected',
          startedAt: nowIso,
          expiresAt: expiresIso,
        };
        const nextVouchers = account.vouchers.map((v) =>
          v.code === ownVoucher.code ? { ...v, status: 'Used' as const, expiresAt: expiresIso } : v
        );
        await persistCustomerState(
          {
            ...account,
            vouchers: nextVouchers,
            activeSession: newSession,
            updatedAt: nowIso,
          },
          true
        );
        setVoucherCodeInput('');
        setActiveTab('home');
        return;
      }

      setVoucherError(
        res.message ||
          (isSw
            ? 'Vocha haijapatikana au tayari imetumika. Hakikisha herufi na namba.'
            : 'Voucher not found or already used. Please check the code.')
      );
    } finally {
      setVoucherBusy(false);
    }
  }

  async function handleDisconnectActiveSession() {
    if (!account?.activeSession) return;
    const sessionId = account.activeSession.id;
    try {
      await disconnectSession(sessionId);
    } catch {
      // Ignore if session was local-only
    }
    await persistCustomerState(
      {
        ...account,
        activeSession: {
          ...account.activeSession,
          status: 'Disconnected',
        },
        updatedAt: new Date().toISOString(),
      },
      true
    );
    setStatusBanner(
      isSw ? 'Muunganisho wa Wi-Fi umekatwa.' : 'Wi-Fi session disconnected.'
    );
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!account) return;
    setProfileError('');
    setProfileNotice('');

    const cleanName = editName.trim();
    const normalizedPhone = normalizeTanzanianPhone(editPhone);
    const cleanEmail = editEmail.trim().toLowerCase();

    if (cleanName.length < 2) {
      setProfileError(isSw ? 'Jina kamili liwe na angalau herufi 2.' : 'Full name must be at least 2 characters.');
      return;
    }
    if (editPhone.trim() && !normalizedPhone) {
      setProfileError(
        isSw
          ? 'Weka namba sahihi ya simu ya Tanzania (mfano: 0754123456).'
          : 'Enter a valid Tanzanian phone number (e.g. 0754123456).'
      );
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setProfileError(isSw ? 'Barua pepe si sahihi.' : 'Invalid email address.');
      return;
    }

    setProfileSaving(true);
    try {
      const nextPhone = normalizedPhone || account.phone;
      await persistCustomerState(
        {
          ...account,
          fullName: cleanName,
          phone: nextPhone,
          email: cleanEmail || undefined,
          preferredProvider: nextPhone ? detectMobileProvider(nextPhone) : account.preferredProvider,
          updatedAt: new Date().toISOString(),
        },
        true
      );
      setPayPhone(nextPhone);
      setProfileNotice(isSw ? 'Taarifa za akaunti zimehifadhiwa.' : 'Account profile updated.');
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleSupportSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!account) return;
    setSupportError('');
    setSupportNotice('');

    const cleanSubject = supportSubject.trim();
    const cleanBody = supportBody.trim();
    if (cleanSubject.length < 3 || cleanBody.length < 5) {
      setSupportError(
        isSw
          ? 'Weka kichwa cha tatizo na maelezo mafupi (angalau herufi 5).'
          : 'Enter a subject and brief description (at least 5 characters).'
      );
      return;
    }

    setSupportSending(true);
    try {
      const nowIso = new Date().toISOString();
      const msg: CustomerSupportMessage = {
        id: `cmsg_${Date.now().toString(36)}`,
        subject: cleanSubject,
        message: cleanBody,
        status: 'Sent',
        createdAt: nowIso,
      };
      try {
        await addSupportTicket({
          ticketCode: `TK-${Math.floor(1000 + Math.random() * 8999)}`,
          subject: cleanSubject,
          customerName: account.fullName,
          customerPhone: account.phone || '255754000000',
          assignedTo: 'Support Desk',
          priority: 'Medium',
          status: 'Open',
          notes: cleanBody,
        });
      } catch {
        // Non-fatal if admin store isn't authenticated
      }

      await persistCustomerState(
        {
          ...account,
          supportMessages: [msg, ...account.supportMessages].slice(0, 30),
          updatedAt: nowIso,
        },
        true
      );
      setSupportSubject('');
      setSupportBody('');
      setSupportNotice(
        isSw
          ? 'Ujumbe wako umetumwa kwa mhudumu wa hotspot.'
          : 'Your support request has been sent to the hotspot desk.'
      );
    } finally {
      setSupportSending(false);
    }
  }

  async function copyToClipboard(text: string, onDone: () => void) {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {
      onDone();
    }
  }

  const businessName = settings.businessName || 'BandoLink.net';
  const wifiSsid = settings.wifiSsid || 'BandoLink-WiFi';
  const supportPhoneDigits = (settings.supportPhone || '+255754000112').replace(/[^\d]/g, '');

  const historyColumns = useMemo<
    ReuiDataGridColumn<CustomerOrderRecord, 'planName' | 'provider' | 'createdAt' | 'amountTzs' | 'actions'>[]
  >(
    () => [
      {
        key: 'planName',
        header: isSw ? 'Kifurushi' : 'Bundle',
        sortable: true,
        sortValue: (row) => row.planName,
        cell: (row) => (
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#F0F4F6] whitespace-nowrap">{row.planName}</p>
            <p className="text-[11px] font-mono text-smoke-400 whitespace-nowrap">
              {row.voucherCode || row.orderId}
            </p>
          </div>
        ),
      },
      {
        key: 'provider',
        header: isSw ? 'Mtandao' : 'Network',
        sortable: true,
        sortValue: (row) => row.provider,
        cell: (row) => (
          <div className="whitespace-nowrap">
            <p className="text-xs font-medium text-[#DCE4EA]">{row.provider}</p>
            <p className="text-[11px] tabular-nums text-smoke-400">{row.phone}</p>
          </div>
        ),
      },
      {
        key: 'createdAt',
        header: isSw ? 'Tarehe' : 'Date',
        sortable: true,
        sortValue: (row) => new Date(row.createdAt).getTime() || 0,
        cell: (row) => (
          <span className="text-xs tabular-nums text-smoke-300 whitespace-nowrap">
            {new Date(row.createdAt).toLocaleString('en-GB', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        ),
      },
      {
        key: 'amountTzs',
        header: isSw ? 'Kiasi & Hali' : 'Amount',
        align: 'right',
        sortable: true,
        sortValue: (row) => row.amountTzs,
        cell: (row) => (
          <div className="whitespace-nowrap">
            <p className="text-sm font-bold tabular-nums text-ace-200">
              {formatTzs(row.amountTzs)}
            </p>
            <p
              className={
                row.status === 'Paid'
                  ? 'text-[11px] font-semibold text-emerald-400'
                  : row.status === 'Pending'
                    ? 'text-[11px] font-semibold text-amber-300'
                    : 'text-[11px] font-semibold text-rose-300'
              }
            >
              {row.status === 'Paid'
                ? isSw
                  ? 'Imelipwa'
                  : 'Paid'
                : row.status === 'Pending'
                  ? isSw
                    ? 'Inasubiri'
                    : 'Pending'
                  : isSw
                    ? 'Imeshindwa'
                    : 'Failed'}
            </p>
          </div>
        ),
      },
      {
        key: 'actions',
        header: isSw ? 'Risiti' : 'Receipt',
        align: 'right',
        cell: (row) => {
          const isOpen = expandedOrderId === row.id;
          return (
            <Button
              size="sm"
              variant={isOpen ? 'secondary' : 'outline'}
              aria-expanded={isOpen}
              onClick={() => setExpandedOrderId(isOpen ? null : row.id)}
            >
              <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isOpen ? (isSw ? 'Funga' : 'Hide') : isSw ? 'Risiti' : 'Receipt'}</span>
            </Button>
          );
        },
      },
    ],
    [expandedOrderId, isSw]
  );

  // If no customer is logged in, show dedicated Customer Auth screen
  if (!account) {
    return (
      <CustomerAuthView
        businessName={businessName}
        wifiSsid={wifiSsid}
        savedCustomers={savedCustomers}
        busy={authBusy}
        errorMessage={authError}
        onClearError={() => setAuthError('')}
        onLogin={handleCustomerLogin}
        onRegister={handleCustomerRegister}
        onNavigate={onNavigate}
      />
    );
  }

  const stats = computeCustomerStats(account, nowMs);
  const sessionActive = isCustomerSessionActive(account.activeSession, nowMs);
  const countdownText =
    sessionActive && account.activeSession
      ? formatCountdownHms(account.activeSession.expiresAt, nowMs)
      : '00:00:00';

  const filteredOrders =
    historyFilter === 'paid'
      ? account.orders.filter((o) => o.status === 'Paid')
      : account.orders;

  const navItems: { id: CustomerTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: isSw ? 'Nyumbani' : 'Home', icon: Home },
    { id: 'bundles', label: isSw ? 'Vifurushi' : 'Bundles', icon: CreditCard },
    { id: 'vouchers', label: isSw ? 'Vocha' : 'Vouchers', icon: Ticket },
    { id: 'history', label: isSw ? 'Historia' : 'History', icon: History },
    { id: 'account', label: isSw ? 'Akaunti' : 'Account', icon: User },
  ];

  return (
    <div className="min-h-screen bg-[#14191E] text-[#F0F4F6] flex flex-col pb-20 lg:pb-8">
      {/* Top Sticky App Bar — All Options Open in ReUI Pop Views */}
      <header className="sticky top-0 z-30 bg-[#192027]/95 backdrop-blur-md border-b border-smoke-500/25">
        <div className="max-w-[1080px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Brand & Live Network Status ReUI Pop View */}
          <Popover
            open={openTopbarPop === 'network'}
            onOpenChange={(next) => setTopbarPopOpen('network', next)}
            align="start"
            surface="dark"
            widthClassName="w-[310px]"
            ariaLabel={isSw ? 'Hali ya Mtandao na Kurasa' : 'Network status & navigation'}
            trigger={({ open, toggle }) => (
              <button
                type="button"
                onClick={toggle}
                aria-haspopup="dialog"
                aria-expanded={open}
                className={`flex items-center gap-2.5 min-w-0 px-2 py-1 -ml-2 rounded-lg transition-colors cursor-pointer ${
                  open ? 'bg-[#232D36]' : 'hover:bg-[#222A32]/70'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-[#232D36] border border-ace-400/35 flex items-center justify-center text-ace-200 shrink-0">
                  <Wifi className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 text-left">
                  <p className="text-sm font-bold leading-tight text-[#F0F4F6] truncate font-[var(--font-display)] flex items-center gap-1">
                    <span className="sm:hidden">{businessName.replace(/\.net$/i, '')}</span>
                    <span className="hidden sm:inline">{businessName}</span>{' '}
                    <span className="text-ace-300 font-medium">{isSw ? 'Mteja' : 'App'}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-smoke-300 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </p>
                  <p className="text-[11px] text-smoke-300 truncate">
                    <span className="hidden sm:inline">{wifiSsid} · </span>
                    <span className={sessionActive ? 'text-emerald-400' : 'text-smoke-300'}>
                      {sessionActive ? (isSw ? 'Imeunganishwa' : 'Connected') : isSw ? 'Nje ya Bando' : 'No Bundle'}
                    </span>
                  </p>
                </div>
              </button>
            )}
          >
            <PopoverHeader>
              <PopoverTitle>{wifiSsid}</PopoverTitle>
              <PopoverDescription>
                {sessionActive && account.activeSession
                  ? `${account.activeSession.planName} · ${isSw ? 'Muda uliobaki' : 'Remaining'} ${countdownText}`
                  : isSw
                    ? 'Huna bando hai kwa sasa. Chagua tab hapa chini.'
                    : 'No active bundle right now. Pick a section below.'}
              </PopoverDescription>
            </PopoverHeader>
            <div className="p-2 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <PopoverItem
                    key={item.id}
                    active={activeTab === item.id}
                    icon={<Icon className="w-3.5 h-3.5" aria-hidden="true" />}
                    title={item.label}
                    trailing={
                      activeTab === item.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      ) : null
                    }
                    onClick={() => {
                      setActiveTab(item.id);
                      setOpenTopbarPop(null);
                    }}
                  />
                );
              })}
            </div>
          </Popover>

          <div className="flex items-center gap-2 shrink-0">
            {/* Install App ReUI Pop View */}
            <Popover
              open={openTopbarPop === 'install'}
              onOpenChange={(next) => setTopbarPopOpen('install', next)}
              align="end"
              surface="dark"
              widthClassName="w-[290px]"
              ariaLabel={isSw ? 'Sakinisha App' : 'Install App'}
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    open
                      ? 'bg-ace-200 text-[#12181D]'
                      : 'bg-ace-300 hover:bg-ace-200 text-[#12181D]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSw ? 'Sakinisha' : 'Install'}</span>
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              )}
            >
              <PopoverHeader>
                <PopoverTitle>{isSw ? 'Weka App Kwenye Simu' : 'Install on Your Phone'}</PopoverTitle>
                <PopoverDescription>
                  {isSw
                    ? 'Fungua BandoLink Mteja moja kwa moja kutoka skrini ya simu hata ukiwa na mtandao hafifu.'
                    : 'Launch BandoLink Customer App straight from your home screen with offline caching.'}
                </PopoverDescription>
              </PopoverHeader>
              <div className="p-3">
                <PWAInstallButton className="w-full" />
              </div>
            </Popover>

            {/* Language ReUI Pop View */}
            <ReuiLanguagePopover
              surface="dark"
              open={openTopbarPop === 'lang'}
              onOpenChange={(next) => setTopbarPopOpen('lang', next)}
            />

            {/* Website & Account Menu ReUI Pop View */}
            <Popover
              open={openTopbarPop === 'account-menu'}
              onOpenChange={(next) => setTopbarPopOpen('account-menu', next)}
              align="end"
              surface="dark"
              widthClassName="w-[280px]"
              ariaLabel={isSw ? 'Menyu ya Akaunti na Tovuti' : 'Account & website menu'}
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    open
                      ? 'bg-[#232D36] border-ace-300/60 text-[#F0F4F6]'
                      : 'bg-[#14191E] border-smoke-500/35 hover:bg-[#222A32] text-smoke-200'
                  }`}
                >
                  <User className="w-3.5 h-3.5 text-ace-300" aria-hidden="true" />
                  <span className="hidden sm:inline">{isSw ? 'Tovuti' : 'Menu'}</span>
                  <ChevronDown
                    className={`w-3 h-3 opacity-70 transition-transform ${open ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              )}
            >
              <PopoverHeader>
                <PopoverTitle>{account.fullName}</PopoverTitle>
                <PopoverDescription>
                  {account.phone || account.email} · {stats.paidOrderCount}{' '}
                  {isSw ? 'mabando' : 'bundles'}
                </PopoverDescription>
              </PopoverHeader>
              <div className="p-2 space-y-1">
                <PopoverItem
                  icon={<User className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={isSw ? 'Akaunti & Msaada' : 'Account & Support'}
                  onClick={() => {
                    setActiveTab('account');
                    setOpenTopbarPop(null);
                  }}
                />
                <PopoverItem
                  icon={<Wifi className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={isSw ? 'Captive Portal ya Wi-Fi' : 'Wi-Fi Captive Portal'}
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/portal');
                  }}
                />
                <PopoverItem
                  icon={<ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />}
                  title={isSw ? 'Rudi Tovuti Kuu' : 'Back to Main Website'}
                  onClick={() => {
                    setOpenTopbarPop(null);
                    onNavigate('/');
                  }}
                />
              </div>
              <PopoverFooter>
                <Button
                  size="sm"
                  variant="destructive"
                  className="w-full"
                  onClick={() => {
                    setOpenTopbarPop(null);
                    void handleSignOut();
                  }}
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSw ? 'Toka Kwenye Akaunti' : 'Sign Out'}</span>
                </Button>
              </PopoverFooter>
            </Popover>
          </div>
        </div>
      </header>

      {/* Main Responsive Shell: Desktop Sidebar + Main View | Mobile Single Column */}
      <div className="flex-1 w-full max-w-[1080px] mx-auto px-4 sm:px-6 pt-5 lg:grid lg:grid-cols-12 lg:gap-6 items-start">
        {/* Desktop Side Rail */}
        <aside className="hidden lg:block lg:col-span-4 space-y-4 sticky top-20">
          {/* Customer Identity Summary Card */}
          <div className="rounded-xl border border-ace-400/25 bg-[#1B2229] p-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg bg-ace-500/20 border border-ace-400/35 flex items-center justify-center font-bold text-ace-200 text-base shrink-0">
                {account.fullName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#F0F4F6] truncate">{account.fullName}</p>
                <p className="text-xs text-ace-300 truncate">
                  {account.phone || account.email}
                </p>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-smoke-500/25 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-smoke-300">{isSw ? 'Mabando' : 'Bundles'}</p>
                <p className="mt-0.5 text-sm font-semibold text-[#F0F4F6] tabular-nums">
                  {stats.paidOrderCount}
                </p>
              </div>
              <div>
                <p className="text-smoke-300">{isSw ? 'Jumla' : 'Spent'}</p>
                <p className="mt-0.5 text-sm font-semibold text-ace-200 tabular-nums">
                  {formatTzs(stats.totalSpentTzs)}
                </p>
              </div>
            </div>
          </div>

          {/* Desktop Tab Navigation */}
          <nav
            aria-label={isSw ? 'Menyu ya App ya Mteja' : 'Customer App navigation'}
            className="rounded-xl border border-smoke-500/25 bg-[#1B2229] p-2 space-y-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isCurrent = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-ace-300 text-[#12181D] font-semibold'
                      : 'text-smoke-200 hover:bg-[#232C34] hover:text-[#F0F4F6]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Desktop Install & Quick Links */}
          <div className="rounded-xl border border-smoke-500/25 bg-[#1B2229] p-4 space-y-3">
            <p className="text-xs font-semibold text-[#F0F4F6]">
              {isSw ? 'Weka App Kwenye Simu Yako' : 'Install on Your Phone'}
            </p>
            <p className="text-xs text-smoke-300 leading-relaxed">
              {isSw
                ? 'Sakinisha BandoLink Mteja ili uweze kununua bando na kuona vocha zako haraka bila kuandika anwani ya tovuti.'
                : 'Install BandoLink Mteja to buy Wi-Fi bundles and check vouchers directly from your home screen.'}
            </p>
            <PWAInstallButton className="w-full" />
          </div>
        </aside>

        {/* Active Tab Main Content */}
        <main className="lg:col-span-8 space-y-5">
          {statusBanner ? (
            <Alert variant="success" role="status">
              <AlertIcon>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              </AlertIcon>
              <AlertContent>
                <AlertDescription className="text-xs sm:text-sm text-emerald-100 opacity-100">
                  {statusBanner}
                </AlertDescription>
              </AlertContent>
              <AlertToolbar>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={isSw ? 'Funga ujumbe' : 'Dismiss message'}
                  onClick={() => setStatusBanner('')}
                  className="text-emerald-200 hover:text-white h-7 px-2"
                >
                  {isSw ? 'Funga' : 'Close'}
                </Button>
              </AlertToolbar>
            </Alert>
          ) : null}

          {/* ================= TAB 1: HOME (NYUMBANI) ================= */}
          {activeTab === 'home' ? (
            <div className="space-y-5">
              {/* Greeting Row (Mobile + Desktop) */}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-ace-300">
                    {isSw ? 'Akaunti ya Mteja' : 'Customer Account'}
                  </p>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F0F4F6]">
                    {isSw ? `Habari, ${account.fullName}` : `Hello, ${account.fullName}`}
                  </h1>
                </div>
                <span className="tabular-nums text-xs text-smoke-300 bg-[#1B2229] border border-smoke-500/25 px-2.5 py-1.5 rounded-lg">
                  {account.phone || account.email}
                </span>
              </div>

              {/* Active Connection Status Hero Card */}
              {sessionActive && account.activeSession ? (
                <section className="rounded-xl border border-emerald-400/35 bg-[#192329] p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-lg bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-400 shrink-0">
                        <Wifi className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-emerald-300 uppercase tracking-wider">
                          {isSw ? 'Intaneti Ipo Hewani' : 'Wi-Fi Connected'}
                        </p>
                        <h2 className="text-lg font-bold text-[#F0F4F6]">
                          {account.activeSession.planName}
                        </h2>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-md bg-[#14191E] border border-smoke-500/30 font-mono text-xs text-ace-200">
                      {account.activeSession.speedLimit}
                    </span>
                  </div>

                  {/* Live Countdown Box */}
                  <div className="rounded-lg bg-[#12181D] border border-smoke-500/25 p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs text-smoke-300">
                        {isSw ? 'Muda Uliobaki wa Bando' : 'Remaining Bundle Time'}
                      </p>
                      <p
                        data-testid="customer-countdown"
                        className="mt-1 text-3xl sm:text-4xl font-bold tabular-nums text-emerald-400"
                      >
                        {countdownText}
                      </p>
                    </div>
                    <Clock className="w-8 h-8 text-smoke-400 shrink-0" aria-hidden="true" />
                  </div>

                  {/* Session Technical Specs */}
                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
                    <div className="p-3 rounded-lg bg-[#14191E] border border-smoke-500/20">
                      <dt className="text-smoke-400">{isSw ? 'Vocha' : 'Voucher'}</dt>
                      <dd className="mt-1 font-mono font-semibold text-[#F0F4F6] flex items-center justify-between gap-1">
                        <span className="truncate">{account.activeSession.voucherCode}</span>
                        <button
                          type="button"
                          aria-label={isSw ? 'Nakili vocha' : 'Copy voucher'}
                          onClick={() =>
                            copyToClipboard(account.activeSession!.voucherCode, () => {
                              setCopiedCode(account.activeSession!.voucherCode);
                              window.setTimeout(() => setCopiedCode(null), 1800);
                            })
                          }
                          className="text-ace-300 hover:text-white cursor-pointer shrink-0"
                        >
                          {copiedCode === account.activeSession.voucherCode ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </dd>
                    </div>
                    <div className="p-3 rounded-lg bg-[#14191E] border border-smoke-500/20">
                      <dt className="text-smoke-400">SSID</dt>
                      <dd className="mt-1 font-mono text-[#DCE4EA] truncate">
                        {account.activeSession.hotspotSsid}
                      </dd>
                    </div>
                    <div className="p-3 rounded-lg bg-[#14191E] border border-smoke-500/20">
                      <dt className="text-smoke-400">IP</dt>
                      <dd className="mt-1 font-mono text-[#DCE4EA] truncate">
                        {account.activeSession.clientIp}
                      </dd>
                    </div>
                    <div className="p-3 rounded-lg bg-[#14191E] border border-smoke-500/20">
                      <dt className="text-smoke-400">Gateway</dt>
                      <dd className="mt-1 text-[#DCE4EA] truncate">
                        {account.activeSession.routerName}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button variant="primary" size="md" onClick={() => setActiveTab('bundles')}>
                      {isSw ? 'Ongeza / Nunua Bando Jingine' : 'Buy Another Bundle'}
                    </Button>
                    <Button variant="destructive" size="md" onClick={handleDisconnectActiveSession}>
                      {isSw ? 'Kata Muunganisho' : 'Disconnect'}
                    </Button>
                  </div>
                </section>
              ) : (
                <Card surface="dark" className="border-ace-400/25">
                  <CardContent className="p-5 sm:p-6 space-y-4">
                    <div className="flex items-start gap-3.5">
                      <div className="w-11 h-11 rounded-lg bg-[#232D36] border border-smoke-500/35 flex items-center justify-center text-smoke-300 shrink-0">
                        <WifiOff className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-ace-300">{wifiSsid}</p>
                        <h2 className="text-lg font-bold text-[#F0F4F6]">
                          {isSw ? 'Huna Bando la Wi-Fi Hai Kwa Sasa' : 'No Active Wi-Fi Bundle Right Now'}
                        </h2>
                        <p className="mt-1 text-sm text-smoke-300">
                          {isSw
                            ? 'Nunua bando kwa M-Pesa, Mixx by Yas, Airtel Money au Halopesa na uunganishwe moja kwa moja ndani ya sekunde.'
                            : 'Buy a bundle with M-Pesa, Mixx by Yas, Airtel Money, or Halopesa and connect automatically in seconds.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Button variant="primary" size="md" onClick={() => setActiveTab('bundles')}>
                        <Zap className="w-4 h-4" aria-hidden="true" />
                        <span>{isSw ? 'Nunua Bando Sasa' : 'Buy Bundle Now'}</span>
                      </Button>
                      <Button variant="outline" size="md" onClick={() => setActiveTab('vouchers')}>
                        <Ticket className="w-4 h-4 text-ace-300" aria-hidden="true" />
                        <span>{isSw ? 'Ingiza Vocha' : 'Redeem Voucher'}</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* 3 Customer Summary Metrics */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-smoke-500/25 bg-[#1B2229] p-3.5 sm:p-4 flex flex-col justify-between">
                  <p className="text-[11px] sm:text-xs text-smoke-300">{isSw ? 'Mabando' : 'Bundles'}</p>
                  <p className="mt-1.5 text-lg sm:text-xl font-bold tabular-nums text-[#F0F4F6]">
                    {stats.paidOrderCount}
                  </p>
                </div>
                <div className="rounded-xl border border-smoke-500/25 bg-[#1B2229] p-3.5 sm:p-4 flex flex-col justify-between">
                  <p className="text-[11px] sm:text-xs text-smoke-300">{isSw ? 'Vocha Zako' : 'Vouchers'}</p>
                  <p className="mt-1.5 text-lg sm:text-xl font-bold tabular-nums text-[#F0F4F6]">
                    {stats.savedVoucherCount}
                  </p>
                </div>
                <div className="rounded-xl border border-smoke-500/25 bg-[#1B2229] p-3.5 sm:p-4 flex flex-col justify-between">
                  <p className="text-[11px] sm:text-xs text-smoke-300">{isSw ? 'Jumla' : 'Spent'}</p>
                  <p className="mt-1.5 text-base sm:text-xl font-bold tabular-nums text-ace-200 truncate">
                    {formatTzs(stats.totalSpentTzs)}
                  </p>
                </div>
              </div>

              {/* Mobile Install App Banner */}
              <div className="lg:hidden rounded-xl border border-ace-400/25 bg-[#192027] p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#F0F4F6]">
                    {isSw ? 'Sakinisha App ya BandoLink Mteja' : 'Install BandoLink Customer App'}
                  </p>
                  <p className="text-xs text-smoke-300 truncate">
                    {isSw ? 'Fungua haraka kutoka skrini ya simu' : 'Quick access right from your home screen'}
                  </p>
                </div>
                <PWAInstallButton compact />
              </div>

              {/* Recent Activity Section */}
              <section className="rounded-xl border border-smoke-500/25 bg-[#1B2229] p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#F0F4F6]">
                    {isSw ? 'Miamala ya Hivi Karibuni' : 'Recent Purchases'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="text-xs font-semibold text-ace-300 hover:text-ace-200 cursor-pointer"
                  >
                    {isSw ? 'Angalia Zote →' : 'View All →'}
                  </button>
                </div>

                {account.orders.length === 0 ? (
                  <p className="text-xs text-smoke-300 py-3">
                    {isSw
                      ? 'Bado hujanunua bando lolote kwenye akaunti hii. Bofya "Vifurushi" kuanza.'
                      : 'No bundle purchases yet on this account. Open "Bundles" to buy your first plan.'}
                  </p>
                ) : (
                  <div className="divide-y divide-smoke-500/20">
                    {account.orders.slice(0, 3).map((ord) => (
                      <div key={ord.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F0F4F6] truncate">{ord.planName}</p>
                          <p className="text-xs text-smoke-300 truncate">
                            {ord.provider} · {ord.voucherCode || ord.orderId}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold tabular-nums text-ace-200">
                            {formatTzs(ord.amountTzs)}
                          </p>
                          <p className="text-[11px] text-emerald-400 font-medium">{ord.status}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {/* ================= TAB 2: BUNDLES (VIFURUSHI) ================= */}
          {activeTab === 'bundles' ? (
            <section className="space-y-5">
              <div>
                <p className="text-xs font-medium text-ace-300">
                  {portalContext?.wifiSsid || wifiSsid}
                </p>
                <h1 className="text-xl sm:text-2xl font-bold text-[#F0F4F6]">
                  {isSw ? 'Nunua Bando Moja kwa Moja (Automatic bila Vocha)' : 'Buy Wi-Fi Bundle (Auto-Connect without Voucher)'}
                </h1>
                <p className="mt-1 text-sm text-smoke-300">
                  {isSw
                    ? 'Lipa kwa simu na intaneti itawaka moja kwa moja bila kuhitaji kuingiza namba ya vocha. Au tumia tab ya Vocha kama tayari unayo vocha.'
                    : 'Pay via Mobile Money and connect automatically without typing a voucher code, or switch to Vouchers if you already have a code.'}
                </p>
              </div>

              {pendingOrder ? (
                <div className="rounded-xl border border-ace-400/40 bg-[#1B242C] p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-ace-500/20 border border-ace-400/35 flex items-center justify-center text-ace-200 shrink-0">
                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-ace-300">
                        Order {pendingOrder.orderId} · {pendingOrder.provider}
                      </p>
                      <h2 className="text-lg font-bold text-[#F0F4F6]">
                        {pendingOrder.mode === 'sms-gateway'
                          ? isSw
                            ? 'Tuma Pesa Kwenye Namba Hii Kuwasha Wi-Fi'
                            : 'Send Payment to Activate Your Wi-Fi'
                          : isSw
                            ? 'USSD Push Imetumwa Kwenye Simu Yako'
                            : 'USSD Push Sent to Your Phone'}
                      </h2>
                      <p className="mt-1 text-sm text-smoke-200">{pendingOrder.message}</p>
                    </div>
                  </div>

                  {pendingOrder.mode === 'sms-gateway' && pendingOrder.paymentInstructions ? (
                    <div className="p-4 rounded-lg bg-[#12181E] border border-emerald-400/35 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                            {pendingOrder.paymentInstructions.recommendedLabel}
                          </p>
                          <p className="mt-0.5 text-xl font-bold tabular-nums text-[#F4F8F6]">
                            {pendingOrder.paymentInstructions.recommendedNumber}
                          </p>
                          <p className="text-xs text-smoke-300">
                            {isSw ? 'Jina la Mpokeaji:' : 'Receiver:'}{' '}
                            <span className="font-semibold text-[#F0F4F6]">
                              {pendingOrder.paymentInstructions.receiverName}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard
                              ?.writeText(pendingOrder.paymentInstructions!.recommendedNumber)
                              .then(() => {
                                setCopiedSmsPayNum(true);
                                window.setTimeout(() => setCopiedSmsPayNum(false), 1800);
                              });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-400/15 border border-emerald-400/35 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/25 cursor-pointer shrink-0"
                        >
                          {copiedSmsPayNum ? (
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
                      {pendingOrder.paymentInstructions.allNumbers.length > 1 ? (
                        <div className="pt-2 border-t border-smoke-500/25 flex flex-wrap gap-1.5">
                          {pendingOrder.paymentInstructions.allNumbers.map((item) => (
                            <span
                              key={`${item.provider}-${item.number}`}
                              className="px-2 py-0.5 rounded bg-[#1A2229] border border-smoke-500/25 text-[11px] font-mono text-[#DCE4EA]"
                            >
                              {item.provider}: {item.number}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="p-4 rounded-lg bg-[#14191E] border border-smoke-500/25 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-smoke-400">{isSw ? 'Kifurushi' : 'Bundle'}</p>
                      <p className="mt-0.5 font-semibold text-[#F0F4F6]">{pendingOrder.plan.name}</p>
                    </div>
                    <div>
                      <p className="text-smoke-400">{isSw ? 'Kiasi' : 'Amount'}</p>
                      <p className="mt-0.5 tabular-nums font-bold text-ace-200">
                        {formatTzs(pendingOrder.plan.priceTzs)}
                      </p>
                    </div>
                  </div>

                  {payError ? (
                    <p role="alert" className="text-xs text-rose-300">
                      {payError}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-3">
                    {pendingOrder.mode === 'sandbox' ? (
                      <button
                        type="button"
                        disabled={confirmingOrder}
                        onClick={handleConfirmPendingOrder}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-[#0F171A] text-sm font-semibold cursor-pointer"
                      >
                        {confirmingOrder ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>{isSw ? 'Thibitisha Malipo Sasa' : 'Confirm Payment Now'}</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-2 text-xs text-emerald-300 font-medium">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>
                          {isSw
                            ? 'Inasubiri SMS ya uthibitisho kutoka mtandao...'
                            : 'Waiting for mobile money SMS confirmation...'}
                        </span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingOrder(null)}
                      className="px-4 py-2.5 rounded-lg border border-smoke-500/40 text-xs font-medium text-smoke-200 hover:bg-smoke-700/40 cursor-pointer"
                    >
                      {isSw ? 'Ghairi' : 'Cancel'}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleStartBundlePurchase} className="space-y-5">
                  {/* Plan Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activePlans.map((plan) => {
                      const selected = plan.id === selectedPlanId;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setSelectedPlanId(plan.id)}
                          className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                            selected
                              ? 'border-ace-300 bg-[#222E38] ring-1 ring-ace-300/40'
                              : 'border-smoke-500/25 bg-[#1B2229] hover:border-ace-400/45'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-bold text-[#F0F4F6]">{plan.name}</p>
                              <p className="mt-0.5 text-xs text-smoke-300">
                                {plan.durationLabel} · {plan.speedLimit} · {plan.maxDevices}{' '}
                                {isSw ? 'kifaa' : 'device(s)'}
                              </p>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                                selected
                                  ? 'border-ace-300 bg-ace-300 text-[#12181D]'
                                  : 'border-smoke-500/50'
                              }`}
                            >
                              {selected ? <Check className="w-3.5 h-3.5" /> : null}
                            </span>
                          </div>
                          <p className="mt-3 text-xl font-bold tabular-nums text-ace-200">
                            {formatTzs(plan.priceTzs)}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Mobile Money Checkout Box */}
                  <div className="rounded-xl border border-smoke-500/25 bg-[#1B2229] p-5 space-y-4">
                    <div>
                      <p className="text-xs font-medium text-smoke-300 mb-2">
                        {isSw ? 'Mtandao wa Malipo' : 'Mobile Money Network'}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {PROVIDERS.map((prov) => (
                          <button
                            key={prov}
                            type="button"
                            onClick={() => setPayProvider(prov)}
                            className={`py-2 px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                              payProvider === prov
                                ? 'border-ace-300 bg-ace-300/20 text-[#F0F4F6]'
                                : 'border-smoke-500/30 bg-[#14191E] text-smoke-300 hover:text-[#F0F4F6]'
                            }`}
                          >
                            {prov}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="customer-pay-phone" className="block text-xs font-medium text-smoke-200 mb-1.5">
                        {isSw ? 'Namba ya Simu ya Kulipia' : 'Payment Phone Number'}
                      </label>
                      <input
                        id="customer-pay-phone"
                        type="tel"
                        inputMode="tel"
                        value={payPhone}
                        onChange={(e) => {
                          setPayPhone(e.target.value);
                          const norm = normalizeTanzanianPhone(e.target.value);
                          if (norm) setPayProvider(detectMobileProvider(norm));
                        }}
                        placeholder="0754 123 456"
                        className="w-full rounded-lg border border-smoke-500/35 bg-[#14191E] px-3.5 py-2.5 text-sm tabular-nums text-[#F0F4F6] placeholder:text-smoke-400 focus:border-ace-300 focus:outline-none"
                      />
                    </div>

                    {payError ? (
                      <div
                        role="alert"
                        className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
                      >
                        {payError}
                      </div>
                    ) : null}

                    <button
                      type="submit"
                      disabled={payBusy}
                      className="w-full py-3 px-4 rounded-lg bg-ace-300 hover:bg-ace-200 disabled:opacity-60 text-[#12181D] text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {payBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Smartphone className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>
                        {isSw ? 'Lipa Kwa Simu' : 'Pay Now'} —{' '}
                        {formatTzs(
                          (activePlans.find((p) => p.id === selectedPlanId) || activePlans[0])?.priceTzs || 0
                        )}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </section>
          ) : null}

          {/* ================= TAB 3: VOUCHERS (VOCHA) ================= */}
          {activeTab === 'vouchers' ? (
            <section className="space-y-5">
              <div>
                <p className="text-xs font-medium text-ace-300">
                  {isSw ? 'Vocha za Wi-Fi' : 'Wi-Fi Vouchers'}
                </p>
                <h1 className="text-xl sm:text-2xl font-bold text-[#F0F4F6]">
                  {isSw ? 'Ingiza au Tazama Vocha Zako' : 'Redeem or View Your Vouchers'}
                </h1>
              </div>

              {/* Redeem Form */}
              <form
                onSubmit={handleRedeemVoucherSubmit}
                className="rounded-xl border border-ace-400/25 bg-[#1B2229] p-5 space-y-3.5"
              >
                <label htmlFor="customer-voucher-input" className="block text-xs font-medium text-smoke-200">
                  {isSw ? 'Msimbo wa Vocha (Voucher Code)' : 'Voucher Code'}
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <KeyRound className="w-4 h-4 text-smoke-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      id="customer-voucher-input"
                      type="text"
                      value={voucherCodeInput}
                      onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())}
                      placeholder="BL-24HR-9042"
                      className="w-full rounded-lg border border-smoke-500/35 bg-[#14191E] pl-9 pr-3.5 py-2.5 text-sm font-mono uppercase text-[#F0F4F6] placeholder:text-smoke-400 focus:border-ace-300 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={voucherBusy}
                    className="px-5 py-2.5 rounded-lg bg-ace-300 hover:bg-ace-200 disabled:opacity-60 text-[#12181D] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
                  >
                    {voucherBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wifi className="w-4 h-4" />}
                    <span>{isSw ? 'Unganisha Vocha' : 'Redeem Code'}</span>
                  </button>
                </div>
                {voucherError ? (
                  <p role="alert" className="text-xs text-rose-300">
                    {voucherError}
                  </p>
                ) : null}
              </form>

              {/* Saved Vouchers Wallet */}
              <div className="rounded-xl border border-smoke-500/25 bg-[#1B2229] p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#F0F4F6]">
                  {isSw ? `Vocha Zilizohifadhiwa (${account.vouchers.length})` : `Saved Vouchers (${account.vouchers.length})`}
                </h2>

                {account.vouchers.length === 0 ? (
                  <p className="text-xs text-smoke-300 py-3">
                    {isSw
                      ? 'Vocha zote unazonunua au kutumia kwenye app hii zitahifadhiwa hapa.'
                      : 'All vouchers you purchase or redeem in this app will appear here.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {account.vouchers.map((v) => (
                      <div
                        key={v.code}
                        className="rounded-lg border border-smoke-500/25 bg-[#14191E] p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-mono text-sm font-bold text-ace-200">{v.code}</p>
                          <p className="text-xs text-smoke-300">
                            {v.planName} · {v.speedLimit}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-1 rounded text-[11px] font-semibold ${
                              v.status === 'Active'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-smoke-700/60 text-smoke-300'
                            }`}
                          >
                            {v.status === 'Active'
                              ? isSw
                                ? 'Hai'
                                : 'Active'
                              : isSw
                                ? 'Imetumika'
                                : 'Used'}
                          </span>
                          <button
                            type="button"
                            aria-label={`${isSw ? 'Nakili vocha' : 'Copy voucher'} ${v.code}`}
                            onClick={() =>
                              copyToClipboard(v.code, () => {
                                setCopiedCode(v.code);
                                window.setTimeout(() => setCopiedCode(null), 1800);
                              })
                            }
                            className="p-2 rounded-lg border border-smoke-500/35 text-smoke-200 hover:text-white hover:bg-smoke-700/40 cursor-pointer"
                          >
                            {copiedCode === v.code ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          ) : null}

          {/* ================= TAB 4: HISTORY (HISTORIA) — ReUI DataGrid ================= */}
          {activeTab === 'history' ? (
            <section className="space-y-5">
              <div>
                <p className="text-xs font-medium text-ace-300">
                  {isSw ? 'Risiti na Malipo' : 'Orders & Receipts'}
                </p>
                <h1 className="text-xl sm:text-2xl font-bold text-[#F0F4F6]">
                  {isSw ? 'Historia ya Mabando Yako' : 'Your Bundle History'}
                </h1>
              </div>

              <DataGrid
                surface="dark"
                title={isSw ? 'Jedwali la Miamala & Risiti' : 'Orders & Receipts Ledger'}
                description={
                  isSw
                    ? 'Tafuta kwa kifurushi, mtandao au vocha, panga safu, na fungua risiti ya kidijitali.'
                    : 'Search by bundle, network, or voucher, sort columns, and expand digital receipts.'
                }
                rows={filteredOrders}
                getRowId={(row) => row.id}
                columns={historyColumns}
                initialSort={{ key: 'createdAt', direction: 'desc' }}
                pageSize={6}
                searchable
                searchPlaceholder={isSw ? 'Tafuta kifurushi, vocha...' : 'Search bundle, voucher...'}
                searchAriaLabel={isSw ? 'Tafuta historia ya miamala' : 'Search order history'}
                getSearchText={(row) =>
                  `${row.orderId} ${row.planName} ${row.provider} ${row.voucherCode || ''} ${row.phone}`
                }
                toolbarExtra={
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#14191E] border border-smoke-500/25">
                    <button
                      type="button"
                      onClick={() => setHistoryFilter('all')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                        historyFilter === 'all'
                          ? 'bg-ace-300 text-[#12181D]'
                          : 'text-smoke-300 hover:text-[#F0F4F6]'
                      }`}
                    >
                      {isSw ? 'Yote' : 'All'} ({account.orders.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryFilter('paid')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                        historyFilter === 'paid'
                          ? 'bg-ace-300 text-[#12181D]'
                          : 'text-smoke-300 hover:text-[#F0F4F6]'
                      }`}
                    >
                      {isSw ? 'Zilizolipwa' : 'Paid'} ({stats.paidOrderCount})
                    </button>
                  </div>
                }
                expandedRowId={expandedOrderId}
                renderExpandedRow={(ord) => {
                  const receiptText = buildCustomerReceiptText(ord, businessName, lang);
                  return (
                    <div className="space-y-3">
                      <pre className="text-xs font-mono text-[#CFD9DF] whitespace-pre-wrap leading-relaxed">
                        {receiptText}
                      </pre>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          copyToClipboard(receiptText, () => {
                            setCopiedReceiptId(ord.id);
                            window.setTimeout(() => setCopiedReceiptId(null), 1800);
                          })
                        }
                      >
                        {copiedReceiptId === ord.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                            <span>{isSw ? 'Imenakiliwa' : 'Copied'}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isSw ? 'Nakili Risiti' : 'Copy Receipt'}</span>
                          </>
                        )}
                      </Button>
                    </div>
                  );
                }}
                emptyTitle={
                  isSw
                    ? 'Hakuna risiti zinazolingana kwenye akaunti hii.'
                    : 'No matching receipts found on this account.'
                }
                emptyDescription={
                  isSw
                    ? 'Mabando yote utakayonunua yatahifadhiwa hapa pamoja na risiti zake.'
                    : 'All bundles you purchase will be saved here with digital receipts.'
                }
                emptyAction={
                  <Button size="sm" variant="primary" onClick={() => setActiveTab('bundles')}>
                    {isSw ? 'Nunua Bando la Kwanza' : 'Buy First Bundle'}
                  </Button>
                }
              />
            </section>
          ) : null}

          {/* ================= TAB 5: ACCOUNT (AKAUNTI) ================= */}
          {activeTab === 'account' ? (
            <section className="space-y-5">
              <div>
                <p className="text-xs font-medium text-ace-300">
                  {isSw ? 'Mipangilio na Msaada' : 'Profile & Support'}
                </p>
                <h1 className="text-xl sm:text-2xl font-bold text-[#F0F4F6]">
                  {isSw ? 'Akaunti Yako ya Mteja' : 'Your Customer Profile'}
                </h1>
              </div>

              {/* Edit Profile Form */}
              <Card surface="dark">
                <CardHeader className="border-smoke-500/20">
                  <CardHeading>
                    <CardTitle>{isSw ? 'Taarifa Binafsi' : 'Personal Details'}</CardTitle>
                  </CardHeading>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveProfile} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <Label htmlFor="profile-name">{isSw ? 'Jina Kamili' : 'Full Name'}</Label>
                        <Input
                          id="profile-name"
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label htmlFor="profile-phone">{isSw ? 'Namba ya Simu' : 'Phone Number'}</Label>
                        <Input
                          id="profile-phone"
                          type="tel"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="profile-email">{isSw ? 'Barua Pepe (Hiari)' : 'Email (Optional)'}</Label>
                      <Input
                        id="profile-email"
                        type="email"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                      />
                    </div>

                    {profileError ? (
                      <Alert variant="destructive">
                        <AlertDescription>{profileError}</AlertDescription>
                      </Alert>
                    ) : null}
                    {profileNotice ? (
                      <Alert variant="success">
                        <AlertDescription>{profileNotice}</AlertDescription>
                      </Alert>
                    ) : null}

                    <Button type="submit" variant="primary" size="md" disabled={profileSaving}>
                      {profileSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      <span>{isSw ? 'Hifadhi Mabadiliko' : 'Save Changes'}</span>
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Support & Contact Desk */}
              <Card surface="dark">
                <CardHeader className="border-smoke-500/20">
                  <CardHeading>
                    <CardTitle className="flex items-center gap-2">
                      <Headphones className="w-4 h-4 text-ace-300" aria-hidden="true" />
                      <span>{isSw ? 'Msaada wa Haraka kwa Mteja' : 'Customer Support'}</span>
                    </CardTitle>
                  </CardHeading>
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${settings.supportPhone || '+255754000112'}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-smoke-500/35 bg-[#14191E] hover:bg-[#232C34] text-xs font-medium text-smoke-200"
                    >
                      <PhoneCall className="w-3.5 h-3.5 text-ace-300" aria-hidden="true" />
                      <span>{isSw ? 'Piga' : 'Call'}</span>
                    </a>
                    <a
                      href={`https://wa.me/${supportPhoneDigits}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/12 hover:bg-emerald-500/20 text-xs font-medium text-emerald-300"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form onSubmit={handleSupportSubmit} className="space-y-3">
                    <div>
                      <Label htmlFor="support-subject">{isSw ? 'Kichwa cha Ujumbe' : 'Subject'}</Label>
                      <Input
                        id="support-subject"
                        type="text"
                        value={supportSubject}
                        onChange={(e) => setSupportSubject(e.target.value)}
                        placeholder={isSw ? 'Mfano: Wi-Fi inakatika kwenye chumba 4' : 'e.g. Wi-Fi disconnects in room 4'}
                      />
                    </div>
                    <div>
                      <Label htmlFor="support-body">{isSw ? 'Maelezo' : 'Message'}</Label>
                      <Textarea
                        id="support-body"
                        rows={3}
                        value={supportBody}
                        onChange={(e) => setSupportBody(e.target.value)}
                        placeholder={isSw ? 'Eleza tatizo lako kwa kifupi...' : 'Briefly describe your issue...'}
                      />
                    </div>

                    {supportError ? (
                      <Alert variant="destructive">
                        <AlertDescription>{supportError}</AlertDescription>
                      </Alert>
                    ) : null}
                    {supportNotice ? (
                      <Alert variant="success">
                        <AlertDescription>{supportNotice}</AlertDescription>
                      </Alert>
                    ) : null}

                    <Button type="submit" variant="secondary" size="md" disabled={supportSending}>
                      {supportSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>{isSw ? 'Tuma Ujumbe wa Msaada' : 'Send Support Message'}</span>
                    </Button>
                  </form>

                  {account.supportMessages.length > 0 ? (
                    <div className="pt-3 border-t border-smoke-500/20 space-y-2">
                      <p className="text-xs font-medium text-smoke-300">
                        {isSw ? 'Ujumbe uliotuma:' : 'Your recent messages:'}
                      </p>
                      {account.supportMessages.slice(0, 3).map((m) => (
                        <div key={m.id} className="rounded-lg bg-[#14191E] border border-smoke-500/20 p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#F0F4F6]">{m.subject}</span>
                            <span className="text-emerald-400 font-medium">{m.status}</span>
                          </div>
                          <p className="mt-1 text-smoke-300">{m.message}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              {/* Install App & Sign Out Controls */}
              <Card surface="dark">
                <CardContent className="p-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <PWAInstallButton />
                    <Button variant="outline" size="md" onClick={() => onNavigate('/')}>
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                      <span>{isSw ? 'Rudi Kwenye Tovuti' : 'Back to Website'}</span>
                    </Button>
                  </div>

                  <Button variant="destructive" size="md" onClick={handleSignOut}>
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>{isSw ? 'Toka Kwenye Akaunti' : 'Sign Out'}</span>
                  </Button>
                </CardContent>
              </Card>
            </section>
          ) : null}
        </main>
      </div>

      {/* Fixed Mobile Bottom Tab Bar (< lg) */}
      <nav
        aria-label={isSw ? 'Menyu ya chini ya App ya Mteja' : 'Customer App bottom navigation'}
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#192027]/96 backdrop-blur-md border-t border-smoke-500/30 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="max-w-lg mx-auto grid grid-cols-5 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isCurrent = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isCurrent ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                  isCurrent
                    ? 'text-ace-200 bg-ace-500/15 font-semibold'
                    : 'text-smoke-300 hover:text-[#F0F4F6]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
