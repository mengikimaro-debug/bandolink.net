import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  createEmptyWorkspaceDefaults,
  createInitialOperatorSubscription,
  createInitialSeedData,
  detectHardwareBySerialPrefix,
  detectMobileProvider,
  extendSubscriptionPeriod,
  findOperatorAccountByIdentifier,
  formatGoogleAuthErrorMessage,
  generateSubscriptionInvoiceNumber,
  generateVoucherBatch,
  isValidSerialNumber,
  isValidVoucherCode,
  normalizeSerialNumber,
  normalizeTanzanianPhone,
  resolveOnboardingState,
  sanitizeGoogleOperatorNames,
  SUBSCRIPTION_TIERS,
} from '../lib/hotspotEngine';
import type {
  AccessPoint,
  ApVendor,
  GatewayDeviceType,
  GatewayHealth,
  HotspotPlan,
  HotspotSession,
  LeadRequest,
  LeadStatus,
  MikrotikRouter,
  OnboardingStage,
  OperatorProfile,
  OperatorSubscription,
  PaymentOrder,
  PortalSettings,
  PppoeStatus,
  PppoeSubscriber,
  StaffMember,
  StaffStatus,
  SubscriptionInvoice,
  SubscriptionStatus,
  SubscriptionTier,
  SupportTicket,
  TicketStatus,
  Voucher,
  VoucherStatus,
} from '../lib/types';

export interface LinkDeviceInput {
  kind: 'router' | 'accessPoint';
  serialNumber: string;
  name: string;
  location: string;
  ssid: string;
  deviceType?: GatewayDeviceType;
  apVendor?: ApVendor;
  apModel?: string;
  address?: string;
  businessName?: string;
  supportPhone?: string;
}

export interface OwnerAuthStatus {
  loaded: boolean;
  claimed: boolean;
  envPasswordConfigured: boolean;
  ownerSummary: {
    businessName: string;
    fullName: string;
    emailHint: string;
    phoneHint: string;
    claimedAt?: string;
  } | null;
}

interface HotspotStoreContextValue {
  user: User | null;
  operatorProfile: OperatorProfile | null;
  subscription: OperatorSubscription | null;
  subscriptionInvoices: SubscriptionInvoice[];
  savedAccounts: OperatorProfile[];
  ownerToken: string | null;
  ownerStatus: OwnerAuthStatus;
  isAuthenticated: boolean;
  hasLinkedDevice: boolean;
  onboardingStage: OnboardingStage;
  authReady: boolean;
  cloudSynced: boolean;
  loadingCloud: boolean;
  gatewayHealth: GatewayHealth;
  plans: HotspotPlan[];
  routers: MikrotikRouter[];
  accessPoints: AccessPoint[];
  vouchers: Voucher[];
  orders: PaymentOrder[];
  sessions: HotspotSession[];
  pppoeSubscribers: PppoeSubscriber[];
  staffMembers: StaffMember[];
  supportTickets: SupportTicket[];
  settings: PortalSettings;
  leads: LeadRequest[];
  signInAdmin: (lang?: 'sw' | 'en') => Promise<{ ok: boolean; error?: string }>;
  signOutAdmin: () => Promise<void>;
  refreshOwnerStatus: () => Promise<void>;
  claimPlatformOwner: (input: {
    fullName: string;
    businessName: string;
    phone: string;
    email: string;
    password: string;
    selectedTier?: SubscriptionTier;
  }) => Promise<{ ok: boolean; profile?: OperatorProfile; error?: string }>;
  loginPlatformOwner: (input: {
    identifier?: string;
    password: string;
  }) => Promise<{ ok: boolean; profile?: OperatorProfile; error?: string }>;
  registerOperator: (input: {
    fullName: string;
    businessName: string;
    phone: string;
    email: string;
    selectedTier?: SubscriptionTier;
  }) => Promise<{ ok: boolean; recognizedExisting?: boolean; profile?: OperatorProfile; error?: string }>;
  loginOperator: (
    identifier: string
  ) => Promise<{ ok: boolean; profile?: OperatorProfile; error?: string }>;
  switchSubscriptionTier: (tier: SubscriptionTier) => Promise<void>;
  payMonthlySubscription: (input: {
    tier: SubscriptionTier;
    phone: string;
    months?: number;
  }) => Promise<{ ok: boolean; invoice?: SubscriptionInvoice; message?: string; error?: string }>;
  linkDeviceToWorkspace: (
    input: LinkDeviceInput
  ) => Promise<{ ok: boolean; error?: string; router?: MikrotikRouter; accessPoint?: AccessPoint }>;
  savePlan: (plan: Omit<HotspotPlan, 'ownerId' | 'createdAt' | 'updatedAt'>, isEdit?: boolean) => Promise<void>;
  deletePlan: (planId: string) => Promise<void>;
  createVoucher: (code: string, planId: string) => Promise<{ ok: boolean; error?: string }>;
  createVoucherBatch: (prefix: string, count: number, planId: string) => Promise<Voucher[]>;
  updateVoucherStatus: (voucherId: string, status: VoucherStatus) => Promise<void>;
  deleteVoucher: (voucherId: string) => Promise<void>;
  addRouter: (router: Omit<MikrotikRouter, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<MikrotikRouter>;
  updateRouter: (routerId: string, patch: Partial<MikrotikRouter>) => Promise<void>;
  deleteRouter: (routerId: string) => Promise<void>;
  addAccessPoint: (ap: Omit<AccessPoint, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<AccessPoint>;
  updateAccessPoint: (apId: string, patch: Partial<AccessPoint>) => Promise<void>;
  deleteAccessPoint: (apId: string) => Promise<void>;
  addPppoeSubscriber: (sub: Omit<PppoeSubscriber, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<PppoeSubscriber>;
  updatePppoeSubscriber: (subId: string, patch: Partial<Pick<PppoeSubscriber, 'status' | 'planId' | 'planName' | 'speedLimit' | 'burstLimit' | 'fupLimitGb' | 'dataUsedGb' | 'monthlyPriceTzs' | 'staticIp' | 'expiresAt'>>) => Promise<void>;
  renewPppoeSubscriber: (subId: string, days?: number) => Promise<void>;
  deletePppoeSubscriber: (subId: string) => Promise<void>;
  addStaffMember: (member: Omit<StaffMember, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<StaffMember>;
  updateStaffMember: (staffId: string, patch: Partial<Pick<StaffMember, 'role' | 'status' | 'commissionRate' | 'posBalanceTzs' | 'vouchersSold' | 'assignedSite'>>) => Promise<void>;
  topUpResellerPos: (staffId: string, amountTzs: number) => Promise<void>;
  deleteStaffMember: (staffId: string) => Promise<void>;
  addSupportTicket: (ticket: Omit<SupportTicket, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<SupportTicket>;
  updateSupportTicket: (ticketId: string, patch: Partial<Pick<SupportTicket, 'status' | 'priority' | 'assignedTo' | 'notes'>>) => Promise<void>;
  deleteSupportTicket: (ticketId: string) => Promise<void>;
  recordOrder: (order: PaymentOrder) => Promise<void>;
  completeOrderWithVoucher: (orderId: string, voucherCode: string, plan: HotspotPlan, phone: string) => Promise<Voucher>;
  completeOrderAndConnect: (
    orderId: string,
    voucherCode: string,
    plan: HotspotPlan,
    phone: string,
    clientInfo?: { mac?: string; ip?: string; deviceSerial?: string; routerName?: string; apName?: string }
  ) => Promise<{ voucher: Voucher; session: HotspotSession }>;
  redeemVoucher: (
    voucherCode: string,
    clientInfo?: { mac?: string; ip?: string; deviceSerial?: string; routerName?: string; apName?: string }
  ) => Promise<{
    ok: boolean;
    message?: string;
    session?: HotspotSession;
  }>;
  disconnectSession: (sessionId: string) => Promise<void>;
  saveSettings: (next: Omit<PortalSettings, 'ownerId' | 'updatedAt'>) => Promise<void>;
  submitLead: (lead: { name: string; business: string; contact: string; apCount: string }) => Promise<void>;
  updateLeadStatus: (leadId: string, status: LeadStatus) => Promise<void>;
}

const HotspotStoreContext = createContext<HotspotStoreContextValue | null>(null);

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

const DEFAULT_HEALTH: GatewayHealth = {
  selcomConfigured: false,
  callbackConfigured: false,
  smsGatewayEnabled: false,
  smsGatewaySecretConfigured: false,
  radiusConfigured: false,
  routerLoginUrl: 'http://hotspot.bandolink.net/login',
  radiusHost: 'radius.bandolink.net',
  radiusAuthPort: 1812,
  radiusAcctPort: 1813,
};

const OPERATOR_STORAGE_KEY = 'bandolink_operator_profile_v1';
const LOCAL_HARDWARE_STORAGE_KEY = 'bandolink_linked_hardware_v1';
const ACCOUNTS_REGISTRY_STORAGE_KEY = 'bandolink_accounts_registry_v1';

interface StoredAccountBundle {
  profile: OperatorProfile;
  subscription: OperatorSubscription;
  invoices: SubscriptionInvoice[];
  routers: MikrotikRouter[];
  accessPoints: AccessPoint[];
  settings?: PortalSettings;
}

function loadAccountsRegistry(): Record<string, StoredAccountBundle> {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_REGISTRY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StoredAccountBundle>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveAccountBundleToRegistry(bundle: StoredAccountBundle) {
  try {
    const registry = loadAccountsRegistry();
    registry[bundle.profile.id] = bundle;
    window.localStorage.setItem(ACCOUNTS_REGISTRY_STORAGE_KEY, JSON.stringify(registry));
  } catch {
    // ignore storage quota errors
  }
}

function loadStoredOperator(): OperatorProfile | null {
  try {
    const raw = window.localStorage.getItem(OPERATOR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OperatorProfile;
    if (parsed && typeof parsed.id === 'string' && typeof parsed.businessName === 'string') {
      return {
        ...parsed,
        selectedTier: parsed.selectedTier === 'Pro' ? 'Pro' : 'Standard',
        lastLoginAt: parsed.lastLoginAt || parsed.joinedAt || new Date().toISOString(),
        ownerId: parsed.ownerId || parsed.id,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function loadStoredLocalHardware(): {
  routers: MikrotikRouter[];
  accessPoints: AccessPoint[];
  plans?: HotspotPlan[];
  settings?: PortalSettings;
  subscription?: OperatorSubscription | null;
  invoices?: SubscriptionInvoice[];
} | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_HARDWARE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      routers?: MikrotikRouter[];
      accessPoints?: AccessPoint[];
      plans?: HotspotPlan[];
      settings?: PortalSettings;
      subscription?: OperatorSubscription;
      invoices?: SubscriptionInvoice[];
    };
    return {
      routers: Array.isArray(parsed.routers) ? parsed.routers : [],
      accessPoints: Array.isArray(parsed.accessPoints) ? parsed.accessPoints : [],
      plans: Array.isArray(parsed.plans) && parsed.plans.length > 0 ? parsed.plans : undefined,
      settings: parsed.settings,
      subscription: parsed.subscription || null,
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
    };
  } catch {
    return null;
  }
}

export function HotspotStoreProvider({ children }: { children: React.ReactNode }) {
  const emptyDefaults = useMemo(() => createEmptyWorkspaceDefaults('unlinked'), []);
  const storedLocalHardware = useMemo(() => loadStoredLocalHardware(), []);
  const initialOperator = useMemo(() => loadStoredOperator(), []);

  const [user, setUser] = useState<User | null>(null);
  const [operatorProfile, setOperatorProfile] = useState<OperatorProfile | null>(() => initialOperator);
  const [subscription, setSubscription] = useState<OperatorSubscription | null>(() => {
    if (storedLocalHardware?.subscription) return storedLocalHardware.subscription;
    if (initialOperator) {
      return createInitialOperatorSubscription(initialOperator.id, initialOperator.selectedTier);
    }
    return null;
  });
  const [subscriptionInvoices, setSubscriptionInvoices] = useState<SubscriptionInvoice[]>(
    () => storedLocalHardware?.invoices || []
  );
  const [savedAccounts, setSavedAccounts] = useState<OperatorProfile[]>(() =>
    Object.values(loadAccountsRegistry()).map((b) => b.profile)
  );
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [ownerStatus, setOwnerStatus] = useState<OwnerAuthStatus>({
    loaded: false,
    claimed: false,
    envPasswordConfigured: false,
    ownerSummary: null,
  });
  const [authReady, setAuthReady] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [gatewayHealth, setGatewayHealth] = useState<GatewayHealth>(DEFAULT_HEALTH);

  const [plans, setPlans] = useState<HotspotPlan[]>(
    () => storedLocalHardware?.plans || emptyDefaults.plans
  );
  const [routers, setRouters] = useState<MikrotikRouter[]>(() => storedLocalHardware?.routers || []);
  const [accessPoints, setAccessPoints] = useState<AccessPoint[]>(() => storedLocalHardware?.accessPoints || []);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [sessions, setSessions] = useState<HotspotSession[]>([]);
  const [pppoeSubscribers, setPppoeSubscribers] = useState<PppoeSubscriber[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [settings, setSettings] = useState<PortalSettings>(
    () => storedLocalHardware?.settings || emptyDefaults.settings
  );
  const [leads, setLeads] = useState<LeadRequest[]>([]);

  const latestLocalStateRef = React.useRef({
    routers,
    accessPoints,
    settings,
    subscriptionInvoices,
  });
  latestLocalStateRef.current = {
    routers,
    accessPoints,
    settings,
    subscriptionInvoices,
  };

  // Persist active local workspace + durable account bundle + Express server sync when not in Google Cloud mode
  useEffect(() => {
    if (user || !operatorProfile) return;
    const activeSub =
      subscription || createInitialOperatorSubscription(operatorProfile.id, operatorProfile.selectedTier);
    try {
      window.localStorage.setItem(OPERATOR_STORAGE_KEY, JSON.stringify(operatorProfile));
      window.localStorage.setItem(
        LOCAL_HARDWARE_STORAGE_KEY,
        JSON.stringify({
          routers,
          accessPoints,
          plans,
          settings,
          subscription: activeSub,
          invoices: subscriptionInvoices,
        })
      );
      const bundle: StoredAccountBundle = {
        profile: operatorProfile,
        subscription: activeSub,
        invoices: subscriptionInvoices,
        routers,
        accessPoints,
        settings,
      };
      saveAccountBundleToRegistry(bundle);
      setSavedAccounts(Object.values(loadAccountsRegistry()).map((b) => b.profile));
      fetch('/api/operators/sync', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          ...(ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {}),
        },
        body: JSON.stringify({
          operatorId: operatorProfile.id,
          profile: operatorProfile,
          subscription: activeSub,
          invoices: subscriptionInvoices,
          routers,
          accessPoints,
          settings,
        }),
      }).catch(() => {
        // Non-blocking background sync
      });
    } catch {
      // ignore storage quota errors
    }
  }, [accessPoints, operatorProfile, ownerToken, plans, routers, settings, subscription, subscriptionInvoices, user]);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data === 'object') {
          setGatewayHealth(data as GatewayHealth);
        }
      })
      .catch(() => {
        // Fallback to default server metadata if backend health route is unavailable
      });
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load public active plans once on mount (prefer server persisted plans, then cloud catalog)
  useEffect(() => {
    let active = true;
    async function fetchPublicPlans() {
      try {
        const apiRes = await fetch('/api/plans');
        if (apiRes.ok && apiRes.headers.get('content-type')?.includes('application/json')) {
          const apiData = await apiRes.json();
          if (active && apiData?.success && Array.isArray(apiData.plans) && apiData.plans.length > 0) {
            setPlans(apiData.plans as HotspotPlan[]);
            return;
          }
        }
      } catch {
        // Fallback to Firestore/local defaults below
      }

      try {
        const q = query(collection(db, 'publicPlans'), where('active', '==', true), limit(25));
        const snap = await getDocs(q);
        if (!active || snap.empty) return;
        const loaded = snap.docs.map((d) => {
          const raw = d.data();
          return {
            id: String(raw.id || d.id),
            name: String(raw.name),
            durationMinutes: Number(raw.durationMinutes),
            durationLabel: String(raw.durationLabel),
            priceTzs: Number(raw.priceTzs),
            speedLimit: String(raw.speedLimit),
            maxDevices: Number(raw.maxDevices),
            active: Boolean(raw.active),
            serviceType: (raw.serviceType as HotspotPlan['serviceType']) || 'Hotspot',
            ...(raw.burstLimit ? { burstLimit: String(raw.burstLimit) } : {}),
            ...(raw.burstThreshold ? { burstThreshold: String(raw.burstThreshold) } : {}),
            ...(raw.burstTime ? { burstTime: String(raw.burstTime) } : {}),
            ...(typeof raw.fupLimitGb === 'number' ? { fupLimitGb: Number(raw.fupLimitGb) } : {}),
            ...(raw.fupThrottleSpeed ? { fupThrottleSpeed: String(raw.fupThrottleSpeed) } : {}),
            ownerId: String(raw.ownerId),
            createdAt: tsToIso(raw.createdAt),
            updatedAt: tsToIso(raw.updatedAt),
          } satisfies HotspotPlan;
        });
        loaded.sort((a, b) => a.priceTzs - b.priceTzs);
        const isLegacyExpensiveSeed = loaded.every(
          (p) =>
            p.id.startsWith('plan-1h') ||
            p.id.startsWith('plan-6h') ||
            (p.id.startsWith('plan-24h') && p.priceTzs === 1500) ||
            (p.id.startsWith('plan-7d') && p.priceTzs === 7000) ||
            (p.id.startsWith('plan-30d') && p.priceTzs === 25000)
        );
        if (!isLegacyExpensiveSeed) {
          setPlans(loaded);
        }
      } catch {
        // Keep default seed catalog if Firestore is not seeded yet
      }
    }
    void fetchPublicPlans();
    return () => {
      active = false;
    };
  }, []);

  // Build normalized Google operator records safely (always satisfies firestore.rules lengths)
  const buildGoogleOperatorDefaults = useCallback(
    (signedInUser: User, preferredTier: SubscriptionTier) => {
      const uid = signedInUser.uid;
      const nowIso = new Date().toISOString();
      const safeNames = sanitizeGoogleOperatorNames({
        displayName: signedInUser.displayName,
        email: signedInUser.email,
        uid,
      });
      const fallbackPhone =
        (signedInUser.phoneNumber && normalizeTanzanianPhone(signedInUser.phoneNumber)) ||
        '255754000112';

      const fallbackProfile: OperatorProfile = {
        id: uid.slice(0, 64),
        fullName: safeNames.fullName,
        businessName: safeNames.businessName,
        phone: fallbackPhone,
        email: safeNames.email,
        selectedTier: preferredTier,
        authMethod: 'google',
        joinedAt: nowIso,
        lastLoginAt: nowIso,
        ownerId: uid,
        updatedAt: nowIso,
      };
      const fallbackSub = createInitialOperatorSubscription(uid, preferredTier);
      const starter = createInitialSeedData(uid);
      const fallbackSettings: PortalSettings = {
        ...starter.settings,
        businessName: safeNames.businessName,
        supportPhone: fallbackPhone,
        ownerId: uid,
        updatedAt: nowIso,
      };
      return { safeNames, fallbackPhone, fallbackProfile, fallbackSub, fallbackSettings, starter };
    },
    []
  );

  // Sync Google user into Express database + local returning-account registry
  const syncGoogleWorkspaceToRegistry = useCallback(
    async (bundle: StoredAccountBundle) => {
      try {
        window.localStorage.setItem(OPERATOR_STORAGE_KEY, JSON.stringify(bundle.profile));
        saveAccountBundleToRegistry(bundle);
        setSavedAccounts(Object.values(loadAccountsRegistry()).map((b) => b.profile));
      } catch {
        // ignore storage quota errors
      }
      try {
        await fetch('/api/operators/sync', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            operatorId: bundle.profile.id,
            profile: bundle.profile,
            subscription: bundle.subscription,
            invoices: bundle.invoices,
            routers: bundle.routers,
            accessPoints: bundle.accessPoints,
            settings: bundle.settings,
          }),
        });
      } catch {
        // Non-blocking background sync
      }
    },
    []
  );

  // Load authenticated operator workspace from Firestore when signed in
  const loadCloudWorkspace = useCallback(
    async (signedInUser: User) => {
      const uid = signedInUser.uid;
      setLoadingCloud(true);

      const preferredTier: SubscriptionTier = (() => {
        try {
          const params = new URLSearchParams(window.location.search);
          if (params.get('tier')?.toLowerCase() === 'pro') return 'Pro';
        } catch {
          // ignore
        }
        return 'Standard';
      })();

      const {
        safeNames,
        fallbackPhone,
        fallbackProfile,
        fallbackSub,
        fallbackSettings,
        starter,
      } = buildGoogleOperatorDefaults(signedInUser, preferredTier);

      // Hydrate safe fallback profile & subscription immediately so Google login never stalls on UI
      setOperatorProfile((prev) => prev || fallbackProfile);
      setSubscription((prev) => prev || fallbackSub);

      let resolvedProfile = fallbackProfile;
      let resolvedSub = fallbackSub;
      let resolvedSettings = fallbackSettings;

      try {
        const settingsRef = doc(db, `workspaces/${uid}/settings`, 'portal');
        const profileRef = doc(db, `workspaces/${uid}/profile`, 'main');
        const subscriptionRef = doc(db, `workspaces/${uid}/subscriptions`, 'current');

        const [settingsSnap, profileSnap, subSnap] = await Promise.all([
          getDoc(settingsRef),
          getDoc(profileRef),
          getDoc(subscriptionRef),
        ]);

        const nowIso = new Date().toISOString();

        // Create/update core workspace docs independently so one non-critical write never blocks Google login
        if (!settingsSnap.exists()) {
          await setDoc(settingsRef, {
            businessName: safeNames.businessName,
            wifiSsid: starter.settings.wifiSsid,
            supportPhone: fallbackPhone,
            captiveLoginUrl: starter.settings.captiveLoginUrl,
            radiusHost: starter.settings.radiusHost,
            radiusAuthPort: starter.settings.radiusAuthPort,
            radiusAcctPort: starter.settings.radiusAcctPort,
            welcomeMessage: starter.settings.welcomeMessage,
            offlineThresholdMinutes: Math.min(120, starter.settings.offlineThresholdMinutes || 5),
            ownerId: uid,
            updatedAt: serverTimestamp(),
          });
        }

        if (!profileSnap.exists()) {
          await setDoc(profileRef, {
            id: uid.slice(0, 64),
            fullName: safeNames.fullName,
            businessName: safeNames.businessName,
            phone: fallbackPhone,
            email: safeNames.email,
            selectedTier: preferredTier,
            authMethod: 'google',
            joinedAt: nowIso,
            lastLoginAt: serverTimestamp(),
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          try {
            await updateDoc(profileRef, {
              lastLoginAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Non-fatal if legacy doc lacks optional fields during timestamp bump
          }
        }

        if (!subSnap.exists()) {
          await setDoc(subscriptionRef, {
            id: 'current',
            tier: fallbackSub.tier,
            planName: fallbackSub.planName,
            monthlyFeeTzs: fallbackSub.monthlyFeeTzs,
            setupFeeTzs: fallbackSub.setupFeeTzs,
            status: fallbackSub.status,
            currentPeriodStart: fallbackSub.currentPeriodStart,
            currentPeriodEnd: fallbackSub.currentPeriodEnd,
            autoRenewReminder: fallbackSub.autoRenewReminder,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const [
          plansSnap,
          routersSnap,
          apsSnap,
          vouchersSnap,
          ordersSnap,
          sessionsSnap,
          pppoeSnap,
          staffSnap,
          ticketsSnap,
          freshSettings,
          freshProfile,
          freshSub,
          subInvoicesSnap,
        ] = await Promise.all([
          getDocs(query(collection(db, 'publicPlans'), where('ownerId', '==', uid), limit(30))),
          getDocs(query(collection(db, `workspaces/${uid}/routers`), where('ownerId', '==', uid), limit(30))),
          getDocs(query(collection(db, `workspaces/${uid}/accessPoints`), where('ownerId', '==', uid), limit(50))),
          getDocs(query(collection(db, `workspaces/${uid}/vouchers`), where('ownerId', '==', uid), limit(100))),
          getDocs(query(collection(db, `workspaces/${uid}/orders`), where('ownerId', '==', uid), limit(100))),
          getDocs(query(collection(db, `workspaces/${uid}/sessions`), where('ownerId', '==', uid), limit(50))),
          getDocs(query(collection(db, `workspaces/${uid}/pppoeSubscribers`), where('ownerId', '==', uid), limit(100))),
          getDocs(query(collection(db, `workspaces/${uid}/staff`), where('ownerId', '==', uid), limit(50))),
          getDocs(query(collection(db, `workspaces/${uid}/tickets`), where('ownerId', '==', uid), limit(100))),
          getDoc(settingsRef),
          getDoc(profileRef),
          getDoc(subscriptionRef),
          getDocs(query(collection(db, `workspaces/${uid}/subscriptionInvoices`), where('ownerId', '==', uid), limit(50))),
        ]);

        // Seed starter public plans safely in isolation only when operator has none
        if (plansSnap.empty) {
          try {
            const starterPlans = starter.plans
              .filter((item) => item.serviceType !== 'PPPoE')
              .slice(0, 4);
            for (const p of starterPlans) {
              const planDocId = `${p.id}_${uid.slice(0, 6)}`;
              const existingPlanSnap = await getDoc(doc(db, 'publicPlans', planDocId));
              if (!existingPlanSnap.exists()) {
                await setDoc(doc(db, 'publicPlans', planDocId), {
                  id: planDocId,
                  name: p.name,
                  durationMinutes: p.durationMinutes,
                  durationLabel: p.durationLabel,
                  priceTzs: p.priceTzs,
                  speedLimit: p.speedLimit,
                  maxDevices: p.maxDevices,
                  active: p.active,
                  serviceType: p.serviceType || 'Hotspot',
                  ...(p.burstLimit ? { burstLimit: p.burstLimit } : {}),
                  ...(p.burstThreshold ? { burstThreshold: p.burstThreshold } : {}),
                  ...(p.burstTime ? { burstTime: p.burstTime } : {}),
                  ...(typeof p.fupLimitGb === 'number' ? { fupLimitGb: p.fupLimitGb } : {}),
                  ...(p.fupThrottleSpeed ? { fupThrottleSpeed: p.fupThrottleSpeed } : {}),
                  ownerId: uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            }
          } catch {
            // Public plans seed is non-critical for Google sign-in
          }
        }

      if (!plansSnap.empty) {
        setPlans(
          plansSnap.docs
            .map((d) => {
              const r = d.data();
              return {
                id: String(r.id || d.id),
                name: String(r.name),
                durationMinutes: Number(r.durationMinutes),
                durationLabel: String(r.durationLabel),
                priceTzs: Number(r.priceTzs),
                speedLimit: String(r.speedLimit),
                maxDevices: Number(r.maxDevices),
                active: Boolean(r.active),
                serviceType: (r.serviceType as HotspotPlan['serviceType']) || 'Hotspot',
                ...(r.burstLimit ? { burstLimit: String(r.burstLimit) } : {}),
                ...(r.burstThreshold ? { burstThreshold: String(r.burstThreshold) } : {}),
                ...(r.burstTime ? { burstTime: String(r.burstTime) } : {}),
                ...(typeof r.fupLimitGb === 'number' ? { fupLimitGb: Number(r.fupLimitGb) } : {}),
                ...(r.fupThrottleSpeed ? { fupThrottleSpeed: String(r.fupThrottleSpeed) } : {}),
                ownerId: String(r.ownerId),
                createdAt: tsToIso(r.createdAt),
                updatedAt: tsToIso(r.updatedAt),
              } satisfies HotspotPlan;
            })
            .sort((a, b) => a.priceTzs - b.priceTzs)
        );
      }

      const cloudRouters: MikrotikRouter[] = routersSnap.docs.map((d) => {
        const r = d.data();
        return {
          id: d.id,
          name: String(r.name),
          deviceType: (r.deviceType as MikrotikRouter['deviceType']) || 'MikroTik RouterOS',
          location: String(r.location),
          address: String(r.address),
          apiPort: Number(r.apiPort),
          useTls: Boolean(r.useTls),
          username: String(r.username),
          routerOsVersion: r.routerOsVersion === 'v6' ? 'v6' : 'v7',
          hotspotInterface: String(r.hotspotInterface),
          hotspotSubnet: String(r.hotspotSubnet),
          captiveLoginUrl: String(r.captiveLoginUrl),
          radiusSecretHint: r.radiusSecretHint ? String(r.radiusSecretHint) : undefined,
          certFingerprint: r.certFingerprint ? String(r.certFingerprint) : undefined,
          serialNumber: r.serialNumber ? String(r.serialNumber) : d.id.toUpperCase(),
          wireguardEnabled: Boolean(r.wireguardEnabled),
          wireguardIp: r.wireguardIp ? String(r.wireguardIp) : undefined,
          status: r.status as MikrotikRouter['status'],
          ownerId: String(r.ownerId),
          createdAt: tsToIso(r.createdAt),
          updatedAt: tsToIso(r.updatedAt),
        };
      });

      const cloudAps: AccessPoint[] = apsSnap.docs.map((d) => {
        const r = d.data();
        return {
          id: d.id,
          name: String(r.name),
          vendor: r.vendor as AccessPoint['vendor'],
          model: String(r.model),
          serialNumber: r.serialNumber ? String(r.serialNumber) : undefined,
          portalMode: (r.portalMode as AccessPoint['portalMode']) || 'Bridge Behind Gateway',
          routerId: String(r.routerId),
          routerName: String(r.routerName),
          macAddress: String(r.macAddress),
          ipAddress: String(r.ipAddress),
          ssid: String(r.ssid),
          band: r.band as AccessPoint['band'],
          channel: String(r.channel),
          vlanId: Number(r.vlanId),
          location: String(r.location),
          connectedClients: Number(r.connectedClients),
          status: r.status as AccessPoint['status'],
          ownerId: String(r.ownerId),
          createdAt: tsToIso(r.createdAt),
          updatedAt: tsToIso(r.updatedAt),
        };
      });

      const finalRouters =
        cloudRouters.length > 0 ? cloudRouters : latestLocalStateRef.current.routers;
      const finalAps =
        cloudAps.length > 0 ? cloudAps : latestLocalStateRef.current.accessPoints;

      setRouters(finalRouters);
      setAccessPoints(finalAps);

      setVouchers(
        vouchersSnap.docs
          .map((d) => {
            const r = d.data();
            return {
              id: d.id,
              code: String(r.code),
              planId: String(r.planId),
              planName: String(r.planName),
              priceTzs: Number(r.priceTzs),
              durationMinutes: Number(r.durationMinutes),
              speedLimit: String(r.speedLimit),
              status: r.status as VoucherStatus,
              usedByPhone: r.usedByPhone ? String(r.usedByPhone) : undefined,
              expiresAt: r.expiresAt ? String(r.expiresAt) : undefined,
              ownerId: String(r.ownerId),
              createdAt: tsToIso(r.createdAt),
              updatedAt: tsToIso(r.updatedAt),
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );

      setOrders(
        ordersSnap.docs
          .map((d) => {
            const r = d.data();
            return {
              id: d.id,
              orderId: String(r.orderId),
              planId: String(r.planId),
              planName: String(r.planName),
              amountTzs: Number(r.amountTzs),
              phone: String(r.phone),
              provider: r.provider as PaymentOrder['provider'],
              status: r.status as PaymentOrder['status'],
              voucherCode: r.voucherCode ? String(r.voucherCode) : undefined,
              ownerId: String(r.ownerId),
              createdAt: tsToIso(r.createdAt),
              updatedAt: tsToIso(r.updatedAt),
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );

      setSessions(
        sessionsSnap.docs
          .map((d) => {
            const r = d.data();
            return {
              id: d.id,
              voucherCode: String(r.voucherCode),
              planName: String(r.planName),
              clientMac: String(r.clientMac),
              clientIp: String(r.clientIp),
              routerName: String(r.routerName),
              apName: String(r.apName),
              deviceSerial: r.deviceSerial ? String(r.deviceSerial) : undefined,
              speedLimit: String(r.speedLimit),
              status: r.status as HotspotSession['status'],
              expiresAt: String(r.expiresAt),
              ownerId: String(r.ownerId),
              createdAt: tsToIso(r.createdAt),
              updatedAt: tsToIso(r.updatedAt),
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );

      setPppoeSubscribers(
        pppoeSnap.docs
          .map((d) => {
            const r = d.data();
            return {
              id: d.id,
              fullName: String(r.fullName),
              phone: String(r.phone),
              username: String(r.username),
              passwordHint: String(r.passwordHint),
              planId: String(r.planId),
              planName: String(r.planName),
              speedLimit: String(r.speedLimit),
              ...(r.burstLimit ? { burstLimit: String(r.burstLimit) } : {}),
              fupLimitGb: Number(r.fupLimitGb || 0),
              dataUsedGb: Number(r.dataUsedGb || 0),
              monthlyPriceTzs: Number(r.monthlyPriceTzs),
              routerId: String(r.routerId),
              routerName: String(r.routerName),
              ...(r.staticIp ? { staticIp: String(r.staticIp) } : {}),
              status: r.status as PppoeStatus,
              expiresAt: String(r.expiresAt),
              ownerId: String(r.ownerId),
              createdAt: tsToIso(r.createdAt),
              updatedAt: tsToIso(r.updatedAt),
            } satisfies PppoeSubscriber;
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );

      setStaffMembers(
        staffSnap.docs
          .map((d) => {
            const r = d.data();
            return {
              id: d.id,
              fullName: String(r.fullName),
              role: r.role as StaffMember['role'],
              phone: String(r.phone),
              email: String(r.email),
              commissionRate: Number(r.commissionRate || 0),
              posBalanceTzs: Number(r.posBalanceTzs || 0),
              vouchersSold: Number(r.vouchersSold || 0),
              assignedSite: String(r.assignedSite),
              status: r.status as StaffStatus,
              ownerId: String(r.ownerId),
              createdAt: tsToIso(r.createdAt),
              updatedAt: tsToIso(r.updatedAt),
            } satisfies StaffMember;
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );

      setSupportTickets(
        ticketsSnap.docs
          .map((d) => {
            const r = d.data();
            return {
              id: d.id,
              ticketCode: String(r.ticketCode || d.id.toUpperCase()),
              subject: String(r.subject),
              customerName: String(r.customerName),
              customerPhone: String(r.customerPhone),
              ...(r.deviceSerial ? { deviceSerial: String(r.deviceSerial) } : {}),
              assignedTo: String(r.assignedTo || 'Timu ya Ufundi'),
              priority: r.priority as SupportTicket['priority'],
              status: r.status as TicketStatus,
              notes: String(r.notes || ''),
              ownerId: String(r.ownerId),
              createdAt: tsToIso(r.createdAt),
              updatedAt: tsToIso(r.updatedAt),
            } satisfies SupportTicket;
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );

      if (freshSettings.exists()) {
        const s = freshSettings.data();
        resolvedSettings = {
          businessName: String(s.businessName),
          wifiSsid: String(s.wifiSsid),
          supportPhone: String(s.supportPhone),
          captiveLoginUrl: String(s.captiveLoginUrl),
          radiusHost: String(s.radiusHost),
          radiusAuthPort: Number(s.radiusAuthPort),
          radiusAcctPort: Number(s.radiusAcctPort),
          welcomeMessage: String(s.welcomeMessage),
          offlineThresholdMinutes:
            typeof s.offlineThresholdMinutes === 'number' ? Number(s.offlineThresholdMinutes) : 5,
          ownerId: uid,
          updatedAt: tsToIso(s.updatedAt),
        };
        setSettings(resolvedSettings);
      }

      if (freshProfile.exists()) {
        const pr = freshProfile.data();
        resolvedProfile = {
          id: String(pr.id || uid),
          fullName: String(pr.fullName),
          businessName: String(pr.businessName),
          phone: String(pr.phone),
          email: String(pr.email),
          selectedTier: pr.selectedTier === 'Pro' ? 'Pro' : 'Standard',
          authMethod: (pr.authMethod as OperatorProfile['authMethod']) || 'google',
          joinedAt: String(pr.joinedAt),
          lastLoginAt: tsToIso(pr.lastLoginAt),
          ...(pr.lastLogoutAt ? { lastLogoutAt: tsToIso(pr.lastLogoutAt) } : {}),
          ownerId: String(pr.ownerId || uid),
          updatedAt: tsToIso(pr.updatedAt),
        };
        setOperatorProfile(resolvedProfile);
      }

      if (freshSub.exists()) {
        const sb = freshSub.data();
        resolvedSub = {
          id: 'current',
          tier: sb.tier === 'Pro' ? 'Pro' : 'Standard',
          planName: String(sb.planName),
          monthlyFeeTzs: Number(sb.monthlyFeeTzs),
          setupFeeTzs: Number(sb.setupFeeTzs),
          status: sb.status as SubscriptionStatus,
          currentPeriodStart: String(sb.currentPeriodStart),
          currentPeriodEnd: String(sb.currentPeriodEnd),
          autoRenewReminder: Boolean(sb.autoRenewReminder),
          ...(sb.lastPaymentPhone ? { lastPaymentPhone: String(sb.lastPaymentPhone) } : {}),
          ...(sb.lastPaymentProvider
            ? { lastPaymentProvider: sb.lastPaymentProvider as OperatorSubscription['lastPaymentProvider'] }
            : {}),
          ownerId: uid,
          createdAt: tsToIso(sb.createdAt),
          updatedAt: tsToIso(sb.updatedAt),
        };
        setSubscription(resolvedSub);
      }

      const loadedInvoices = subInvoicesSnap.docs
        .map((d) => {
          const iv = d.data();
          return {
            id: d.id,
            invoiceNumber: String(iv.invoiceNumber),
            tier: iv.tier === 'Pro' ? 'Pro' : 'Standard',
            planName: String(iv.planName),
            amountTzs: Number(iv.amountTzs),
            phone: String(iv.phone),
            provider: iv.provider as SubscriptionInvoice['provider'],
            status: iv.status as SubscriptionInvoice['status'],
            periodStart: String(iv.periodStart),
            periodEnd: String(iv.periodEnd),
            ownerId: String(iv.ownerId || uid),
            createdAt: tsToIso(iv.createdAt),
            updatedAt: tsToIso(iv.updatedAt),
          } satisfies SubscriptionInvoice;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setSubscriptionInvoices(loadedInvoices);

      if (signedInUser.email === 'mengikimaro@gmail.com') {
        try {
          const leadsSnap = await getDocs(query(collection(db, 'leads'), limit(50)));
          setLeads(
            leadsSnap.docs.map((d) => {
              const r = d.data();
              return {
                id: d.id,
                name: String(r.name),
                business: String(r.business),
                contact: String(r.contact),
                apCount: String(r.apCount),
                status: r.status as LeadStatus,
                createdAt: tsToIso(r.createdAt),
              };
            })
          );
        } catch {
          // Only bootstrapped admin reads leads
        }
      }

      void syncGoogleWorkspaceToRegistry({
        profile: resolvedProfile,
        subscription: resolvedSub,
        invoices: loadedInvoices,
        routers: finalRouters,
        accessPoints: finalAps,
        settings: resolvedSettings,
      });

      setCloudSynced(true);
    } catch (error) {
      // Never block or crash Google sign-in if Firestore throws transient or rules mismatch; keep session live via Express & local fallback
      console.warn('Cloud workspace sync fallback active:', error);
      setCloudSynced(false);
      void syncGoogleWorkspaceToRegistry({
        profile: fallbackProfile,
        subscription: fallbackSub,
        invoices: latestLocalStateRef.current.subscriptionInvoices,
        routers: latestLocalStateRef.current.routers,
        accessPoints: latestLocalStateRef.current.accessPoints,
        settings: latestLocalStateRef.current.settings || fallbackSettings,
      });
    } finally {
      setLoadingCloud(false);
    }
  }, [buildGoogleOperatorDefaults, syncGoogleWorkspaceToRegistry]);

  useEffect(() => {
    if (authReady && user) {
      void loadCloudWorkspace(user);
    } else if (authReady && !user) {
      setCloudSynced(false);
    }
  }, [authReady, user, loadCloudWorkspace]);

  const signInAdmin = useCallback(
    async (lang: 'sw' | 'en' = 'sw'): Promise<{ ok: boolean; error?: string }> => {
      try {
        const credential = await signInWithPopup(auth, googleProvider);
        const signedInUser = credential.user;
        if (signedInUser) {
          const preferredTier: SubscriptionTier = (() => {
            try {
              const params = new URLSearchParams(window.location.search);
              if (params.get('tier')?.toLowerCase() === 'pro') return 'Pro';
            } catch {
              // ignore
            }
            return 'Standard';
          })();
          const { fallbackProfile, fallbackSub, fallbackSettings } = buildGoogleOperatorDefaults(
            signedInUser,
            preferredTier
          );
          setOperatorProfile((prev) => prev || fallbackProfile);
          setSubscription((prev) => prev || fallbackSub);
          void syncGoogleWorkspaceToRegistry({
            profile: fallbackProfile,
            subscription: fallbackSub,
            invoices: latestLocalStateRef.current.subscriptionInvoices,
            routers: latestLocalStateRef.current.routers,
            accessPoints: latestLocalStateRef.current.accessPoints,
            settings: latestLocalStateRef.current.settings || fallbackSettings,
          });
        }
        return { ok: true };
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: string }).code)
            : err instanceof Error
              ? err.message
              : String(err);
        return { ok: false, error: formatGoogleAuthErrorMessage(code, lang) };
      }
    },
    [buildGoogleOperatorDefaults, syncGoogleWorkspaceToRegistry]
  );

  const restoreWorkspaceBundle = useCallback((bundle: StoredAccountBundle) => {
    const nowIso = new Date().toISOString();
    const updatedProfile: OperatorProfile = {
      ...bundle.profile,
      lastLoginAt: nowIso,
      updatedAt: nowIso,
    };
    setOperatorProfile(updatedProfile);
    setSubscription(bundle.subscription);
    setSubscriptionInvoices(bundle.invoices || []);
    setRouters(bundle.routers || []);
    setAccessPoints(bundle.accessPoints || []);
    if (bundle.settings) {
      setSettings(bundle.settings);
    } else {
      setSettings((prev) => ({
        ...prev,
        businessName: updatedProfile.businessName || prev.businessName,
        supportPhone: updatedProfile.phone || prev.supportPhone,
        ownerId: updatedProfile.id,
        updatedAt: nowIso,
      }));
    }
    try {
      window.localStorage.setItem(OPERATOR_STORAGE_KEY, JSON.stringify(updatedProfile));
      saveAccountBundleToRegistry({ ...bundle, profile: updatedProfile });
      setSavedAccounts(Object.values(loadAccountsRegistry()).map((b) => b.profile));
    } catch {
      // ignore storage errors
    }
    return updatedProfile;
  }, []);

  const registerOperator = useCallback(
    async (input: {
      fullName: string;
      businessName: string;
      phone: string;
      email: string;
      selectedTier?: SubscriptionTier;
    }): Promise<{ ok: boolean; recognizedExisting?: boolean; profile?: OperatorProfile; error?: string }> => {
      const cleanEmail = input.email.trim().toLowerCase().slice(0, 120);
      const cleanPhone = input.phone.trim().slice(0, 24);
      const cleanFull = input.fullName.trim().slice(0, 80);
      const cleanBiz = input.businessName.trim().slice(0, 80);
      const tier: SubscriptionTier = input.selectedTier === 'Pro' ? 'Pro' : 'Standard';
      const nowIso = new Date().toISOString();

      // Try persistent Express server registry first
      try {
        const res = await fetch('/api/operators/register', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            fullName: cleanFull,
            businessName: cleanBiz,
            phone: cleanPhone,
            email: cleanEmail,
            selectedTier: tier,
            authMethod: 'account',
          }),
        });
        const data = await res.json();
        if (res.ok && data.success && data.workspace?.profile) {
          const restored = restoreWorkspaceBundle({
            profile: data.workspace.profile,
            subscription: data.workspace.subscription,
            invoices: data.workspace.invoices || [],
            routers: data.workspace.routers || [],
            accessPoints: data.workspace.accessPoints || [],
            settings: data.workspace.settings,
          });
          return {
            ok: true,
            recognizedExisting: Boolean(data.recognizedExisting),
            profile: restored,
          };
        }
      } catch {
        // Fallback smoothly to durable local registry below if offline
      }

      const registry = loadAccountsRegistry();
      const existingMatch = findOperatorAccountByIdentifier(
        Object.values(registry).map((b) => b.profile),
        cleanEmail
      ) || findOperatorAccountByIdentifier(
        Object.values(registry).map((b) => b.profile),
        cleanPhone
      );

      if (existingMatch && registry[existingMatch.id]) {
        const restored = restoreWorkspaceBundle(registry[existingMatch.id]);
        return { ok: true, recognizedExisting: true, profile: restored };
      }

      const newId = `op_${Date.now().toString(36)}`;
      const profile: OperatorProfile = {
        id: newId,
        fullName: cleanFull,
        businessName: cleanBiz,
        phone: cleanPhone,
        email: cleanEmail,
        selectedTier: tier,
        authMethod: 'account',
        joinedAt: nowIso,
        lastLoginAt: nowIso,
        ownerId: newId,
        updatedAt: nowIso,
      };
      const initialSub = createInitialOperatorSubscription(newId, tier);
      const nextSettings: PortalSettings = {
        ...emptyDefaults.settings,
        businessName: cleanBiz || emptyDefaults.settings.businessName,
        supportPhone: cleanPhone || emptyDefaults.settings.supportPhone,
        ownerId: newId,
        updatedAt: nowIso,
      };
      restoreWorkspaceBundle({
        profile,
        subscription: initialSub,
        invoices: [],
        routers: [],
        accessPoints: [],
        settings: nextSettings,
      });
      return { ok: true, recognizedExisting: false, profile };
    },
    [emptyDefaults.settings, restoreWorkspaceBundle]
  );

  const loginOperator = useCallback(
    async (identifier: string): Promise<{ ok: boolean; profile?: OperatorProfile; error?: string }> => {
      const clean = identifier.trim();
      if (!clean) {
        return { ok: false, error: 'Weka barua pepe au namba ya simu uliyosajilia.' };
      }

      try {
        const res = await fetch('/api/operators/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ identifier: clean }),
        });
        const data = await res.json();
        if (res.ok && data.success && data.workspace?.profile) {
          const restored = restoreWorkspaceBundle({
            profile: data.workspace.profile,
            subscription: data.workspace.subscription,
            invoices: data.workspace.invoices || [],
            routers: data.workspace.routers || [],
            accessPoints: data.workspace.accessPoints || [],
            settings: data.workspace.settings,
          });
          return { ok: true, profile: restored };
        }
      } catch {
        // Fallback to durable local account registry
      }

      const registry = loadAccountsRegistry();
      const matched = findOperatorAccountByIdentifier(
        Object.values(registry).map((b) => b.profile),
        clean
      );
      if (matched && registry[matched.id]) {
        const restored = restoreWorkspaceBundle(registry[matched.id]);
        return { ok: true, profile: restored };
      }

      return {
        ok: false,
        error: 'Akaunti haijapatikana. Hakikisha barua pepe au namba ya simu ni sahihi, au jiunge kwanza.',
      };
    },
    [restoreWorkspaceBundle]
  );

  const refreshOwnerStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/owner/status', { credentials: 'same-origin' });
      if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) {
        setOwnerStatus((prev) => ({ ...prev, loaded: true }));
        return;
      }
      const data = await res.json();
      if (data?.success) {
        setOwnerStatus({
          loaded: true,
          claimed: Boolean(data.claimed),
          envPasswordConfigured: Boolean(data.envPasswordConfigured),
          ownerSummary: data.ownerSummary || null,
        });
      } else {
        setOwnerStatus((prev) => ({ ...prev, loaded: true }));
      }
    } catch {
      setOwnerStatus((prev) => ({ ...prev, loaded: true }));
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initOwnerAuth() {
      await refreshOwnerStatus();
      try {
        const sessionRes = await fetch('/api/owner/session', {
          credentials: 'same-origin',
          headers: ownerToken ? { Authorization: `Bearer ${ownerToken}` } : undefined,
        });
        if (!active) return;
        if (sessionRes.headers.get('content-type')?.includes('application/json')) {
          if (sessionRes.ok) {
            const sessionData = await sessionRes.json();
            if (sessionData?.authenticated && sessionData?.workspace?.profile) {
              restoreWorkspaceBundle({
                profile: sessionData.workspace.profile,
                subscription: sessionData.workspace.subscription,
                invoices: sessionData.workspace.invoices || [],
                routers: sessionData.workspace.routers || [],
                accessPoints: sessionData.workspace.accessPoints || [],
                settings: sessionData.workspace.settings,
              });
            }
          }
        }
      } catch {
        // Ignore transient check failure
      }
    }
    void initOwnerAuth();
    return () => {
      active = false;
    };
  }, [ownerToken, refreshOwnerStatus, restoreWorkspaceBundle]);

  const claimPlatformOwner = useCallback(
    async (input: {
      fullName: string;
      businessName: string;
      phone: string;
      email: string;
      password: string;
      selectedTier?: SubscriptionTier;
    }): Promise<{ ok: boolean; profile?: OperatorProfile; error?: string }> => {
      try {
        const res = await fetch('/api/owner/claim', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (!res.headers.get('content-type')?.includes('application/json')) {
          return { ok: false, error: 'Seva bado inapakia njia ya utambuzi wa Mmiliki. Jaribu tena.' };
        }
        const data = await res.json();
        if (!res.ok || !data.success || !data.workspace?.profile) {
          return { ok: false, error: data.message || 'Imeshindwa kutambua Mmiliki wa Mfumo.' };
        }
        if (typeof data.token === 'string') {
          setOwnerToken(data.token);
        }
        const restored = restoreWorkspaceBundle({
          profile: data.workspace.profile,
          subscription: data.workspace.subscription,
          invoices: data.workspace.invoices || [],
          routers: data.workspace.routers || [],
          accessPoints: data.workspace.accessPoints || [],
          settings: data.workspace.settings,
        });
        await refreshOwnerStatus();
        return { ok: true, profile: restored };
      } catch {
        return { ok: false, error: 'Hitilafu ya mtandao wakati wa kuhifadhi akaunti ya Mmiliki.' };
      }
    },
    [refreshOwnerStatus, restoreWorkspaceBundle]
  );

  const loginPlatformOwner = useCallback(
    async (input: {
      identifier?: string;
      password: string;
    }): Promise<{ ok: boolean; profile?: OperatorProfile; error?: string }> => {
      try {
        const res = await fetch('/api/owner/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (!res.headers.get('content-type')?.includes('application/json')) {
          return { ok: false, error: 'Seva haijawasha kipengele cha kuingia kwa Mmiliki bado.' };
        }
        const data = await res.json();
        if (!res.ok || !data.success || !data.workspace?.profile) {
          return { ok: false, error: data.message || 'Nenosiri au taarifa za mmiliki si sahihi.' };
        }
        if (typeof data.token === 'string') {
          setOwnerToken(data.token);
        }
        const restored = restoreWorkspaceBundle({
          profile: data.workspace.profile,
          subscription: data.workspace.subscription,
          invoices: data.workspace.invoices || [],
          routers: data.workspace.routers || [],
          accessPoints: data.workspace.accessPoints || [],
          settings: data.workspace.settings,
        });
        await refreshOwnerStatus();
        return { ok: true, profile: restored };
      } catch {
        return { ok: false, error: 'Hitilafu ya mtandao wakati wa kuingia.' };
      }
    },
    [refreshOwnerStatus, restoreWorkspaceBundle]
  );

  const switchSubscriptionTier = useCallback(
    async (tier: SubscriptionTier) => {
      const spec = SUBSCRIPTION_TIERS[tier];
      const nowIso = new Date().toISOString();
      const ownerId = user?.uid || operatorProfile?.id || 'demo-operator';
      const baseSub = subscription || createInitialOperatorSubscription(ownerId, tier);
      const updatedSub: OperatorSubscription = {
        ...baseSub,
        tier: spec.tier,
        planName: spec.name,
        monthlyFeeTzs: spec.monthlyFeeTzs,
        setupFeeTzs: spec.setupFeeTzs,
        updatedAt: nowIso,
      };
      setSubscription(updatedSub);
      setOperatorProfile((prev) =>
        prev ? { ...prev, selectedTier: tier, updatedAt: nowIso } : prev
      );

      if (user) {
        try {
          await updateDoc(doc(db, `workspaces/${user.uid}/subscriptions`, 'current'), {
            tier: spec.tier,
            planName: spec.name,
            monthlyFeeTzs: spec.monthlyFeeTzs,
            setupFeeTzs: spec.setupFeeTzs,
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, `workspaces/${user.uid}/profile`, 'main'), {
            selectedTier: tier,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `workspaces/${user.uid}/subscriptions/current`);
        }
      }
    },
    [operatorProfile?.id, subscription, user]
  );

  const payMonthlySubscription = useCallback(
    async (input: {
      tier: SubscriptionTier;
      phone: string;
      months?: number;
    }): Promise<{ ok: boolean; invoice?: SubscriptionInvoice; message?: string; error?: string }> => {
      const normalized = normalizeTanzanianPhone(input.phone);
      if (!normalized) {
        return {
          ok: false,
          error: 'Weka namba sahihi ya simu ya Tanzania ya malipo (mfano: 0754123456).',
        };
      }
      const ownerId = user?.uid || operatorProfile?.id || 'demo-operator';
      const months = Math.max(1, Math.min(12, Math.floor(input.months || 1)));
      const spec = SUBSCRIPTION_TIERS[input.tier];
      const provider = detectMobileProvider(normalized);
      const now = new Date();
      const nowIso = now.toISOString();
      const { periodStart, periodEnd } = extendSubscriptionPeriod(subscription?.currentPeriodEnd, months, now);
      const invoiceNumber = generateSubscriptionInvoiceNumber();

      let nextSub: OperatorSubscription = {
        id: 'current',
        tier: spec.tier,
        planName: spec.name,
        monthlyFeeTzs: spec.monthlyFeeTzs,
        setupFeeTzs: subscription?.setupFeeTzs ?? spec.setupFeeTzs,
        status: 'Active',
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        autoRenewReminder: true,
        lastPaymentPhone: normalized,
        lastPaymentProvider: provider,
        ownerId,
        createdAt: subscription?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      let invoice: SubscriptionInvoice = {
        id: `inv_${invoiceNumber.toLowerCase()}`,
        invoiceNumber,
        tier: spec.tier,
        planName: spec.name,
        amountTzs: spec.monthlyFeeTzs * months,
        phone: normalized,
        provider,
        status: 'Paid',
        periodStart,
        periodEnd,
        ownerId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      let successMsg = `Ada ya Mwezi (${spec.name}) imelipwa kwa ${provider}.`;

      try {
        const res = await fetch('/api/subscriptions/pay', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            operatorId: ownerId,
            tier: input.tier,
            phone: normalized,
            months,
          }),
        });
        const data = await res.json();
        if (res.ok && data.success && data.subscription && data.invoice) {
          nextSub = data.subscription;
          invoice = data.invoice;
          successMsg = data.message || successMsg;
        }
      } catch {
        // Proceed with local + Firestore write if server route offline
      }

      setSubscription(nextSub);
      setSubscriptionInvoices((prev) => [invoice, ...prev]);
      setOperatorProfile((prev) =>
        prev ? { ...prev, selectedTier: spec.tier, updatedAt: nowIso } : prev
      );

      if (user) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, `workspaces/${user.uid}/subscriptions`, 'current'), {
            tier: nextSub.tier,
            planName: nextSub.planName,
            monthlyFeeTzs: nextSub.monthlyFeeTzs,
            setupFeeTzs: nextSub.setupFeeTzs,
            status: 'Active',
            currentPeriodStart: nextSub.currentPeriodStart,
            currentPeriodEnd: nextSub.currentPeriodEnd,
            autoRenewReminder: true,
            lastPaymentPhone: nextSub.lastPaymentPhone,
            lastPaymentProvider: nextSub.lastPaymentProvider,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, `workspaces/${user.uid}/subscriptionInvoices`, invoice.id), {
            invoiceNumber: invoice.invoiceNumber,
            tier: invoice.tier,
            planName: invoice.planName,
            amountTzs: invoice.amountTzs,
            phone: invoice.phone,
            provider: invoice.provider,
            status: 'Paid',
            periodStart: invoice.periodStart,
            periodEnd: invoice.periodEnd,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, `workspaces/${user.uid}/profile`, 'main'), {
            selectedTier: nextSub.tier,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `workspaces/${user.uid}/subscriptionInvoices/${invoice.id}`);
        }
      }

      return { ok: true, invoice, message: successMsg };
    },
    [operatorProfile?.id, subscription, user]
  );

  const signOutAdmin = useCallback(async () => {
    const nowIso = new Date().toISOString();
    // Preserve account record & lastLogoutAt BEFORE clearing active session
    if (user) {
      try {
        await updateDoc(doc(db, `workspaces/${user.uid}/profile`, 'main'), {
          lastLogoutAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal if offline during sign-out
      }
      try {
        await signOut(auth);
      } catch {
        // ignore
      }
    }
    if (operatorProfile) {
      const updatedProfile: OperatorProfile = {
        ...operatorProfile,
        lastLogoutAt: nowIso,
        updatedAt: nowIso,
      };
      const currentSub =
        subscription || createInitialOperatorSubscription(operatorProfile.id, operatorProfile.selectedTier);
      saveAccountBundleToRegistry({
        profile: updatedProfile,
        subscription: currentSub,
        invoices: subscriptionInvoices,
        routers,
        accessPoints,
        settings,
      });
      setSavedAccounts(Object.values(loadAccountsRegistry()).map((b) => b.profile));
      fetch('/api/operators/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ operatorId: operatorProfile.id }),
      }).catch(() => {
        // Non-blocking
      });
    }

    fetch('/api/owner/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: ownerToken ? { Authorization: `Bearer ${ownerToken}` } : undefined,
    }).catch(() => {
      // Non-blocking
    });
    setOwnerToken(null);
    setOperatorProfile(null);
    setSubscription(null);
    setSubscriptionInvoices([]);
    setCloudSynced(false);
    setRouters([]);
    setAccessPoints([]);
    setVouchers([]);
    setOrders([]);
    setSessions([]);
    setPppoeSubscribers([]);
    setStaffMembers([]);
    setSupportTickets([]);
    setLeads([]);
    setSettings(emptyDefaults.settings);
    try {
      // Clear ONLY active session keys — keep ACCOUNTS_REGISTRY_STORAGE_KEY intact so returning login finds the user!
      window.localStorage.removeItem(OPERATOR_STORAGE_KEY);
      window.localStorage.removeItem(LOCAL_HARDWARE_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, [accessPoints, emptyDefaults.settings, operatorProfile, routers, settings, subscription, subscriptionInvoices, user]);

  const savePlan = useCallback(
    async (planInput: Omit<HotspotPlan, 'ownerId' | 'createdAt' | 'updatedAt'>, isEdit = false) => {
      const ownerId = user?.uid || operatorProfile?.id || 'demo-operator';
      const now = new Date().toISOString();
      const safeId = planInput.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `plan_${Date.now()}`;
      const record: HotspotPlan = {
        ...planInput,
        id: safeId,
        ownerId,
        createdAt: now,
        updatedAt: now,
      };

      const nextList = (() => {
        const idx = plans.findIndex((p) => p.id === safeId);
        const merged = idx >= 0 ? plans.map((p) => (p.id === safeId ? { ...p, ...record } : p)) : [...plans, record];
        return merged.sort((a, b) => a.priceTzs - b.priceTzs);
      })();
      setPlans(nextList);

      fetch('/api/plans', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          ...(ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {}),
        },
        body: JSON.stringify({ plans: nextList }),
      }).catch(() => {
        // Non-blocking sync to server disk
      });

      if (user) {
        const path = `publicPlans/${safeId}`;
        const optionalFields: Record<string, unknown> = {};
        if (record.serviceType) optionalFields.serviceType = record.serviceType;
        if (record.burstLimit !== undefined) optionalFields.burstLimit = record.burstLimit.slice(0, 32);
        if (record.burstThreshold !== undefined) optionalFields.burstThreshold = record.burstThreshold.slice(0, 32);
        if (record.burstTime !== undefined) optionalFields.burstTime = record.burstTime.slice(0, 24);
        if (typeof record.fupLimitGb === 'number' && Number.isFinite(record.fupLimitGb)) {
          optionalFields.fupLimitGb = Math.max(0, Math.min(100000, record.fupLimitGb));
        }
        if (record.fupThrottleSpeed !== undefined) {
          optionalFields.fupThrottleSpeed = record.fupThrottleSpeed.slice(0, 32);
        }
        try {
          if (isEdit) {
            await updateDoc(doc(db, 'publicPlans', safeId), {
              name: record.name.slice(0, 80),
              durationMinutes: record.durationMinutes,
              durationLabel: record.durationLabel.slice(0, 40),
              priceTzs: record.priceTzs,
              speedLimit: record.speedLimit.slice(0, 32),
              maxDevices: record.maxDevices,
              active: record.active,
              ...optionalFields,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, 'publicPlans', safeId), {
              id: safeId,
              name: record.name.slice(0, 80),
              durationMinutes: record.durationMinutes,
              durationLabel: record.durationLabel.slice(0, 40),
              priceTzs: record.priceTzs,
              speedLimit: record.speedLimit.slice(0, 32),
              maxDevices: record.maxDevices,
              active: record.active,
              ...optionalFields,
              ownerId: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
        }
      }
    },
    [operatorProfile?.id, ownerToken, plans, user]
  );

  const deletePlan = useCallback(
    async (planId: string) => {
      const nextList = plans.filter((p) => p.id !== planId);
      setPlans(nextList);

      fetch('/api/plans', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          ...(ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {}),
        },
        body: JSON.stringify({ plans: nextList }),
      }).catch(() => {
        // Non-blocking sync to server disk
      });

      if (user) {
        try {
          await deleteDoc(doc(db, 'publicPlans', planId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `publicPlans/${planId}`);
        }
      }
    },
    [ownerToken, plans, user]
  );

  const createVoucher = useCallback(
    async (rawCode: string, planId: string): Promise<{ ok: boolean; error?: string }> => {
      const code = rawCode.trim().toUpperCase();
      if (!isValidVoucherCode(code)) {
        return { ok: false, error: 'Tumia herufi kubwa, namba, au kistari (herufi 4-24), mfano: BL-24H-9001.' };
      }
      if (vouchers.some((v) => v.code === code)) {
        return { ok: false, error: 'Namba hiyo ya voucher tayari ipo.' };
      }
      const plan = plans.find((p) => p.id === planId);
      if (!plan) {
        return { ok: false, error: 'Chagua kifurushi sahihi.' };
      }
      const ownerId = user?.uid || 'demo-operator';
      const now = new Date().toISOString();
      const id = `vch_${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      const voucher: Voucher = {
        id,
        code,
        planId: plan.id,
        planName: plan.name,
        priceTzs: plan.priceTzs,
        durationMinutes: plan.durationMinutes,
        speedLimit: plan.speedLimit,
        status: 'Active',
        expiresAt: 'Huanza anapoingia',
        ownerId,
        createdAt: now,
        updatedAt: now,
      };
      setVouchers((prev) => [voucher, ...prev]);

      if (user) {
        const path = `workspaces/${user.uid}/vouchers/${id}`;
        try {
          await setDoc(doc(db, `workspaces/${user.uid}/vouchers`, id), {
            code: voucher.code,
            planId: voucher.planId,
            planName: voucher.planName,
            priceTzs: voucher.priceTzs,
            durationMinutes: voucher.durationMinutes,
            speedLimit: voucher.speedLimit,
            status: voucher.status,
            expiresAt: voucher.expiresAt,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }
      return { ok: true };
    },
    [plans, user, vouchers]
  );

  const createVoucherBatch = useCallback(
    async (prefix: string, count: number, planId: string): Promise<Voucher[]> => {
      const plan = plans.find((p) => p.id === planId);
      if (!plan) return [];
      const ownerId = user?.uid || 'demo-operator';
      const existingCodes = new Set(vouchers.map((v) => v.code));
      const generated = generateVoucherBatch({ prefix, count, plan, ownerId, existingCodes });
      setVouchers((prev) => [...generated, ...prev]);

      if (user && generated.length > 0) {
        try {
          const batch = writeBatch(db);
          for (const v of generated) {
            batch.set(doc(db, `workspaces/${user.uid}/vouchers`, v.id), {
              code: v.code,
              planId: v.planId,
              planName: v.planName,
              priceTzs: v.priceTzs,
              durationMinutes: v.durationMinutes,
              speedLimit: v.speedLimit,
              status: v.status,
              expiresAt: v.expiresAt || 'Huanza anapoingia',
              ownerId: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `workspaces/${user.uid}/vouchers`);
        }
      }
      return generated;
    },
    [plans, user, vouchers]
  );

  const updateVoucherStatus = useCallback(
    async (voucherId: string, status: VoucherStatus) => {
      const now = new Date().toISOString();
      setVouchers((prev) =>
        prev.map((v) => (v.id === voucherId ? { ...v, status, updatedAt: now } : v))
      );
      if (user) {
        const path = `workspaces/${user.uid}/vouchers/${voucherId}`;
        try {
          await updateDoc(doc(db, `workspaces/${user.uid}/vouchers`, voucherId), {
            status,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    },
    [user]
  );

  const deleteVoucher = useCallback(
    async (voucherId: string) => {
      setVouchers((prev) => prev.filter((v) => v.id !== voucherId));
      if (user) {
        try {
          await deleteDoc(doc(db, `workspaces/${user.uid}/vouchers`, voucherId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `workspaces/${user.uid}/vouchers/${voucherId}`);
        }
      }
    },
    [user]
  );

  const addRouter = useCallback(
    async (input: Omit<MikrotikRouter, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>): Promise<MikrotikRouter> => {
      const ownerId = user?.uid || 'demo-operator';
      const now = new Date().toISOString();
      const id = `rtr_${Date.now().toString(36)}`;
      const router: MikrotikRouter = {
        ...input,
        id,
        ownerId,
        createdAt: now,
        updatedAt: now,
      };
      setRouters((prev) => [router, ...prev]);

      if (user) {
        const path = `workspaces/${user.uid}/routers/${id}`;
        try {
          await setDoc(doc(db, `workspaces/${user.uid}/routers`, id), {
            name: router.name.slice(0, 80),
            deviceType: router.deviceType || 'MikroTik RouterOS',
            location: router.location.slice(0, 120),
            address: router.address.slice(0, 128),
            apiPort: router.apiPort,
            useTls: router.useTls,
            username: router.username.slice(0, 64),
            routerOsVersion: router.routerOsVersion,
            hotspotInterface: router.hotspotInterface.slice(0, 64),
            hotspotSubnet: router.hotspotSubnet.slice(0, 32),
            captiveLoginUrl: router.captiveLoginUrl.slice(0, 200),
            radiusSecretHint: (router.radiusSecretHint || '').slice(0, 48),
            certFingerprint: (router.certFingerprint || '').slice(0, 128),
            serialNumber: (router.serialNumber || '').slice(0, 64),
            wireguardEnabled: Boolean(router.wireguardEnabled),
            wireguardIp: (router.wireguardIp || '').slice(0, 45),
            status: router.status,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }
      return router;
    },
    [user]
  );

  const updateRouter = useCallback(
    async (routerId: string, patch: Partial<MikrotikRouter>) => {
      const now = new Date().toISOString();
      setRouters((prev) =>
        prev.map((r) => (r.id === routerId ? { ...r, ...patch, updatedAt: now } : r))
      );
      if (user) {
        const path = `workspaces/${user.uid}/routers/${routerId}`;
        try {
          const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
          const allowed = [
            'name', 'deviceType', 'location', 'address', 'apiPort', 'useTls', 'username',
            'routerOsVersion', 'hotspotInterface', 'hotspotSubnet',
            'captiveLoginUrl', 'radiusSecretHint', 'certFingerprint', 'serialNumber',
            'wireguardEnabled', 'wireguardIp', 'status',
          ] as const;
          for (const key of allowed) {
            if (patch[key] !== undefined) cleanPatch[key] = patch[key];
          }
          await updateDoc(doc(db, `workspaces/${user.uid}/routers`, routerId), cleanPatch);
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    },
    [user]
  );

  const deleteRouter = useCallback(
    async (routerId: string) => {
      setRouters((prev) => prev.filter((r) => r.id !== routerId));
      if (user) {
        try {
          await deleteDoc(doc(db, `workspaces/${user.uid}/routers`, routerId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `workspaces/${user.uid}/routers/${routerId}`);
        }
      }
    },
    [user]
  );

  const addAccessPoint = useCallback(
    async (input: Omit<AccessPoint, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>): Promise<AccessPoint> => {
      const ownerId = user?.uid || 'demo-operator';
      const now = new Date().toISOString();
      const id = `ap_${Date.now().toString(36)}`;
      const ap: AccessPoint = {
        ...input,
        id,
        ownerId,
        createdAt: now,
        updatedAt: now,
      };
      setAccessPoints((prev) => [ap, ...prev]);

      if (user) {
        const path = `workspaces/${user.uid}/accessPoints/${id}`;
        try {
          await setDoc(doc(db, `workspaces/${user.uid}/accessPoints`, id), {
            name: ap.name.slice(0, 80),
            vendor: ap.vendor,
            model: ap.model.slice(0, 80),
            serialNumber: (ap.serialNumber || '').slice(0, 64),
            portalMode: ap.portalMode || 'Bridge Behind Gateway',
            routerId: ap.routerId,
            routerName: ap.routerName.slice(0, 80),
            macAddress: ap.macAddress.slice(0, 24),
            ipAddress: ap.ipAddress.slice(0, 45),
            ssid: ap.ssid.slice(0, 64),
            band: ap.band,
            channel: ap.channel.slice(0, 24),
            vlanId: ap.vlanId,
            location: ap.location.slice(0, 120),
            connectedClients: ap.connectedClients,
            status: ap.status,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }
      return ap;
    },
    [user]
  );

  const updateAccessPoint = useCallback(
    async (apId: string, patch: Partial<AccessPoint>) => {
      const now = new Date().toISOString();
      setAccessPoints((prev) => prev.map((a) => (a.id === apId ? { ...a, ...patch, updatedAt: now } : a)));
      if (user) {
        const path = `workspaces/${user.uid}/accessPoints/${apId}`;
        try {
          const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
          const allowed = [
            'name', 'vendor', 'model', 'serialNumber', 'portalMode', 'routerId', 'routerName', 'macAddress',
            'ipAddress', 'ssid', 'band', 'channel', 'vlanId', 'location',
            'connectedClients', 'status',
          ] as const;
          for (const key of allowed) {
            if (patch[key] !== undefined) cleanPatch[key] = patch[key];
          }
          await updateDoc(doc(db, `workspaces/${user.uid}/accessPoints`, apId), cleanPatch);
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    },
    [user]
  );

  const deleteAccessPoint = useCallback(
    async (apId: string) => {
      setAccessPoints((prev) => prev.filter((a) => a.id !== apId));
      if (user) {
        try {
          await deleteDoc(doc(db, `workspaces/${user.uid}/accessPoints`, apId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `workspaces/${user.uid}/accessPoints/${apId}`);
        }
      }
    },
    [user]
  );

  const addPppoeSubscriber = useCallback(
    async (
      input: Omit<PppoeSubscriber, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
    ): Promise<PppoeSubscriber> => {
      const ownerId = user?.uid || 'demo-operator';
      const now = new Date().toISOString();
      const id = `pppoe_${Date.now().toString(36)}`;
      const record: PppoeSubscriber = {
        ...input,
        id,
        ownerId,
        createdAt: now,
        updatedAt: now,
      };
      setPppoeSubscribers((prev) => [record, ...prev]);

      if (user) {
        const path = `workspaces/${user.uid}/pppoeSubscribers/${id}`;
        try {
          await setDoc(doc(db, `workspaces/${user.uid}/pppoeSubscribers`, id), {
            fullName: record.fullName.slice(0, 80),
            phone: record.phone.slice(0, 20),
            username: record.username.slice(0, 64),
            passwordHint: record.passwordHint.slice(0, 48),
            planId: record.planId.slice(0, 64),
            planName: record.planName.slice(0, 80),
            speedLimit: record.speedLimit.slice(0, 32),
            ...(record.burstLimit ? { burstLimit: record.burstLimit.slice(0, 32) } : {}),
            fupLimitGb: Math.max(0, Math.min(100000, Math.round(record.fupLimitGb))),
            dataUsedGb: Math.max(0, Math.min(100000, Number(record.dataUsedGb) || 0)),
            monthlyPriceTzs: Math.max(0, Math.round(record.monthlyPriceTzs)),
            routerId: record.routerId,
            routerName: record.routerName.slice(0, 80),
            ...(record.staticIp ? { staticIp: record.staticIp.slice(0, 45) } : {}),
            status: record.status,
            expiresAt: record.expiresAt,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }
      return record;
    },
    [user]
  );

  const updatePppoeSubscriber = useCallback(
    async (
      subId: string,
      patch: Partial<
        Pick<
          PppoeSubscriber,
          'status' | 'planId' | 'planName' | 'speedLimit' | 'burstLimit' | 'fupLimitGb' | 'dataUsedGb' | 'monthlyPriceTzs' | 'staticIp' | 'expiresAt'
        >
      >
    ) => {
      const now = new Date().toISOString();
      setPppoeSubscribers((prev) =>
        prev.map((s) => (s.id === subId ? { ...s, ...patch, updatedAt: now } : s))
      );
      if (user) {
        const path = `workspaces/${user.uid}/pppoeSubscribers/${subId}`;
        try {
          await updateDoc(doc(db, `workspaces/${user.uid}/pppoeSubscribers`, subId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    },
    [user]
  );

  const renewPppoeSubscriber = useCallback(
    async (subId: string, days = 30) => {
      const target = pppoeSubscribers.find((s) => s.id === subId);
      const baseMs =
        target && new Date(target.expiresAt).getTime() > Date.now()
          ? new Date(target.expiresAt).getTime()
          : Date.now();
      const nextExpiry = new Date(baseMs + Math.max(1, days) * 24 * 60 * 60_000).toISOString();
      await updatePppoeSubscriber(subId, { status: 'Active', expiresAt: nextExpiry });
    },
    [pppoeSubscribers, updatePppoeSubscriber]
  );

  const deletePppoeSubscriber = useCallback(
    async (subId: string) => {
      setPppoeSubscribers((prev) => prev.filter((s) => s.id !== subId));
      if (user) {
        try {
          await deleteDoc(doc(db, `workspaces/${user.uid}/pppoeSubscribers`, subId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `workspaces/${user.uid}/pppoeSubscribers/${subId}`);
        }
      }
    },
    [user]
  );

  const addStaffMember = useCallback(
    async (
      input: Omit<StaffMember, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
    ): Promise<StaffMember> => {
      const ownerId = user?.uid || 'demo-operator';
      const now = new Date().toISOString();
      const id = `stf_${Date.now().toString(36)}`;
      const member: StaffMember = {
        ...input,
        id,
        ownerId,
        createdAt: now,
        updatedAt: now,
      };
      setStaffMembers((prev) => [member, ...prev]);

      if (user) {
        const path = `workspaces/${user.uid}/staff/${id}`;
        try {
          await setDoc(doc(db, `workspaces/${user.uid}/staff`, id), {
            fullName: member.fullName.slice(0, 80),
            role: member.role,
            phone: member.phone.slice(0, 20),
            email: member.email.slice(0, 120),
            commissionRate: Math.max(0, Math.min(50, member.commissionRate)),
            posBalanceTzs: Math.max(0, Math.round(member.posBalanceTzs)),
            vouchersSold: Math.max(0, Math.round(member.vouchersSold)),
            assignedSite: member.assignedSite.slice(0, 120),
            status: member.status,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }
      return member;
    },
    [user]
  );

  const updateStaffMember = useCallback(
    async (
      staffId: string,
      patch: Partial<Pick<StaffMember, 'role' | 'status' | 'commissionRate' | 'posBalanceTzs' | 'vouchersSold' | 'assignedSite'>>
    ) => {
      const now = new Date().toISOString();
      setStaffMembers((prev) =>
        prev.map((m) => (m.id === staffId ? { ...m, ...patch, updatedAt: now } : m))
      );
      if (user) {
        const path = `workspaces/${user.uid}/staff/${staffId}`;
        try {
          await updateDoc(doc(db, `workspaces/${user.uid}/staff`, staffId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    },
    [user]
  );

  const topUpResellerPos = useCallback(
    async (staffId: string, amountTzs: number) => {
      const safeAdd = Math.max(0, Math.round(amountTzs));
      if (!safeAdd) return;
      const target = staffMembers.find((m) => m.id === staffId);
      const nextBalance = (target?.posBalanceTzs || 0) + safeAdd;
      await updateStaffMember(staffId, { posBalanceTzs: nextBalance });
    },
    [staffMembers, updateStaffMember]
  );

  const deleteStaffMember = useCallback(
    async (staffId: string) => {
      setStaffMembers((prev) => prev.filter((m) => m.id !== staffId));
      if (user) {
        try {
          await deleteDoc(doc(db, `workspaces/${user.uid}/staff`, staffId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `workspaces/${user.uid}/staff/${staffId}`);
        }
      }
    },
    [user]
  );

  const addSupportTicket = useCallback(
    async (
      input: Omit<SupportTicket, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
    ): Promise<SupportTicket> => {
      const ownerId = user?.uid || 'demo-operator';
      const now = new Date().toISOString();
      const id = `tkt_${Date.now().toString(36)}`;
      const ticket: SupportTicket = {
        ...input,
        id,
        ownerId,
        createdAt: now,
        updatedAt: now,
      };
      setSupportTickets((prev) => [ticket, ...prev]);

      if (user) {
        const path = `workspaces/${user.uid}/tickets/${id}`;
        try {
          await setDoc(doc(db, `workspaces/${user.uid}/tickets`, id), {
            ticketCode: ticket.ticketCode.slice(0, 24),
            subject: ticket.subject.slice(0, 140),
            customerName: ticket.customerName.slice(0, 80),
            customerPhone: ticket.customerPhone.slice(0, 20),
            ...(ticket.deviceSerial ? { deviceSerial: ticket.deviceSerial.slice(0, 64) } : {}),
            assignedTo: ticket.assignedTo.slice(0, 80),
            priority: ticket.priority,
            status: ticket.status,
            notes: ticket.notes.slice(0, 500),
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }
      return ticket;
    },
    [user]
  );

  const updateSupportTicket = useCallback(
    async (
      ticketId: string,
      patch: Partial<Pick<SupportTicket, 'status' | 'priority' | 'assignedTo' | 'notes'>>
    ) => {
      const now = new Date().toISOString();
      setSupportTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, ...patch, updatedAt: now } : t))
      );
      if (user) {
        const path = `workspaces/${user.uid}/tickets/${ticketId}`;
        try {
          await updateDoc(doc(db, `workspaces/${user.uid}/tickets`, ticketId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    },
    [user]
  );

  const deleteSupportTicket = useCallback(
    async (ticketId: string) => {
      setSupportTickets((prev) => prev.filter((t) => t.id !== ticketId));
      if (user) {
        try {
          await deleteDoc(doc(db, `workspaces/${user.uid}/tickets`, ticketId));
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `workspaces/${user.uid}/tickets/${ticketId}`);
        }
      }
    },
    [user]
  );

  const recordOrder = useCallback(
    async (order: PaymentOrder) => {
      setOrders((prev) => [order, ...prev.filter((o) => o.orderId !== order.orderId)]);
      if (user) {
        const docId = `ord_${order.orderId.toLowerCase()}`;
        const path = `workspaces/${user.uid}/orders/${docId}`;
        try {
          await setDoc(doc(db, `workspaces/${user.uid}/orders`, docId), {
            orderId: order.orderId,
            planId: order.planId,
            planName: order.planName,
            amountTzs: order.amountTzs,
            phone: order.phone,
            provider: order.provider,
            status: order.status,
            ...(order.voucherCode ? { voucherCode: order.voucherCode } : {}),
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, path);
        }
      }
    },
    [user]
  );

  const completeOrderWithVoucher = useCallback(
    async (orderId: string, voucherCode: string, plan: HotspotPlan, phone: string): Promise<Voucher> => {
      const ownerId = user?.uid || 'demo-operator';
      const now = new Date().toISOString();
      const vchId = `vch_${voucherCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      const newVoucher: Voucher = {
        id: vchId,
        code: voucherCode,
        planId: plan.id,
        planName: plan.name,
        priceTzs: plan.priceTzs,
        durationMinutes: plan.durationMinutes,
        speedLimit: plan.speedLimit,
        status: 'Active',
        usedByPhone: phone,
        expiresAt: 'Huanza anapoingia',
        ownerId,
        createdAt: now,
        updatedAt: now,
      };

      setVouchers((prev) => [newVoucher, ...prev.filter((v) => v.code !== voucherCode)]);
      setOrders((prev) =>
        prev.map((o) => (o.orderId === orderId ? { ...o, status: 'Paid', voucherCode, updatedAt: now } : o))
      );

      if (user) {
        try {
          await setDoc(doc(db, `workspaces/${user.uid}/vouchers`, vchId), {
            code: newVoucher.code,
            planId: newVoucher.planId,
            planName: newVoucher.planName,
            priceTzs: newVoucher.priceTzs,
            durationMinutes: newVoucher.durationMinutes,
            speedLimit: newVoucher.speedLimit,
            status: 'Active',
            usedByPhone: phone,
            expiresAt: 'Huanza anapoingia',
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, `workspaces/${user.uid}/orders`, `ord_${orderId.toLowerCase()}`), {
            status: 'Paid',
            voucherCode,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `workspaces/${user.uid}/orders`);
        }
      }
      return newVoucher;
    },
    [user]
  );

  const completeOrderAndConnect = useCallback(
    async (
      orderId: string,
      rawVoucherCode: string,
      plan: HotspotPlan,
      phone: string,
      clientInfo?: { mac?: string; ip?: string; deviceSerial?: string; routerName?: string; apName?: string }
    ): Promise<{ voucher: Voucher; session: HotspotSession }> => {
      const voucherCode = rawVoucherCode.trim().toUpperCase();
      const ownerId = user?.uid || 'demo-operator';
      const now = new Date();
      const nowIso = now.toISOString();
      const expiresAt = new Date(now.getTime() + plan.durationMinutes * 60_000).toISOString();
      const vchId = `vch_${voucherCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      const defaultRouter = clientInfo?.routerName || routers[0]?.name || 'MikroTik Hotspot';
      const defaultAp = clientInfo?.apName || accessPoints[0]?.name || 'AP-01 Main';
      const deviceSerial = clientInfo?.deviceSerial || routers[0]?.serialNumber || undefined;
      const sessionId = `ses_${Date.now().toString(36)}`;

      const voucher: Voucher = {
        id: vchId,
        code: voucherCode,
        planId: plan.id,
        planName: plan.name,
        priceTzs: plan.priceTzs,
        durationMinutes: plan.durationMinutes,
        speedLimit: plan.speedLimit,
        status: 'Used',
        usedByPhone: phone,
        expiresAt,
        ownerId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const session: HotspotSession = {
        id: sessionId,
        voucherCode: voucher.code,
        planName: plan.name,
        clientMac:
          clientInfo?.mac ||
          `4C:72:B9:${Math.floor(10 + Math.random() * 89)}:3A:${Math.floor(10 + Math.random() * 89)}`,
        clientIp: clientInfo?.ip || `10.5.50.${Math.floor(50 + Math.random() * 180)}`,
        routerName: defaultRouter,
        apName: defaultAp,
        deviceSerial,
        speedLimit: plan.speedLimit,
        status: 'Connected',
        expiresAt,
        ownerId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setVouchers((prev) => [voucher, ...prev.filter((v) => v.code !== voucherCode)]);
      setOrders((prev) =>
        prev.map((o) =>
          o.orderId === orderId ? { ...o, status: 'Paid', voucherCode, updatedAt: nowIso } : o
        )
      );
      setSessions((prev) => [session, ...prev]);

      if (user) {
        try {
          await setDoc(doc(db, `workspaces/${user.uid}/vouchers`, vchId), {
            code: voucher.code,
            planId: voucher.planId,
            planName: voucher.planName,
            priceTzs: voucher.priceTzs,
            durationMinutes: voucher.durationMinutes,
            speedLimit: voucher.speedLimit,
            status: 'Used',
            usedByPhone: phone,
            expiresAt,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, `workspaces/${user.uid}/orders`, `ord_${orderId.toLowerCase()}`), {
            status: 'Paid',
            voucherCode,
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, `workspaces/${user.uid}/sessions`, sessionId), {
            voucherCode: session.voucherCode,
            planName: session.planName,
            clientMac: session.clientMac,
            clientIp: session.clientIp,
            routerName: session.routerName,
            apName: session.apName,
            ...(session.deviceSerial ? { deviceSerial: session.deviceSerial.slice(0, 64) } : {}),
            speedLimit: session.speedLimit,
            status: 'Connected',
            expiresAt: session.expiresAt,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `workspaces/${user.uid}/sessions/${sessionId}`);
        }
      }

      return { voucher, session };
    },
    [accessPoints, routers, user]
  );

  const redeemVoucher = useCallback(
    async (
      rawCode: string,
      clientInfo?: { mac?: string; ip?: string; deviceSerial?: string; routerName?: string; apName?: string }
    ): Promise<{ ok: boolean; message?: string; session?: HotspotSession }> => {
      const code = rawCode.trim().toUpperCase();
      if (!isValidVoucherCode(code)) {
        return { ok: false, message: 'Namba ya voucher si sahihi. Hakikisha herufi na namba.' };
      }
      const match = vouchers.find((v) => v.code === code);
      if (!match || match.status !== 'Active') {
        return { ok: false, message: 'Voucher haijapatikana au tayari imetumika.' };
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + match.durationMinutes * 60_000).toISOString();
      const ownerId = user?.uid || 'demo-operator';
      const defaultRouter = clientInfo?.routerName || routers[0]?.name || 'MikroTik Hotspot';
      const defaultAp = clientInfo?.apName || accessPoints[0]?.name || 'AP-01 Main';
      const deviceSerial = clientInfo?.deviceSerial || routers[0]?.serialNumber || undefined;
      const sessionId = `ses_${Date.now().toString(36)}`;
      const session: HotspotSession = {
        id: sessionId,
        voucherCode: match.code,
        planName: match.planName,
        clientMac: clientInfo?.mac || `4C:72:B9:${Math.floor(10 + Math.random() * 89)}:3A:${Math.floor(10 + Math.random() * 89)}`,
        clientIp: clientInfo?.ip || `10.5.50.${Math.floor(50 + Math.random() * 180)}`,
        routerName: defaultRouter,
        apName: defaultAp,
        deviceSerial,
        speedLimit: match.speedLimit,
        status: 'Connected',
        expiresAt,
        ownerId,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };

      setVouchers((prev) =>
        prev.map((v) => (v.id === match.id ? { ...v, status: 'Used', expiresAt, updatedAt: now.toISOString() } : v))
      );
      setSessions((prev) => [session, ...prev]);

      if (user) {
        try {
          await updateDoc(doc(db, `workspaces/${user.uid}/vouchers`, match.id), {
            status: 'Used',
            expiresAt,
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, `workspaces/${user.uid}/sessions`, sessionId), {
            voucherCode: session.voucherCode,
            planName: session.planName,
            clientMac: session.clientMac,
            clientIp: session.clientIp,
            routerName: session.routerName,
            apName: session.apName,
            ...(session.deviceSerial ? { deviceSerial: session.deviceSerial.slice(0, 64) } : {}),
            speedLimit: session.speedLimit,
            status: 'Connected',
            expiresAt: session.expiresAt,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `workspaces/${user.uid}/sessions/${sessionId}`);
        }
      }

      return { ok: true, session };
    },
    [accessPoints, routers, user, vouchers]
  );

  const disconnectSession = useCallback(
    async (sessionId: string) => {
      const now = new Date().toISOString();
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, status: 'Disconnected', updatedAt: now } : s))
      );
      if (user) {
        try {
          await updateDoc(doc(db, `workspaces/${user.uid}/sessions`, sessionId), {
            status: 'Disconnected',
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `workspaces/${user.uid}/sessions/${sessionId}`);
        }
      }
    },
    [user]
  );

  const saveSettings = useCallback(
    async (next: Omit<PortalSettings, 'ownerId' | 'updatedAt'>) => {
      const ownerId = user?.uid || 'demo-operator';
      const now = new Date().toISOString();
      const updated: PortalSettings = { ...next, ownerId, updatedAt: now };
      setSettings(updated);
      if (user) {
        try {
          await setDoc(doc(db, `workspaces/${user.uid}/settings`, 'portal'), {
            businessName: next.businessName.slice(0, 80),
            wifiSsid: next.wifiSsid.slice(0, 64),
            supportPhone: next.supportPhone.slice(0, 24),
            captiveLoginUrl: next.captiveLoginUrl.slice(0, 200),
            radiusHost: next.radiusHost.slice(0, 128),
            radiusAuthPort: next.radiusAuthPort,
            radiusAcctPort: next.radiusAcctPort,
            welcomeMessage: next.welcomeMessage.slice(0, 240),
            offlineThresholdMinutes: Math.max(1, Math.min(120, Number(next.offlineThresholdMinutes) || 5)),
            ownerId: user.uid,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `workspaces/${user.uid}/settings/portal`);
        }
      }
    },
    [user]
  );

  const submitLead = useCallback(
    async (input: { name: string; business: string; contact: string; apCount: string }) => {
      const id = `lead_${Date.now().toString(36)}`;
      const now = new Date().toISOString();
      const record: LeadRequest = {
        id,
        name: input.name.trim().slice(0, 80),
        business: input.business.trim().slice(0, 120),
        contact: input.contact.trim().slice(0, 120),
        apCount: input.apCount.trim().slice(0, 32),
        status: 'New',
        createdAt: now,
      };
      setLeads((prev) => [record, ...prev]);

      try {
        await setDoc(doc(db, 'leads', id), {
          name: record.name,
          business: record.business,
          contact: record.contact,
          apCount: record.apCount,
          status: 'New',
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `leads/${id}`);
      }
    },
    []
  );

  const updateLeadStatus = useCallback(
    async (leadId: string, status: LeadStatus) => {
      setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status } : l)));
      if (user && user.email === 'mengikimaro@gmail.com') {
        try {
          await updateDoc(doc(db, 'leads', leadId), { status });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `leads/${leadId}`);
        }
      }
    },
    [user]
  );

  const linkDeviceToWorkspace = useCallback(
    async (
      input: LinkDeviceInput
    ): Promise<{ ok: boolean; error?: string; router?: MikrotikRouter; accessPoint?: AccessPoint }> => {
      const normalizedSerial = normalizeSerialNumber(input.serialNumber);
      if (!isValidSerialNumber(normalizedSerial)) {
        return {
          ok: false,
          error: 'Weka Serial Number halali (herufi/namba 4–64, mfano: HE808492A1B au TP-EAP610-9910).',
        };
      }
      const cleanName = input.name.trim().slice(0, 80);
      const cleanLocation = input.location.trim().slice(0, 120);
      const cleanSsid = input.ssid.trim().slice(0, 64) || settings.wifiSsid || 'BandoLink-WiFi';
      if (cleanName.length < 2 || cleanLocation.length < 2) {
        return {
          ok: false,
          error: 'Jaza jina la kifaa na eneo linapofanya kazi.',
        };
      }

      const hint = detectHardwareBySerialPrefix(normalizedSerial);
      const nowIso = new Date().toISOString();

      // If linking hardware directly before registering an account, bind a live device-link operator session
      if (!user && !operatorProfile) {
        const directId = `op_${Date.now().toString(36)}`;
        const directProfile: OperatorProfile = {
          id: directId,
          fullName: input.businessName?.trim() || cleanName,
          businessName: input.businessName?.trim() || cleanName,
          phone: input.supportPhone?.trim() || settings.supportPhone,
          email: `device-${normalizedSerial.toLowerCase()}@bandolink.net`,
          selectedTier: 'Standard',
          authMethod: 'device-link',
          joinedAt: nowIso,
          lastLoginAt: nowIso,
          ownerId: directId,
          updatedAt: nowIso,
        };
        const starterSub = createInitialOperatorSubscription(directId, 'Standard');
        setOperatorProfile(directProfile);
        setSubscription(starterSub);
        setSubscriptionInvoices([]);
        try {
          window.localStorage.setItem(OPERATOR_STORAGE_KEY, JSON.stringify(directProfile));
        } catch {
          // ignore storage errors
        }
      }

      // Ping server check-in endpoint to register this Serial Number on the live gateway
      fetch(
        `/api/devices/checkin?sn=${encodeURIComponent(normalizedSerial)}&vendor=${encodeURIComponent(
          input.kind === 'accessPoint'
            ? input.apVendor || hint.suggestedApVendor
            : input.deviceType || hint.suggestedDeviceType
        )}&model=${encodeURIComponent(input.apModel || cleanName)}`
      ).catch(() => {
        // Non-blocking check-in
      });

      const nextSettings: Omit<PortalSettings, 'ownerId' | 'updatedAt'> = {
        businessName: input.businessName?.trim() || settings.businessName,
        wifiSsid: cleanSsid,
        supportPhone: input.supportPhone?.trim() || settings.supportPhone,
        captiveLoginUrl: settings.captiveLoginUrl || 'http://hotspot.bandolink.net/login',
        radiusHost: settings.radiusHost || 'radius.bandolink.net',
        radiusAuthPort: settings.radiusAuthPort || 1812,
        radiusAcctPort: settings.radiusAcctPort || 1813,
        welcomeMessage: settings.welcomeMessage,
        offlineThresholdMinutes: settings.offlineThresholdMinutes || 5,
      };
      await saveSettings(nextSettings);

      if (input.kind === 'router') {
        const createdRouter = await addRouter({
          name: cleanName,
          deviceType: input.deviceType || hint.suggestedDeviceType,
          location: cleanLocation,
          address: (input.address || '192.168.88.1').trim().slice(0, 128),
          apiPort: 8729,
          useTls: true,
          username: 'bandolink_api',
          routerOsVersion: 'v7',
          hotspotInterface: 'bridge-hotspot',
          hotspotSubnet: '10.5.50.0/24',
          captiveLoginUrl: nextSettings.captiveLoginUrl,
          radiusSecretHint: `BL-RAD-${normalizedSerial.slice(-4)}`,
          serialNumber: normalizedSerial,
          wireguardEnabled: true,
          wireguardIp: '10.99.0.11/24',
          status: 'Online',
        });
        return { ok: true, router: createdRouter };
      }

      // Standalone Access Point: pair with an existing router OR create its paired Gateway/NAS record first (required by Firestore relational rules)
      let parentRouter = routers[0];
      if (!parentRouter) {
        parentRouter = await addRouter({
          name: `${cleanName} (Gateway/NAS)`,
          deviceType: hint.suggestedDeviceType === 'MikroTik RouterOS' ? 'Generic RADIUS NAS' : hint.suggestedDeviceType,
          location: cleanLocation,
          address: (input.address || '192.168.1.1').trim().slice(0, 128),
          apiPort: 8729,
          useTls: true,
          username: 'bandolink_nas',
          routerOsVersion: 'v7',
          hotspotInterface: 'vlan-hotspot',
          hotspotSubnet: '10.5.50.0/24',
          captiveLoginUrl: nextSettings.captiveLoginUrl,
          radiusSecretHint: `BL-AP-${normalizedSerial.slice(-4)}`,
          serialNumber: normalizedSerial,
          wireguardEnabled: false,
          status: 'Online',
        });
      }

      const createdAp = await addAccessPoint({
        name: cleanName,
        vendor: input.apVendor || hint.suggestedApVendor,
        model: (input.apModel || hint.detectedVendor).trim().slice(0, 80),
        serialNumber: normalizedSerial,
        portalMode: 'Standalone Captive Portal',
        routerId: parentRouter.id,
        routerName: parentRouter.name,
        macAddress: 'CC:2D:E0:10:44:01',
        ipAddress: (input.address || '10.5.50.20').trim().slice(0, 45),
        ssid: cleanSsid,
        band: 'Dual-Band',
        channel: 'Auto',
        vlanId: 10,
        location: cleanLocation,
        connectedClients: 0,
        status: 'Online',
      });

      return { ok: true, router: parentRouter, accessPoint: createdAp };
    },
    [addAccessPoint, addRouter, operatorProfile, routers, saveSettings, settings, user]
  );

  const isAuthenticated = Boolean(user || operatorProfile);
  const hasLinkedDevice = routers.length > 0 || accessPoints.length > 0;
  const onboardingStage = resolveOnboardingState({
    isAuthenticated,
    routersCount: routers.length,
    accessPointsCount: accessPoints.length,
  });

  const value: HotspotStoreContextValue = {
    user,
    operatorProfile,
    subscription,
    subscriptionInvoices,
    savedAccounts,
    ownerToken,
    ownerStatus,
    isAuthenticated,
    hasLinkedDevice,
    onboardingStage,
    authReady,
    cloudSynced,
    loadingCloud,
    gatewayHealth,
    plans,
    routers,
    accessPoints,
    vouchers,
    orders,
    sessions,
    pppoeSubscribers,
    staffMembers,
    supportTickets,
    settings,
    leads,
    signInAdmin,
    signOutAdmin,
    refreshOwnerStatus,
    claimPlatformOwner,
    loginPlatformOwner,
    registerOperator,
    loginOperator,
    switchSubscriptionTier,
    payMonthlySubscription,
    linkDeviceToWorkspace,
    savePlan,
    deletePlan,
    createVoucher,
    createVoucherBatch,
    updateVoucherStatus,
    deleteVoucher,
    addRouter,
    updateRouter,
    deleteRouter,
    addAccessPoint,
    updateAccessPoint,
    deleteAccessPoint,
    addPppoeSubscriber,
    updatePppoeSubscriber,
    renewPppoeSubscriber,
    deletePppoeSubscriber,
    addStaffMember,
    updateStaffMember,
    topUpResellerPos,
    deleteStaffMember,
    addSupportTicket,
    updateSupportTicket,
    deleteSupportTicket,
    recordOrder,
    completeOrderWithVoucher,
    completeOrderAndConnect,
    redeemVoucher,
    disconnectSession,
    saveSettings,
    submitLead,
    updateLeadStatus,
  };

  return <HotspotStoreContext.Provider value={value}>{children}</HotspotStoreContext.Provider>;
}

export function useHotspotStore() {
  const ctx = useContext(HotspotStoreContext);
  if (!ctx) throw new Error('useHotspotStore must be used inside HotspotStoreProvider');
  return ctx;
}
