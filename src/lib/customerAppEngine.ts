import { detectMobileProvider, formatTzs, normalizeTanzanianPhone } from './hotspotEngine';
import type {
  CustomerAccount,
  CustomerOrderRecord,
  CustomerSessionRecord,
  PaymentProvider,
} from './types';

export interface CustomerRegistrationInput {
  fullName: string;
  phone: string;
  pin: string;
  email?: string;
}

export interface CustomerValidationResult {
  ok: boolean;
  error?: string;
  normalizedPhone?: string;
  provider?: PaymentProvider;
}

export function validateCustomerPin(pin: string): boolean {
  return /^\d{4}$/.test(String(pin || '').trim());
}

/**
 * Deterministic lightweight PIN hash shared between client and Express API
 * so customer PINs are not stored in plaintext in local JSON or storage.
 */
export function hashCustomerPin(pin: string, phone: string): string {
  const cleanPhone = normalizeTanzanianPhone(phone) || String(phone || '').trim();
  const input = `bandolink-mteja-v1:${cleanPhone}:${String(pin || '').trim()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((h1 >>> 16) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `pinv1_${part1}${part2}`;
}

export function verifyCustomerPin(pin: string, phone: string, storedHash?: string): boolean {
  if (!storedHash) return false;
  if (!validateCustomerPin(pin)) return false;
  return hashCustomerPin(pin, phone) === storedHash;
}

export function validateCustomerRegistration(
  input: CustomerRegistrationInput,
  lang: 'sw' | 'en' = 'sw'
): CustomerValidationResult {
  const cleanName = String(input.fullName || '').trim();
  if (cleanName.length < 2) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Enter your full name (at least 2 characters).'
          : 'Weka jina lako kamili (angalau herufi 2).',
    };
  }

  const normalizedPhone = normalizeTanzanianPhone(String(input.phone || ''));
  if (!normalizedPhone) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Enter a valid Tanzanian phone number (e.g. 0754123456 or 255754123456).'
          : 'Weka namba sahihi ya simu ya Tanzania (mfano: 0754123456 au 255754123456).',
    };
  }

  if (!validateCustomerPin(input.pin)) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Create a 4-digit PIN (numbers only, e.g. 1234).'
          : 'Weka PIN yenye tarakimu 4 za namba pekee (mfano: 1234).',
    };
  }

  const cleanEmail = String(input.email || '').trim();
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Enter a valid email address or leave it blank.'
          : 'Weka barua pepe sahihi au iache wazi.',
    };
  }

  return {
    ok: true,
    normalizedPhone,
    provider: detectMobileProvider(normalizedPhone),
  };
}

export function findCustomerByPhone(
  customers: CustomerAccount[],
  rawPhone: string
): CustomerAccount | null {
  const normalized = normalizeTanzanianPhone(rawPhone);
  const fallback = String(rawPhone || '').trim().toLowerCase();
  if (!normalized && !fallback) return null;

  for (const item of customers) {
    const itemNorm = normalizeTanzanianPhone(item.phone);
    if (normalized && itemNorm && itemNorm === normalized) {
      return item;
    }
    if (fallback && item.email && item.email.trim().toLowerCase() === fallback) {
      return item;
    }
  }
  return null;
}

export function isCustomerSessionActive(
  session: CustomerSessionRecord | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!session) return false;
  if (session.status !== 'Connected') return false;
  const exp = new Date(session.expiresAt).getTime();
  return Number.isFinite(exp) && exp > nowMs;
}

export function formatCountdownHms(expiresAtIso: string, nowMs: number = Date.now()): string {
  const exp = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(exp)) return '00:00:00';
  const remainingSec = Math.max(0, Math.floor((exp - nowMs) / 1000));
  if (remainingSec <= 0) return '00:00:00';

  const days = Math.floor(remainingSec / 86400);
  const hours = Math.floor((remainingSec % 86400) / 3600);
  const minutes = Math.floor((remainingSec % 3600) / 60);
  const seconds = remainingSec % 60;

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (days > 0) {
    return `${days}d ${hh}:${mm}:${ss}`;
  }
  return `${hh}:${mm}:${ss}`;
}

export interface CustomerStatsSummary {
  totalSpentTzs: number;
  paidOrderCount: number;
  savedVoucherCount: number;
  hasActiveSession: boolean;
  remainingMs: number;
}

export function computeCustomerStats(
  account: CustomerAccount | null | undefined,
  nowMs: number = Date.now()
): CustomerStatsSummary {
  if (!account) {
    return {
      totalSpentTzs: 0,
      paidOrderCount: 0,
      savedVoucherCount: 0,
      hasActiveSession: false,
      remainingMs: 0,
    };
  }

  const paidOrders = account.orders.filter((o) => o.status === 'Paid');
  const totalSpentTzs = paidOrders.reduce((acc, o) => acc + (Number(o.amountTzs) || 0), 0);
  const active = isCustomerSessionActive(account.activeSession, nowMs);
  const remainingMs =
    active && account.activeSession
      ? Math.max(0, new Date(account.activeSession.expiresAt).getTime() - nowMs)
      : 0;

  return {
    totalSpentTzs,
    paidOrderCount: paidOrders.length,
    savedVoucherCount: account.vouchers.length,
    hasActiveSession: active,
    remainingMs,
  };
}

export function buildCustomerReceiptText(
  order: CustomerOrderRecord,
  businessName: string,
  lang: 'sw' | 'en' = 'sw'
): string {
  const title = lang === 'en' ? 'WI-FI BUNDLE RECEIPT' : 'RISITI YA BANDO LA WI-FI';
  const lines = [
    `${businessName || 'BandoLink.net'} — ${title}`,
    `Order ID: ${order.orderId}`,
    `${lang === 'en' ? 'Bundle' : 'Kifurushi'}: ${order.planName} (${order.durationLabel})`,
    `${lang === 'en' ? 'Speed' : 'Kasi'}: ${order.speedLimit}`,
    `${lang === 'en' ? 'Amount' : 'Kiasi'}: ${formatTzs(order.amountTzs)}`,
    `${lang === 'en' ? 'Payment' : 'Malipo'}: ${order.provider} (${order.phone})`,
    `${lang === 'en' ? 'Voucher' : 'Vocha'}: ${order.voucherCode || '-'}`,
    `${lang === 'en' ? 'Status' : 'Hali'}: ${order.status}`,
    `${lang === 'en' ? 'Date' : 'Tarehe'}: ${new Date(order.createdAt).toLocaleString()}`,
  ];
  return lines.join('\n');
}

export function sanitizeCustomerAccountForClient(account: CustomerAccount): CustomerAccount {
  const { pinHash: _omitted, ...safe } = account;
  return { ...safe };
}

export function createDemoCustomerAccount(wifiSsid: string = 'BandoLink-WiFi'): CustomerAccount {
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + 23 * 60 * 60 * 1000).toISOString();
  const phone = '255754112233';
  return {
    id: 'cust_demo_mteja',
    fullName: 'Neema Mteja',
    phone,
    email: 'neema@example.tz',
    authMethod: 'phone-pin',
    pinHash: hashCustomerPin('1234', phone),
    preferredProvider: 'M-Pesa',
    orders: [
      {
        id: 'cord_demo_1',
        orderId: 'BLDEMO24H1',
        planId: 'plan-24h',
        planName: 'Saa 24 — Siku Nzima',
        durationLabel: 'Saa 24',
        speedLimit: '6M/6M',
        amountTzs: 1000,
        phone,
        provider: 'M-Pesa',
        status: 'Paid',
        voucherCode: 'BL-24HR-9042',
        createdAt: nowIso,
      },
    ],
    vouchers: [
      {
        code: 'BL-24HR-9042',
        planName: 'Saa 24 — Siku Nzima',
        speedLimit: '6M/6M',
        durationMinutes: 1440,
        status: 'Used',
        savedAt: nowIso,
        expiresAt: expiresIso,
      },
    ],
    activeSession: {
      id: 'csess_demo_1',
      voucherCode: 'BL-24HR-9042',
      planName: 'Saa 24 — Siku Nzima',
      speedLimit: '6M/6M',
      clientIp: '10.5.50.84',
      clientMac: '8C:AE:4C:91:20:4F',
      hotspotSsid: wifiSsid,
      routerName: 'BandoLink-Gateway-01',
      status: 'Connected',
      startedAt: nowIso,
      expiresAt: expiresIso,
    },
    supportMessages: [],
    joinedAt: nowIso,
    lastLoginAt: nowIso,
    updatedAt: nowIso,
  };
}
