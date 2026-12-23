import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import net from 'node:net';
import tls from 'node:tls';
import express from 'express';
import { mongoStore } from './src/server/mongoStore';
import {
  createInitialOperatorSubscription,
  detectHardwareBySerialPrefix,
  detectMobileProvider,
  extendSubscriptionPeriod,
  findOperatorAccountByIdentifier,
  generateOrderId,
  generateSubscriptionInvoiceNumber,
  generateVoucherBatch,
  generateVoucherCode,
  isValidSerialNumber,
  normalizeSerialNumber,
  normalizeTanzanianPhone,
  SUBSCRIPTION_TIERS,
} from './src/lib/hotspotEngine';
import {
  buildResellerPortalContext,
  canResellerOperateHotspot,
  createNewResellerAccount,
  sanitizeResellerForClient,
  summarizeResellerForOwner,
} from './src/lib/resellerEngine';
import {
  findCustomerByPhone,
  hashCustomerPin,
  sanitizeCustomerAccountForClient,
  validateCustomerPin,
  verifyCustomerPin,
} from './src/lib/customerAppEngine';
import {
  buildSmsPaymentInstructions,
  DEFAULT_SMS_GATEWAY_CONFIG,
  hasAnyReceivingNumber,
  maskPhoneNumber,
  matchSmsToPendingOrder,
  parseTanzanianMobileMoneySms,
  sanitizeSmsGatewayConfig,
  type SmsGatewayConfig,
  type SmsReceiptRecord,
} from './src/lib/smsGatewayEngine';
import type {
  AccessPoint,
  CustomerAccount,
  HotspotPlan,
  HotspotSession,
  MikrotikRouter,
  OperatorProfile,
  OperatorSubscription,
  PaymentOrder,
  PortalContextData,
  PortalSettings,
  ResellerAccount,
  ResellerRole,
  SubscriptionInvoice,
  SubscriptionTier,
  Voucher,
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
  resellerId?: string;
  deviceSerial?: string;
  appliedToLedger?: boolean;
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

function saveOperatorDatabase(changedId?: string) {
  if (mongoStore.isConnected()) {
    if (changedId) {
      const ws = operatorWorkspaces.get(changedId);
      if (ws) mongoStore.saveOperatorWorkspace(changedId, ws);
    } else {
      for (const [k, v] of operatorWorkspaces.entries()) {
        mongoStore.saveOperatorWorkspace(k, v);
      }
    }
    return;
  }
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

const PLANS_DB_PATH = path.join(DATA_DIR, 'plans-db.json');
let persistedPlans: HotspotPlan[] = [];

function loadPlansDatabase() {
  try {
    if (!fs.existsSync(PLANS_DB_PATH)) return;
    const raw = fs.readFileSync(PLANS_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      persistedPlans = parsed.filter(
        (p): p is HotspotPlan =>
          Boolean(p && typeof p === 'object' && typeof (p as HotspotPlan).id === 'string' && typeof (p as HotspotPlan).priceTzs === 'number')
      );
    }
  } catch {
    // Ignore read issues on cold boot
  }
}

function savePlansDatabase() {
  if (mongoStore.isConnected()) {
    mongoStore.replaceAllPlans(persistedPlans);
    return;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(PLANS_DB_PATH, JSON.stringify(persistedPlans, null, 2), 'utf8');
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

loadPlansDatabase();

interface PersistedSmsGatewayDb {
  config: SmsGatewayConfig;
  secretHash?: string;
  seenTxRefs: string[];
  logs: SmsReceiptRecord[];
}

const SMS_GATEWAY_DB_PATH = path.join(DATA_DIR, 'sms-gateway-db.json');
let smsGatewayDb: PersistedSmsGatewayDb = {
  config: { ...DEFAULT_SMS_GATEWAY_CONFIG },
  seenTxRefs: [],
  logs: [],
};

function loadSmsGatewayDatabase() {
  try {
    if (!fs.existsSync(SMS_GATEWAY_DB_PATH)) return;
    const raw = fs.readFileSync(SMS_GATEWAY_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedSmsGatewayDb>;
    if (parsed && typeof parsed === 'object') {
      smsGatewayDb = {
        config: sanitizeSmsGatewayConfig(parsed.config, DEFAULT_SMS_GATEWAY_CONFIG),
        secretHash: typeof parsed.secretHash === 'string' && parsed.secretHash.includes(':') ? parsed.secretHash : undefined,
        seenTxRefs: Array.isArray(parsed.seenTxRefs)
          ? parsed.seenTxRefs.map((x) => String(x).toUpperCase()).slice(-500)
          : [],
        logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, 80) : [],
      };
    }
  } catch {
    // Ignore cold-boot read errors
  }
}

function saveSmsGatewayDatabase() {
  const payload: PersistedSmsGatewayDb = {
    config: smsGatewayDb.config,
    secretHash: smsGatewayDb.secretHash,
    seenTxRefs: smsGatewayDb.seenTxRefs.slice(-500),
    logs: smsGatewayDb.logs.slice(0, 80),
  };
  if (mongoStore.isConnected()) {
    mongoStore.saveSmsGateway(payload);
    return;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(SMS_GATEWAY_DB_PATH, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

function hashWebhookSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyHashedSecret(secret: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = crypto.scryptSync(secret, salt, expectedBuf.length);
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function constantTimeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// ======================== Platform Owner Auth & Session ========================
interface PersistedOwnerAuthDb {
  ownerProfile?: OperatorProfile;
  passwordHash?: string;
  claimedAt?: string;
}

const OWNER_AUTH_DB_PATH = path.join(DATA_DIR, 'owner-auth-db.json');
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const OWNER_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

let ownerAuthDb: PersistedOwnerAuthDb = {};

function loadOwnerAuthDatabase() {
  try {
    if (!fs.existsSync(OWNER_AUTH_DB_PATH)) return;
    const raw = fs.readFileSync(OWNER_AUTH_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as PersistedOwnerAuthDb;
    if (parsed && typeof parsed === 'object') {
      ownerAuthDb = {
        ownerProfile: parsed.ownerProfile?.id ? parsed.ownerProfile : undefined,
        passwordHash:
          typeof parsed.passwordHash === 'string' && parsed.passwordHash.includes(':')
            ? parsed.passwordHash
            : undefined,
        claimedAt: typeof parsed.claimedAt === 'string' ? parsed.claimedAt : undefined,
      };
    }
  } catch {
    // Ignore read issues on cold boot
  }
}

function saveOwnerAuthDatabase() {
  if (mongoStore.isConnected()) {
    mongoStore.saveOwnerAuth(ownerAuthDb);
    return;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(OWNER_AUTH_DB_PATH, JSON.stringify(ownerAuthDb, null, 2), 'utf8');
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

loadOwnerAuthDatabase();

function getEnvAdminPassword(): string {
  return String(process.env.ADMIN_PASSWORD || '').trim();
}

function isOwnerClaimed(): boolean {
  return Boolean(getEnvAdminPassword() || ownerAuthDb.passwordHash);
}

function maskEmailHint(email?: string): string {
  const clean = String(email || '').trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return '';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

function maskPhoneHint(phone?: string): string {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (digits.length < 4) return '';
  return `***${digits.slice(-3)}`;
}

function createOwnerSubscription(ownerId: string, tier: SubscriptionTier = 'Pro'): OperatorSubscription {
  const now = new Date();
  const tenYearsOut = new Date(now.getTime() + 3650 * 24 * 60 * 60 * 1000);
  return {
    id: 'current',
    tier,
    planName: 'Mmiliki wa Mfumo (Platform Owner)',
    monthlyFeeTzs: 0,
    setupFeeTzs: 0,
    status: 'Active',
    currentPeriodStart: now.toISOString(),
    currentPeriodEnd: tenYearsOut.toISOString(),
    autoRenewReminder: false,
    ownerId,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

function ensureOwnerWorkspace(profileInput: OperatorProfile): PersistedOperatorWorkspace {
  const nowIso = new Date().toISOString();
  const existing = operatorWorkspaces.get(profileInput.id);
  const cleanProfile: OperatorProfile = {
    ...(existing?.profile || profileInput),
    ...profileInput,
    authMethod: 'owner',
    isPlatformOwner: true,
    lastLoginAt: nowIso,
    updatedAt: nowIso,
  };
  const workspace: PersistedOperatorWorkspace = {
    profile: cleanProfile,
    subscription: createOwnerSubscription(cleanProfile.id, cleanProfile.selectedTier),
    invoices: existing?.invoices || [],
    routers: existing?.routers || [],
    accessPoints: existing?.accessPoints || [],
    settings: existing?.settings || {
      businessName: cleanProfile.businessName || 'BandoLink.net',
      wifiSsid: `${cleanProfile.businessName || 'BandoLink'}-WiFi`,
      supportPhone: cleanProfile.phone || '+255754000112',
      captiveLoginUrl: DEFAULT_ROUTER_LOGIN_URL,
      radiusHost: DEFAULT_RADIUS_HOST,
      radiusAuthPort: DEFAULT_RADIUS_AUTH_PORT,
      radiusAcctPort: DEFAULT_RADIUS_ACCT_PORT,
      welcomeMessage: 'Karibu! Chagua kifurushi ulipe kwa simu au weka namba ya voucher uunganishwe mara moja.',
      offlineThresholdMinutes: 5,
      ownerId: cleanProfile.id,
      updatedAt: nowIso,
    },
  };
  operatorWorkspaces.set(cleanProfile.id, workspace);
  saveOperatorDatabase();
  return workspace;
}

function issueOwnerSessionToken(ownerId: string): string {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      sub: ownerId,
      role: 'platform-owner',
      iat: now,
      exp: now + OWNER_TOKEN_TTL_MS,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyOwnerSessionToken(token: string): { sub: string; role: string } | null {
  const clean = String(token || '').trim();
  const dotIdx = clean.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = clean.slice(0, dotIdx);
  const sigB64 = clean.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  if (!constantTimeCompareStrings(sigB64, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: string;
      exp?: number;
    };
    if (!decoded?.sub || decoded.role !== 'platform-owner') return null;
    if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) return null;
    if (!mongoStore.isSessionTokenValid(clean, 'platform-owner', decoded.sub)) return null;
    return { sub: decoded.sub, role: decoded.role };
  } catch {
    return null;
  }
}

function parseCookieValue(cookieHeader: string | undefined, cookieName: string): string {
  if (!cookieHeader) return '';
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === cookieName) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return part.slice(eqIdx + 1).trim();
      }
    }
  }
  return '';
}

function isRequestHttps(req: express.Request): boolean {
  return Boolean(req.secure || String(req.header('x-forwarded-proto') || '').includes('https'));
}

function verifySameOriginForCookieMutation(req: express.Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const authHeader = String(req.header('authorization') || '').trim();
  if (/^Bearer\s+/i.test(authHeader)) return true;
  const origin = String(req.header('origin') || '').trim();
  if (!origin) return true;
  const expectedHost = String(req.header('x-forwarded-host') || req.header('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!expectedHost) return true;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

function setOwnerSessionCookie(req: express.Request, res: express.Response, token: string) {
  const isHttps = isRequestHttps(req);
  const attrs = [
    `bandolink_owner_session=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'Max-Age=86400',
    ...(isHttps ? ['SameSite=None', 'Secure', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearOwnerSessionCookie(req: express.Request, res: express.Response) {
  const isHttps = isRequestHttps(req);
  const attrs = [
    'bandolink_owner_session=',
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
    ...(isHttps ? ['SameSite=None', 'Secure', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractOwnerBearerToken(req: express.Request): string {
  const authHeader = String(req.header('authorization') || '').trim();
  if (/^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  }
  return parseCookieValue(req.headers.cookie, 'bandolink_owner_session');
}

function requireOwnerIfClaimed(req: express.Request, res: express.Response): boolean {
  if (!isOwnerClaimed()) return true;
  if (!verifySameOriginForCookieMutation(req)) {
    res.status(403).json({
      success: false,
      message: 'Ombi limekataliwa kwa sababu za usalama (Origin mismatch).',
    });
    return false;
  }
  const token = extractOwnerBearerToken(req);
  const verified = verifyOwnerSessionToken(token);
  if (!verified) {
    res.status(401).json({
      success: false,
      message: 'Unahitaji kuingia kama Mmiliki wa Mfumo (Owner) ili kufanya mabadiliko haya.',
    });
    return false;
  }
  return true;
}

// ======================== Resellers & Wi-Fi Operators DB + Auth ========================
const RESELLERS_DB_PATH = path.join(DATA_DIR, 'resellers-db.json');
const RESELLER_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const resellerAccounts = new Map<string, ResellerAccount>();

function loadResellersDatabase() {
  try {
    if (!fs.existsSync(RESELLERS_DB_PATH)) return;
    const raw = fs.readFileSync(RESELLERS_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, ResellerAccount>;
    if (parsed && typeof parsed === 'object') {
      for (const [key, val] of Object.entries(parsed)) {
        if (val?.id && val?.email) {
          resellerAccounts.set(key, {
            ...val,
            suspendedByOwner: Boolean(val.suspendedByOwner),
            invoices: Array.isArray(val.invoices) ? val.invoices : [],
            plans: Array.isArray(val.plans) ? val.plans : [],
            routers: Array.isArray(val.routers) ? val.routers : [],
            accessPoints: Array.isArray(val.accessPoints) ? val.accessPoints : [],
            vouchers: Array.isArray(val.vouchers) ? val.vouchers : [],
            orders: Array.isArray(val.orders) ? val.orders : [],
            sessions: Array.isArray(val.sessions) ? val.sessions : [],
          });
        }
      }
    }
  } catch {
    // Ignore read issues on cold boot
  }
}

function saveResellersDatabase(changedId?: string) {
  if (mongoStore.isConnected()) {
    if (changedId) {
      const acc = resellerAccounts.get(changedId);
      if (acc) mongoStore.saveReseller(acc);
    } else {
      for (const acc of resellerAccounts.values()) {
        mongoStore.saveReseller(acc);
      }
    }
    return;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const serialized: Record<string, ResellerAccount> = {};
    for (const [k, v] of resellerAccounts.entries()) {
      serialized[k] = v;
    }
    fs.writeFileSync(RESELLERS_DB_PATH, JSON.stringify(serialized, null, 2), 'utf8');
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

loadResellersDatabase();

function issueResellerSessionToken(resellerId: string): string {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      sub: resellerId,
      role: 'reseller',
      iat: now,
      exp: now + RESELLER_TOKEN_TTL_MS,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyResellerSessionToken(token: string): { sub: string; role: string } | null {
  const clean = String(token || '').trim();
  const dotIdx = clean.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = clean.slice(0, dotIdx);
  const sigB64 = clean.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  if (!constantTimeCompareStrings(sigB64, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: string;
      exp?: number;
    };
    if (!decoded?.sub || decoded.role !== 'reseller') return null;
    if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) return null;
    if (!mongoStore.isSessionTokenValid(clean, 'reseller', decoded.sub)) return null;
    return { sub: decoded.sub, role: decoded.role };
  } catch {
    return null;
  }
}

function setResellerSessionCookie(req: express.Request, res: express.Response, token: string) {
  const isHttps = isRequestHttps(req);
  const attrs = [
    `bandolink_reseller_session=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'Max-Age=604800',
    ...(isHttps ? ['SameSite=None', 'Secure', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearResellerSessionCookie(req: express.Request, res: express.Response) {
  const isHttps = isRequestHttps(req);
  const attrs = [
    'bandolink_reseller_session=',
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
    ...(isHttps ? ['SameSite=None', 'Secure', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractResellerBearerToken(req: express.Request): string {
  const authHeader = String(req.header('authorization') || '').trim();
  if (/^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  }
  return parseCookieValue(req.headers.cookie, 'bandolink_reseller_session');
}

function requireResellerSession(req: express.Request, res: express.Response): ResellerAccount | null {
  if (!verifySameOriginForCookieMutation(req)) {
    res.status(403).json({
      success: false,
      message: 'Ombi limekataliwa kwa sababu za usalama (Origin mismatch).',
    });
    return null;
  }
  const token = extractResellerBearerToken(req);
  const verified = verifyResellerSessionToken(token);
  if (!verified) {
    res.status(401).json({
      success: false,
      message: 'Unahitaji kuingia kwenye akaunti yako kwanza.',
    });
    return null;
  }
  const account = resellerAccounts.get(verified.sub);
  if (!account) {
    res.status(401).json({
      success: false,
      message: 'Akaunti yako haijapatikana. Tafadhali ingia tena.',
    });
    return null;
  }
  return account;
}

function findResellerForPortal(params: { resellerId?: string; deviceSerial?: string }): ResellerAccount | null {
  const cleanId = String(params.resellerId || '').trim();
  if (cleanId && resellerAccounts.has(cleanId)) {
    return resellerAccounts.get(cleanId) || null;
  }
  const normalizedSn = normalizeSerialNumber(String(params.deviceSerial || ''));
  if (normalizedSn) {
    for (const reseller of resellerAccounts.values()) {
      const matchesRouter = reseller.routers.some(
        (r) => normalizeSerialNumber(r.serialNumber || '') === normalizedSn
      );
      const matchesAp = reseller.accessPoints.some(
        (ap) => normalizeSerialNumber(ap.serialNumber || '') === normalizedSn
      );
      if (matchesRouter || matchesAp) {
        return reseller;
      }
    }
  }
  return null;
}

function applyPaidOrderToReseller(order: SandboxOrder) {
  if (order.appliedToLedger) return;
  if (!order.resellerId) {
    order.appliedToLedger = true;
    return;
  }
  const reseller = resellerAccounts.get(order.resellerId);
  if (!reseller) {
    order.appliedToLedger = true;
    return;
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const matchedPlan = reseller.plans.find((p) => p.id === order.planId);
  const durationMinutes = matchedPlan?.durationMinutes || 1440;
  const speedLimit = matchedPlan?.speedLimit || '6M/6M';
  const expiresIso = new Date(now.getTime() + durationMinutes * 60 * 1000).toISOString();
  const voucherCode = order.voucherCode || generateVoucherCode('BL');
  order.voucherCode = voucherCode;

  const paymentRecord: PaymentOrder = {
    id: `ord_${order.orderId.toLowerCase()}`,
    orderId: order.orderId,
    planId: order.planId,
    planName: order.planName,
    amountTzs: order.amountTzs,
    phone: order.phone,
    provider: (order.provider as PaymentOrder['provider']) || 'M-Pesa',
    status: 'Paid',
    voucherCode,
    ownerId: reseller.id,
    createdAt: order.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const voucherRecord: Voucher = {
    id: `vch_${voucherCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    code: voucherCode,
    planId: order.planId,
    planName: order.planName,
    priceTzs: order.amountTzs,
    durationMinutes,
    speedLimit,
    status: 'Used',
    usedByPhone: order.phone,
    expiresAt: expiresIso,
    ownerId: reseller.id,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const routerObj =
    reseller.routers.find(
      (r) => order.deviceSerial && normalizeSerialNumber(r.serialNumber) === normalizeSerialNumber(order.deviceSerial)
    ) || reseller.routers[0];
  const apObj =
    reseller.accessPoints.find(
      (ap) => order.deviceSerial && normalizeSerialNumber(ap.serialNumber || '') === normalizeSerialNumber(order.deviceSerial)
    ) || reseller.accessPoints[0];

  const sessionRecord: HotspotSession = {
    id: `ses_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    voucherCode,
    planName: order.planName,
    clientMac: `AUTO-${order.phone.slice(-6)}`,
    clientIp: '10.5.50.x',
    routerName: routerObj?.name || 'Auto Captive Portal',
    apName: apObj?.name || reseller.settings.wifiSsid || 'Hotspot Wi-Fi',
    deviceSerial: order.deviceSerial || routerObj?.serialNumber || apObj?.serialNumber,
    speedLimit,
    status: 'Connected',
    expiresAt: expiresIso,
    ownerId: reseller.id,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  reseller.orders = [paymentRecord, ...reseller.orders.filter((o) => o.orderId !== order.orderId)].slice(0, 500);
  reseller.vouchers = [voucherRecord, ...reseller.vouchers].slice(0, 1000);
  reseller.sessions = [sessionRecord, ...reseller.sessions].slice(0, 500);
  reseller.updatedAt = nowIso;
  resellerAccounts.set(reseller.id, reseller);
  saveResellersDatabase();
  order.appliedToLedger = true;
}

function getEnvSmsWebhookSecret(): string {
  const raw = String(process.env.SMS_WEBHOOK_SECRET || '').trim();
  return raw.length >= 8 ? raw : '';
}

function verifyIncomingWebhookSecret(providedSecret: string): { ok: boolean; configured: boolean } {
  const envSecret = getEnvSmsWebhookSecret();
  if (envSecret) {
    if (!providedSecret) return { ok: false, configured: true };
    return { ok: constantTimeCompareStrings(providedSecret, envSecret), configured: true };
  }
  if (smsGatewayDb.secretHash) {
    if (!providedSecret) return { ok: false, configured: true };
    return { ok: verifyHashedSecret(providedSecret, smsGatewayDb.secretHash), configured: true };
  }
  return { ok: false, configured: false };
}

function extractWebhookSecretFromRequest(req: express.Request): string {
  const headerSecret = String(req.header('x-webhook-secret') || req.header('x-api-key') || '').trim();
  if (headerSecret) return headerSecret;
  const authHeader = String(req.header('authorization') || '').trim();
  if (/^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  }
  return '';
}

function processIncomingPaymentSms(rawMessage: string, senderHeader: string, isTest = false) {
  const parsed = parseTanzanianMobileMoneySms(rawMessage, senderHeader);
  const seenSet = new Set(smsGatewayDb.seenTxRefs);
  const nowIso = new Date().toISOString();
  const recordId = `sms_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

  if (!parsed.valid || !parsed.isIncoming) {
    const rec: SmsReceiptRecord = {
      id: recordId,
      receivedAt: nowIso,
      senderHeader: senderHeader.slice(0, 40) || 'SMS',
      provider: parsed.provider,
      amountTzs: parsed.amountTzs,
      senderPhoneMasked: maskPhoneNumber(parsed.senderPhone),
      txRef: parsed.txRef,
      status: 'Ignored',
      reason: parsed.reason || 'SMS haikuhusiana na malipo yaliyopokelewa.',
      isTest,
    };
    smsGatewayDb.logs.unshift(rec);
    smsGatewayDb.logs = smsGatewayDb.logs.slice(0, 80);
    saveSmsGatewayDatabase();
    return { parsed, record: rec };
  }

  if (parsed.txRef && seenSet.has(parsed.txRef.toUpperCase())) {
    const rec: SmsReceiptRecord = {
      id: recordId,
      receivedAt: nowIso,
      senderHeader: senderHeader.slice(0, 40) || parsed.provider,
      provider: parsed.provider,
      amountTzs: parsed.amountTzs,
      senderPhoneMasked: maskPhoneNumber(parsed.senderPhone),
      txRef: parsed.txRef,
      status: 'Duplicate',
      reason: `Muamala ${parsed.txRef} tayari ulishathibitishwa awali (replay imezuiwa).`,
      isTest,
    };
    smsGatewayDb.logs.unshift(rec);
    smsGatewayDb.logs = smsGatewayDb.logs.slice(0, 80);
    saveSmsGatewayDatabase();
    return { parsed, record: rec };
  }

  const candidates = Array.from(sandboxOrders.values());
  const match = matchSmsToPendingOrder(
    parsed,
    candidates,
    seenSet,
    Date.now(),
    smsGatewayDb.config.matchWindowMinutes
  );

  if (match.matched && match.orderId) {
    const targetOrder = sandboxOrders.get(match.orderId);
    if (targetOrder && targetOrder.status === 'Pending') {
      targetOrder.status = 'Paid';
      targetOrder.voucherCode = targetOrder.voucherCode || generateVoucherCode('BL');
      applyPaidOrderToReseller(targetOrder);
      sandboxOrders.set(targetOrder.orderId, targetOrder);
      mongoStore.saveOrder(targetOrder);

      if (parsed.txRef) {
        smsGatewayDb.seenTxRefs.push(parsed.txRef.toUpperCase());
        smsGatewayDb.seenTxRefs = smsGatewayDb.seenTxRefs.slice(-500);
      }

      const rec: SmsReceiptRecord = {
        id: recordId,
        receivedAt: nowIso,
        senderHeader: senderHeader.slice(0, 40) || parsed.provider,
        provider: parsed.provider,
        amountTzs: parsed.amountTzs,
        senderPhoneMasked: maskPhoneNumber(parsed.senderPhone),
        txRef: parsed.txRef,
        status: 'Matched',
        matchedOrderId: targetOrder.orderId,
        voucherCode: targetOrder.voucherCode,
        reason: match.reason,
        isTest,
      };
      smsGatewayDb.logs.unshift(rec);
      smsGatewayDb.logs = smsGatewayDb.logs.slice(0, 80);
      saveSmsGatewayDatabase();
      return { parsed, record: rec, order: targetOrder };
    }
  }

  const rec: SmsReceiptRecord = {
    id: recordId,
    receivedAt: nowIso,
    senderHeader: senderHeader.slice(0, 40) || parsed.provider,
    provider: parsed.provider,
    amountTzs: parsed.amountTzs,
    senderPhoneMasked: maskPhoneNumber(parsed.senderPhone),
    txRef: parsed.txRef,
    status: 'Unmatched',
    reason: match.reason,
    isTest,
  };
  smsGatewayDb.logs.unshift(rec);
  smsGatewayDb.logs = smsGatewayDb.logs.slice(0, 80);
  saveSmsGatewayDatabase();
  return { parsed, record: rec };
}

loadSmsGatewayDatabase();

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

const CUSTOMER_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function issueCustomerSessionToken(customerId: string): string {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      sub: customerId,
      role: 'customer',
      iat: now,
      exp: now + CUSTOMER_TOKEN_TTL_MS,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyCustomerSessionToken(token: string): { sub: string; role: string } | null {
  const clean = String(token || '').trim();
  const dotIdx = clean.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = clean.slice(0, dotIdx);
  const sigB64 = clean.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  if (!constantTimeCompareStrings(sigB64, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: string;
      exp?: number;
    };
    if (!decoded?.sub || decoded.role !== 'customer') return null;
    if (typeof decoded.exp !== 'number' || decoded.exp <= Date.now()) return null;
    if (!mongoStore.isSessionTokenValid(clean, 'customer', decoded.sub)) return null;
    return { sub: decoded.sub, role: decoded.role };
  } catch {
    return null;
  }
}

function setCustomerSessionCookie(req: express.Request, res: express.Response, token: string) {
  const isHttps = isRequestHttps(req);
  const attrs = [
    `bandolink_customer_session=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'Max-Age=2592000',
    ...(isHttps ? ['SameSite=None', 'Secure', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearCustomerSessionCookie(req: express.Request, res: express.Response) {
  const isHttps = isRequestHttps(req);
  const attrs = [
    'bandolink_customer_session=',
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
    ...(isHttps ? ['SameSite=None', 'Secure', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractCustomerBearerToken(req: express.Request): string {
  const authHeader = String(req.header('authorization') || '').trim();
  if (/^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  }
  return parseCookieValue(req.headers.cookie, 'bandolink_customer_session');
}

function saveCustomerDatabase(changedId?: string) {
  if (mongoStore.isConnected()) {
    if (changedId) {
      const cust = customerAccounts.get(changedId);
      if (cust) mongoStore.saveCustomer(cust);
    } else {
      for (const cust of customerAccounts.values()) {
        mongoStore.saveCustomer(cust);
      }
    }
    return;
  }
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
  const smsGatewayReady = Boolean(smsGatewayDb.config.enabled && hasAnyReceivingNumber(smsGatewayDb.config));
  const smsSecretReady = Boolean(getEnvSmsWebhookSecret() || smsGatewayDb.secretHash);
  const dbStatus = mongoStore.getStatus();
  res.json({
    ok: true,
    publicDomain: PUBLIC_DOMAIN,
    publicBaseUrl: PUBLIC_BASE_URL,
    database: dbStatus,
    persistentVolume: Boolean(dbStatus.connected || process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH),
    selcomConfigured: false,
    callbackConfigured: smsGatewayReady && smsSecretReady,
    smsGatewayEnabled: smsGatewayReady,
    smsGatewaySecretConfigured: smsSecretReady,
    radiusConfigured: false,
    routerLoginUrl: DEFAULT_ROUTER_LOGIN_URL,
    radiusHost: DEFAULT_RADIUS_HOST,
    radiusAuthPort: DEFAULT_RADIUS_AUTH_PORT,
    radiusAcctPort: DEFAULT_RADIUS_ACCT_PORT,
  });
});

app.get('/api/owner/status', (_req, res) => {
  const envPass = getEnvAdminPassword();
  const claimed = isOwnerClaimed();
  const profile = ownerAuthDb.ownerProfile;
  return res.json({
    success: true,
    claimed,
    envPasswordConfigured: Boolean(envPass),
    ownerSummary: profile
      ? {
          businessName: profile.businessName,
          fullName: profile.fullName,
          emailHint: maskEmailHint(profile.email),
          phoneHint: maskPhoneHint(profile.phone),
          claimedAt: ownerAuthDb.claimedAt || profile.joinedAt,
        }
      : null,
  });
});

app.post('/api/owner/claim', (req, res) => {
  if (isOwnerClaimed()) {
    return res.status(409).json({
      success: false,
      message: 'Mmiliki wa mfumo tayari ameshatambuliwa na kuwekewa nenosiri. Tafadhali ingia kupitia fomu ya kuingia.',
    });
  }

  const { fullName, businessName, phone, email, password, selectedTier } = req.body ?? {};
  const cleanBiz = String(businessName || '').trim().slice(0, 80);
  const cleanName = String(fullName || '').trim().slice(0, 80);
  const cleanPhone = String(phone || '').trim().slice(0, 24);
  const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 120);
  const cleanPassword = String(password || '').trim();
  const tier: SubscriptionTier = selectedTier === 'Standard' ? 'Standard' : 'Pro';

  if (cleanBiz.length < 2 || cleanName.length < 2 || cleanPhone.length < 6 || !cleanEmail.includes('@')) {
    return res.status(400).json({
      success: false,
      message: 'Jaza jina la biashara, jina kamili, simu na barua pepe sahihi.',
    });
  }
  if (cleanPassword.length < 6 || cleanPassword.length > 128) {
    return res.status(400).json({
      success: false,
      message: 'Weka nenosiri la mmiliki lenye angalau herufi au namba 6.',
    });
  }

  const nowIso = new Date().toISOString();
  const ownerId = 'platform_owner';
  const existingWorkspace = operatorWorkspaces.get(ownerId);
  const profile: OperatorProfile = {
    id: ownerId,
    fullName: cleanName,
    businessName: cleanBiz,
    phone: cleanPhone,
    email: cleanEmail,
    selectedTier: tier,
    authMethod: 'owner',
    isPlatformOwner: true,
    joinedAt: existingWorkspace?.profile.joinedAt || nowIso,
    lastLoginAt: nowIso,
    ownerId,
    updatedAt: nowIso,
  };

  ownerAuthDb = {
    ownerProfile: profile,
    passwordHash: hashWebhookSecret(cleanPassword),
    claimedAt: nowIso,
  };
  saveOwnerAuthDatabase();

  const workspace = ensureOwnerWorkspace(profile);
  const token = issueOwnerSessionToken(ownerId);
  mongoStore.recordLoginSession({
    token,
    userId: ownerId,
    role: 'platform-owner',
    ttlMs: OWNER_TOKEN_TTL_MS,
    action: 'claim',
    identifier: cleanEmail,
  });
  setOwnerSessionCookie(req, res, token);

  return res.status(201).json({
    success: true,
    token,
    workspace,
  });
});

app.post('/api/owner/login', (req, res) => {
  const claimed = isOwnerClaimed();
  if (!claimed) {
    return res.status(404).json({
      success: false,
      message: 'Mfumo bado haujapokea mmiliki wa kwanza. Sajili akaunti ya Mmiliki kwanza.',
    });
  }

  const identifier = String(req.body?.identifier || '').trim();
  const password = String(req.body?.password || '').trim();
  if (!password) {
    return res.status(400).json({
      success: false,
      message: 'Weka nenosiri la Mmiliki wa Mfumo.',
    });
  }

  const envPass = getEnvAdminPassword();
  const passwordOk =
    (envPass ? constantTimeCompareStrings(password, envPass) : false) ||
    (ownerAuthDb.passwordHash ? verifyHashedSecret(password, ownerAuthDb.passwordHash) : false);

  if (!passwordOk) {
    return res.status(401).json({
      success: false,
      message: 'Nenosiri la mmiliki si sahihi. Jaribu tena.',
    });
  }

  const nowIso = new Date().toISOString();
  let ownerProfile = ownerAuthDb.ownerProfile;

  if (ownerProfile) {
    if (identifier) {
      const matched = findOperatorAccountByIdentifier([ownerProfile], identifier);
      if (!matched) {
        return res.status(401).json({
          success: false,
          message: 'Barua pepe au namba ya simu haiendani na ya Mmiliki wa Mfumo.',
        });
      }
    }
  } else {
    const cleanId = identifier.toLowerCase();
    const isEmail = cleanId.includes('@');
    ownerProfile = {
      id: 'platform_owner',
      fullName: 'Mmiliki wa Mfumo',
      businessName: 'BandoLink.net',
      phone: isEmail ? '+255754000112' : identifier || '+255754000112',
      email: isEmail ? cleanId : 'owner@bandolink.net',
      selectedTier: 'Pro',
      authMethod: 'owner',
      isPlatformOwner: true,
      joinedAt: nowIso,
      lastLoginAt: nowIso,
      ownerId: 'platform_owner',
      updatedAt: nowIso,
    };
    ownerAuthDb = {
      ...ownerAuthDb,
      ownerProfile,
      claimedAt: ownerAuthDb.claimedAt || nowIso,
    };
    saveOwnerAuthDatabase();
  }

  const workspace = ensureOwnerWorkspace(ownerProfile);
  const token = issueOwnerSessionToken(ownerProfile.id);
  mongoStore.recordLoginSession({
    token,
    userId: ownerProfile.id,
    role: 'platform-owner',
    ttlMs: OWNER_TOKEN_TTL_MS,
    action: 'login',
    identifier: identifier || ownerProfile.email,
  });
  setOwnerSessionCookie(req, res, token);

  return res.json({
    success: true,
    token,
    workspace,
  });
});

app.get('/api/owner/session', (req, res) => {
  const token = extractOwnerBearerToken(req);
  const verified = verifyOwnerSessionToken(token);
  if (!verified) {
    return res.status(200).json({ success: true, authenticated: false });
  }
  const ownerProfile = ownerAuthDb.ownerProfile;
  if (!ownerProfile) {
    return res.status(200).json({ success: true, authenticated: false });
  }
  const workspace = ensureOwnerWorkspace(ownerProfile);
  return res.json({
    success: true,
    authenticated: true,
    workspace,
  });
});

app.post('/api/owner/logout', (req, res) => {
  const token = extractOwnerBearerToken(req);
  mongoStore.revokeLoginSession({
    token,
    userId: ownerAuthDb.ownerProfile?.id || 'platform_owner',
    role: 'platform-owner',
  });
  clearOwnerSessionCookie(req, res);
  if (ownerAuthDb.ownerProfile) {
    const nowIso = new Date().toISOString();
    ownerAuthDb.ownerProfile = {
      ...ownerAuthDb.ownerProfile,
      lastLogoutAt: nowIso,
      updatedAt: nowIso,
    };
    saveOwnerAuthDatabase();
  }
  return res.json({ success: true });
});

app.post('/api/operators/register', (req, res) => {
  if (isOwnerClaimed()) {
    return res.status(403).json({
      success: false,
      message: 'Mfumo huu unamilikiwa na Admin Mkuu. Ingia kupitia sehemu ya Mmiliki wa Mfumo.',
    });
  }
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
  if (isOwnerClaimed()) {
    return res.status(403).json({
      success: false,
      message: 'Tumia kuingia kwa Nenosiri la Mmiliki wa Mfumo.',
    });
  }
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
  if (!requireOwnerIfClaimed(req, res)) return;
  const { operatorId, profile, subscription, invoices, routers, accessPoints, settings } = req.body ?? {};
  const id = String(operatorId || profile?.id || '').trim();
  if (!id) {
    return res.status(400).json({ success: false, message: 'Missing operatorId.' });
  }
  const existing = operatorWorkspaces.get(id);
  const isOwner = Boolean(existing?.profile?.isPlatformOwner || profile?.isPlatformOwner);
  const nextProfile = profile
    ? {
        ...profile,
        ...(isOwner ? { isPlatformOwner: true, authMethod: 'owner' as const } : {}),
      }
    : existing?.profile;
  const nextWorkspace: PersistedOperatorWorkspace = {
    profile: nextProfile,
    subscription: isOwner
      ? createOwnerSubscription(id, nextProfile?.selectedTier || 'Pro')
      : subscription || existing?.subscription || createInitialOperatorSubscription(id, 'Standard'),
    invoices: Array.isArray(invoices) ? invoices : (existing?.invoices || []),
    routers: Array.isArray(routers) ? routers : (existing?.routers || []),
    accessPoints: Array.isArray(accessPoints) ? accessPoints : (existing?.accessPoints || []),
    settings: settings || existing?.settings,
  };
  if (nextWorkspace.profile) {
    if (isOwner && ownerAuthDb.ownerProfile) {
      ownerAuthDb.ownerProfile = nextWorkspace.profile;
      saveOwnerAuthDatabase();
    }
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
    saveCustomerDatabase(updated.id);
    const token = issueCustomerSessionToken(updated.id);
    mongoStore.recordLoginSession({
      token,
      userId: updated.id,
      role: 'customer',
      ttlMs: CUSTOMER_TOKEN_TTL_MS,
      action: 'login',
      identifier: normalizedPhone,
    });
    setCustomerSessionCookie(req, res, token);
    return res.json({
      success: true,
      token,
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
  saveCustomerDatabase(customerId);
  const token = issueCustomerSessionToken(customerId);
  mongoStore.recordLoginSession({
    token,
    userId: customerId,
    role: 'customer',
    ttlMs: CUSTOMER_TOKEN_TTL_MS,
    action: 'register',
    identifier: normalizedPhone,
  });
  setCustomerSessionCookie(req, res, token);
  return res.status(201).json({
    success: true,
    token,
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
  saveCustomerDatabase(updated.id);
  const token = issueCustomerSessionToken(updated.id);
  mongoStore.recordLoginSession({
    token,
    userId: updated.id,
    role: 'customer',
    ttlMs: CUSTOMER_TOKEN_TTL_MS,
    action: 'login',
    identifier: updated.phone,
  });
  setCustomerSessionCookie(req, res, token);
  return res.json({
    success: true,
    token,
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
    saveCustomerDatabase(updated.id);
    const token = issueCustomerSessionToken(updated.id);
    mongoStore.recordLoginSession({
      token,
      userId: updated.id,
      role: 'customer',
      ttlMs: CUSTOMER_TOKEN_TTL_MS,
      action: 'login',
      identifier: cleanEmail,
    });
    setCustomerSessionCookie(req, res, token);
    return res.json({
      success: true,
      token,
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
  saveCustomerDatabase(customerId);
  const token = issueCustomerSessionToken(customerId);
  mongoStore.recordLoginSession({
    token,
    userId: customerId,
    role: 'customer',
    ttlMs: CUSTOMER_TOKEN_TTL_MS,
    action: 'register',
    identifier: cleanEmail,
  });
  setCustomerSessionCookie(req, res, token);
  return res.status(201).json({
    success: true,
    token,
    customer: sanitizeCustomerAccountForClient(customer),
  });
});

app.get('/api/customers/session', (req, res) => {
  const token = extractCustomerBearerToken(req);
  const verified = verifyCustomerSessionToken(token);
  if (!verified) {
    return res.status(200).json({ success: true, authenticated: false });
  }
  const customer = customerAccounts.get(verified.sub);
  if (!customer) {
    return res.status(200).json({ success: true, authenticated: false });
  }
  return res.json({
    success: true,
    authenticated: true,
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
  saveCustomerDatabase(id);
  return res.json({
    success: true,
    customer: sanitizeCustomerAccountForClient(merged),
  });
});

app.post('/api/customers/logout', (req, res) => {
  const token = extractCustomerBearerToken(req);
  const verified = verifyCustomerSessionToken(token);
  const customerId = verified?.sub || String(req.body?.customerId || '').trim();
  mongoStore.revokeLoginSession({
    token,
    userId: customerId || undefined,
    role: 'customer',
  });
  clearCustomerSessionCookie(req, res);
  const existing = customerAccounts.get(customerId);
  if (existing) {
    const nowIso = new Date().toISOString();
    customerAccounts.set(customerId, {
      ...existing,
      lastLogoutAt: nowIso,
      updatedAt: nowIso,
    });
    saveCustomerDatabase(customerId);
  }
  return res.json({ success: true });
});

app.get('/api/plans', (_req, res) => {
  return res.json({
    success: true,
    plans: persistedPlans,
  });
});

app.put('/api/plans', (req, res) => {
  if (!requireOwnerIfClaimed(req, res)) return;
  const incoming = req.body?.plans;
  if (!Array.isArray(incoming)) {
    return res.status(400).json({ success: false, message: 'Orodha ya vifurushi si sahihi.' });
  }
  const nowIso = new Date().toISOString();
  const sanitized: HotspotPlan[] = [];
  for (const raw of incoming.slice(0, 60)) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const name = String(raw.name || '').trim().slice(0, 80);
    const durationMinutes = Number(raw.durationMinutes);
    const priceTzs = Number(raw.priceTzs);
    const speedLimit = String(raw.speedLimit || '5M/5M').trim().slice(0, 32);
    const maxDevices = Number(raw.maxDevices || 1);
    if (!id || name.length < 2 || !Number.isFinite(durationMinutes) || durationMinutes < 5 || !Number.isFinite(priceTzs) || priceTzs < 50) {
      continue;
    }
    const mins = Math.round(durationMinutes);
    sanitized.push({
      id,
      name,
      serviceType: raw.serviceType === 'PPPoE' || raw.serviceType === 'Both' ? raw.serviceType : 'Hotspot',
      durationMinutes: mins,
      durationLabel: String(raw.durationLabel || `${mins}m`).trim().slice(0, 40),
      priceTzs: Math.round(priceTzs),
      speedLimit: speedLimit || '5M/5M',
      maxDevices: Math.max(1, Math.min(50, Math.round(maxDevices || 1))),
      ...(raw.burstLimit ? { burstLimit: String(raw.burstLimit).trim().slice(0, 32) } : {}),
      ...(raw.burstThreshold ? { burstThreshold: String(raw.burstThreshold).trim().slice(0, 32) } : {}),
      ...(raw.burstTime ? { burstTime: String(raw.burstTime).trim().slice(0, 24) } : {}),
      ...(typeof raw.fupLimitGb === 'number' && Number.isFinite(raw.fupLimitGb) && raw.fupLimitGb > 0
        ? { fupLimitGb: Math.round(raw.fupLimitGb) }
        : {}),
      ...(raw.fupThrottleSpeed ? { fupThrottleSpeed: String(raw.fupThrottleSpeed).trim().slice(0, 32) } : {}),
      active: Boolean(raw.active ?? true),
      ownerId: String(raw.ownerId || 'operator').slice(0, 64),
      createdAt: String(raw.createdAt || nowIso),
      updatedAt: nowIso,
    });
  }
  sanitized.sort((a, b) => a.priceTzs - b.priceTzs);
  persistedPlans = sanitized;
  savePlansDatabase();
  return res.json({ success: true, plans: persistedPlans });
});

app.post('/api/payment/orders', (req, res) => {
  const { planId, planName, amountTzs, phone, resellerId, deviceSerial } = req.body ?? {};
  const normalizedPhone = normalizeTanzanianPhone(String(phone || ''));
  if (!normalizedPhone) {
    return res.status(400).json({
      success: false,
      message: 'Weka namba sahihi ya simu ya Tanzania (mfano: 0754123456 au 255754123456).',
    });
  }

  const cleanResellerId = String(resellerId || '').trim();
  const cleanSerial = normalizeSerialNumber(String(deviceSerial || ''));
  const scopedReseller = findResellerForPortal({ resellerId: cleanResellerId, deviceSerial: cleanSerial });

  if (cleanResellerId && !scopedReseller) {
    return res.status(404).json({
      success: false,
      message: 'Akaunti ya Reseller au mmiliki wa Wi-Fi huyu haijapatikana.',
    });
  }

  if (scopedReseller) {
    const gate = canResellerOperateHotspot(scopedReseller);
    if (!gate.allowed) {
      return res.status(403).json({
        success: false,
        blockReason: gate.reason,
        message:
          gate.reason === 'suspended'
            ? 'Huduma ya mtoa huduma huyu imesitishwa kwa muda na Mmiliki wa Mfumo.'
            : 'Huduma ya Wi-Fi imesimama kwa muda — ada ya mfumo ya mtoa huduma imeisha.',
      });
    }
  }

  const matchedResellerPlan = scopedReseller
    ? scopedReseller.plans.find((p) => p.id === String(planId || '').trim() && p.active)
    : undefined;

  const resolvedPlanName = matchedResellerPlan ? matchedResellerPlan.name : String(planName || '').trim();
  const numericAmount = matchedResellerPlan ? matchedResellerPlan.priceTzs : Number(amountTzs);

  if (!planId || !resolvedPlanName || !Number.isFinite(numericAmount) || numericAmount < 50) {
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
    planName: resolvedPlanName.slice(0, 80),
    amountTzs: Math.round(numericAmount),
    phone: normalizedPhone,
    provider,
    status: 'Pending',
    ...(scopedReseller ? { resellerId: scopedReseller.id } : {}),
    ...(cleanSerial ? { deviceSerial: cleanSerial } : {}),
    createdAt: new Date().toISOString(),
  };

  sandboxOrders.set(orderId, order);
  mongoStore.saveOrder(order);

  if (smsGatewayDb.config.enabled && hasAnyReceivingNumber(smsGatewayDb.config)) {
    const instructions = buildSmsPaymentInstructions(
      smsGatewayDb.config,
      provider,
      order.amountTzs,
      orderId
    );
    return res.status(202).json({
      success: true,
      mode: 'sms-gateway',
      order,
      paymentInstructions: instructions,
      message: `Tuma TZS ${order.amountTzs.toLocaleString('en-US')} kwenda ${instructions.recommendedLabel} ${instructions.recommendedNumber} (${instructions.receiverName}). Ukishatuma, Wi-Fi itawaka moja kwa moja ndani ya sekunde chache.`,
    });
  }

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
    order.voucherCode = order.voucherCode || generateVoucherCode('BL');
  }
  applyPaidOrderToReseller(order);
  sandboxOrders.set(orderId, order);
  mongoStore.saveOrder(order);
  return res.json({ success: true, order });
});

app.get('/api/payments/sms-gateway/config', (_req, res) => {
  const envSecret = getEnvSmsWebhookSecret();
  return res.json({
    success: true,
    config: smsGatewayDb.config,
    webhookUrl: `${PUBLIC_BASE_URL}/api/payments/sms-webhook`,
    secretConfigured: Boolean(envSecret || smsGatewayDb.secretHash),
    secretSource: envSecret ? 'env' : smsGatewayDb.secretHash ? 'saved' : 'none',
    activeReady: Boolean(smsGatewayDb.config.enabled && hasAnyReceivingNumber(smsGatewayDb.config)),
  });
});

app.post('/api/payments/sms-gateway/config', (req, res) => {
  if (!requireOwnerIfClaimed(req, res)) return;
  const body = req.body ?? {};
  const nextConfig = sanitizeSmsGatewayConfig(body, smsGatewayDb.config);
  const envSecret = getEnvSmsWebhookSecret();

  if (typeof body.newWebhookSecret === 'string' && body.newWebhookSecret.trim().length > 0) {
    const candidate = body.newWebhookSecret.trim();
    if (candidate.length < 8 || candidate.length > 128) {
      return res.status(400).json({
        success: false,
        message: 'Nenosiri la Webhook lazima liwe na herufi/namba kati ya 8 na 128.',
      });
    }
    if (!envSecret && smsGatewayDb.secretHash) {
      const currentAttempt = String(body.currentWebhookSecret || '').trim();
      if (!currentAttempt || !verifyHashedSecret(currentAttempt, smsGatewayDb.secretHash)) {
        return res.status(403).json({
          success: false,
          message: 'Weka nenosiri la zamani la Webhook ili kuweza kulibadilisha.',
        });
      }
    }
    smsGatewayDb.secretHash = hashWebhookSecret(candidate);
  }

  smsGatewayDb.config = nextConfig;
  saveSmsGatewayDatabase();

  return res.json({
    success: true,
    config: smsGatewayDb.config,
    webhookUrl: `${PUBLIC_BASE_URL}/api/payments/sms-webhook`,
    secretConfigured: Boolean(envSecret || smsGatewayDb.secretHash),
    secretSource: envSecret ? 'env' : smsGatewayDb.secretHash ? 'saved' : 'none',
    activeReady: Boolean(smsGatewayDb.config.enabled && hasAnyReceivingNumber(smsGatewayDb.config)),
    message: 'Mipangilio ya Personal SMS Auto-Gateway imehifadhiwa kikamilifu.',
  });
});

app.get('/api/payments/sms-gateway/logs', (req, res) => {
  if (!requireOwnerIfClaimed(req, res)) return;
  return res.json({
    success: true,
    logs: smsGatewayDb.logs.slice(0, 40),
  });
});

app.post('/api/payments/sms-gateway/test-sms', (req, res) => {
  if (!requireOwnerIfClaimed(req, res)) return;
  const rawMessage = String(req.body?.message || '').trim().slice(0, 1200);
  const senderHeader = String(req.body?.sender || 'M-PESA').trim().slice(0, 64);
  if (!rawMessage) {
    return res.status(400).json({
      success: false,
      message: 'Weka ujumbe wa SMS wa majaribio kwanza.',
    });
  }
  const result = processIncomingPaymentSms(rawMessage, senderHeader, true);
  return res.json({
    success: true,
    parsed: result.parsed,
    record: result.record,
    matchedOrder: result.order || null,
  });
});

app.post('/api/payments/sms-webhook', (req, res) => {
  const providedSecret = extractWebhookSecretFromRequest(req);
  const auth = verifyIncomingWebhookSecret(providedSecret);
  if (!auth.configured) {
    return res.status(503).json({
      success: false,
      message: 'SMS Webhook haijawashwa: weka SMS_WEBHOOK_SECRET kwenye Railway au Admin > Malipo kwanza.',
    });
  }
  if (!auth.ok) {
    return res.status(401).json({
      success: false,
      message: 'Ufunguo wa usalama (X-Webhook-Secret) si sahihi.',
    });
  }

  const body = req.body ?? {};
  const rawMessage = String(
    body.message ?? body.text ?? body.body ?? body.msg ?? body.content ?? ''
  )
    .trim()
    .slice(0, 1200);
  const senderHeader = String(
    body.sender ?? body.from ?? body.address ?? body.phone ?? 'SMS'
  )
    .trim()
    .slice(0, 64);

  if (!rawMessage) {
    return res.status(400).json({
      success: false,
      message: 'Payload ya SMS haina ujumbe (tumia field: message au text).',
    });
  }

  const result = processIncomingPaymentSms(rawMessage, senderHeader, false);
  return res.status(200).json({
    success: true,
    status: result.record.status,
    orderId: result.record.matchedOrderId || null,
    voucherCode: result.record.voucherCode || null,
    provider: result.record.provider,
    amountTzs: result.record.amountTzs,
    reason: result.record.reason,
  });
});

app.post('/api/payments/selcom/:action', (req, res) => {
  const action = req.params.action;
  if (!['lookup', 'validation', 'notification'].includes(action)) {
    return res.status(404).json({ resultcode: '404', result: 'FAILED', message: 'Unknown callback action.' });
  }
  return res.status(503).json({
    resultcode: '503',
    result: 'FAILED',
    message: 'Tumia Personal SMS Auto-Gateway kupitia /api/payments/sms-webhook kwa malipo ya moja kwa moja bila ada ya gateway.',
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

  const nowIso = new Date().toISOString();
  const record: DeviceCheckinRecord = {
    serialNumber,
    vendor: vendorInput || hint.detectedVendor,
    model: modelInput || undefined,
    firmware: firmwareInput || undefined,
    lastIp: lastIp.slice(0, 45) || undefined,
    lastSeenAt: nowIso,
  };
  deviceCheckins.set(serialNumber, record);
  mongoStore.saveDeviceCheckin(record);

  const matchedReseller = findResellerForPortal({ deviceSerial: serialNumber });
  if (matchedReseller) {
    let changed = false;
    matchedReseller.routers = matchedReseller.routers.map((r) => {
      if (normalizeSerialNumber(r.serialNumber || '') === serialNumber) {
        changed = true;
        return { ...r, status: 'Online', updatedAt: nowIso };
      }
      return r;
    });
    matchedReseller.accessPoints = matchedReseller.accessPoints.map((ap) => {
      if (normalizeSerialNumber(ap.serialNumber || '') === serialNumber) {
        changed = true;
        return { ...ap, status: 'Online', updatedAt: nowIso };
      }
      return ap;
    });
    if (changed) {
      matchedReseller.updatedAt = nowIso;
      resellerAccounts.set(matchedReseller.id, matchedReseller);
      saveResellersDatabase();
    }
  }

  const scopedPortalUrl = matchedReseller
    ? `${PUBLIC_BASE_URL}/portal?reseller=${encodeURIComponent(matchedReseller.id)}&sn=${serialNumber}`
    : `${PUBLIC_BASE_URL}/portal?sn=${serialNumber}`;

  return res.json({
    success: true,
    serialNumber,
    nasIdentifier: serialNumber,
    portalUrl: scopedPortalUrl,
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
  const matchedReseller = findResellerForPortal({ deviceSerial: serialNumber });
  let registered = Boolean(matchedReseller);
  let registeredKind: 'router' | 'ap' | undefined = matchedReseller
    ? matchedReseller.routers.some((r) => normalizeSerialNumber(r.serialNumber || '') === serialNumber)
      ? 'router'
      : 'ap'
    : undefined;

  if (!registered) {
    for (const ws of operatorWorkspaces.values()) {
      if (ws.routers.some((r) => normalizeSerialNumber(r.serialNumber || '') === serialNumber)) {
        registered = true;
        registeredKind = 'router';
        break;
      }
      if (ws.accessPoints.some((ap) => normalizeSerialNumber(ap.serialNumber || '') === serialNumber)) {
        registered = true;
        registeredKind = 'ap';
        break;
      }
    }
  }

  return res.json({
    success: true,
    serialNumber,
    nasIdentifier: serialNumber,
    registered,
    registeredKind,
    portalUrl: matchedReseller
      ? `${PUBLIC_BASE_URL}/portal?reseller=${encodeURIComponent(matchedReseller.id)}&sn=${serialNumber}`
      : `${PUBLIC_BASE_URL}/portal?sn=${serialNumber}`,
    hardwareHint,
    lastCheckin,
  });
});

// ======================== Reseller & Wi-Fi Operator Portal API ========================
app.post('/api/resellers/register', (req, res) => {
  const { fullName, businessName, role, phone, email, password, selectedTier } = req.body ?? {};
  const cleanName = String(fullName || '').trim().slice(0, 80);
  const cleanBiz = String(businessName || '').trim().slice(0, 80);
  const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 120);
  const normalizedPhone = normalizeTanzanianPhone(String(phone || ''));
  const cleanPassword = String(password || '').trim();
  const cleanRole: ResellerRole =
    role === 'Billing Operator'
      ? 'Billing Operator'
      : role === 'WiFi Operator'
        ? 'WiFi Operator'
        : 'Reseller';
  const tier: SubscriptionTier = selectedTier === 'Pro' ? 'Pro' : 'Standard';

  if (cleanName.length < 2 || cleanBiz.length < 2) {
    return res.status(400).json({
      success: false,
      message: 'Weka jina lako kamili na jina la biashara au Wi-Fi Hotspot.',
    });
  }
  if (!normalizedPhone) {
    return res.status(400).json({
      success: false,
      message: 'Weka namba sahihi ya simu ya Tanzania (mfano: 0754123456).',
    });
  }
  if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
    return res.status(400).json({
      success: false,
      message: 'Weka barua pepe sahihi.',
    });
  }
  if (cleanPassword.length < 6 || cleanPassword.length > 128) {
    return res.status(400).json({
      success: false,
      message: 'Weka nenosiri lenye angalau herufi au namba 6.',
    });
  }

  for (const existing of resellerAccounts.values()) {
    if (existing.email.toLowerCase() === cleanEmail || existing.phone === normalizedPhone) {
      return res.status(409).json({
        success: false,
        message: 'Barua pepe au namba hii ya simu tayari imesajiliwa. Tafadhali ingia (Login).',
      });
    }
  }

  const id = `rsl_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const account = createNewResellerAccount({
    id,
    fullName: cleanName,
    businessName: cleanBiz,
    role: cleanRole,
    phone: normalizedPhone,
    email: cleanEmail,
    passwordHash: hashWebhookSecret(cleanPassword),
    tier,
  });

  resellerAccounts.set(id, account);
  saveResellersDatabase(id);

  const token = issueResellerSessionToken(id);
  mongoStore.recordLoginSession({
    token,
    userId: id,
    role: 'reseller',
    ttlMs: RESELLER_TOKEN_TTL_MS,
    action: 'register',
    identifier: cleanEmail,
  });
  setResellerSessionCookie(req, res, token);

  return res.status(201).json({
    success: true,
    token,
    reseller: sanitizeResellerForClient(account),
  });
});

app.post('/api/resellers/login', (req, res) => {
  const identifier = String(req.body?.identifier || req.body?.email || req.body?.phone || '').trim();
  const password = String(req.body?.password || '').trim();

  if (!identifier || !password) {
    return res.status(400).json({
      success: false,
      message: 'Weka barua pepe/namba ya simu na nenosiri lako.',
    });
  }

  const lowerId = identifier.toLowerCase();
  const normalizedPhone = normalizeTanzanianPhone(identifier);

  let matched: ResellerAccount | undefined;
  for (const acc of resellerAccounts.values()) {
    if (acc.email.toLowerCase() === lowerId || (normalizedPhone && acc.phone === normalizedPhone)) {
      matched = acc;
      break;
    }
  }

  if (!matched || !matched.passwordHash || !verifyHashedSecret(password, matched.passwordHash)) {
    return res.status(401).json({
      success: false,
      message: 'Taarifa za kuingia (email/simu au nenosiri) si sahihi.',
    });
  }

  const nowIso = new Date().toISOString();
  matched.lastLoginAt = nowIso;
  matched.updatedAt = nowIso;
  resellerAccounts.set(matched.id, matched);
  saveResellersDatabase(matched.id);

  const token = issueResellerSessionToken(matched.id);
  mongoStore.recordLoginSession({
    token,
    userId: matched.id,
    role: 'reseller',
    ttlMs: RESELLER_TOKEN_TTL_MS,
    action: 'login',
    identifier: matched.email,
  });
  setResellerSessionCookie(req, res, token);

  return res.json({
    success: true,
    token,
    reseller: sanitizeResellerForClient(matched),
  });
});

app.get('/api/resellers/session', (req, res) => {
  const token = extractResellerBearerToken(req);
  const verified = verifyResellerSessionToken(token);
  if (!verified) {
    return res.status(200).json({ success: true, authenticated: false });
  }
  const account = resellerAccounts.get(verified.sub);
  if (!account) {
    return res.status(200).json({ success: true, authenticated: false });
  }
  return res.json({
    success: true,
    authenticated: true,
    reseller: sanitizeResellerForClient(account),
  });
});

app.post('/api/resellers/logout', (req, res) => {
  const token = extractResellerBearerToken(req);
  const verified = verifyResellerSessionToken(token);
  if (verified) {
    const account = resellerAccounts.get(verified.sub);
    if (account) {
      const nowIso = new Date().toISOString();
      account.lastLogoutAt = nowIso;
      account.updatedAt = nowIso;
      resellerAccounts.set(account.id, account);
      saveResellersDatabase(account.id);
    }
  }
  mongoStore.revokeLoginSession({
    token,
    userId: verified?.sub,
    role: 'reseller',
  });
  clearResellerSessionCookie(req, res);
  return res.json({ success: true });
});

app.put('/api/resellers/plans', (req, res) => {
  const account = requireResellerSession(req, res);
  if (!account) return;
  const gate = canResellerOperateHotspot(account);
  if (!gate.allowed) {
    return res.status(gate.reason === 'suspended' ? 403 : 402).json({
      success: false,
      blockReason: gate.reason,
      message:
        gate.reason === 'suspended'
          ? 'Akaunti yako imesitishwa na Mmiliki wa Mfumo.'
          : 'Ada ya mfumo imeisha. Lipia ada yako ya mwezi kwenye tab ya Ada ya Mfumo kwanza.',
    });
  }

  const incoming = req.body?.plans;
  if (!Array.isArray(incoming)) {
    return res.status(400).json({ success: false, message: 'Orodha ya vifurushi si sahihi.' });
  }
  const nowIso = new Date().toISOString();
  const sanitized: HotspotPlan[] = [];
  for (const raw of incoming.slice(0, 40)) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const name = String(raw.name || '').trim().slice(0, 80);
    const durationMinutes = Number(raw.durationMinutes);
    const priceTzs = Number(raw.priceTzs);
    const speedLimit = String(raw.speedLimit || '6M/6M').trim().slice(0, 32);
    const maxDevices = Number(raw.maxDevices || 1);
    if (!id || name.length < 2 || !Number.isFinite(durationMinutes) || durationMinutes < 5 || !Number.isFinite(priceTzs) || priceTzs < 50) {
      continue;
    }
    const mins = Math.round(durationMinutes);
    sanitized.push({
      id,
      name,
      serviceType: raw.serviceType === 'PPPoE' || raw.serviceType === 'Both' ? raw.serviceType : 'Hotspot',
      durationMinutes: mins,
      durationLabel: String(raw.durationLabel || `${mins}m`).trim().slice(0, 40),
      priceTzs: Math.round(priceTzs),
      speedLimit: speedLimit || '6M/6M',
      maxDevices: Math.max(1, Math.min(20, Math.round(maxDevices || 1))),
      active: Boolean(raw.active ?? true),
      ownerId: account.id,
      createdAt: String(raw.createdAt || nowIso),
      updatedAt: nowIso,
    });
  }
  sanitized.sort((a, b) => a.priceTzs - b.priceTzs);
  account.plans = sanitized;
  account.updatedAt = nowIso;
  resellerAccounts.set(account.id, account);
  saveResellersDatabase();

  return res.json({
    success: true,
    reseller: sanitizeResellerForClient(account),
  });
});

app.post('/api/resellers/vouchers', (req, res) => {
  const account = requireResellerSession(req, res);
  if (!account) return;
  const gate = canResellerOperateHotspot(account);
  if (!gate.allowed) {
    return res.status(gate.reason === 'suspended' ? 403 : 402).json({
      success: false,
      blockReason: gate.reason,
      message:
        gate.reason === 'suspended'
          ? 'Akaunti yako imesitishwa na Mmiliki wa Mfumo.'
          : 'Ada ya mfumo imeisha. Lipia ada yako ya mwezi ili utengeneze vocha mpya.',
    });
  }

  const { planId, count = 1, prefix = 'BL' } = req.body ?? {};
  const plan = account.plans.find((p) => p.id === String(planId || '').trim());
  if (!plan) {
    return res.status(400).json({ success: false, message: 'Chagua kifurushi sahihi kwanza.' });
  }
  const safeCount = Math.max(1, Math.min(50, Math.floor(Number(count) || 1)));
  const cleanPrefix = String(prefix || 'BL').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'BL';
  const existingCodes = new Set(account.vouchers.map((v) => v.code));

  const created = generateVoucherBatch({
    prefix: cleanPrefix,
    count: safeCount,
    plan,
    ownerId: account.id,
    existingCodes,
  });

  account.vouchers = [...created, ...account.vouchers].slice(0, 1000);
  account.updatedAt = new Date().toISOString();
  resellerAccounts.set(account.id, account);
  saveResellersDatabase();

  return res.status(201).json({
    success: true,
    created,
    reseller: sanitizeResellerForClient(account),
  });
});

app.delete('/api/resellers/vouchers/:id', (req, res) => {
  const account = requireResellerSession(req, res);
  if (!account) return;
  const gate = canResellerOperateHotspot(account);
  if (!gate.allowed) {
    return res.status(gate.reason === 'suspended' ? 403 : 402).json({
      success: false,
      message: 'Akaunti imefungwa kwa muda.',
    });
  }
  const voucherId = String(req.params.id || '').trim();
  account.vouchers = account.vouchers.filter((v) => v.id !== voucherId);
  account.updatedAt = new Date().toISOString();
  resellerAccounts.set(account.id, account);
  saveResellersDatabase();
  return res.json({ success: true, reseller: sanitizeResellerForClient(account) });
});

app.post('/api/resellers/devices', (req, res) => {
  const account = requireResellerSession(req, res);
  if (!account) return;
  const gate = canResellerOperateHotspot(account);
  if (!gate.allowed) {
    return res.status(gate.reason === 'suspended' ? 403 : 402).json({
      success: false,
      blockReason: gate.reason,
      message:
        gate.reason === 'suspended'
          ? 'Akaunti yako imesitishwa na Mmiliki wa Mfumo.'
          : 'Ada ya mfumo imeisha. Lipia ada yako ya mwezi kabla ya kuunganisha kifaa.',
    });
  }

  const body = req.body ?? {};
  const { kind, name, serialNumber, location, ssid, address } = body;
  const cleanSn = normalizeSerialNumber(String(serialNumber || ''));
  const cleanName = String(name || '').trim().slice(0, 80);
  if (!cleanName || !isValidSerialNumber(cleanSn)) {
    return res.status(400).json({
      success: false,
      message: 'Weka jina la kifaa na Serial Number sahihi (herufi na namba 4–64).',
    });
  }

  for (const other of resellerAccounts.values()) {
    if (other.id === account.id) continue;
    const dupRouter = other.routers.some((r) => normalizeSerialNumber(r.serialNumber) === cleanSn);
    const dupAp = other.accessPoints.some((ap) => normalizeSerialNumber(ap.serialNumber || '') === cleanSn);
    if (dupRouter || dupAp) {
      return res.status(409).json({
        success: false,
        message: 'Serial Number hii tayari imesajiliwa na mtoa huduma mwingine.',
      });
    }
  }

  for (const ws of operatorWorkspaces.values()) {
    const dupOwnerRouter = ws.routers.some((r) => normalizeSerialNumber(r.serialNumber || '') === cleanSn);
    const dupOwnerAp = ws.accessPoints.some((ap) => normalizeSerialNumber(ap.serialNumber || '') === cleanSn);
    if (dupOwnerRouter || dupOwnerAp) {
      return res.status(409).json({
        success: false,
        message: 'Serial Number hii tayari imesajiliwa kwenye mtandao mkuu.',
      });
    }
  }

  const nowIso = new Date().toISOString();
  const hint = detectHardwareBySerialPrefix(cleanSn);

  if (kind === 'ap' || kind === 'accessPoint') {
    const portalMode =
      body.portalMode === 'Bridge Behind Gateway' ? 'Bridge Behind Gateway' : 'Standalone Captive Portal';
    const parentRouter =
      account.routers.find((r) => r.id === String(body.routerId || '')) || account.routers[0];
    const cleanMac = String(body.macAddress || '00:00:00:00:00:00').trim().toUpperCase().slice(0, 24);
    const parsedVlan = Number(body.vlanId);
    const ap: AccessPoint = {
      id: `ap_${Date.now().toString(36)}`,
      name: cleanName,
      vendor: body.vendor || hint.suggestedApVendor,
      model: String(body.model || hint.detectedVendor).trim().slice(0, 80),
      serialNumber: cleanSn,
      portalMode,
      routerId: portalMode === 'Standalone Captive Portal' ? 'standalone' : parentRouter?.id || 'standalone',
      routerName:
        portalMode === 'Standalone Captive Portal'
          ? 'Standalone Portal'
          : parentRouter?.name || 'Hotspot Gateway',
      macAddress: cleanMac || '00:00:00:00:00:00',
      ipAddress: String(address || body.ipAddress || '192.168.88.2').trim().slice(0, 45),
      ssid: String(ssid || account.settings.wifiSsid || `${account.businessName}-WiFi`).trim().slice(0, 64),
      band: body.band || 'Dual-Band',
      channel: String(body.channel || 'Auto').trim().slice(0, 24),
      vlanId: Number.isFinite(parsedVlan) ? Math.max(0, Math.min(4094, Math.round(parsedVlan))) : 0,
      location: String(location || account.businessName).trim().slice(0, 80),
      connectedClients: 0,
      status: deviceCheckins.has(cleanSn) ? 'Online' : 'Online',
      ownerId: account.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    account.accessPoints = [
      ap,
      ...account.accessPoints.filter((a) => normalizeSerialNumber(a.serialNumber || '') !== cleanSn),
    ];
    account.updatedAt = nowIso;
    resellerAccounts.set(account.id, account);
    saveResellersDatabase();
    return res.status(201).json({
      success: true,
      deviceKind: 'ap',
      device: ap,
      reseller: sanitizeResellerForClient(account),
    });
  }

  const parsedPort = Number(body.apiPort);
  const wgEnabled = typeof body.wireguardEnabled === 'boolean' ? body.wireguardEnabled : true;
  const router: MikrotikRouter = {
    id: `rtr_${Date.now().toString(36)}`,
    name: cleanName,
    deviceType: body.deviceType || hint.suggestedDeviceType,
    location: String(location || account.businessName).trim().slice(0, 80),
    address: String(address || '192.168.88.1').trim().slice(0, 64),
    apiPort: Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 8729,
    useTls: typeof body.useTls === 'boolean' ? body.useTls : true,
    username: String(body.username || 'bandolink').trim().slice(0, 48),
    routerOsVersion: body.routerOsVersion === 'v6' ? 'v6' : 'v7',
    hotspotInterface: String(body.hotspotInterface || 'bridge-hotspot').trim().slice(0, 48),
    hotspotSubnet: String(body.hotspotSubnet || '10.5.50.0/24').trim().slice(0, 32),
    captiveLoginUrl: `${PUBLIC_BASE_URL}/portal?reseller=${account.id}&sn=${cleanSn}`,
    serialNumber: cleanSn,
    wireguardEnabled: wgEnabled,
    wireguardIp: wgEnabled ? String(body.wireguardIp || '10.99.0.15').trim().slice(0, 32) : undefined,
    status: deviceCheckins.has(cleanSn) ? 'Online' : 'Configured',
    ownerId: account.id,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  account.routers = [router, ...account.routers.filter((r) => normalizeSerialNumber(r.serialNumber) !== cleanSn)];
  account.updatedAt = nowIso;
  resellerAccounts.set(account.id, account);
  saveResellersDatabase();

  return res.status(201).json({
    success: true,
    deviceKind: 'router',
    device: router,
    reseller: sanitizeResellerForClient(account),
  });
});

app.delete('/api/resellers/devices/:kind/:id', (req, res) => {
  const account = requireResellerSession(req, res);
  if (!account) return;
  const gate = canResellerOperateHotspot(account);
  if (!gate.allowed) {
    return res.status(gate.reason === 'suspended' ? 403 : 402).json({
      success: false,
      message: 'Akaunti imefungwa kwa muda.',
    });
  }
  const kind = req.params.kind;
  const id = String(req.params.id || '').trim();
  if (kind === 'ap') {
    account.accessPoints = account.accessPoints.filter((a) => a.id !== id);
  } else {
    account.routers = account.routers.filter((r) => r.id !== id);
  }
  account.updatedAt = new Date().toISOString();
  resellerAccounts.set(account.id, account);
  saveResellersDatabase();
  return res.json({ success: true, reseller: sanitizeResellerForClient(account) });
});

app.post('/api/resellers/sessions/:id/disconnect', (req, res) => {
  const account = requireResellerSession(req, res);
  if (!account) return;
  const gate = canResellerOperateHotspot(account);
  if (!gate.allowed) {
    return res.status(gate.reason === 'suspended' ? 403 : 402).json({
      success: false,
      message: 'Akaunti imefungwa kwa muda.',
    });
  }
  const sessionId = String(req.params.id || '').trim();
  const nowIso = new Date().toISOString();
  account.sessions = account.sessions.map((s) =>
    s.id === sessionId ? { ...s, status: 'Disconnected', updatedAt: nowIso } : s
  );
  account.updatedAt = nowIso;
  resellerAccounts.set(account.id, account);
  saveResellersDatabase();
  return res.json({ success: true, reseller: sanitizeResellerForClient(account) });
});

app.put('/api/resellers/settings', (req, res) => {
  const account = requireResellerSession(req, res);
  if (!account) return;
  const { businessName, wifiSsid, supportPhone, welcomeMessage } = req.body ?? {};
  const nowIso = new Date().toISOString();
  const nextBiz = String(businessName || account.businessName).trim().slice(0, 80) || account.businessName;
  account.businessName = nextBiz;
  account.settings = {
    ...account.settings,
    businessName: nextBiz,
    wifiSsid: String(wifiSsid || account.settings.wifiSsid).trim().slice(0, 64) || account.settings.wifiSsid,
    supportPhone: String(supportPhone || account.settings.supportPhone).trim().slice(0, 24) || account.phone,
    welcomeMessage: String(welcomeMessage || account.settings.welcomeMessage).trim().slice(0, 240),
    updatedAt: nowIso,
  };
  account.updatedAt = nowIso;
  resellerAccounts.set(account.id, account);
  saveResellersDatabase();
  return res.json({ success: true, reseller: sanitizeResellerForClient(account) });
});

app.post('/api/resellers/subscription/pay', (req, res) => {
  const account = requireResellerSession(req, res);
  if (!account) return;
  if (account.suspendedByOwner) {
    return res.status(403).json({
      success: false,
      blockReason: 'suspended',
      message: 'Akaunti yako imesitishwa na Mmiliki wa Mfumo. Wasiliana na Mmiliki wa BandoLink ili kuwashwa tena.',
    });
  }

  const { tier, phone, months = 1 } = req.body ?? {};
  const selectedTier: SubscriptionTier = tier === 'Pro' ? 'Pro' : 'Standard';
  const normalizedPhone = normalizeTanzanianPhone(String(phone || account.phone || ''));
  if (!normalizedPhone) {
    return res.status(400).json({
      success: false,
      message: 'Weka namba sahihi ya simu ya Tanzania kwa malipo ya ada ya mfumo.',
    });
  }
  const safeMonths = Math.max(1, Math.min(12, Math.floor(Number(months) || 1)));
  const spec = SUBSCRIPTION_TIERS[selectedTier];
  const amountTzs = spec.monthlyFeeTzs * safeMonths;
  const provider = detectMobileProvider(normalizedPhone);
  const now = new Date();
  const nowIso = now.toISOString();
  const { periodStart, periodEnd } = extendSubscriptionPeriod(account.subscription.currentPeriodEnd, safeMonths, now);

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
    ownerId: account.id,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  account.subscription = {
    ...account.subscription,
    tier: spec.tier,
    planName: spec.name,
    monthlyFeeTzs: spec.monthlyFeeTzs,
    status: 'Active',
    currentPeriodStart: periodStart,
    currentPeriodEnd: periodEnd,
    lastPaymentPhone: normalizedPhone,
    lastPaymentProvider: provider,
    updatedAt: nowIso,
  };
  account.invoices = [invoice, ...account.invoices].slice(0, 100);
  account.updatedAt = nowIso;
  resellerAccounts.set(account.id, account);
  saveResellersDatabase();

  return res.json({
    success: true,
    invoice,
    reseller: sanitizeResellerForClient(account, now),
    message: `Malipo ya Ada ya Mfumo (${spec.name} · TZS ${amountTzs.toLocaleString('en-US')}) yamethibitishwa via ${provider}.`,
  });
});

// ======================== Owner Master Control Over Resellers ========================
app.get('/api/owner/resellers', (req, res) => {
  if (!requireOwnerIfClaimed(req, res)) return;
  const now = new Date();
  const summaries = Array.from(resellerAccounts.values())
    .map((acc) => summarizeResellerForOwner(acc, now))
    .sort((a, b) => new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime());

  const totalPlatformFeeRevenueTzs = summaries.reduce((s, r) => s + r.totalFeesPaidTzs, 0);
  const totalResellersRevenueTzs = summaries.reduce((s, r) => s + r.totalRevenueTzs, 0);
  const totalLiveConnectedUsers = summaries.reduce((s, r) => s + r.connectedUsersCount, 0);

  return res.json({
    success: true,
    resellers: summaries,
    totals: {
      totalResellers: summaries.length,
      activeCount: summaries.filter((r) => r.effectiveStatus === 'Active' || r.effectiveStatus === 'Grace').length,
      suspendedCount: summaries.filter((r) => r.effectiveStatus === 'Suspended').length,
      expiredCount: summaries.filter((r) => r.effectiveStatus === 'Expired').length,
      totalPlatformFeeRevenueTzs,
      totalResellersRevenueTzs,
      totalLiveConnectedUsers,
    },
  });
});

app.patch('/api/owner/resellers/:id', (req, res) => {
  if (!requireOwnerIfClaimed(req, res)) return;
  const id = String(req.params.id || '').trim();
  const account = resellerAccounts.get(id);
  if (!account) {
    return res.status(404).json({ success: false, message: 'Akaunti ya Reseller haijapatikana.' });
  }

  const { suspendedByOwner, suspensionReason, extendDays, tier, monthlyFeeTzs } = req.body ?? {};
  const now = new Date();
  const nowIso = now.toISOString();

  if (typeof suspendedByOwner === 'boolean') {
    account.suspendedByOwner = suspendedByOwner;
    account.suspensionReason = suspendedByOwner
      ? String(suspensionReason || 'Imesitishwa na Mmiliki wa Mfumo.').trim().slice(0, 160)
      : undefined;
  }

  if (tier === 'Standard' || tier === 'Pro') {
    const selectedTier: SubscriptionTier = tier;
    const spec = SUBSCRIPTION_TIERS[selectedTier];
    account.subscription.tier = selectedTier;
    account.subscription.planName = spec.name;
    account.subscription.monthlyFeeTzs = spec.monthlyFeeTzs;
  }

  if (typeof monthlyFeeTzs === 'number' && Number.isFinite(monthlyFeeTzs) && monthlyFeeTzs >= 0) {
    account.subscription.monthlyFeeTzs = Math.round(monthlyFeeTzs);
  }

  if (typeof extendDays === 'number' && Number.isFinite(extendDays) && extendDays > 0) {
    const safeDays = Math.min(365, Math.round(extendDays));
    const currentEndMs = new Date(account.subscription.currentPeriodEnd).getTime();
    const baseMs = Number.isFinite(currentEndMs) && currentEndMs > now.getTime() ? currentEndMs : now.getTime();
    const nextEnd = new Date(baseMs + safeDays * 24 * 60 * 60 * 1000).toISOString();
    account.subscription.currentPeriodStart = nowIso;
    account.subscription.currentPeriodEnd = nextEnd;
    account.subscription.status = 'Active';
  }

  account.subscription.updatedAt = nowIso;
  account.updatedAt = nowIso;
  resellerAccounts.set(id, account);
  saveResellersDatabase();

  return res.json({
    success: true,
    reseller: summarizeResellerForOwner(account, now),
  });
});

app.post('/api/owner/resellers/:id/devices', (req, res) => {
  if (!requireOwnerIfClaimed(req, res)) return;
  const id = String(req.params.id || '').trim();
  const account = resellerAccounts.get(id);
  if (!account) {
    return res.status(404).json({ success: false, message: 'Akaunti ya Reseller / Mteja haijapatikana.' });
  }

  const body = req.body ?? {};
  const kind = body.kind === 'ap' || body.kind === 'accessPoint' ? 'accessPoint' : 'router';
  const cleanSn = normalizeSerialNumber(String(body.serialNumber || ''));
  const cleanName = String(body.name || '').trim().slice(0, 80);
  if (!cleanName || !isValidSerialNumber(cleanSn)) {
    return res.status(400).json({
      success: false,
      message: 'Weka jina la kifaa na Serial Number sahihi (herufi na namba 4–64).',
    });
  }

  for (const other of resellerAccounts.values()) {
    if (other.id === account.id) continue;
    const dupRouter = other.routers.some((r) => normalizeSerialNumber(r.serialNumber) === cleanSn);
    const dupAp = other.accessPoints.some((ap) => normalizeSerialNumber(ap.serialNumber || '') === cleanSn);
    if (dupRouter || dupAp) {
      return res.status(409).json({
        success: false,
        message: 'Serial Number hii tayari imesajiliwa kwenye akaunti nyingine.',
      });
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const hint = detectHardwareBySerialPrefix(cleanSn);

  if (kind === 'accessPoint') {
    const portalMode =
      body.portalMode === 'Bridge Behind Gateway' ? 'Bridge Behind Gateway' : 'Standalone Captive Portal';
    const parentRouter = account.routers.find((r) => r.id === String(body.routerId || '')) || account.routers[0];
    const ap: AccessPoint = {
      id: `ap_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      name: cleanName,
      vendor: body.vendor || hint.suggestedApVendor,
      model: String(body.model || hint.detectedVendor).trim().slice(0, 80),
      serialNumber: cleanSn,
      portalMode,
      routerId: portalMode === 'Standalone Captive Portal' ? 'standalone' : parentRouter?.id || 'standalone',
      routerName:
        portalMode === 'Standalone Captive Portal'
          ? 'Standalone Captive Portal'
          : parentRouter?.name || 'Hotspot Router',
      macAddress: String(body.macAddress || '00:00:00:00:00:00').trim().toUpperCase().slice(0, 32),
      ipAddress: String(body.ipAddress || body.address || '10.5.50.10').trim().slice(0, 45),
      ssid: String(body.ssid || account.settings.wifiSsid || `${account.businessName}-WiFi`).trim().slice(0, 64),
      band: body.band || 'Wi-Fi 6',
      channel: String(body.channel || 'Auto').trim().slice(0, 24),
      vlanId: Math.max(0, Math.min(4094, Number(body.vlanId) || 0)),
      location: String(body.location || account.businessName).trim().slice(0, 80),
      connectedClients: 0,
      status: 'Online',
      ownerId: account.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    account.accessPoints = [ap, ...account.accessPoints.filter((a) => normalizeSerialNumber(a.serialNumber || '') !== cleanSn)];
    account.updatedAt = nowIso;
    resellerAccounts.set(account.id, account);
    saveResellersDatabase();
    return res.status(201).json({
      success: true,
      device: ap,
      reseller: summarizeResellerForOwner(account, now),
    });
  }

  const router: MikrotikRouter = {
    id: `rtr_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    name: cleanName,
    deviceType: body.deviceType || hint.suggestedDeviceType,
    location: String(body.location || account.businessName).trim().slice(0, 80),
    address: String(body.address || '192.168.88.1').trim().slice(0, 64),
    apiPort: Number.isInteger(Number(body.apiPort)) ? Number(body.apiPort) : 8729,
    useTls: typeof body.useTls === 'boolean' ? body.useTls : true,
    username: String(body.username || 'bandolink-api').trim().slice(0, 48),
    routerOsVersion: body.routerOsVersion === 'v6' ? 'v6' : 'v7',
    hotspotInterface: String(body.hotspotInterface || 'bridge-hotspot').trim().slice(0, 48),
    hotspotSubnet: String(body.hotspotSubnet || '10.5.50.0/24').trim().slice(0, 32),
    captiveLoginUrl: String(body.captiveLoginUrl || `${PUBLIC_BASE_URL}/portal?reseller=${account.id}&sn=${cleanSn}`).trim(),
    radiusSecretHint: 'BL-RAD-••••',
    serialNumber: cleanSn,
    wireguardEnabled: Boolean(body.wireguardEnabled),
    wireguardIp: body.wireguardEnabled ? String(body.wireguardIp || '10.88.0.20/24').trim().slice(0, 32) : undefined,
    status: 'Configured',
    ownerId: account.id,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  account.routers = [router, ...account.routers.filter((r) => normalizeSerialNumber(r.serialNumber) !== cleanSn)];
  account.updatedAt = nowIso;
  resellerAccounts.set(account.id, account);
  saveResellersDatabase();
  return res.status(201).json({
    success: true,
    device: router,
    reseller: summarizeResellerForOwner(account, now),
  });
});

app.delete('/api/owner/resellers/:id/devices/:kind/:deviceId', (req, res) => {
  if (!requireOwnerIfClaimed(req, res)) return;
  const id = String(req.params.id || '').trim();
  const kind = req.params.kind === 'ap' || req.params.kind === 'accessPoint' ? 'accessPoint' : 'router';
  const deviceId = String(req.params.deviceId || '').trim();
  const account = resellerAccounts.get(id);
  if (!account) {
    return res.status(404).json({ success: false, message: 'Akaunti ya Reseller haijapatikana.' });
  }
  if (kind === 'accessPoint') {
    account.accessPoints = account.accessPoints.filter((a) => a.id !== deviceId);
  } else {
    account.routers = account.routers.filter((r) => r.id !== deviceId);
  }
  const now = new Date();
  account.updatedAt = now.toISOString();
  resellerAccounts.set(account.id, account);
  saveResellersDatabase();
  return res.json({
    success: true,
    reseller: summarizeResellerForOwner(account, now),
  });
});

// ======================== Scoped Public Customer Portal API ========================
app.get('/api/public/portal-context', (req, res) => {
  const resellerId = String(req.query.reseller ?? req.query.resellerId ?? '').trim();
  const deviceSerial = String(req.query.sn ?? req.query.serial ?? '').trim();
  const matched = findResellerForPortal({ resellerId, deviceSerial });

  if (matched) {
    return res.json({
      success: true,
      context: buildResellerPortalContext(matched),
    });
  }

  const ownerWorkspace = operatorWorkspaces.get('platform_owner') || Array.from(operatorWorkspaces.values())[0];
  const fallbackContext: PortalContextData = {
    scope: 'platform',
    businessName: ownerWorkspace?.settings?.businessName || ownerWorkspace?.profile.businessName || 'BandoLink.net',
    wifiSsid: ownerWorkspace?.settings?.wifiSsid || 'BandoLink-WiFi',
    supportPhone: ownerWorkspace?.settings?.supportPhone || ownerWorkspace?.profile.phone || '+255754000112',
    welcomeMessage:
      ownerWorkspace?.settings?.welcomeMessage ||
      'Karibu! Nunua bando moja kwa moja (automatic bila vocha) au weka namba ya vocha uunganishwe na Wi-Fi.',
    captiveLoginUrl: ownerWorkspace?.settings?.captiveLoginUrl || DEFAULT_ROUTER_LOGIN_URL,
    operational: true,
    plans: persistedPlans.filter((p) => p.active && p.serviceType !== 'PPPoE'),
    routers: ownerWorkspace?.routers || [],
    accessPoints: ownerWorkspace?.accessPoints || [],
  };

  return res.json({
    success: true,
    context: fallbackContext,
  });
});

app.post('/api/public/redeem-voucher', (req, res) => {
  const { code, resellerId, deviceSerial, clientMac, clientIp, customerPhone } = req.body ?? {};
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode || cleanCode.length < 4) {
    return res.status(400).json({ success: false, message: 'Weka namba sahihi ya vocha.' });
  }

  let matchedReseller = findResellerForPortal({ resellerId, deviceSerial });
  if (!matchedReseller && !resellerId && !deviceSerial) {
    for (const r of resellerAccounts.values()) {
      if (r.vouchers.some((v) => v.code.toUpperCase() === cleanCode)) {
        matchedReseller = r;
        break;
      }
    }
  }

  if (!matchedReseller) {
    return res.json({
      success: true,
      scope: 'platform',
      fallbackToLocal: true,
    });
  }

  const gate = canResellerOperateHotspot(matchedReseller);
  if (!gate.allowed) {
    return res.status(403).json({
      success: false,
      blockReason: gate.reason,
      message:
        gate.reason === 'suspended'
          ? 'Mtoa huduma huyu amesitishwa na Mmiliki wa Mfumo.'
          : 'Huduma ya Wi-Fi imesimama kwa muda — ada ya mfumo ya mtoa huduma imeisha.',
    });
  }

  const voucherIdx = matchedReseller.vouchers.findIndex((v) => v.code.toUpperCase() === cleanCode);
  if (voucherIdx < 0) {
    return res.status(404).json({
      success: false,
      message: `Vocha ${cleanCode} haipo kwa mtoa huduma huyu (${matchedReseller.businessName}).`,
    });
  }

  const targetVoucher = matchedReseller.vouchers[voucherIdx];
  if (targetVoucher.status === 'Used') {
    return res.status(409).json({
      success: false,
      message: `Vocha ${cleanCode} tayari imeshatumika.`,
    });
  }
  if (targetVoucher.status === 'Expired' || targetVoucher.status === 'Revoked') {
    return res.status(410).json({
      success: false,
      message: `Vocha ${cleanCode} imekwisha muda wake au imefutwa.`,
    });
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + (targetVoucher.durationMinutes || 600) * 60 * 1000).toISOString();
  const updatedVoucher: Voucher = {
    ...targetVoucher,
    status: 'Used',
    usedByPhone: customerPhone ? String(customerPhone).slice(0, 24) : targetVoucher.usedByPhone,
    expiresAt: expiresIso,
    updatedAt: nowIso,
  };
  matchedReseller.vouchers[voucherIdx] = updatedVoucher;

  const routerObj = matchedReseller.routers[0];
  const apObj = matchedReseller.accessPoints[0];
  const session: HotspotSession = {
    id: `ses_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    voucherCode: cleanCode,
    planName: updatedVoucher.planName,
    clientMac: String(clientMac || '00:1A:79:FA:88:11').slice(0, 32),
    clientIp: String(clientIp || '10.5.50.42').slice(0, 45),
    routerName: routerObj?.name || 'Hotspot Router',
    apName: apObj?.name || matchedReseller.settings.wifiSsid || 'Hotspot Wi-Fi',
    deviceSerial: deviceSerial ? normalizeSerialNumber(String(deviceSerial)) : routerObj?.serialNumber,
    speedLimit: updatedVoucher.speedLimit,
    status: 'Connected',
    expiresAt: expiresIso,
    ownerId: matchedReseller.id,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  matchedReseller.sessions = [session, ...matchedReseller.sessions].slice(0, 500);
  matchedReseller.updatedAt = nowIso;
  resellerAccounts.set(matchedReseller.id, matchedReseller);
  saveResellersDatabase();

  return res.json({
    success: true,
    scope: 'reseller',
    resellerId: matchedReseller.id,
    businessName: matchedReseller.businessName,
    voucher: updatedVoucher,
    session,
  });
});

async function initMongoPersistence() {
  const connected = await mongoStore.connect();
  if (!connected) {
    const status = mongoStore.getStatus();
    if (status.configured) {
      console.warn('MongoDB connection unavailable — falling back to local data store until MongoDB is reachable.');
    } else {
      console.log('MONGODB_URI not set — running with local fallback store. Set MONGODB_URI to enable MongoDB.');
    }
    return;
  }

  const snapshot = await mongoStore.hydrateAll();
  if (!snapshot) return;

  // Hydrate Owner Auth (or seed MongoDB once if local data already exists)
  if (snapshot.ownerAuth.ownerProfile || snapshot.ownerAuth.passwordHash) {
    ownerAuthDb = snapshot.ownerAuth;
  } else if (ownerAuthDb.ownerProfile || ownerAuthDb.passwordHash) {
    mongoStore.saveOwnerAuth(ownerAuthDb);
  }

  // Hydrate Operators
  if (snapshot.operators.length > 0) {
    operatorWorkspaces.clear();
    for (const doc of snapshot.operators) {
      if (doc?.id && doc?.profile?.id) {
        operatorWorkspaces.set(doc.id, {
          profile: doc.profile,
          subscription: doc.subscription,
          invoices: Array.isArray(doc.invoices) ? doc.invoices : [],
          routers: Array.isArray(doc.routers) ? doc.routers : [],
          accessPoints: Array.isArray(doc.accessPoints) ? doc.accessPoints : [],
          settings: doc.settings,
        });
      }
    }
  } else if (operatorWorkspaces.size > 0) {
    saveOperatorDatabase();
  }

  // Hydrate Resellers / Wi-Fi Operators
  if (snapshot.resellers.length > 0) {
    resellerAccounts.clear();
    for (const acc of snapshot.resellers) {
      if (acc?.id && acc?.email) {
        resellerAccounts.set(acc.id, {
          ...acc,
          suspendedByOwner: Boolean(acc.suspendedByOwner),
          invoices: Array.isArray(acc.invoices) ? acc.invoices : [],
          plans: Array.isArray(acc.plans) ? acc.plans : [],
          routers: Array.isArray(acc.routers) ? acc.routers : [],
          accessPoints: Array.isArray(acc.accessPoints) ? acc.accessPoints : [],
          vouchers: Array.isArray(acc.vouchers) ? acc.vouchers : [],
          orders: Array.isArray(acc.orders) ? acc.orders : [],
          sessions: Array.isArray(acc.sessions) ? acc.sessions : [],
        });
      }
    }
  } else if (resellerAccounts.size > 0) {
    saveResellersDatabase();
  }

  // Hydrate Customers
  if (snapshot.customers.length > 0) {
    customerAccounts.clear();
    for (const cust of snapshot.customers) {
      if (cust?.id) {
        customerAccounts.set(cust.id, cust);
      }
    }
  } else if (customerAccounts.size > 0) {
    saveCustomerDatabase();
  }

  // Hydrate Plans
  if (snapshot.plans.length > 0) {
    persistedPlans = snapshot.plans;
  } else if (persistedPlans.length > 0) {
    savePlansDatabase();
  }

  // Hydrate Orders
  for (const ord of snapshot.orders) {
    if (ord?.orderId) {
      sandboxOrders.set(ord.orderId, ord);
    }
  }

  // Hydrate SMS Gateway
  if (snapshot.smsGateway) {
    smsGatewayDb = {
      config: sanitizeSmsGatewayConfig(snapshot.smsGateway.config, DEFAULT_SMS_GATEWAY_CONFIG),
      secretHash: snapshot.smsGateway.secretHash,
      seenTxRefs: snapshot.smsGateway.seenTxRefs.slice(-500),
      logs: snapshot.smsGateway.logs.slice(0, 80),
    };
  } else if (smsGatewayDb.secretHash || smsGatewayDb.logs.length > 0) {
    saveSmsGatewayDatabase();
  }

  // Hydrate Device Checkins
  for (const chk of snapshot.deviceCheckins) {
    if (chk?.serialNumber) {
      deviceCheckins.set(chk.serialNumber, chk);
    }
  }

  console.log(
    `MongoDB connected (db: ${mongoStore.getStatus().dbName}) — hydrated ${resellerAccounts.size} operators, ${customerAccounts.size} customers, ${persistedPlans.length} plans, ${snapshot.activeSessionHashes.length} active sessions.`
  );
}

async function startServer() {
  await initMongoPersistence();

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

  const handleShutdown = async () => {
    await mongoStore.close();
    httpServer.close(() => process.exit(0));
  };
  process.once('SIGINT', () => void handleShutdown());
  process.once('SIGTERM', () => void handleShutdown());
}

void startServer();
