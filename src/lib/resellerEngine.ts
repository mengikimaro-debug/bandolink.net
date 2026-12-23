import {
  buildDailyRevenueSeries,
  calculateSubscriptionDaysRemaining,
  createInitialOperatorSubscription,
  resolveSubscriptionStatus,
} from './hotspotEngine';
import type {
  HotspotPlan,
  HotspotSession,
  OwnerResellerSummary,
  PortalContextData,
  PortalSettings,
  ResellerAccount,
  ResellerEffectiveStatus,
  ResellerMetrics,
  ResellerRole,
  SubscriptionTier,
} from './types';

export function createDefaultResellerPlans(resellerId: string, nowIso = new Date().toISOString()): HotspotPlan[] {
  return [
    {
      id: 'plan-10h',
      name: 'Kifurushi cha Masaa 10',
      serviceType: 'Hotspot',
      durationMinutes: 600,
      durationLabel: 'Masaa 10',
      priceTzs: 500,
      speedLimit: '6M/6M',
      burstLimit: '10M/10M',
      burstThreshold: '4M/4M',
      burstTime: '15s/15s',
      maxDevices: 1,
      active: true,
      ownerId: resellerId,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'plan-24h',
      name: 'Kifurushi cha Saa 24',
      serviceType: 'Hotspot',
      durationMinutes: 1440,
      durationLabel: 'Siku 1 (Saa 24)',
      priceTzs: 1000,
      speedLimit: '8M/8M',
      burstLimit: '12M/12M',
      burstThreshold: '5M/5M',
      burstTime: '20s/20s',
      maxDevices: 2,
      active: true,
      ownerId: resellerId,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'plan-7d',
      name: 'Kifurushi cha Wiki',
      serviceType: 'Hotspot',
      durationMinutes: 10080,
      durationLabel: 'Wiki 1 (Siku 7)',
      priceTzs: 5000,
      speedLimit: '12M/12M',
      burstLimit: '18M/18M',
      burstThreshold: '8M/8M',
      burstTime: '20s/20s',
      maxDevices: 2,
      active: true,
      ownerId: resellerId,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function createDefaultResellerSettings(params: {
  resellerId: string;
  businessName: string;
  supportPhone: string;
  nowIso?: string;
}): PortalSettings {
  const nowIso = params.nowIso || new Date().toISOString();
  const cleanBiz = params.businessName.trim() || 'Hotspot Wi-Fi';
  const cleanSsid = `${cleanBiz.replace(/\s+/g, '-')}-WiFi`.slice(0, 64);
  return {
    businessName: cleanBiz.slice(0, 80),
    wifiSsid: cleanSsid,
    supportPhone: params.supportPhone || '+255754000112',
    captiveLoginUrl: 'http://hotspot.bandolink.net/login',
    radiusHost: 'radius.bandolink.net',
    radiusAuthPort: 1812,
    radiusAcctPort: 1813,
    welcomeMessage: `Karibu ${cleanBiz}! Chagua kifurushi ulipe moja kwa moja au weka vocha uunganishwe na Wi-Fi.`,
    offlineThresholdMinutes: 5,
    ownerId: params.resellerId,
    updatedAt: nowIso,
  };
}

export function createNewResellerAccount(params: {
  id: string;
  fullName: string;
  businessName: string;
  role: ResellerRole;
  phone: string;
  email: string;
  passwordHash: string;
  tier?: SubscriptionTier;
  now?: Date;
}): ResellerAccount {
  const now = params.now || new Date();
  const nowIso = now.toISOString();
  const tier: SubscriptionTier = params.tier === 'Pro' ? 'Pro' : 'Standard';
  const normalizedRole: ResellerRole =
    params.role === 'Billing Operator'
      ? 'Billing Operator'
      : params.role === 'WiFi Operator'
        ? 'WiFi Operator'
        : 'Reseller';
  return {
    id: params.id,
    fullName: params.fullName.trim().slice(0, 80),
    businessName: params.businessName.trim().slice(0, 80),
    role: normalizedRole,
    phone: params.phone.trim().slice(0, 24),
    email: params.email.trim().toLowerCase().slice(0, 120),
    passwordHash: params.passwordHash,
    suspendedByOwner: false,
    subscription: createInitialOperatorSubscription(params.id, tier, now),
    invoices: [],
    plans: createDefaultResellerPlans(params.id, nowIso),
    routers: [],
    accessPoints: [],
    vouchers: [],
    orders: [],
    sessions: [],
    settings: createDefaultResellerSettings({
      resellerId: params.id,
      businessName: params.businessName,
      supportPhone: params.phone,
      nowIso,
    }),
    joinedAt: nowIso,
    lastLoginAt: nowIso,
    updatedAt: nowIso,
  };
}

export function resolveResellerEffectiveStatus(
  reseller: Pick<ResellerAccount, 'suspendedByOwner' | 'subscription'>,
  now: Date = new Date()
): ResellerEffectiveStatus {
  if (reseller.suspendedByOwner) {
    return 'Suspended';
  }
  return resolveSubscriptionStatus(reseller.subscription, now);
}

export function canResellerOperateHotspot(
  reseller: Pick<ResellerAccount, 'suspendedByOwner' | 'subscription'>,
  now: Date = new Date()
): { allowed: boolean; reason?: 'suspended' | 'subscription_expired' } {
  if (reseller.suspendedByOwner) {
    return { allowed: false, reason: 'suspended' };
  }
  const subStatus = resolveSubscriptionStatus(reseller.subscription, now);
  if (subStatus === 'Expired') {
    return { allowed: false, reason: 'subscription_expired' };
  }
  return { allowed: true };
}

export function isLiveConnectedSession(
  session: Pick<HotspotSession, 'status' | 'expiresAt'>,
  nowMs: number = Date.now()
): boolean {
  if (session.status !== 'Connected') return false;
  const expMs = new Date(session.expiresAt).getTime();
  if (!Number.isFinite(expMs)) return true;
  return expMs > nowMs;
}

export function computeResellerLiveMetrics(
  reseller: Pick<
    ResellerAccount,
    'suspendedByOwner' | 'subscription' | 'orders' | 'vouchers' | 'sessions' | 'routers' | 'accessPoints'
  >,
  now: Date = new Date()
): ResellerMetrics {
  const nowMs = now.getTime();
  const todayPrefix = now.toISOString().slice(0, 10);
  const paidOrders = reseller.orders.filter((o) => o.status === 'Paid');
  const totalRevenueTzs = paidOrders.reduce((sum, o) => sum + (Number(o.amountTzs) || 0), 0);
  const todayRevenueTzs = paidOrders
    .filter((o) => String(o.createdAt || '').startsWith(todayPrefix))
    .reduce((sum, o) => sum + (Number(o.amountTzs) || 0), 0);

  const liveSessions = reseller.sessions.filter((s) => isLiveConnectedSession(s, nowMs));
  const apReportedClients = reseller.accessPoints.reduce(
    (sum, ap) => sum + (Number(ap.connectedClients) || 0),
    0
  );
  const connectedUsersCount = Math.max(liveSessions.length, liveSessions.length + apReportedClients);

  const activeVouchersCount = reseller.vouchers.filter((v) => v.status === 'Active').length;
  const usedVouchersCount = reseller.vouchers.filter((v) => v.status === 'Used').length;
  const effectiveStatus = resolveResellerEffectiveStatus(reseller, now);
  const daysRemaining = calculateSubscriptionDaysRemaining(reseller.subscription.currentPeriodEnd, now);
  const operational = effectiveStatus === 'Active' || effectiveStatus === 'Grace';

  return {
    totalRevenueTzs,
    todayRevenueTzs,
    paidOrdersCount: paidOrders.length,
    connectedUsersCount,
    activeVouchersCount,
    usedVouchersCount,
    routersCount: reseller.routers.length,
    accessPointsCount: reseller.accessPoints.length,
    daysRemaining,
    effectiveStatus,
    operational,
  };
}

export function sanitizeResellerForClient(
  reseller: ResellerAccount,
  now: Date = new Date()
): ResellerAccount {
  const { passwordHash: _omitted, ...safe } = reseller;
  const nowMs = now.getTime();
  const normalizedSessions = safe.sessions.map((s) => {
    if (s.status === 'Connected' && !isLiveConnectedSession(s, nowMs)) {
      return { ...s, status: 'Expired' as const };
    }
    return s;
  });
  const updated: ResellerAccount = {
    ...safe,
    sessions: normalizedSessions,
  };
  updated.metrics = computeResellerLiveMetrics(updated, now);
  return updated;
}

export function summarizeResellerForOwner(
  reseller: ResellerAccount,
  now: Date = new Date()
): OwnerResellerSummary {
  const metrics = computeResellerLiveMetrics(reseller, now);
  const totalFeesPaidTzs = reseller.invoices
    .filter((inv) => inv.status === 'Paid')
    .reduce((sum, inv) => sum + (Number(inv.amountTzs) || 0), 0);

  return {
    id: reseller.id,
    fullName: reseller.fullName,
    businessName: reseller.businessName,
    role: reseller.role,
    phone: reseller.phone,
    email: reseller.email,
    suspendedByOwner: reseller.suspendedByOwner,
    suspensionReason: reseller.suspensionReason,
    tier: reseller.subscription.tier,
    monthlyFeeTzs: reseller.subscription.monthlyFeeTzs,
    subscriptionStatus: resolveSubscriptionStatus(reseller.subscription, now),
    effectiveStatus: metrics.effectiveStatus,
    currentPeriodEnd: reseller.subscription.currentPeriodEnd,
    daysRemaining: metrics.daysRemaining,
    totalRevenueTzs: metrics.totalRevenueTzs,
    todayRevenueTzs: metrics.todayRevenueTzs,
    connectedUsersCount: metrics.connectedUsersCount,
    paidOrdersCount: metrics.paidOrdersCount,
    activeVouchersCount: metrics.activeVouchersCount,
    routersCount: metrics.routersCount,
    accessPointsCount: metrics.accessPointsCount,
    routers: reseller.routers || [],
    accessPoints: reseller.accessPoints || [],
    totalFeesPaidTzs,
    joinedAt: reseller.joinedAt,
    lastLoginAt: reseller.lastLoginAt,
    lastLogoutAt: reseller.lastLogoutAt,
  };
}

export function buildResellerPortalContext(
  reseller: ResellerAccount,
  now: Date = new Date()
): PortalContextData {
  const gate = canResellerOperateHotspot(reseller, now);
  return {
    scope: 'reseller',
    resellerId: reseller.id,
    businessName: reseller.settings.businessName || reseller.businessName,
    wifiSsid: reseller.settings.wifiSsid || `${reseller.businessName}-WiFi`,
    supportPhone: reseller.settings.supportPhone || reseller.phone,
    welcomeMessage: reseller.settings.welcomeMessage,
    captiveLoginUrl: reseller.settings.captiveLoginUrl,
    operational: gate.allowed,
    ...(gate.reason ? { blockReason: gate.reason } : {}),
    plans: reseller.plans.filter((p) => p.active && p.serviceType !== 'PPPoE'),
    routers: reseller.routers,
    accessPoints: reseller.accessPoints,
  };
}

export function buildResellerDailyRevenueSeries(reseller: Pick<ResellerAccount, 'orders'>, days = 7) {
  return buildDailyRevenueSeries(reseller.orders, days);
}
