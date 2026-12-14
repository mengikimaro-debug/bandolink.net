import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import net from 'node:net';
import tls from 'node:tls';
import express from 'express';
import {
  createInitialOperatorSubscription,
  detectHardwareBySerialPrefix,
  detectMobileProvider,
  extendSubscriptionPeriod,
  findOperatorAccountByIdentifier,
  generateOrderId,
  generateSubscriptionInvoiceNumber,
  generateVoucherCode,
  isValidSerialNumber,
  normalizeSerialNumber,
  normalizeTanzanianPhone,
  SUBSCRIPTION_TIERS,
} from './src/lib/hotspotEngine';
import {
  findCustomerByPhone,
  hashCustomerPin,
  sanitizeCustomerAccountForClient,
  validateCustomerPin,
  verifyCustomerPin,
} from './src/lib/customerAppEngine';
import type {
  AccessPoint,
  CustomerAccount,
  MikrotikRouter,
  OperatorProfile,
  OperatorSubscription,
  PortalSettings,
  SubscriptionInvoice,
  SubscriptionTier,
} from './src/lib/types';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));

interface SandboxOrder {
  orderId: string;
  planId: string;
  planName: string;
  amountTzs: number;
  phone: string;
  provider: string;
  status: 'Pending' | 'Paid' | 'Failed';
  voucherCode?: string;
  createdAt: string;
}

interface DeviceCheckinRecord {
  serialNumber: string;
  vendor: string;
  model?: string;
  firmware?: string;
  lastIp?: string;
  lastSeenAt: string;
}

const sandboxOrders = new Map<string, SandboxOrder>();
const deviceCheckins = new Map<string, DeviceCheckinRecord>();

interface PersistedOperatorWorkspace {
  profile: OperatorProfile;
  subscription: OperatorSubscription;
  invoices: SubscriptionInvoice[];
  routers: MikrotikRouter[];
  accessPoints: AccessPoint[];
  settings?: PortalSettings;
}

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : process.env.RAILWAY_VOLUME_MOUNT_PATH
    ? path.resolve(process.env.RAILWAY_VOLUME_MOUNT_PATH)
    : path.resolve(process.cwd(), '.data');
const OPERATORS_DB_PATH = path.join(DATA_DIR, 'operators-db.json');
const operatorWorkspaces = new Map<string, PersistedOperatorWorkspace>();

function loadOperatorDatabase() {
  try {
    if (!fs.existsSync(OPERATORS_DB_PATH)) return;
    const raw = fs.readFileSync(OPERATORS_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, PersistedOperatorWorkspace>;
    if (parsed && typeof parsed === 'object') {
      for (const [key, val] of Object.entries(parsed)) {
        if (val?.profile?.id) {
          operatorWorkspaces.set(key, val);
        }
      }
    }
  } catch {
    // Ignore read issues on cold boot
  }
}

function saveOperatorDatabase() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const serialized: Record<string, PersistedOperatorWorkspace> = {};
    for (const [k, v] of operatorWorkspaces.entries()) {
      serialized[k] = v;
    }
    fs.writeFileSync(OPERATORS_DB_PATH, JSON.stringify(serialized, null, 2), 'utf8');
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

loadOperatorDatabase();

const CUSTOMERS_DB_PATH = path.join(DATA_DIR, 'customers-db.json');
const customerAccounts = new Map<string, CustomerAccount>();

function loadCustomerDatabase() {
  try {
    if (!fs.existsSync(CUSTOMERS_DB_PATH)) return;
    const raw = fs.readFileSync(CUSTOMERS_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, CustomerAccount>;
    if (parsed && typeof parsed === 'object') {
      for (const [key, val] of Object.entries(parsed)) {
        if (val?.id && val?.phone) {
          customerAccounts.set(key, val);
        }
      }
    }
  } catch {
    // Ignore read issues on cold boot
  }
}

function saveCustomerDatabase() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const serialized: Record<string, CustomerAccount> = {};
    for (const [k, v] of customerAccounts.entries()) {
      serialized[k] = v;
    }
    fs.writeFileSync(CUSTOMERS_DB_PATH, JSON.stringify(serialized, null, 2), 'utf8');
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

loadCustomerDatabase();

function isBlockedSsrfHost(address: string): { blocked: boolean; isPrivateLan: boolean; reason?: string } {
  const host = address.trim().toLowerCase();
  if (!host || host.length > 128) {
    return { blocked: true, isPrivateLan: false, reason: 'Anwani ya router si sahihi.' };
  }
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('127.') ||
    host.startsWith('169.254.') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80:')
  ) {
    return {
      blocked: true,
      isPrivateLan: false,
      reason: 'Anwani za loopback au cloud metadata haziruhusiwi kwa sababu za kiusalama.',
    };
  }
  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split('.').map(Number);
    const isPrivate =
      parts[0] === 10 ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168) ||
      (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127);
    if (isPrivate) {
      return { blocked: false, isPrivateLan: true };
    }
  } else if (ipVersion === 0) {
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host)) {
      return { blocked: true, isPrivateLan: false, reason: 'Weka IPv4 au jina sahihi la DDNS (mfano: router.mynetname.net).' };
    }
  }
  return { blocked: false, isPrivateLan: false };
}

function resolvePublicDomain(): string {
  const raw = String(
    process.env.PUBLIC_DOMAIN ||
      process.env.APP_URL ||
      process.env.RAILWAY_PUBLIC_DOMAIN ||
      'bandolink.net'
  ).trim();
  const cleaned = raw
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .trim()
    .toLowerCase();
  if (!cleaned || cleaned === 'my_app_url') return 'bandolink.net';
  return cleaned;
}

const PUBLIC_DOMAIN = resolvePublicDomain();
const PUBLIC_BASE_URL = `https://${PUBLIC_DOMAIN}`;
const DEFAULT_ROUTER_LOGIN_URL = `http://hotspot.${PUBLIC_DOMAIN}/login`;
const DEFAULT_RADIUS_HOST = `radius.${PUBLIC_DOMAIN}`;
const DEFAULT_RADIUS_AUTH_PORT = 1812;
const DEFAULT_RADIUS_ACCT_PORT = 1813;

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    publicDomain: PUBLIC_DOMAIN,
    publicBaseUrl: PUBLIC_BASE_URL,
    persistentVolume: Boolean(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH),
    selcomConfigured: false,
    callbackConfigured: false,
    radiusConfigured: false,
    routerLoginUrl: DEFAULT_ROUTER_LOGIN_URL,
    radiusHost: DEFAULT_RADIUS_HOST,
    radiusAuthPort: DEFAULT_RADIUS_AUTH_PORT,
    radiusAcctPort: DEFAULT_RADIUS_ACCT_PORT,
  });
});

app.post('/api/operators/register', (req, res) => {
  const { id, fullName, businessName, phone, email, selectedTier, authMethod } = req.body ?? {};
  const cleanBiz = String(businessName || '').trim().slice(0, 80);
  const cleanName = String(fullName || '').trim().slice(0, 80);
  const cleanPhone = String(phone || '').trim().slice(0, 24);
  const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 120);
  const tier: SubscriptionTier = selectedTier === 'Pro' ? 'Pro' : 'Standard';

  if (cleanBiz.length < 2 || cleanName.length < 2 || cleanPhone.length < 6 || !cleanEmail.includes('@')) {
    return res.status(400).json({
      success: false,
      message: 'Jaza jina la biashara, jina kamili, simu na barua pepe sahihi.',
    });
  }

  const existingProfiles = Array.from(operatorWorkspaces.values()).map((w) => w.profile);
  const duplicate = findOperatorAccountByIdentifier(existingProfiles, cleanEmail) ||
    findOperatorAccountByIdentifier(existingProfiles, cleanPhone);

  const nowIso = new Date().toISOString();
  if (duplicate) {
    const workspace = operatorWorkspaces.get(duplicate.id)!;
    workspace.profile = {
      ...workspace.profile,
      lastLoginAt: nowIso,
      updatedAt: nowIso,
    };
    operatorWorkspaces.set(duplicate.id, workspace);
    saveOperatorDatabase();
    return res.json({
      success: true,
      recognizedExisting: true,
      workspace,
    });
  }

  const operatorId = String(id || `op_${Date.now().toString(36)}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const profile: OperatorProfile = {
    id: operatorId,
    fullName: cleanName,
    businessName: cleanBiz,
    phone: cleanPhone,
    email: cleanEmail,
    selectedTier: tier,
    authMethod: authMethod === 'google' || authMethod === 'device-link' ? authMethod : 'account',
    joinedAt: nowIso,
    lastLoginAt: nowIso,
    ownerId: operatorId,
    updatedAt: nowIso,
  };
  const subscription = createInitialOperatorSubscription(operatorId, tier);
  const workspace: PersistedOperatorWorkspace = {
    profile,
    subscription,
    invoices: [],
    routers: [],
    accessPoints: [],
  };
  operatorWorkspaces.set(operatorId, workspace);
  saveOperatorDatabase();
  return res.status(201).json({
    success: true,
    recognizedExisting: false,
    workspace,
  });
});

app.post('/api/operators/login', (req, res) => {
  const identifier = String(req.body?.identifier || '').trim();
  if (!identifier) {
    return res.status(400).json({
      success: false,
      message: 'Weka barua pepe au namba ya simu uliyosajilia.',
    });
  }
  const allProfiles = Array.from(operatorWorkspaces.values()).map((w) => w.profile);
  const matched = findOperatorAccountByIdentifier(allProfiles, identifier);
  if (!matched) {
    return res.status(404).json({
      success: false,
      message: 'Akaunti haijapatikana kwenye hifadhidata. Tafadhali jiunge kwanza.',
    });
  }
  const workspace = operatorWorkspaces.get(matched.id)!;
  const nowIso = new Date().toISOString();
  workspace.profile = {
    ...workspace.profile,
    lastLoginAt: nowIso,
    updatedAt: nowIso,
  };
  operatorWorkspaces.set(matched.id, workspace);
  saveOperatorDatabase();
  return res.json({
    success: true,
    workspace,
  });
});

app.post('/api/operators/logout', (req, res) => {
  const operatorId = String(req.body?.operatorId || '').trim();
  const workspace = operatorWorkspaces.get(operatorId);
  if (workspace) {
    const nowIso = new Date().toISOString();
    workspace.profile = {
      ...workspace.profile,
      lastLogoutAt: nowIso,
      updatedAt: nowIso,
    };
    operatorWorkspaces.set(operatorId, workspace);
    saveOperatorDatabase();
  }
  return res.json({ success: true });
});

app.post('/api/operators/sync', (req, res) => {
  const { operatorId, profile, subscription, invoices, routers, accessPoints, settings } = req.body ?? {};
  const id = String(operatorId || profile?.id || '').trim();
  if (!id) {
    return res.status(400).json({ success: false, message: 'Missing operatorId.' });
  }
  const existing = operatorWorkspaces.get(id);
  const nextWorkspace: PersistedOperatorWorkspace = {
    profile: profile || existing?.profile,
    subscription: subscription || existing?.subscription || createInitialOperatorSubscription(id, 'Standard'),
    invoices: Array.isArray(invoices) ? invoices : (existing?.invoices || []),
    routers: Array.isArray(routers) ? routers : (existing?.routers || []),
    accessPoints: Array.isArray(accessPoints) ? accessPoints : (existing?.accessPoints || []),
    settings: settings || existing?.settings,
  };
  if (nextWorkspace.profile) {
    operatorWorkspaces.set(id, nextWorkspace);
    saveOperatorDatabase();
  }
  return res.json({ success: true, workspace: nextWorkspace });
});

app.post('/api/subscriptions/pay', (req, res) => {
  const { operatorId, tier, phone, months = 1 } = req.body ?? {};
  const selectedTier: SubscriptionTier = tier === 'Pro' ? 'Pro' : 'Standard';
  const normalizedPhone = normalizeTanzanianPhone(String(phone || ''));
  if (!normalizedPhone) {
    return res.status(400).json({
      success: false,
      message: 'Weka namba sahihi ya simu ya Tanzania ya malipo (mfano: 0754123456).',
    });
  }
  const safeMonths = Math.max(1, Math.min(12, Math.floor(Number(months) || 1)));
  const spec = SUBSCRIPTION_TIERS[selectedTier];
  const amountTzs = spec.monthlyFeeTzs * safeMonths;
  const provider = detectMobileProvider(normalizedPhone);
  const now = new Date();
  const nowIso = now.toISOString();
  const opId = String(operatorId || 'demo-operator').trim();
  const existingWorkspace = operatorWorkspaces.get(opId);
  const currentEnd = existingWorkspace?.subscription?.currentPeriodEnd;
  const { periodStart, periodEnd } = extendSubscriptionPeriod(currentEnd, safeMonths, now);

  const invoiceNumber = generateSubscriptionInvoiceNumber();
  const invoice: SubscriptionInvoice = {
    id: `inv_${invoiceNumber.toLowerCase()}`,
    invoiceNumber,
    tier: spec.tier,
    planName: spec.name,
    amountTzs,
    phone: normalizedPhone,
    provider,
    status: 'Paid',
    periodStart,
    periodEnd,
    ownerId: opId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextSubscription: OperatorSubscription = {
    id: 'current',
    tier: spec.tier,
    planName: spec.name,
    monthlyFeeTzs: spec.monthlyFeeTzs,
    setupFeeTzs: existingWorkspace?.subscription?.setupFeeTzs ?? spec.setupFeeTzs,
    status: 'Active',
    currentPeriodStart: periodStart,
    currentPeriodEnd: periodEnd,
    autoRenewReminder: true,
    lastPaymentPhone: normalizedPhone,
    lastPaymentProvider: provider,
    ownerId: opId,
    createdAt: existingWorkspace?.subscription?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (existingWorkspace) {
    existingWorkspace.subscription = nextSubscription;
    existingWorkspace.profile = {
      ...existingWorkspace.profile,
      selectedTier: spec.tier,
      updatedAt: nowIso,
    };
    existingWorkspace.invoices = [invoice, ...existingWorkspace.invoices].slice(0, 50);
    operatorWorkspaces.set(opId, existingWorkspace);
    saveOperatorDatabase();
  }

  return res.json({
    success: true,
    subscription: nextSubscription,
    invoice,
    message: `Malipo ya Ada ya Mwezi (${spec.name} · TZS ${amountTzs.toLocaleString('en-US')}) yamethibitishwa via ${provider}.`,
  });
});

// ======================== Customer Account App API ========================
app.post('/api/customers/register', (req, res) => {
  const { fullName, phone, pin, email } = req.body ?? {};
  const cleanName = String(fullName || '').trim().slice(0, 80);
  const normalizedPhone = normalizeTanzanianPhone(String(phone || ''));
  const cleanPin = String(pin || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 120);

  if (cleanName.length < 2) {
    return res.status(400).json({
      success: false,
      message: 'Weka jina lako kamili (angalau herufi 2).',
    });
  }
  if (!normalizedPhone) {
    return res.status(400).json({
      success: false,
      message: 'Weka namba sahihi ya simu ya Tanzania (mfano: 0754123456).',
    });
  }
  if (!validateCustomerPin(cleanPin)) {
    return res.status(400).json({
      success: false,
      message: 'Weka PIN yenye tarakimu 4 za namba pekee (mfano: 1234).',
    });
  }

  const allCustomers = Array.from(customerAccounts.values());
  const existing = findCustomerByPhone(allCustomers, normalizedPhone);
  const nowIso = new Date().toISOString();

  if (existing) {
    if (existing.pinHash && !verifyCustomerPin(cleanPin, existing.phone, existing.pinHash)) {
      return res.status(409).json({
        success: false,
        message: 'Namba hii ya simu tayari ina akaunti ya mteja. Ingia kwa kutumia PIN yako.',
      });
    }
    const updated: CustomerAccount = {
      ...existing,
      fullName: cleanName || existing.fullName,
      email: cleanEmail || existing.email,
      pinHash: existing.pinHash || hashCustomerPin(cleanPin, normalizedPhone),
      lastLoginAt: nowIso,
      updatedAt: nowIso,
    };
    customerAccounts.set(updated.id, updated);
    saveCustomerDatabase();
    return res.json({
      success: true,
      recognizedExisting: true,
      customer: sanitizeCustomerAccountForClient(updated),
    });
  }

  const customerId = `cust_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const customer: CustomerAccount = {
    id: customerId,
    fullName: cleanName,
    phone: normalizedPhone,
    email: cleanEmail || undefined,
    authMethod: 'phone-pin',
    pinHash: hashCustomerPin(cleanPin, normalizedPhone),
    preferredProvider: detectMobileProvider(normalizedPhone),
    orders: [],
    vouchers: [],
    activeSession: null,
    supportMessages: [],
    joinedAt: nowIso,
    lastLoginAt: nowIso,
    updatedAt: nowIso,
  };
  customerAccounts.set(customerId, customer);
  saveCustomerDatabase();
  return res.status(201).json({
    success: true,
    recognizedExisting: false,
    customer: sanitizeCustomerAccountForClient(customer),
  });
});

app.post('/api/customers/login', (req, res) => {
  const { phone, pin } = req.body ?? {};
  const rawIdentifier = String(phone || '').trim();
  const cleanPin = String(pin || '').trim();

  if (!rawIdentifier) {
    return res.status(400).json({
      success: false,
      message: 'Weka namba yako ya simu uliyosajilia.',
    });
  }
  if (!validateCustomerPin(cleanPin)) {
    return res.status(400).json({
      success: false,
      message: 'Weka PIN yako yenye tarakimu 4.',
    });
  }

  const allCustomers = Array.from(customerAccounts.values());
  const matched = findCustomerByPhone(allCustomers, rawIdentifier);
  if (!matched) {
    return res.status(404).json({
      success: false,
      message: 'Akaunti ya mteja haijapatikana. Tafadhali fungua akaunti mpya kwanza.',
    });
  }
  if (!verifyCustomerPin(cleanPin, matched.phone, matched.pinHash)) {
    return res.status(401).json({
      success: false,
      message: 'PIN uliyoweka si sahihi. Jaribu tena.',
    });
  }

  const nowIso = new Date().toISOString();
  const updated: CustomerAccount = {
    ...matched,
    lastLoginAt: nowIso,
    updatedAt: nowIso,
  };
  customerAccounts.set(updated.id, updated);
  saveCustomerDatabase();
  return res.json({
    success: true,
    customer: sanitizeCustomerAccountForClient(updated),
  });
});

app.post('/api/customers/google-sync', (req, res) => {
  const { googleUid, fullName, email, phone } = req.body ?? {};
  const cleanUid = String(googleUid || '').trim().slice(0, 128);
  const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 120);
  const cleanName = String(fullName || '').trim().slice(0, 80) || 'Mteja BandoLink';
  const normalizedPhone = normalizeTanzanianPhone(String(phone || '')) || '';

  if (!cleanUid || !cleanEmail.includes('@')) {
    return res.status(400).json({
      success: false,
      message: 'Taarifa za akaunti ya Google hazijakamilika.',
    });
  }

  const allCustomers = Array.from(customerAccounts.values());
  const matched =
    allCustomers.find((c) => c.googleUid === cleanUid) ||
    allCustomers.find((c) => c.email?.toLowerCase() === cleanEmail) ||
    (normalizedPhone ? findCustomerByPhone(allCustomers, normalizedPhone) : null);

  const nowIso = new Date().toISOString();
  if (matched) {
    const updated: CustomerAccount = {
      ...matched,
      googleUid: cleanUid,
      email: cleanEmail,
      fullName: matched.fullName || cleanName,
      phone: matched.phone || normalizedPhone,
      lastLoginAt: nowIso,
      updatedAt: nowIso,
    };
    customerAccounts.set(updated.id, updated);
    saveCustomerDatabase();
    return res.json({
      success: true,
      customer: sanitizeCustomerAccountForClient(updated),
    });
  }

  const customerId = `cust_g_${cleanUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28)}`;
  const customer: CustomerAccount = {
    id: customerId,
    fullName: cleanName,
    phone: normalizedPhone,
    email: cleanEmail,
    authMethod: 'google',
    googleUid: cleanUid,
    preferredProvider: normalizedPhone ? detectMobileProvider(normalizedPhone) : 'M-Pesa',
    orders: [],
    vouchers: [],
    activeSession: null,
    supportMessages: [],
    joinedAt: nowIso,
    lastLoginAt: nowIso,
    updatedAt: nowIso,
  };
  customerAccounts.set(customerId, customer);
  saveCustomerDatabase();
  return res.status(201).json({
    success: true,
    customer: sanitizeCustomerAccountForClient(customer),
  });
});

app.post('/api/customers/sync', (req, res) => {
  const { customer } = req.body ?? {};
  const id = String(customer?.id || '').trim();
  if (!id) {
    return res.status(400).json({ success: false, message: 'Missing customer id.' });
  }
  const existing = customerAccounts.get(id);
  const nowIso = new Date().toISOString();
  const normalizedPhone = normalizeTanzanianPhone(String(customer.phone || existing?.phone || '')) || String(customer.phone || existing?.phone || '').trim();
  const merged: CustomerAccount = {
    id,
    fullName: String(customer.fullName || existing?.fullName || 'Mteja').trim().slice(0, 80),
    phone: normalizedPhone,
    email: String(customer.email ?? existing?.email ?? '').trim().toLowerCase().slice(0, 120) || undefined,
    authMethod: customer.authMethod === 'google' || existing?.authMethod === 'google' ? 'google' : 'phone-pin',
    googleUid: existing?.googleUid || customer.googleUid,
    pinHash: existing?.pinHash || customer.pinHash,
    preferredProvider: normalizedPhone ? detectMobileProvider(normalizedPhone) : (customer.preferredProvider || existing?.preferredProvider || 'M-Pesa'),
    orders: Array.isArray(customer.orders) ? customer.orders.slice(0, 100) : (existing?.orders || []),
    vouchers: Array.isArray(customer.vouchers) ? customer.vouchers.slice(0, 100) : (existing?.vouchers || []),
    activeSession: customer.activeSession !== undefined ? customer.activeSession : (existing?.activeSession || null),
    supportMessages: Array.isArray(customer.supportMessages) ? customer.supportMessages.slice(0, 50) : (existing?.supportMessages || []),
    joinedAt: existing?.joinedAt || customer.joinedAt || nowIso,
    lastLoginAt: existing?.lastLoginAt || customer.lastLoginAt || nowIso,
    lastLogoutAt: existing?.lastLogoutAt,
    updatedAt: nowIso,
  };
  customerAccounts.set(id, merged);
  saveCustomerDatabase();
  return res.json({
    success: true,
    customer: sanitizeCustomerAccountForClient(merged),
  });
});

app.post('/api/customers/logout', (req, res) => {
  const customerId = String(req.body?.customerId || '').trim();
  const existing = customerAccounts.get(customerId);
  if (existing) {
    const nowIso = new Date().toISOString();
    customerAccounts.set(customerId, {
      ...existing,
      lastLogoutAt: nowIso,
      updatedAt: nowIso,
    });
    saveCustomerDatabase();
  }
  return res.json({ success: true });
});

app.post('/api/payment/orders', (req, res) => {
  const { planId, planName, amountTzs, phone } = req.body ?? {};
  const normalizedPhone = normalizeTanzanianPhone(String(phone || ''));
  if (!normalizedPhone) {
    return res.status(400).json({
      success: false,
      message: 'Weka namba sahihi ya simu ya Tanzania (mfano: 0754123456 au 255754123456).',
    });
  }
  const numericAmount = Number(amountTzs);
  if (!planId || !planName || !Number.isFinite(numericAmount) || numericAmount < 100) {
    return res.status(400).json({
      success: false,
      message: 'Chagua kifurushi sahihi chenye bei halali ya TZS.',
    });
  }

  const orderId = generateOrderId();
  const provider = detectMobileProvider(normalizedPhone);
  const order: SandboxOrder = {
    orderId,
    planId: String(planId).slice(0, 64),
    planName: String(planName).slice(0, 80),
    amountTzs: Math.round(numericAmount),
    phone: normalizedPhone,
    provider,
    status: 'Pending',
    createdAt: new Date().toISOString(),
  };

  sandboxOrders.set(orderId, order);
  return res.status(202).json({
    success: true,
    mode: 'sandbox',
    order,
    message: `USSD Push imetumwa kwenda ${normalizedPhone} (${provider}). Thibitisha PIN yako ya simu.`,
  });
});

app.get('/api/payment/orders/:orderId', (req, res) => {
  const orderId = String(req.params.orderId || '');
  if (!/^BL[A-Z0-9]{4,30}$/.test(orderId)) {
    return res.status(404).json({ success: false, message: 'Ombi la malipo halijapatikana.' });
  }
  const order = sandboxOrders.get(orderId);
  if (!order) {
    return res.status(404).json({ success: false, message: 'Ombi la malipo halijapatikana.' });
  }
  return res.json({ success: true, order });
});

app.post('/api/payment/orders/:orderId/simulate-callback', (req, res) => {
  const orderId = String(req.params.orderId || '');
  const order = sandboxOrders.get(orderId);
  if (!order) {
    return res.status(404).json({ success: false, message: 'Ombi la malipo halijapatikana.' });
  }
  if (order.status !== 'Paid') {
    order.status = 'Paid';
    order.voucherCode = generateVoucherCode('BL');
    sandboxOrders.set(orderId, order);
  }
  return res.json({ success: true, order });
});

app.post('/api/payments/selcom/:action', (req, res) => {
  const action = req.params.action;
  if (!['lookup', 'validation', 'notification'].includes(action)) {
    return res.status(404).json({ resultcode: '404', result: 'FAILED', message: 'Unknown callback action.' });
  }
  return res.status(503).json({
    resultcode: '503',
    result: 'FAILED',
    message: 'Malipo yanafanya kazi moja kwa moja kupitia Captive Portal bila kuhitaji environment variables.',
  });
});

app.post('/api/mikrotik/inspect', async (req, res) => {
  const address = String(req.body?.address || '').trim();
  const port = Number(req.body?.port || 8729);
  const useTls = Boolean(req.body?.useTls ?? true);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return res.status(400).json({ success: false, message: 'Weka namba sahihi ya port (mfano: 8729 au 8728).' });
  }

  const check = isBlockedSsrfHost(address);
  if (check.blocked) {
    return res.status(400).json({ success: false, message: check.reason });
  }

  if (check.isPrivateLan) {
    return res.json({
      success: true,
      result: {
        reachable: false,
        mode: 'private-lan-guidance',
        address,
        port,
        message: `Anwani ${address} ni IP ya ndani (Private LAN). Tovuti ya wingu haiwezi kuifikia moja kwa moja bila WireGuard VPN au MikroTik Cloud DDNS.`,
        checklist: [
          'Washa MikroTik IP > Cloud > DDNS Enabled ili kupata anwani ya umma (mfano: xxxx.sn.mynetname.net).',
          'Au unganisha MikroTik kupitia WireGuard VPN kwenda seva ya RADIUS.',
          'Pakua faili la RouterOS (.rsc) hapa chini na uliweke kupitia WinBox Terminal — litafanya kazi hata kwenye IP ya ndani!',
        ],
      },
    });
  }

  const startedAt = Date.now();
  try {
    if (useTls) {
      const certInfo = await new Promise<{ fingerprint: string; subject: string; validTo: string }>((resolve, reject) => {
        const socket = tls.connect(
          {
            host: address,
            port,
            servername: net.isIP(address) ? undefined : address,
            rejectUnauthorized: false,
            timeout: 4500,
          },
          () => {
            const cert = socket.getPeerCertificate();
            socket.end();
            if (!cert || !cert.fingerprint256) {
              reject(new Error('Router haijarudisha cheti cha TLS kwenye port hiyo.'));
              return;
            }
            const rawCn = cert.subject?.CN;
            const subject = Array.isArray(rawCn) ? (rawCn[0] || address) : (rawCn || address);
            resolve({
              fingerprint: `SHA256:${cert.fingerprint256}`,
              subject,
              validTo: cert.valid_to || 'Haijulikani',
            });
          }
        );
        socket.on('timeout', () => {
          socket.destroy();
          reject(new Error(`Muda umeisha (timeout) tukijaribu kuunganisha na ${address}:${port}.`));
        });
        socket.on('error', (err) => reject(err));
      });

      return res.json({
        success: true,
        result: {
          reachable: true,
          mode: 'live-tls',
          address,
          port,
          latencyMs: Date.now() - startedAt,
          certFingerprint: certInfo.fingerprint,
          certSubject: certInfo.subject,
          validTo: certInfo.validTo,
          message: `MikroTik API-SSL imepatikana na cheti cha TLS kimekaguliwa kwa ufanisi (${Date.now() - startedAt}ms).`,
        },
      });
    }

    await new Promise<void>((resolve, reject) => {
      const socket = net.createConnection({ host: address, port, timeout: 4500 }, () => {
        socket.end();
        resolve();
      });
      socket.on('timeout', () => {
        socket.destroy();
        reject(new Error(`Muda umeisha tukijaribu kuunganisha na ${address}:${port}.`));
      });
      socket.on('error', (err) => reject(err));
    });

    return res.json({
      success: true,
      result: {
        reachable: true,
        mode: 'live-tcp',
        address,
        port,
        latencyMs: Date.now() - startedAt,
        message: `Muunganisho wa TCP kwenda ${address}:${port} umefanikiwa (${Date.now() - startedAt}ms). Tunashauri kuwasha API-SSL (port 8729).`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Haikuweza kuunganisha na router.';
    return res.json({
      success: true,
      result: {
        reachable: false,
        mode: useTls ? 'live-tls' : 'live-tcp',
        address,
        port,
        latencyMs: Date.now() - startedAt,
        message: `Imeshindwa kufikia ${address}:${port} — ${message}`,
        checklist: [
          `Hakikisha Firewall ya MikroTik inaruhusu port ${port}.`,
          'Hakikisha /ip service api-ssl (au api) imewashwa.',
          'Tumia skripti ya .rsc kuweka mipangilio moja kwa moja kwenye WinBox.',
        ],
      },
    });
  }
});

app.all('/api/devices/checkin', (req, res) => {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method not allowed.' });
  }
  const rawSn = String(
    req.query.sn ?? req.query.serial ?? req.body?.serialNumber ?? req.body?.sn ?? ''
  );
  const serialNumber = normalizeSerialNumber(rawSn);
  if (!isValidSerialNumber(serialNumber)) {
    return res.status(400).json({
      success: false,
      message: 'Weka Serial Number sahihi (herufi na namba 4–64, mfano: HE808492A1B).',
    });
  }

  const hint = detectHardwareBySerialPrefix(serialNumber);
  const vendorInput = String(req.query.vendor ?? req.body?.vendor ?? '').trim().slice(0, 64);
  const modelInput = String(req.query.model ?? req.body?.model ?? '').trim().slice(0, 64);
  const firmwareInput = String(req.query.ver ?? req.query.firmware ?? req.body?.firmware ?? '').trim().slice(0, 64);
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const lastIp = forwarded || req.socket.remoteAddress || '';

  if (deviceCheckins.size >= 500 && !deviceCheckins.has(serialNumber)) {
    const oldestKey = deviceCheckins.keys().next().value;
    if (oldestKey) deviceCheckins.delete(oldestKey);
  }

  const record: DeviceCheckinRecord = {
    serialNumber,
    vendor: vendorInput || hint.detectedVendor,
    model: modelInput || undefined,
    firmware: firmwareInput || undefined,
    lastIp: lastIp.slice(0, 45) || undefined,
    lastSeenAt: new Date().toISOString(),
  };
  deviceCheckins.set(serialNumber, record);

  return res.json({
    success: true,
    serialNumber,
    nasIdentifier: serialNumber,
    portalUrl: `${PUBLIC_BASE_URL}/portal?sn=${serialNumber}`,
    radiusHost: DEFAULT_RADIUS_HOST,
    radiusAuthPort: DEFAULT_RADIUS_AUTH_PORT,
    radiusAcctPort: DEFAULT_RADIUS_ACCT_PORT,
    hardwareHint: hint,
    checkin: record,
  });
});

app.get('/api/devices/identify', (req, res) => {
  const rawSn = String(req.query.sn ?? req.query.serial ?? '');
  const serialNumber = normalizeSerialNumber(rawSn);
  if (!isValidSerialNumber(serialNumber)) {
    return res.status(400).json({
      success: false,
      message: 'Weka Serial Number sahihi (herufi na namba 4–64, mfano: HE808492A1B).',
    });
  }
  const hardwareHint = detectHardwareBySerialPrefix(serialNumber);
  const lastCheckin = deviceCheckins.get(serialNumber) || null;
  return res.json({
    success: true,
    serialNumber,
    nasIdentifier: serialNumber,
    portalUrl: `${PUBLIC_BASE_URL}/portal?sn=${serialNumber}`,
    hardwareHint,
    lastCheckin,
  });
});

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  const distPath = path.resolve(process.cwd(), 'dist');
  const hasDistBuild = fs.existsSync(path.join(distPath, 'index.html'));

  if (!isProd || !hasDistBuild) {
    const enableHmr = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    if (!enableHmr) {
      process.env.DISABLE_HMR = 'true';
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server: httpServer } : false,
        watch: enableHmr ? {} : null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`BandoLink web server running on http://0.0.0.0:${port} (Public domain: ${PUBLIC_BASE_URL})`);
  });
}

void startServer();
