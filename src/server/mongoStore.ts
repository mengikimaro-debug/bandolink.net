import crypto from 'node:crypto';
import { MongoClient, type Collection, type Db } from 'mongodb';
import type {
  AccessPoint,
  CustomerAccount,
  HotspotPlan,
  MikrotikRouter,
  OperatorProfile,
  OperatorSubscription,
  PortalSettings,
  ResellerAccount,
  SubscriptionInvoice,
} from '../lib/types';
import type { SmsGatewayConfig, SmsReceiptRecord } from '../lib/smsGatewayEngine';

export interface PersistedOperatorWorkspaceDoc {
  id: string;
  profile: OperatorProfile;
  subscription: OperatorSubscription;
  invoices: SubscriptionInvoice[];
  routers: MikrotikRouter[];
  accessPoints: AccessPoint[];
  settings?: PortalSettings;
  updatedAt: string;
}

export interface PersistedOwnerAuthDoc {
  _id: 'platform_owner';
  ownerProfile?: OperatorProfile;
  passwordHash?: string;
  claimedAt?: string;
  updatedAt: string;
}

export interface PersistedSmsGatewayDoc {
  _id: 'default';
  config: SmsGatewayConfig;
  secretHash?: string;
  seenTxRefs: string[];
  logs: SmsReceiptRecord[];
  updatedAt: string;
}

export interface PersistedOrderDoc {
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
  updatedAt?: string;
}

export interface PersistedDeviceCheckinDoc {
  serialNumber: string;
  vendor: string;
  model?: string;
  firmware?: string;
  lastIp?: string;
  lastSeenAt: string;
}

export type AuthSessionRole = 'platform-owner' | 'reseller' | 'customer' | 'operator';

export interface AuthSessionDoc {
  tokenHash: string;
  userId: string;
  role: AuthSessionRole;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  revokedAt?: Date | null;
}

export interface AuthAuditLogDoc {
  userId: string;
  role: AuthSessionRole;
  action: 'claim' | 'register' | 'login' | 'logout';
  identifier?: string;
  createdAt: Date;
}

export interface MongoHydratedSnapshot {
  ownerAuth: {
    ownerProfile?: OperatorProfile;
    passwordHash?: string;
    claimedAt?: string;
  };
  operators: PersistedOperatorWorkspaceDoc[];
  resellers: ResellerAccount[];
  customers: CustomerAccount[];
  plans: HotspotPlan[];
  orders: PersistedOrderDoc[];
  smsGateway: {
    config: SmsGatewayConfig;
    secretHash?: string;
    seenTxRefs: string[];
    logs: SmsReceiptRecord[];
  } | null;
  deviceCheckins: PersistedDeviceCheckinDoc[];
  activeSessionHashes: Array<{ tokenHash: string; userId: string; role: AuthSessionRole; expiresAtMs: number }>;
}

export interface MongoDatabaseStatus {
  engine: 'mongodb' | 'local-fallback';
  configured: boolean;
  connected: boolean;
  dbName: string | null;
  lastError?: string;
}

export const MONGO_COLLECTIONS = {
  ownerAuth: 'owner_auth',
  operators: 'operators',
  resellers: 'resellers',
  customers: 'customers',
  plans: 'plans',
  orders: 'payment_orders',
  smsGateway: 'sms_gateway',
  deviceCheckins: 'device_checkins',
  authSessions: 'auth_sessions',
  authAuditLogs: 'auth_audit_logs',
} as const;

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

export function sanitizeMongoId(value: unknown, maxLen = 128): string {
  return String(value ?? '')
    .trim()
    .replace(/[\0$]/g, '')
    .slice(0, maxLen);
}

export function isValidMongoUri(uri: string): boolean {
  const trimmed = String(uri || '').trim();
  return /^mongodb(\+srv)?:\/\/.+/i.test(trimmed);
}

export function resolveMongoDbName(uri: string, explicitDbName?: string): string {
  const cleanExplicit = String(explicitDbName || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  if (cleanExplicit) return cleanExplicit;
  try {
    const parsed = new URL(uri);
    const pathDb = parsed.pathname.replace(/^\/+/, '').split('/')[0]?.trim() || '';
    const sanitized = pathDb.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (sanitized) return sanitized;
  } catch {
    // Fall back to default db name if URL cannot be parsed
  }
  return 'bandolink';
}

function stripMongoInternalId<T extends Record<string, unknown>>(doc: T): Omit<T, '_id'> {
  const copy = { ...doc };
  delete (copy as Record<string, unknown>)._id;
  return copy;
}

export class MongoPersistenceStore {
  private client: MongoClient | null = null;
  private db: Db | null = null;
  private configured = false;
  private connected = false;
  private dbName: string | null = null;
  private lastError: string | undefined;

  // In-memory session registry synced with MongoDB auth_sessions
  private activeSessions = new Map<string, { userId: string; role: AuthSessionRole; expiresAtMs: number }>();
  private revokedTokenHashes = new Set<string>();

  async connect(uriRaw?: string, explicitDbName?: string): Promise<boolean> {
    const uri = String(uriRaw ?? process.env.MONGODB_URI ?? '').trim();
    if (!uri) {
      this.configured = false;
      this.connected = false;
      this.dbName = null;
      return false;
    }

    if (!isValidMongoUri(uri)) {
      this.configured = true;
      this.connected = false;
      this.lastError = 'Invalid MONGODB_URI scheme (expected mongodb:// or mongodb+srv://).';
      return false;
    }

    this.configured = true;
    const resolvedDb = resolveMongoDbName(uri, explicitDbName ?? process.env.MONGODB_DB_NAME);

    try {
      const client = new MongoClient(uri, {
        maxPoolSize: 20,
        minPoolSize: 1,
        serverSelectionTimeoutMS: 6000,
        connectTimeoutMS: 6000,
      });
      await client.connect();
      const db = client.db(resolvedDb);
      await db.command({ ping: 1 });

      this.client = client;
      this.db = db;
      this.dbName = resolvedDb;
      this.connected = true;
      this.lastError = undefined;

      await this.ensureIndexes();
      return true;
    } catch (err) {
      this.connected = false;
      this.db = null;
      this.client = null;
      this.dbName = resolvedDb;
      this.lastError = err instanceof Error ? err.message : 'MongoDB connection failed.';
      return false;
    }
  }

  isConnected(): boolean {
    return Boolean(this.connected && this.db);
  }

  getStatus(): MongoDatabaseStatus {
    return {
      engine: this.isConnected() ? 'mongodb' : 'local-fallback',
      configured: this.configured,
      connected: this.isConnected(),
      dbName: this.dbName,
      ...(this.lastError && !this.isConnected() ? { lastError: 'Connection unavailable' } : {}),
    };
  }

  private col<T extends object>(name: string): Collection<T> | null {
    if (!this.db) return null;
    return this.db.collection<T>(name);
  }

  private async ensureIndexes(): Promise<void> {
    if (!this.db) return;
    await Promise.all([
      this.db.collection(MONGO_COLLECTIONS.operators).createIndex({ id: 1 }, { unique: true }),
      this.db.collection(MONGO_COLLECTIONS.resellers).createIndex({ id: 1 }, { unique: true }),
      this.db.collection(MONGO_COLLECTIONS.resellers).createIndex({ email: 1 }, { unique: true }),
      this.db.collection(MONGO_COLLECTIONS.resellers).createIndex({ phone: 1 }),
      this.db.collection(MONGO_COLLECTIONS.customers).createIndex({ id: 1 }, { unique: true }),
      this.db.collection(MONGO_COLLECTIONS.customers).createIndex({ phone: 1 }),
      this.db.collection(MONGO_COLLECTIONS.customers).createIndex({ googleUid: 1 }, { sparse: true }),
      this.db.collection(MONGO_COLLECTIONS.plans).createIndex({ id: 1 }, { unique: true }),
      this.db.collection(MONGO_COLLECTIONS.orders).createIndex({ orderId: 1 }, { unique: true }),
      this.db.collection(MONGO_COLLECTIONS.orders).createIndex({ createdAt: -1 }),
      this.db.collection(MONGO_COLLECTIONS.deviceCheckins).createIndex({ serialNumber: 1 }, { unique: true }),
      this.db.collection(MONGO_COLLECTIONS.authSessions).createIndex({ tokenHash: 1 }, { unique: true }),
      this.db.collection(MONGO_COLLECTIONS.authSessions).createIndex({ userId: 1, role: 1 }),
      this.db
        .collection(MONGO_COLLECTIONS.authSessions)
        .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      this.db.collection(MONGO_COLLECTIONS.authAuditLogs).createIndex({ userId: 1, createdAt: -1 }),
    ]);
  }

  async hydrateAll(): Promise<MongoHydratedSnapshot | null> {
    if (!this.db) return null;

    const now = new Date();
    const [
      ownerAuthDoc,
      operatorDocs,
      resellerDocs,
      customerDocs,
      planDocs,
      orderDocs,
      smsDoc,
      checkinDocs,
      sessionDocs,
    ] = await Promise.all([
      this.col<PersistedOwnerAuthDoc>(MONGO_COLLECTIONS.ownerAuth)!.findOne({ _id: 'platform_owner' }),
      this.col<PersistedOperatorWorkspaceDoc>(MONGO_COLLECTIONS.operators)!.find({}).toArray(),
      this.col<ResellerAccount>(MONGO_COLLECTIONS.resellers)!.find({}).toArray(),
      this.col<CustomerAccount>(MONGO_COLLECTIONS.customers)!.find({}).toArray(),
      this.col<HotspotPlan>(MONGO_COLLECTIONS.plans)!.find({}).sort({ priceTzs: 1 }).toArray(),
      this.col<PersistedOrderDoc>(MONGO_COLLECTIONS.orders)!.find({}).sort({ createdAt: -1 }).limit(500).toArray(),
      this.col<PersistedSmsGatewayDoc>(MONGO_COLLECTIONS.smsGateway)!.findOne({ _id: 'default' }),
      this.col<PersistedDeviceCheckinDoc>(MONGO_COLLECTIONS.deviceCheckins)!.find({}).limit(500).toArray(),
      this.col<AuthSessionDoc>(MONGO_COLLECTIONS.authSessions)!
        .find({ expiresAt: { $gt: now }, revokedAt: null })
        .toArray(),
    ]);

    const activeSessionHashes: MongoHydratedSnapshot['activeSessionHashes'] = [];
    this.activeSessions.clear();
    for (const s of sessionDocs) {
      if (s?.tokenHash && s?.userId && s?.role && s?.expiresAt) {
        const expiresAtMs = new Date(s.expiresAt).getTime();
        if (expiresAtMs > Date.now()) {
          this.activeSessions.set(s.tokenHash, {
            userId: s.userId,
            role: s.role,
            expiresAtMs,
          });
          activeSessionHashes.push({
            tokenHash: s.tokenHash,
            userId: s.userId,
            role: s.role,
            expiresAtMs,
          });
        }
      }
    }

    return {
      ownerAuth: ownerAuthDoc
        ? {
            ownerProfile: ownerAuthDoc.ownerProfile,
            passwordHash: ownerAuthDoc.passwordHash,
            claimedAt: ownerAuthDoc.claimedAt,
          }
        : {},
      operators: operatorDocs.map((d) => stripMongoInternalId(d as unknown as Record<string, unknown>) as unknown as PersistedOperatorWorkspaceDoc),
      resellers: resellerDocs.map((d) => stripMongoInternalId(d as unknown as Record<string, unknown>) as unknown as ResellerAccount),
      customers: customerDocs.map((d) => stripMongoInternalId(d as unknown as Record<string, unknown>) as unknown as CustomerAccount),
      plans: planDocs.map((d) => stripMongoInternalId(d as unknown as Record<string, unknown>) as unknown as HotspotPlan),
      orders: orderDocs.map((d) => stripMongoInternalId(d as unknown as Record<string, unknown>) as unknown as PersistedOrderDoc),
      smsGateway: smsDoc
        ? {
            config: smsDoc.config,
            secretHash: smsDoc.secretHash,
            seenTxRefs: Array.isArray(smsDoc.seenTxRefs) ? smsDoc.seenTxRefs : [],
            logs: Array.isArray(smsDoc.logs) ? smsDoc.logs : [],
          }
        : null,
      deviceCheckins: checkinDocs.map((d) => stripMongoInternalId(d as unknown as Record<string, unknown>) as unknown as PersistedDeviceCheckinDoc),
      activeSessionHashes,
    };
  }

  // ======================== Auth Session Lifecycle (Login & Logout) ========================

  recordLoginSession(params: {
    token: string;
    userId: string;
    role: AuthSessionRole;
    ttlMs: number;
    action?: 'claim' | 'register' | 'login';
    identifier?: string;
  }): void {
    const tokenHash = hashSessionToken(params.token);
    const userId = sanitizeMongoId(params.userId, 128);
    if (!userId) return;

    const now = new Date();
    const expiresAtMs = now.getTime() + Math.max(60_000, params.ttlMs);
    this.revokedTokenHashes.delete(tokenHash);
    this.activeSessions.set(tokenHash, {
      userId,
      role: params.role,
      expiresAtMs,
    });

    if (this.db) {
      const doc: AuthSessionDoc = {
        tokenHash,
        userId,
        role: params.role,
        createdAt: now,
        lastSeenAt: now,
        expiresAt: new Date(expiresAtMs),
        revokedAt: null,
      };
      void this.col<AuthSessionDoc>(MONGO_COLLECTIONS.authSessions)!
        .updateOne({ tokenHash }, { $set: doc }, { upsert: true })
        .catch(() => {});

      const auditDoc: AuthAuditLogDoc = {
        userId,
        role: params.role,
        action: params.action || 'login',
        ...(params.identifier ? { identifier: sanitizeMongoId(params.identifier, 120) } : {}),
        createdAt: now,
      };
      void this.col<AuthAuditLogDoc>(MONGO_COLLECTIONS.authAuditLogs)!
        .insertOne(auditDoc)
        .catch(() => {});
    }
  }

  isSessionTokenValid(token: string, expectedRole: AuthSessionRole, expectedUserId: string): boolean {
    const tokenHash = hashSessionToken(token);
    if (this.revokedTokenHashes.has(tokenHash)) {
      return false;
    }
    const existing = this.activeSessions.get(tokenHash);
    if (!existing) {
      // If MongoDB is connected, require the session to exist in auth_sessions
      if (this.isConnected()) {
        return false;
      }
      return true;
    }
    if (existing.role !== expectedRole || existing.userId !== expectedUserId) {
      return false;
    }
    if (existing.expiresAtMs <= Date.now()) {
      this.activeSessions.delete(tokenHash);
      return false;
    }
    return true;
  }

  revokeLoginSession(params: {
    token?: string;
    userId?: string;
    role: AuthSessionRole;
  }): void {
    const now = new Date();
    const tokenHash = params.token ? hashSessionToken(params.token) : '';
    const cleanUserId = params.userId ? sanitizeMongoId(params.userId, 128) : '';

    if (tokenHash) {
      this.activeSessions.delete(tokenHash);
      this.revokedTokenHashes.add(tokenHash);
      if (this.revokedTokenHashes.size > 5000) {
        const first = this.revokedTokenHashes.values().next().value;
        if (first) this.revokedTokenHashes.delete(first);
      }
    }

    if (this.db) {
      if (tokenHash) {
        void this.col<AuthSessionDoc>(MONGO_COLLECTIONS.authSessions)!
          .deleteOne({ tokenHash })
          .catch(() => {});
      }
      if (cleanUserId) {
        const auditDoc: AuthAuditLogDoc = {
          userId: cleanUserId,
          role: params.role,
          action: 'logout',
          createdAt: now,
        };
        void this.col<AuthAuditLogDoc>(MONGO_COLLECTIONS.authAuditLogs)!
          .insertOne(auditDoc)
          .catch(() => {});
      }
    }
  }

  // ======================== Collection Writers ========================

  saveOwnerAuth(data: { ownerProfile?: OperatorProfile; passwordHash?: string; claimedAt?: string }): void {
    if (!this.db) return;
    const doc: PersistedOwnerAuthDoc = {
      _id: 'platform_owner',
      ownerProfile: data.ownerProfile,
      passwordHash: data.passwordHash,
      claimedAt: data.claimedAt,
      updatedAt: new Date().toISOString(),
    };
    void this.col<PersistedOwnerAuthDoc>(MONGO_COLLECTIONS.ownerAuth)!
      .updateOne({ _id: 'platform_owner' }, { $set: doc }, { upsert: true })
      .catch(() => {});
  }

  saveOperatorWorkspace(id: string, workspace: Omit<PersistedOperatorWorkspaceDoc, 'id' | 'updatedAt'>): void {
    if (!this.db) return;
    const safeId = sanitizeMongoId(id, 64);
    if (!safeId) return;
    const doc: PersistedOperatorWorkspaceDoc = {
      id: safeId,
      profile: workspace.profile,
      subscription: workspace.subscription,
      invoices: workspace.invoices,
      routers: workspace.routers,
      accessPoints: workspace.accessPoints,
      ...(workspace.settings ? { settings: workspace.settings } : {}),
      updatedAt: new Date().toISOString(),
    };
    void this.col<PersistedOperatorWorkspaceDoc>(MONGO_COLLECTIONS.operators)!
      .updateOne({ id: safeId }, { $set: doc }, { upsert: true })
      .catch(() => {});
  }

  saveReseller(account: ResellerAccount): void {
    if (!this.db) return;
    const safeId = sanitizeMongoId(account.id, 64);
    if (!safeId) return;
    void this.col<ResellerAccount>(MONGO_COLLECTIONS.resellers)!
      .updateOne({ id: safeId }, { $set: account }, { upsert: true })
      .catch(() => {});
  }

  saveCustomer(account: CustomerAccount): void {
    if (!this.db) return;
    const safeId = sanitizeMongoId(account.id, 64);
    if (!safeId) return;
    void this.col<CustomerAccount>(MONGO_COLLECTIONS.customers)!
      .updateOne({ id: safeId }, { $set: account }, { upsert: true })
      .catch(() => {});
  }

  replaceAllPlans(plans: HotspotPlan[]): void {
    if (!this.db) return;
    const col = this.col<HotspotPlan>(MONGO_COLLECTIONS.plans)!;
    const keepIds = plans.map((p) => sanitizeMongoId(p.id, 64)).filter(Boolean);
    void (async () => {
      try {
        if (keepIds.length === 0) {
          await col.deleteMany({});
          return;
        }
        await col.deleteMany({ id: { $nin: keepIds } });
        await Promise.all(
          plans.map((p) =>
            col.updateOne({ id: sanitizeMongoId(p.id, 64) }, { $set: p }, { upsert: true })
          )
        );
      } catch {
        // Non-fatal background sync error
      }
    })();
  }

  saveOrder(order: PersistedOrderDoc): void {
    if (!this.db) return;
    const safeOrderId = sanitizeMongoId(order.orderId, 64);
    if (!safeOrderId) return;
    void this.col<PersistedOrderDoc>(MONGO_COLLECTIONS.orders)!
      .updateOne(
        { orderId: safeOrderId },
        { $set: { ...order, orderId: safeOrderId, updatedAt: new Date().toISOString() } },
        { upsert: true }
      )
      .catch(() => {});
  }

  saveSmsGateway(data: {
    config: SmsGatewayConfig;
    secretHash?: string;
    seenTxRefs: string[];
    logs: SmsReceiptRecord[];
  }): void {
    if (!this.db) return;
    const doc: PersistedSmsGatewayDoc = {
      _id: 'default',
      config: data.config,
      secretHash: data.secretHash,
      seenTxRefs: data.seenTxRefs.slice(-500),
      logs: data.logs.slice(0, 80),
      updatedAt: new Date().toISOString(),
    };
    void this.col<PersistedSmsGatewayDoc>(MONGO_COLLECTIONS.smsGateway)!
      .updateOne({ _id: 'default' }, { $set: doc }, { upsert: true })
      .catch(() => {});
  }

  saveDeviceCheckin(record: PersistedDeviceCheckinDoc): void {
    if (!this.db) return;
    const safeSn = sanitizeMongoId(record.serialNumber, 64);
    if (!safeSn) return;
    void this.col<PersistedDeviceCheckinDoc>(MONGO_COLLECTIONS.deviceCheckins)!
      .updateOne({ serialNumber: safeSn }, { $set: { ...record, serialNumber: safeSn } }, { upsert: true })
      .catch(() => {});
  }

  async close(): Promise<void> {
    if (this.client) {
      try {
        await this.client.close();
      } catch {
        // ignore close errors
      }
      this.client = null;
      this.db = null;
      this.connected = false;
    }
  }
}

export const mongoStore = new MongoPersistenceStore();
