import { normalizeTanzanianPhone } from './hotspotEngine';

export type SmsProvider = 'M-Pesa' | 'Mixx by Yas' | 'Airtel Money' | 'Halopesa' | 'Unknown';

export interface SmsGatewayConfig {
  enabled: boolean;
  receiverName: string;
  lipaNamba: string;
  mpesaNumber: string;
  mixxNumber: string;
  airtelNumber: string;
  halopesaNumber: string;
  matchWindowMinutes: number;
}

export interface SmsPaymentInstructions {
  receiverName: string;
  lipaNamba?: string;
  recommendedNumber: string;
  recommendedLabel: string;
  allNumbers: Array<{ provider: string; number: string }>;
  exactAmountTzs: number;
  orderId: string;
}

export interface ParsedMobileMoneySms {
  valid: boolean;
  isIncoming: boolean;
  reason?: string;
  provider: SmsProvider;
  amountTzs: number | null;
  senderPhone: string | null;
  txRef: string | null;
  rawSnippet: string;
}

export interface SmsMatchCandidate {
  orderId: string;
  phone: string;
  amountTzs: number;
  status: 'Pending' | 'Paid' | 'Failed';
  createdAt: string;
}

export interface SmsMatchResult {
  matched: boolean;
  reason: string;
  orderId?: string;
  matchStrategy?: 'phone-and-amount' | 'exact-amount-unique';
}

export interface SmsReceiptRecord {
  id: string;
  receivedAt: string;
  senderHeader: string;
  provider: SmsProvider;
  amountTzs: number | null;
  senderPhoneMasked: string | null;
  txRef: string | null;
  status: 'Matched' | 'Unmatched' | 'Duplicate' | 'Ignored';
  matchedOrderId?: string;
  voucherCode?: string;
  reason: string;
  isTest?: boolean;
}

export const DEFAULT_SMS_GATEWAY_CONFIG: SmsGatewayConfig = {
  enabled: false,
  receiverName: 'BandoLink Wi-Fi',
  lipaNamba: '',
  mpesaNumber: '',
  mixxNumber: '',
  airtelNumber: '',
  halopesaNumber: '',
  matchWindowMinutes: 30,
};

const INCOMING_KEYWORDS = [
  /\bumepokea\b/i,
  /\byou\s+have\s+received\b/i,
  /\breceived\s+(?:tsh|tzs|sh)\b/i,
  /\bmalipo\s+yamepokelewa\b/i,
  /\bpayment\s+received\b/i,
  /\bumeingiziwa\b/i,
];

const OUTGOING_KEYWORDS = [
  /\bumetuma\b/i,
  /\byou\s+have\s+sent\b/i,
  /\bumelipa\b/i,
  /\byou\s+have\s+paid\b/i,
  /\bumetoa\b/i,
  /\bume(?:fanikiwa\s+)?kutoa\b/i,
  /\bwithdrawn\b/i,
  /\btransferred\s+to\b/i,
  /\bpaid\s+to\b/i,
];

export function maskPhoneNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length < 7) return null;
  return `${digits.slice(0, 6)}***${digits.slice(-3)}`;
}

export function detectSmsProvider(rawMessage: string, senderHeader = ''): SmsProvider {
  const combined = `${senderHeader} ${rawMessage}`.toLowerCase();
  if (/\bm-?pesa\b|\bvodacom\b/.test(combined)) return 'M-Pesa';
  if (/\bmixx\b|\btigo\s*pesa\b|\byas\b/.test(combined)) return 'Mixx by Yas';
  if (/\bairtel\s*money\b|\bairtel\b/.test(combined)) return 'Airtel Money';
  if (/\bhalo\s*pesa\b|\bhalotel\b/.test(combined)) return 'Halopesa';
  return 'Unknown';
}

function extractIncomingAmountTzs(message: string): number | null {
  // Prefer amount appearing immediately after incoming verb ("Umepokea Tsh 1,500.00" or "received TZS 1,500")
  const contextualMatch = message.match(
    /(?:umepokea|umeingiziwa|received|yamepokelewa)\s+(?:malipo\s+ya\s+)?(?:tshs?|tzs|sh)\.?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i
  );
  const rawNum =
    contextualMatch?.[1] ||
    message.match(/(?:tshs?|tzs)\.?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i)?.[1];

  if (!rawNum) return null;
  const parsed = Number(rawNum.replace(/,/g, ''));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed);
}

function extractSenderPhone(message: string): string | null {
  // Look for phone right after "kutoka" or "from" first
  const contextual = message.match(
    /(?:kutoka|from)\s+(?:kwa\s+)?(?:\+?255|0)[\s-]?([67]\d{2}[\s-]?\d{3}[\s-]?\d{3})/i
  );
  if (contextual?.[0]) {
    const digitsOnly = contextual[0].replace(/[^\d+]/g, '');
    const normalized = normalizeTanzanianPhone(digitsOnly);
    if (normalized) return normalized;
  }

  // Fallback: any Tanzanian mobile number in message
  const genericMatches = message.match(/(?:\+?255|0)[67]\d{8}/g);
  if (genericMatches) {
    for (const candidate of genericMatches) {
      const normalized = normalizeTanzanianPhone(candidate);
      if (normalized) return normalized;
    }
  }
  return null;
}

function extractTransactionRef(message: string): string | null {
  // 1. Explicit Ref / Kumbukumbu / Muamala ID / Txn ID
  const labeled = message.match(
    /(?:kumbukumbu(?:\s+ya\s+muamala)?|muamala\s*id|txn\s*id|trans(?:action)?\s*id|ref(?:erence)?)\s*[:#-]?\s*([A-Z0-9][A-Z0-9._-]{5,28})/i
  );
  if (labeled?.[1]) {
    return labeled[1].replace(/[.,;]+$/, '').toUpperCase();
  }

  // 2. Leading M-Pesa style reference at start of SMS: "BJL48K92MX Imethibitishwa..." or "BJL48K92MX Confirmed..."
  const leading = message.match(
    /^\s*([A-Z0-9]{8,16})\s+(?:imethibitishwa|confirmed)\b/i
  );
  if (leading?.[1]) {
    return leading[1].toUpperCase();
  }

  // 3. Airtel / Halopesa token pattern like PP261215.1018.A99210 or HP882910234
  const token = message.match(/\b(?:PP|MP|HP|TG)[A-Z0-9.]{6,24}\b/i);
  if (token?.[0]) {
    return token[0].replace(/[.,;]+$/, '').toUpperCase();
  }

  return null;
}

export function parseTanzanianMobileMoneySms(
  rawMessage: string,
  senderHeader = ''
): ParsedMobileMoneySms {
  const cleaned = String(rawMessage || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
  const rawSnippet = cleaned.slice(0, 140);
  const provider = detectSmsProvider(cleaned, senderHeader);

  if (cleaned.length < 15) {
    return {
      valid: false,
      isIncoming: false,
      reason: 'SMS ni fupi mno au haina taarifa za malipo.',
      provider,
      amountTzs: null,
      senderPhone: null,
      txRef: null,
      rawSnippet,
    };
  }

  const hasIncoming = INCOMING_KEYWORDS.some((rx) => rx.test(cleaned));
  const hasOutgoing = OUTGOING_KEYWORDS.some((rx) => rx.test(cleaned));

  if (hasOutgoing && !hasIncoming) {
    return {
      valid: false,
      isIncoming: false,
      reason: 'SMS hii ni ya kutoa/kutuma pesa (outgoing), siyo malipo yaliyopokelewa.',
      provider,
      amountTzs: null,
      senderPhone: null,
      txRef: null,
      rawSnippet,
    };
  }

  if (!hasIncoming) {
    return {
      valid: false,
      isIncoming: false,
      reason: 'SMS haijatambuliwa kama uthibitisho wa kupokea pesa (mfano: Umepokea / You have received).',
      provider,
      amountTzs: null,
      senderPhone: null,
      txRef: null,
      rawSnippet,
    };
  }

  const amountTzs = extractIncomingAmountTzs(cleaned);
  if (!amountTzs || amountTzs < 100) {
    return {
      valid: false,
      isIncoming: true,
      reason: 'Kiasi cha pesa (TZS/Tsh) hakikuweza kusomwa kwenye SMS.',
      provider,
      amountTzs: null,
      senderPhone: extractSenderPhone(cleaned),
      txRef: extractTransactionRef(cleaned),
      rawSnippet,
    };
  }

  const senderPhone = extractSenderPhone(cleaned);
  const txRef = extractTransactionRef(cleaned);

  return {
    valid: true,
    isIncoming: true,
    provider,
    amountTzs,
    senderPhone,
    txRef,
    rawSnippet,
  };
}

export function matchSmsToPendingOrder(
  parsed: ParsedMobileMoneySms,
  orders: SmsMatchCandidate[],
  seenTxRefs: Set<string>,
  nowMs = Date.now(),
  matchWindowMinutes = 30
): SmsMatchResult {
  if (!parsed.valid || !parsed.isIncoming || !parsed.amountTzs) {
    return {
      matched: false,
      reason: parsed.reason || 'SMS si halali kwa kuthibitisha malipo.',
    };
  }

  if (parsed.txRef && seenTxRefs.has(parsed.txRef.toUpperCase())) {
    return {
      matched: false,
      reason: `Muamala ${parsed.txRef} tayari ulishatumika awali (replay imezuiwa).`,
    };
  }

  const maxAgeMs = Math.max(5, Math.min(180, matchWindowMinutes)) * 60 * 1000;
  const freshPending = orders
    .filter((o) => {
      if (o.status !== 'Pending') return false;
      const createdMs = Date.parse(o.createdAt);
      if (!Number.isFinite(createdMs)) return false;
      return nowMs - createdMs <= maxAgeMs && nowMs - createdMs >= -60_000;
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  if (freshPending.length === 0) {
    return {
      matched: false,
      reason: 'Hakuna oda inayosubiri malipo (Pending) ndani ya muda uliowekwa.',
    };
  }

  // Strategy 1: Exact phone match AND sufficient amount (exact preferred)
  if (parsed.senderPhone) {
    const phoneMatches = freshPending.filter(
      (o) => normalizeTanzanianPhone(o.phone) === parsed.senderPhone && parsed.amountTzs! >= o.amountTzs
    );
    const exactAmountPhoneMatch = phoneMatches.find((o) => o.amountTzs === parsed.amountTzs);
    const chosen = exactAmountPhoneMatch || phoneMatches[0];
    if (chosen) {
      return {
        matched: true,
        orderId: chosen.orderId,
        matchStrategy: 'phone-and-amount',
        reason: `Imelinganishwa kwa namba ya mteja na kiasi (TZS ${parsed.amountTzs}).`,
      };
    }
  }

  // Strategy 2: Lipa Namba / masked phone fallback — only if EXACT amount matches a SINGLE unique recent pending order
  const exactAmountMatches = freshPending.filter((o) => o.amountTzs === parsed.amountTzs);
  if (exactAmountMatches.length === 1) {
    return {
      matched: true,
      orderId: exactAmountMatches[0].orderId,
      matchStrategy: 'exact-amount-unique',
      reason: `Imelinganishwa kwa kiasi halisi (TZS ${parsed.amountTzs}) kwenye oda pekee inayosubiri.`,
    };
  }

  if (exactAmountMatches.length > 1) {
    return {
      matched: false,
      reason: `Kuna oda ${exactAmountMatches.length} zinazosubiri kiasi cha TZS ${parsed.amountTzs} na namba ya mtumaji haikulingana. Thibitisha kwa mkono.`,
    };
  }

  return {
    matched: false,
    reason: `Hakuna oda inayosubiri inayolingana na TZS ${parsed.amountTzs}${parsed.senderPhone ? ` au namba ${maskPhoneNumber(parsed.senderPhone)}` : ''}.`,
  };
}

export function sanitizeSmsGatewayConfig(
  input: Partial<SmsGatewayConfig> | undefined,
  existing: SmsGatewayConfig = DEFAULT_SMS_GATEWAY_CONFIG
): SmsGatewayConfig {
  const cleanPhoneOrShortcode = (val: unknown, fallback: string): string => {
    if (val === undefined) return fallback;
    return String(val || '')
      .replace(/[^\d+\s-]/g, '')
      .trim()
      .slice(0, 24);
  };

  const rawWindow =
    input?.matchWindowMinutes !== undefined
      ? Number(input.matchWindowMinutes)
      : existing.matchWindowMinutes;
  const matchWindowMinutes =
    Number.isFinite(rawWindow) && rawWindow >= 5 && rawWindow <= 180
      ? Math.round(rawWindow)
      : existing.matchWindowMinutes || 30;

  return {
    enabled: input?.enabled !== undefined ? Boolean(input.enabled) : existing.enabled,
    receiverName:
      input?.receiverName !== undefined
        ? String(input.receiverName || '').trim().slice(0, 60) || 'BandoLink Wi-Fi'
        : existing.receiverName,
    lipaNamba: cleanPhoneOrShortcode(input?.lipaNamba, existing.lipaNamba),
    mpesaNumber: cleanPhoneOrShortcode(input?.mpesaNumber, existing.mpesaNumber),
    mixxNumber: cleanPhoneOrShortcode(input?.mixxNumber, existing.mixxNumber),
    airtelNumber: cleanPhoneOrShortcode(input?.airtelNumber, existing.airtelNumber),
    halopesaNumber: cleanPhoneOrShortcode(input?.halopesaNumber, existing.halopesaNumber),
    matchWindowMinutes,
  };
}

export function hasAnyReceivingNumber(config: SmsGatewayConfig): boolean {
  return Boolean(
    config.lipaNamba ||
      config.mpesaNumber ||
      config.mixxNumber ||
      config.airtelNumber ||
      config.halopesaNumber
  );
}

export function buildSmsPaymentInstructions(
  config: SmsGatewayConfig,
  customerProvider: string,
  exactAmountTzs: number,
  orderId: string
): SmsPaymentInstructions {
  const allNumbers: Array<{ provider: string; number: string }> = [];
  if (config.lipaNamba) allNumbers.push({ provider: 'Lipa Namba', number: config.lipaNamba });
  if (config.mpesaNumber) allNumbers.push({ provider: 'M-Pesa', number: config.mpesaNumber });
  if (config.mixxNumber) allNumbers.push({ provider: 'Mixx by Yas', number: config.mixxNumber });
  if (config.airtelNumber) allNumbers.push({ provider: 'Airtel Money', number: config.airtelNumber });
  if (config.halopesaNumber) allNumbers.push({ provider: 'Halopesa', number: config.halopesaNumber });

  // Match customer's provider first, else Lipa Namba, else first available number
  const providerKey = customerProvider.toLowerCase();
  let chosen =
    allNumbers.find((item) => item.provider.toLowerCase() === providerKey) ||
    allNumbers.find((item) => item.provider === 'Lipa Namba') ||
    allNumbers[0];

  if (!chosen) {
    chosen = { provider: 'Simu', number: '' };
  }

  return {
    receiverName: config.receiverName || 'BandoLink Wi-Fi',
    lipaNamba: config.lipaNamba || undefined,
    recommendedNumber: chosen.number,
    recommendedLabel: chosen.provider,
    allNumbers,
    exactAmountTzs,
    orderId,
  };
}
