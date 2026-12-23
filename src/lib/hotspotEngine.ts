import type {
  AccessPoint,
  ApVendor,
  GatewayDeviceType,
  HotspotPlan,
  HotspotSession,
  IdentifiedDeviceResult,
  LeadRequest,
  MikrotikRouter,
  OnboardingStage,
  OperatorProfile,
  OperatorSubscription,
  PaymentOrder,
  PaymentProvider,
  PortalSettings,
  PppoeSubscriber,
  SerialHardwareHint,
  StaffMember,
  SubscriptionStatus,
  SubscriptionTier,
  SupportTicket,
  Voucher,
} from './types';

export const VOUCHER_CODE_REGEX = /^[A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9]$/;
export const ID_REGEX = /^[a-zA-Z0-9_-]{2,64}$/;
export const MAC_REGEX = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;
export const SERIAL_NUMBER_REGEX = /^[A-Z0-9][A-Z0-9-]{2,62}[A-Z0-9]$/;

export const GATEWAY_DEVICE_TYPES: GatewayDeviceType[] = [
  'MikroTik RouterOS',
  'OpenWrt / CoovaChilli',
  'pfSense / OPNsense',
  'Ubiquiti Gateway',
  'TP-Link Omada Gateway',
  'Ruijie Gateway',
  'Generic RADIUS NAS',
];

export function isValidVoucherCode(value: string): boolean {
  return typeof value === 'string' && VOUCHER_CODE_REGEX.test(value.trim().toUpperCase());
}

export function normalizeSerialNumber(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function isValidSerialNumber(raw: string): boolean {
  const normalized = normalizeSerialNumber(raw);
  return SERIAL_NUMBER_REGEX.test(normalized);
}

export function detectHardwareBySerialPrefix(rawSerial: string): SerialHardwareHint {
  const serialNumber = normalizeSerialNumber(rawSerial);

  if (/^(OWRT|CHILLI|GL-|GLMT)/i.test(serialNumber)) {
    return {
      serialNumber,
      detectedVendor: 'OpenWrt / CoovaChilli',
      suggestedDeviceType: 'OpenWrt / CoovaChilli',
      suggestedApVendor: 'OpenWrt AP',
      confidence: 'prefix',
      summary: 'Imetambuliwa kama kifaa cha OpenWrt / CoovaChilli Hotspot Gateway.',
    };
  }
  if (/^(PF|OPN|NETGATE)/i.test(serialNumber)) {
    return {
      serialNumber,
      detectedVendor: 'pfSense / OPNsense',
      suggestedDeviceType: 'pfSense / OPNsense',
      suggestedApVendor: 'Other',
      confidence: 'prefix',
      summary: 'Imetambuliwa kama Firewall/Gateway ya pfSense au OPNsense Captive Portal.',
    };
  }
  if (/^(UB|U6|U7|UAP|UDM|ERX|ER-|74ACB9|F09FC2|68D79A)/i.test(serialNumber)) {
    return {
      serialNumber,
      detectedVendor: 'Ubiquiti UniFi / EdgeOS',
      suggestedDeviceType: 'Ubiquiti Gateway',
      suggestedApVendor: 'Ubiquiti UniFi',
      confidence: 'prefix',
      summary: 'Imetambuliwa kama kifaa cha Ubiquiti (UniFi / EdgeRouter) chenye External Captive Portal.',
    };
  }
  if (/^(EAP|TL-|OMADA|21\d{8,}|22\d{8,}|23\d{8,}|24\d{8,})/i.test(serialNumber)) {
    return {
      serialNumber,
      detectedVendor: 'TP-Link Omada',
      suggestedDeviceType: 'TP-Link Omada Gateway',
      suggestedApVendor: 'TP-Link Omada',
      confidence: 'prefix',
      summary: 'Imetambuliwa kama kifaa cha TP-Link Omada (Gateway au EAP Captive Portal).',
    };
  }
  if (/^(G1|M1|RG-|REYEE|RUIJIE)/i.test(serialNumber)) {
    return {
      serialNumber,
      detectedVendor: 'Ruijie / Reyee',
      suggestedDeviceType: 'Ruijie Gateway',
      suggestedApVendor: 'Ruijie Reyee',
      confidence: 'prefix',
      summary: 'Imetambuliwa kama kifaa cha Ruijie / Reyee chenye msaada wa Cloud/External Captive Portal.',
    };
  }
  if (/^(GWN)/i.test(serialNumber)) {
    return {
      serialNumber,
      detectedVendor: 'Grandstream GWN',
      suggestedDeviceType: 'Generic RADIUS NAS',
      suggestedApVendor: 'Grandstream GWN',
      confidence: 'prefix',
      summary: 'Imetambuliwa kama Grandstream GWN Access Point yenye Captive Portal.',
    };
  }
  if (/^(WF|XV|E410|CNM|CAMB)/i.test(serialNumber)) {
    return {
      serialNumber,
      detectedVendor: 'Cambium Networks',
      suggestedDeviceType: 'Generic RADIUS NAS',
      suggestedApVendor: 'Cambium',
      confidence: 'prefix',
      summary: 'Imetambuliwa kama Cambium cnPilot / cnMaestro Access Point.',
    };
  }
  if (/^(Q2|Q3|MR|ARUBA|MERAKI)/i.test(serialNumber)) {
    return {
      serialNumber,
      detectedVendor: 'Aruba / Cisco Meraki',
      suggestedDeviceType: 'Generic RADIUS NAS',
      suggestedApVendor: 'Aruba / Cisco Meraki',
      confidence: 'prefix',
      summary: 'Imetambuliwa kama Aruba Instant On au Cisco Meraki Splash Portal AP.',
    };
  }
  if (
    /^(HE|H9|H8|H7|D7|D8|E4|E7|F2|F3|C8|B7|A7|MT|RB|CCR|HAP|HEX|CAP)/i.test(serialNumber) ||
    /^[0-9A-F]{11,12}$/.test(serialNumber)
  ) {
    return {
      serialNumber,
      detectedVendor: 'MikroTik RouterBOARD',
      suggestedDeviceType: 'MikroTik RouterOS',
      suggestedApVendor: 'MikroTik cAP/wAP',
      confidence: 'prefix',
      summary: 'Imetambuliwa kama MikroTik RouterBOARD (RouterOS v6/v7) kwa muundo wa Serial Number.',
    };
  }

  return {
    serialNumber,
    detectedVendor: 'Generic Captive Portal / RADIUS Device',
    suggestedDeviceType: 'Generic RADIUS NAS',
    suggestedApVendor: 'Other',
    confidence: 'generic',
    summary: 'Serial Number halali — inafanya kazi na kifaa chochote kinachounga mkono RADIUS na External Captive Portal.',
  };
}

export function identifyDeviceBySerial(
  rawSerial: string,
  routers: MikrotikRouter[],
  accessPoints: AccessPoint[]
): IdentifiedDeviceResult {
  const normalized = normalizeSerialNumber(rawSerial);
  const compact = normalized.replace(/-/g, '');
  const hardwareHint = detectHardwareBySerialPrefix(normalized);

  if (normalized) {
    const matchedRouter = routers.find((r) => {
      const candidate = normalizeSerialNumber(r.serialNumber || '');
      return candidate === normalized || (compact.length >= 4 && candidate.replace(/-/g, '') === compact);
    });
    if (matchedRouter) {
      return {
        found: true,
        kind: 'router',
        serialNumber: matchedRouter.serialNumber,
        router: matchedRouter,
        hardwareHint: {
          ...hardwareHint,
          detectedVendor: matchedRouter.deviceType || 'MikroTik RouterOS',
          confidence: 'exact',
          summary: `Kifaa kimesajiliwa: ${matchedRouter.name} (${matchedRouter.location}).`,
        },
      };
    }

    const matchedAp = accessPoints.find((ap) => {
      const candidate = normalizeSerialNumber(ap.serialNumber || '');
      return candidate === normalized || (compact.length >= 4 && candidate.replace(/-/g, '') === compact);
    });
    if (matchedAp) {
      return {
        found: true,
        kind: 'accessPoint',
        serialNumber: matchedAp.serialNumber || normalized,
        accessPoint: matchedAp,
        hardwareHint: {
          ...hardwareHint,
          detectedVendor: matchedAp.vendor,
          confidence: 'exact',
          summary: `Access Point imesajiliwa: ${matchedAp.name} (${matchedAp.portalMode || 'Bridge Behind Gateway'}).`,
        },
      };
    }
  }

  return {
    found: false,
    kind: 'unregistered',
    serialNumber: normalized,
    hardwareHint,
  };
}

export function formatTzs(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `TZS ${safe.toLocaleString('en-US')}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `Dakika ${minutes}`;
  if (minutes === 60) return 'Saa 1';
  if (minutes < 1440) {
    const hrs = Math.round((minutes / 60) * 10) / 10;
    return `Masaa ${hrs}`;
  }
  const days = Math.round(minutes / 1440);
  if (days === 1) return 'Siku 1 (Saa 24)';
  if (days === 7) return 'Wiki 1 (Siku 7)';
  if (days === 30) return 'Mwezi 1 (Siku 30)';
  return `Siku ${days}`;
}

export function normalizeTanzanianPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (/^0[67]\d{8}$/.test(digits)) {
    return `255${digits.slice(1)}`;
  }
  if (/^255[67]\d{8}$/.test(digits)) {
    return digits;
  }
  return null;
}

export function detectMobileProvider(phone: string): PaymentProvider {
  const normalized = normalizeTanzanianPhone(phone);
  if (!normalized) return 'M-Pesa';
  const prefix = normalized.slice(3, 5);
  if (['74', '75', '76'].includes(prefix)) return 'M-Pesa';
  if (['71', '65', '67'].includes(prefix)) return 'Mixx by Yas';
  if (['78', '68', '69'].includes(prefix)) return 'Airtel Money';
  if (['62'].includes(prefix)) return 'Halopesa';
  return 'M-Pesa';
}

export function generateVoucherCode(prefix = 'BL'): string {
  const cleanPrefix =
    prefix
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6) || 'BL';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const segment = (len: number) => {
    let out = '';
    for (let i = 0; i < len; i += 1) {
      out += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return out;
  };
  return `${cleanPrefix}-${segment(4)}-${segment(4)}`;
}

export function generateOrderId(): string {
  const hex = 'ABCDEF0123456789';
  let suffix = '';
  for (let i = 0; i < 12; i += 1) {
    suffix += hex[Math.floor(Math.random() * hex.length)];
  }
  return `BL${suffix}`;
}

export function generateVoucherBatch(params: {
  prefix: string;
  count: number;
  plan: HotspotPlan;
  ownerId: string;
  existingCodes?: Set<string>;
}): Voucher[] {
  const clamped = Math.max(1, Math.min(100, Math.floor(params.count)));
  const seen = new Set(params.existingCodes ?? []);
  const now = new Date().toISOString();
  const created: Voucher[] = [];

  let guard = 0;
  while (created.length < clamped && guard < clamped * 20) {
    guard += 1;
    const code = generateVoucherCode(params.prefix);
    if (seen.has(code)) continue;
    seen.add(code);
    created.push({
      id: `vch_${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      code,
      planId: params.plan.id,
      planName: params.plan.name,
      priceTzs: params.plan.priceTzs,
      durationMinutes: params.plan.durationMinutes,
      speedLimit: params.plan.speedLimit,
      status: 'Active',
      expiresAt: 'Huanza anapoingia',
      ownerId: params.ownerId,
      createdAt: now,
      updatedAt: now,
    });
  }
  return created;
}

export function calculateRevenueMetrics(
  orders: PaymentOrder[],
  vouchers: Voucher[],
  sessions: HotspotSession[]
) {
  const paidOrders = orders.filter((o) => o.status === 'Paid');
  const totalRevenueTzs = paidOrders.reduce((sum, o) => sum + o.amountTzs, 0);
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const todayRevenueTzs = paidOrders
    .filter((o) => o.createdAt.startsWith(todayPrefix))
    .reduce((sum, o) => sum + o.amountTzs, 0);

  const activeVouchers = vouchers.filter((v) => v.status === 'Active').length;
  const usedVouchers = vouchers.filter((v) => v.status === 'Used').length;
  const connectedSessions = sessions.filter((s) => s.status === 'Connected').length;

  const byProvider: Record<string, { count: number; totalTzs: number }> = {};
  for (const order of paidOrders) {
    if (!byProvider[order.provider]) {
      byProvider[order.provider] = { count: 0, totalTzs: 0 };
    }
    byProvider[order.provider].count += 1;
    byProvider[order.provider].totalTzs += order.amountTzs;
  }

  return {
    totalRevenueTzs,
    todayRevenueTzs,
    paidOrdersCount: paidOrders.length,
    pendingOrdersCount: orders.filter((o) => o.status === 'Pending').length,
    activeVouchers,
    usedVouchers,
    connectedSessions,
    byProvider,
  };
}

export function buildDailyRevenueSeries(orders: PaymentOrder[], days = 7) {
  const result: Array<{ label: string; isoDate: string; revenueTzs: number; orders: number }> = [];
  const now = new Date();
  const dayNames = ['Jpi', 'Jtt', 'Jnn', 'Jtn', 'Alh', 'Ijm', 'Jms'];

  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const isoDate = d.toISOString().slice(0, 10);
    const label = `${dayNames[d.getDay()]} ${d.getDate()}`;
    const matching = orders.filter((o) => o.status === 'Paid' && o.createdAt.startsWith(isoDate));
    result.push({
      label,
      isoDate,
      revenueTzs: matching.reduce((sum, o) => sum + o.amountTzs, 0),
      orders: matching.length,
    });
  }
  return result;
}

function sanitizeRscString(input: string): string {
  return input.replace(/["\\\r\n`$]/g, '').trim();
}

export function generateGatewayConfig(params: {
  router: MikrotikRouter;
  settings: PortalSettings;
  plans: HotspotPlan[];
  portalOrigin: string;
  radiusSecret?: string;
  resellerId?: string;
}): string {
  const { router, settings, plans, portalOrigin, resellerId } = params;
  const deviceType: GatewayDeviceType = router.deviceType || 'MikroTik RouterOS';
  const serial = sanitizeRscString(normalizeSerialNumber(router.serialNumber || router.id));
  const secret = sanitizeRscString(params.radiusSecret || 'BADILISHA_RADIUS_SECRET_16_CHARS');
  const iface = sanitizeRscString(router.hotspotInterface || 'bridge-hotspot');
  const subnet = sanitizeRscString(router.hotspotSubnet || '10.5.50.0/24');
  const gatewayIp = subnet.split('/')[0].replace(/\.\d+$/, '.1');
  const poolBase = subnet.split('/')[0].replace(/\.\d+$/, '');
  const radiusHost = sanitizeRscString(settings.radiusHost || 'radius.bandolink.net');
  const loginHost = sanitizeRscString(
    router.captiveLoginUrl.replace(/^https?:\/\//, '').split('/')[0] || 'hotspot.bandolink.net'
  );
  const portalBase = portalOrigin.replace(/\/+$/, '') || 'https://bandolink.net';
  const portalDomain = sanitizeRscString(portalBase.replace(/^https?:\/\//, '').split('/')[0] || 'bandolink.net');
  const cleanResellerId = resellerId ? sanitizeRscString(resellerId) : '';
  const portalWithSerial = cleanResellerId
    ? `${portalBase}/portal?reseller=${encodeURIComponent(cleanResellerId)}&sn=${serial}`
    : `${portalBase}/portal?sn=${serial}`;

  if (deviceType === 'OpenWrt / CoovaChilli') {
    return `# ============================================================================
# BandoLink.net — OpenWrt / CoovaChilli Captive Portal Auto-Config
# Device: ${sanitizeRscString(router.name)} | Serial Number (NAS-ID): ${serial}
# ============================================================================

# 1. Weka kwenye /etc/chilli/config
HS_WANIF=eth0
HS_LANIF=${iface}
HS_NETWORK=${subnet.split('/')[0]}
HS_NETMASK=255.255.255.0
HS_UAMLISTEN=${gatewayIp}
HS_UAMPORT=3990
HS_DNS1=8.8.8.8
HS_DNS2=1.1.1.1

# 2. Utambulisho wa Kifaa kwa Serial Number & RADIUS
HS_NASID="${serial}"
HS_RADIUS="${radiusHost}"
HS_RADIUS2="${radiusHost}"
HS_RADAUTH=${settings.radiusAuthPort}
HS_RADACCT=${settings.radiusAcctPort}
HS_RADSECRET="${secret}"
HS_COAPORT=3799

# 3. External Captive Portal & Walled Garden ya BandoLink.net
HS_UAMFORMAT="${portalWithSerial}"
HS_UAMHOMEPAGE="${portalWithSerial}"
HS_UAMSECRET="${secret}"
HS_UAMDOMAINS="bandolink.net,.bandolink.net,${portalDomain},.selcommobile.com,.googleapis.com"

# 4. Utambuzi wa Kiotomatiki wa Serial Number (Cron kila dakika 5)
# */5 * * * * curl -fsS "${portalBase}/api/devices/checkin?sn=${serial}&vendor=openwrt" >/dev/null 2>&1
`;
  }

  if (deviceType === 'pfSense / OPNsense') {
    return `# ============================================================================
# BandoLink.net — pfSense / OPNsense Captive Portal + RADIUS Configuration
# Device: ${sanitizeRscString(router.name)} | Serial Number (NAS-ID): ${serial}
# ============================================================================

[1. Services > Captive Portal > Zone: bandolink_${serial.toLowerCase()}]
- Interfaces: ${iface} (${subnet})
- Idle timeout: 15 minutes
- Pre-authentication redirect URL: ${portalWithSerial}
- Authentication method: RADIUS Authentication

[2. RADIUS Server Settings]
- Primary RADIUS Server: ${radiusHost}
- Authentication Port: ${settings.radiusAuthPort}
- Accounting Port: ${settings.radiusAcctPort}
- Shared Secret: ${secret}
- RADIUS NAS Identifier (Serial Number): ${serial}
- RADIUS Accounting Updates: Interim (every 5 minutes)
- Enable RFC 5176 CoA / Disconnect Port: 3799

[3. Allowed Hostnames (Walled Garden)]
- bandolink.net
- *.bandolink.net
- ${portalDomain}
- *.selcommobile.com

[4. Serial Number Heartbeat Check-In]
- URL: ${portalBase}/api/devices/checkin?sn=${serial}&vendor=pfsense
`;
  }

  if (deviceType !== 'MikroTik RouterOS') {
    return `# ============================================================================
# BandoLink.net — Universal Captive Portal & RADIUS Profile (${deviceType})
# Device: ${sanitizeRscString(router.name)} | Serial Number (NAS-ID): ${serial}
# ============================================================================

[Utambulisho wa Kifaa (Device Identity)]
- Device Type: ${deviceType}
- Serial Number / NAS-Identifier: ${serial}
- Location: ${sanitizeRscString(router.location)}
- Hotspot Interface / VLAN: ${iface} (${subnet})

[RADIUS Authentication & Accounting]
- RADIUS Server Host: ${radiusHost}
- Auth Port (UDP): ${settings.radiusAuthPort}
- Accounting Port (UDP): ${settings.radiusAcctPort}
- CoA / Disconnect Port (UDP): 3799
- Shared Secret: ${secret}
- NAS-Identifier: ${serial}

[External Captive Portal (WISPr / Redirect)]
- Portal Login URL: ${portalWithSerial}&mac=$CLIENT_MAC&ip=$CLIENT_IP
- Walled Garden / Pre-Auth Allowlist:
    bandolink.net
    *.bandolink.net
    ${portalDomain}
    *.selcommobile.com

[Live Device Check-In Endpoint]
- GET/POST ${portalBase}/api/devices/checkin?sn=${serial}&vendor=${encodeURIComponent(deviceType)}
`;
  }

  const isV7 = router.routerOsVersion === 'v7';

  const profileLines = plans
    .filter((p) => p.active && p.serviceType !== 'PPPoE')
    .map((p) => {
      const safeName = sanitizeRscString(p.id);
      const safeRate = formatMikrotikRateLimit(p);
      const sessionSec = p.durationMinutes * 60;
      const fupComment =
        p.fupLimitGb && p.fupLimitGb > 0
          ? ` comment="FUP ${p.fupLimitGb}GB -> ${sanitizeRscString(p.fupThrottleSpeed || '2M/2M')}"`
          : '';
      return `/ip hotspot user profile add name="${safeName}" rate-limit="${safeRate}" shared-users=${p.maxDevices} session-timeout=${sessionSec}s keepalive-timeout=2m status-autorefresh=1m${fupComment}`;
    })
    .join('\n');

  return `# ============================================================================
# BandoLink.net Hotspot Billing — MikroTik RouterOS ${router.routerOsVersion.toUpperCase()} Auto-Config
# Router: ${sanitizeRscString(router.name)} (${sanitizeRscString(router.location)})
# Serial Number (NAS-Identifier): ${serial}
# ============================================================================

# 0. Weka Utambulisho wa Router kwa Serial Number (Inafanya kazi kwenye MikroTik yoyote)
/system identity set name="${serial}"

# 1. Unda Bridge ya Hotspot kwa Access Points zote
/interface bridge add name="${iface}" comment="BandoLink.net Hotspot Bridge (${serial})"
/ip address add address=${gatewayIp}/24 interface="${iface}" comment="BandoLink.net Gateway"

# 2. DHCP Pool & Server kwa Wateja wa Wi-Fi
/ip pool add name="bandolink-pool" ranges=${poolBase}.10-${poolBase}.250
/ip dhcp-server add name="bandolink-dhcp" interface="${iface}" address-pool="bandolink-pool" lease-time=1h disabled=no
/ip dhcp-server network add address=${subnet} gateway=${gatewayIp} dns-server=8.8.8.8,1.1.1.1

# 3. Profile ya Hotspot & Captive Portal (${loginHost})
/ip hotspot profile add name="bandolink-prof" hotspot-address=${gatewayIp} dns-name="${loginHost}" html-directory="hotspot" login-by=http-chap,http-pap,cookie use-radius=yes radius-accounting=yes radius-interim-update=5m
/ip hotspot add name="bandolink-hotspot" interface="${iface}" address-pool="bandolink-pool" profile="bandolink-prof" disabled=no

# 4. Muunganisho wa RADIUS (Auth ${settings.radiusAuthPort} / Acct ${settings.radiusAcctPort} · SN: ${serial})
/radius add service=hotspot address=${radiusHost} secret="${secret}" authentication-port=${settings.radiusAuthPort} accounting-port=${settings.radiusAcctPort} timeout=3000ms comment="BandoLink.net RADIUS SN:${serial}"
/radius incoming set accept=yes port=3799

# 5. Walled Garden — Ruhusu Tovuti ya BandoLink.net na Malipo ya Selcom kabla ya Login
/ip hotspot walled-garden add dst-host="bandolink.net" action=allow comment="BandoLink.net Main Website"
/ip hotspot walled-garden add dst-host="*.bandolink.net" action=allow comment="BandoLink.net Subdomains"
/ip hotspot walled-garden add dst-host="${portalDomain}" action=allow comment="BandoLink.net Active Portal"
/ip hotspot walled-garden add dst-host="*.selcommobile.com" action=allow comment="Selcom Mobile Money"
/ip hotspot walled-garden add dst-host="*.googleapis.com" action=allow comment="Portal Assets"

# 6. Profaili za Vifurushi (Kasi & Muda)
${profileLines || '# Hakuna vifurushi hai bado'}

# 7. Utambuzi wa Kiotomatiki wa Serial Number kwenda BandoLink.net (kila dakika 5)
/system scheduler add name="bandolink-serial-checkin" interval=5m on-event=":local sn [/system routerboard get serial-number]; :if ([:len \\$sn] = 0) do={ :set sn \\"${serial}\\" }; /tool fetch keep-result=no url=(\\"${portalBase}/api/devices/checkin?sn=\\" . \\$sn . \\"&vendor=mikrotik\\")"

# 8. Usalama wa API (${router.useTls ? 'API-SSL Port ' + router.apiPort : 'API Port ' + router.apiPort})
${isV7
  ? `/ip service set api-ssl port=${router.apiPort} disabled=${router.useTls ? 'no' : 'yes'}\n/ip service set api disabled=${router.useTls ? 'yes' : 'no'}`
  : `/ip service set api-ssl port=${router.apiPort} disabled=${router.useTls ? 'no' : 'yes'}`}

# 9. Maliza — Unganisha Access Points kwenye port za "${iface}" (Bridge Mode) au tumia Standalone Captive Portal
:log info "BandoLink.net Hotspot configuration applied on ${sanitizeRscString(router.name)} (SN: ${serial})"
`;
}

export function formatMikrotikRateLimit(plan: Pick<HotspotPlan, 'speedLimit' | 'burstLimit' | 'burstThreshold' | 'burstTime'>): string {
  const base = sanitizeRscString(plan.speedLimit || '5M/5M');
  const burst = sanitizeRscString(plan.burstLimit || '');
  if (!burst) return base;
  const threshold = sanitizeRscString(plan.burstThreshold || base);
  const time = sanitizeRscString(plan.burstTime || '15s/15s');
  return `${base} ${burst} ${threshold} ${time}`;
}

export function computeResellerCommission(amountTzs: number, commissionRate: number): number {
  const safeAmount = Number.isFinite(amountTzs) && amountTzs > 0 ? amountTzs : 0;
  const safeRate = Number.isFinite(commissionRate) ? Math.max(0, Math.min(50, commissionRate)) : 0;
  return Math.round((safeAmount * safeRate) / 100);
}

export function generateWireguardOnboardScript(params: {
  router: MikrotikRouter;
  settings: PortalSettings;
  portalOrigin: string;
}): string {
  const { router, settings, portalOrigin } = params;
  const serial = sanitizeRscString(normalizeSerialNumber(router.serialNumber || router.id));
  const wgIp = sanitizeRscString(router.wireguardIp || '10.99.0.15');
  const wgEndpoint = sanitizeRscString(settings.radiusHost.replace(/^radius\./, 'wg.') || 'wg.bandolink.net');
  const portalBase = portalOrigin.replace(/\/+$/, '') || 'https://bandolink.net';

  return `# ============================================================================
# BandoLink.net — WireGuard Cloud Onboarding (MikroTik RouterOS v7+)
# Router: ${sanitizeRscString(router.name)} | Serial Number: ${serial}
# Tunnel IP: ${wgIp}/24 | Endpoint: ${wgEndpoint}:51820
# ============================================================================

# 1. Unda WireGuard Interface (bila kuhitaji Static Public IP)
/interface wireguard add name="wg-bandolink" listen-port=13231 comment="BandoLink.net Cloud Tunnel (${serial})"
/ip address add address=${wgIp}/24 interface="wg-bandolink" comment="BandoLink WireGuard Management IP"

# 2. Unganisha na BandoLink.net WireGuard Hub (Weka Public Key ya seva yako ya WireGuard)
/interface wireguard peers add interface="wg-bandolink" public-key="BANDOLINK_WG_SERVER_PUBLIC_KEY_BASE64=" endpoint-address=${wgEndpoint} endpoint-port=51820 allowed-address=10.99.0.0/24 persistent-keepalive=25s comment="BandoLink Hub (${serial})"

# 3. Ruhusu Remote API-SSL (8729) & RADIUS CoA (3799) kupitia WireGuard pekee
/ip firewall filter add chain=input in-interface="wg-bandolink" protocol=tcp dst-port=${router.apiPort} action=accept comment="BandoLink API-SSL over WireGuard"
/ip firewall filter add chain=input in-interface="wg-bandolink" protocol=udp dst-port=3799 action=accept comment="BandoLink RADIUS CoA over WireGuard"

# 4. Thibitisha Serial Number & Uhai wa Tunnel kwenda BandoLink.net (kila dakika 5)
/system scheduler add name="bandolink-wg-heartbeat" interval=5m on-event="/tool fetch keep-result=no url=\\"${portalBase}/api/devices/checkin?sn=${serial}&vendor=mikrotik-wireguard\\""

# 5. Nakili Public Key ya router hii kutoka WinBox:
:put ("Router Public Key: " . [/interface wireguard get [find name="wg-bandolink"] public-key])
`;
}

export function generatePppoeMikrotikScript(params: {
  router: MikrotikRouter;
  plans: HotspotPlan[];
  subscribers: PppoeSubscriber[];
  settings: PortalSettings;
}): string {
  const { router, plans, subscribers, settings } = params;
  const serial = sanitizeRscString(normalizeSerialNumber(router.serialNumber || router.id));
  const pppoePlans = plans.filter((p) => p.active && (p.serviceType === 'PPPoE' || p.serviceType === 'Both' || p.durationMinutes >= 43200));
  const routerSubs = subscribers.filter((s) => s.routerId === router.id || subscribers.length > 0 && s.routerId === router.id);
  const effectiveSubs = routerSubs.length > 0 ? routerSubs : subscribers;

  const profileLines = pppoePlans
    .map((p) => {
      const rateLimit = formatMikrotikRateLimit(p);
      const fupNote =
        p.fupLimitGb && p.fupLimitGb > 0
          ? `FUP ${p.fupLimitGb}GB -> ${sanitizeRscString(p.fupThrottleSpeed || '2M/2M')}`
          : 'Unlimited FUP';
      return `/ppp profile add name="pppoe-${sanitizeRscString(p.id)}" local-address=10.88.0.1 remote-address="bandolink-pppoe-pool" rate-limit="${rateLimit}" only-one=yes dns-server=8.8.8.8,1.1.1.1 comment="${sanitizeRscString(p.name)} | ${fupNote}"`;
    })
    .join('\n');

  const secretLines = effectiveSubs
    .map((s) => {
      const safeUser = sanitizeRscString(s.username);
      const safeProfile = `pppoe-${sanitizeRscString(s.planId)}`;
      const disabled = s.status === 'Active' ? 'no' : 'yes';
      const remoteIp = s.staticIp ? ` remote-address=${sanitizeRscString(s.staticIp)}` : '';
      return `/ppp secret add name="${safeUser}" password="SET_USER_SECRET" service=pppoe profile="${safeProfile}"${remoteIp} disabled=${disabled} comment="${sanitizeRscString(s.fullName)} | FUP ${s.fupLimitGb}GB | Exp ${s.expiresAt.slice(0, 10)}"`;
    })
    .join('\n');

  return `# ============================================================================
# BandoLink.net — MikroTik PPPoE Server, Burst Queues & FUP Sync
# Router: ${sanitizeRscString(router.name)} | Serial Number: ${serial}
# ============================================================================

# 1. PPPoE IP Pool & RADIUS AAA
/ip pool add name="bandolink-pppoe-pool" ranges=10.88.0.10-10.88.3.250
/ppp aaa set use-radius=yes accounting=yes interim-update=5m
/radius add service=ppp address=${sanitizeRscString(settings.radiusHost)} authentication-port=${settings.radiusAuthPort} accounting-port=${settings.radiusAcctPort} comment="BandoLink PPPoE RADIUS (${serial})"

# 2. Washa PPPoE Server kwenye Interface ya Wateja
/interface pppoe-server server add service-name="BandoLink-PPPoE" interface="${sanitizeRscString(router.hotspotInterface || 'bridge-hotspot')}" one-session-per-host=yes disabled=no

# 3. PPPoE Profiles (Kasi + Burst Speed + FUP Policy)
${profileLines || '# Ongeza kifurushi cha PPPoE kwenye Vifurushi & Bei'}

# 4. Wateja wa PPPoE (${effectiveSubs.length} akaunti zilizosawazishwa)
${secretLines || '# Hakuna wateja wa PPPoE bado'}
`;
}

export function generateMikrotikScript(params: {
  router: MikrotikRouter;
  settings: PortalSettings;
  plans: HotspotPlan[];
  portalOrigin: string;
  radiusSecret?: string;
  resellerId?: string;
}): string {
  return generateGatewayConfig(params);
}

export function generateCaptiveLoginHtml(params: {
  portalUrl: string;
  businessName: string;
  deviceSerial?: string;
  resellerId?: string;
}): string {
  const safeUrl = params.portalUrl.replace(/["'<>]/g, '').split('?')[0];
  const safeName = params.businessName.replace(/[<>&"]/g, '');
  const safeSn = sanitizeRscString(normalizeSerialNumber(params.deviceSerial || '')) || '$(identity)';
  const safeReseller = params.resellerId ? sanitizeRscString(params.resellerId) : '';
  const queryPrefix = safeReseller ? `reseller=${encodeURIComponent(safeReseller)}&sn=${safeSn}` : `sn=${safeSn}`;
  return `<!doctype html>
<html lang="sw">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeName} — Inaunganisha...</title>
  <meta http-equiv="refresh" content="0; url=${safeUrl}?${queryPrefix}&mac=$(mac)&ip=$(ip)&link-login=$(link-login-only)&link-orig=$(link-orig-esc)" />
</head>
<body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fafc;color:#0f172a;">
  <form name="redirect" action="${safeUrl}" method="get">
    ${safeReseller ? `<input type="hidden" name="reseller" value="${safeReseller}" />` : ''}
    <input type="hidden" name="sn" value="${safeSn}" />
    <input type="hidden" name="mac" value="$(mac)" />
    <input type="hidden" name="ip" value="$(ip)" />
    <input type="hidden" name="link-login" value="$(link-login-only)" />
    <input type="hidden" name="link-orig" value="$(link-orig)" />
    <p>Inakupeleka kwenye ukurasa wa malipo wa <strong>${safeName}</strong>...</p>
    <button type="submit" style="padding:10px 18px;background:#047857;color:#fff;border:none;border-radius:8px;cursor:pointer;">
      Fungua Portal ya Wi-Fi
    </button>
  </form>
  <script>document.redirect.submit();</script>
</body>
</html>`;
}

export interface CaptivePortalParams {
  serial?: string;
  mac?: string;
  ip?: string;
  linkLogin: string;
  linkOrig: string;
  hasExplicitRouterRedirect: boolean;
}

export interface CaptiveAutoLoginPayload {
  shouldAutoSubmit: boolean;
  actionUrl: string;
  fields: {
    username: string;
    password: string;
    dst: string;
    popup: string;
  };
}

export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseCaptivePortalParams(
  search: string,
  fallbackLoginUrl: string
): CaptivePortalParams {
  const params = new URLSearchParams(search);
  const serial =
    params.get('sn') ||
    params.get('serial') ||
    params.get('nasid') ||
    params.get('nas') ||
    params.get('wlanacname') ||
    undefined;
  const mac =
    params.get('mac') ||
    params.get('client_mac') ||
    params.get('clientMac') ||
    params.get('wlanusermac') ||
    params.get('id') ||
    undefined;
  const ip =
    params.get('ip') ||
    params.get('client_ip') ||
    params.get('clientIp') ||
    params.get('wlanuserip') ||
    undefined;

  const rawExplicitLogin =
    params.get('link-login-only') ||
    params.get('link-login') ||
    params.get('link_login') ||
    params.get('loginurl') ||
    params.get('login_url') ||
    params.get('target') ||
    undefined;

  const hasValidExplicitLogin = isSafeHttpUrl(rawExplicitLogin);
  const safeFallback = isSafeHttpUrl(fallbackLoginUrl)
    ? fallbackLoginUrl.trim()
    : 'http://hotspot.bandolink.net/login';

  const rawOrig =
    params.get('link-orig') ||
    params.get('dst') ||
    params.get('userurl') ||
    params.get('originUrl') ||
    params.get('continue_url') ||
    params.get('url') ||
    '';

  const linkOrig = isSafeHttpUrl(rawOrig) ? rawOrig.trim() : 'https://bandolink.net';

  return {
    serial: serial ? serial.trim() : undefined,
    mac: mac ? mac.trim() : undefined,
    ip: ip ? ip.trim() : undefined,
    linkLogin: hasValidExplicitLogin ? rawExplicitLogin!.trim() : safeFallback,
    linkOrig,
    hasExplicitRouterRedirect: hasValidExplicitLogin,
  };
}

export function buildCaptiveAutoLoginPayload(input: {
  linkLogin: string;
  linkOrig?: string;
  voucherCode: string;
  hasExplicitRouterRedirect: boolean;
}): CaptiveAutoLoginPayload {
  const cleanCode = input.voucherCode.trim().toUpperCase();
  const safeAction = isSafeHttpUrl(input.linkLogin) ? input.linkLogin.trim() : '';
  const safeDst = isSafeHttpUrl(input.linkOrig) ? input.linkOrig!.trim() : 'https://bandolink.net';

  return {
    shouldAutoSubmit: Boolean(input.hasExplicitRouterRedirect && safeAction && cleanCode),
    actionUrl: safeAction,
    fields: {
      username: cleanCode,
      password: cleanCode,
      dst: safeDst,
      popup: 'true',
    },
  };
}

export function getVendorApGuide(
  vendor: ApVendor,
  ap: AccessPoint,
  router?: MikrotikRouter,
  portalOrigin = 'https://bandolink.net',
  resellerId?: string
): string[] {
  const portalBase = portalOrigin.replace(/\/+$/, '') || 'https://bandolink.net';
  const apSerial = normalizeSerialNumber(ap.serialNumber || ap.id);
  const externalPortalUrl = resellerId
    ? `${portalBase}/portal?reseller=${encodeURIComponent(resellerId)}&sn=${apSerial}`
    : `${portalBase}/portal?sn=${apSerial}`;

  if (ap.portalMode === 'Standalone Captive Portal') {
    const standaloneBase = [
      `Washa External Captive Portal (Hotspot / WISPr) ndani ya ${ap.name} (${vendor}) na weka Portal Redirect URL kuwa "${externalPortalUrl}".`,
      `Sanidi RADIUS Server kwenye AP hii: Host = "radius.bandolink.net", Auth Port = 1812, Acct Port = 1813, CoA = 3799, na NAS-Identifier (Serial Number) = "${apSerial}".`,
      `Ongeza kwenye Pre-Auth Access / Walled Garden: "bandolink.net", "*.bandolink.net", na "*.selcommobile.com" ili wateja walipe kwa M-Pesa/Mixx/Airtel kabla ya kufunguliwa intaneti.`,
      `Weka SSID "${ap.ssid}" bila neno la siri (Open Wi-Fi) na washa Client Isolation ili kulinda usalama wa wateja.`,
    ];

    const standaloneVendorSpecific: Record<ApVendor, string> = {
      'Ubiquiti UniFi': `UniFi Network > Hotspot Manager > Landing Page > chagua "External Portal Server", weka IP/Host ya bandolink.net, washa RADIUS Profile yenye NAS-ID "${apSerial}" na Pre-Authorization Allowances za bandolink.net.`,
      'TP-Link Omada': `Omada Controller > Settings > Authentication > Portal > chagua "External RADIUS Server" + "External Portal URL: ${externalPortalUrl}" na weka NAS ID = "${apSerial}".`,
      'MikroTik cAP/wAP': `Washa /ip hotspot moja kwa moja ndani ya ${ap.name}, weka /system identity set name="${apSerial}", na pakia login.html inayoelekeza "${externalPortalUrl}".`,
      'Ruijie Reyee': `Ruijie Cloud > Configuration > Captive Portal > chagua "External Captive Portal (WISPr/RADIUS)", weka Splash URL "${externalPortalUrl}" na NAS-ID "${apSerial}".`,
      Cambium: `cnMaestro > Guest Access Portal > External Hotspot (WISPr) > weka Login URL "${externalPortalUrl}", RADIUS radius.bandolink.net na Walled Garden ya bandolink.net.`,
      'Grandstream GWN': `GWN Cloud / Local UI > Captive Portal > Policy > Authentication Type = RADIUS Server, weka External Splash Page "${externalPortalUrl}" na Walled Garden ya bandolink.net.`,
      'Aruba / Cisco Meraki': `Chagua External Captive Portal / Click-through + External RADIUS, weka Splash URL "${externalPortalUrl}", RADIUS radius.bandolink.net:1812/1813 na Walled Garden ya bandolink.net.`,
      'OpenWrt AP': `Sakinisha CoovaChilli au OpenNDS kwenye OpenWrt AP, weka HS_NASID="${apSerial}" na HS_UAMFORMAT="${externalPortalUrl}".`,
      Tenda: `Ikiwa Tenda inasaidia Web Authentication / External Portal, weka Redirect URL "${externalPortalUrl}" na RADIUS radius.bandolink.net (vinginevyo tumia Bridge Mode nyuma ya Gateway).`,
      Other: `Washa External Captive Portal / WISPr + RADIUS kwenye Web UI ya AP hii ukitumia Portal URL "${externalPortalUrl}" na NAS-Identifier "${apSerial}".`,
    };

    return [...standaloneBase, standaloneVendorSpecific[vendor]];
  }

  const iface = router?.hotspotInterface || 'bridge-hotspot';
  const gatewayLabel = router ? `${router.name} (SN: ${router.serialNumber})` : 'Gateway Kuu';
  const baseSteps = [
    `Chomeka kebo ya Ethernet (Cat6) kutoka bandari ya "${iface}" ya ${gatewayLabel} kwenda port ya LAN/PoE ya ${ap.name} (SN: ${apSerial}).`,
    `Weka IP tuli ya usimamizi (${ap.ipAddress}) au DHCP client ndani ya mtandao wa usimamizi na zima kabisa DHCP Server ndani ya Access Point hii.`,
    `Weka jina la Wi-Fi (SSID) kuwa "${ap.ssid}" bila neno la siri (Open Network) ili wateja wapelekwe moja kwa moja kwenye Captive Portal ya BandoLink.net.`,
    ap.vlanId > 0
      ? `Washa VLAN Tagging kwenye SSID "${ap.ssid}" na weka VLAN ID ${ap.vlanId} inayolingana na interface ya Hotspot kwenye Gateway.`
      : `Tumia Bridge Mode bila VLAN (Untagged) na weka Client Isolation = ON kuzuia wateja kuonana wenyewe kwa wenyewe.`,
  ];

  const vendorSpecific: Record<ApVendor, string> = {
    'Ubiquiti UniFi': 'Kwenye UniFi Network Controller: Settings > WiFi > chagua SSID > weka "Guest Hotspot" OFF (Gateway ndiyo inasimamia Captive Portal) na washa "Client Device Isolation".',
    'TP-Link Omada': 'Kwenye Omada Controller / Web UI: Wireless > WLAN > Security: None, kisha washa "Guest Network" au "L2 Isolation" na weka Operation Mode = Access Point.',
    'MikroTik cAP/wAP': 'Tumia CAPsMAN au weka mode="ap-bridge", ongeza ether1 na wlan1/wifi1 ndani ya bridge moja bila DHCP server wala NAT.',
    'Ruijie Reyee': 'Kwenye Ruijie Cloud / eWeb: weka Work Mode = AP Mode, tengeneza Open SSID, na hakikisha Captive Portal ya ndani imezimwa (tumia Gateway Hotspot).',
    Cambium: 'Kwenye cnMaestro: WLAN Profile > Security: Open, washa Client Isolation (Network), na weka Bridge to Local VLAN.',
    'Grandstream GWN': 'Kwenye GWN Web UI / Cloud: SSIDs > Security: Open, washa Client Isolation na zima Captive Portal ya ndani ikiwa iko nyuma ya Gateway.',
    'Aruba / Cisco Meraki': 'Weka Bridge Mode kwenye SSID ya wateja (Open Authentication) na washa Client Isolation ili IP zitolewe na Gateway.',
    'OpenWrt AP': 'Weka AP kama Dumb AP (Bridge LAN + WLAN, zima dnsmasq/DHCP na firewall) ili trafiki yote ipite kwenye Gateway.',
    Tenda: 'Fungua Tenda Web UI > Internet Settings > chagua "AP Mode" (Bridge), zima DHCP Server, na acha Wi-Fi Security = None.',
    Other: 'Weka kifaa kwenye Access Point / Bridge Mode, zima DHCP Server na NAT ili IP zote zitolewe moja kwa moja na Gateway.',
  };

  return [...baseSteps, vendorSpecific[vendor]];
}

// ============================================================================
// Deterministic Initial Seed Data (Tanzanian TZS Hotspot Network)
// ============================================================================
export function createInitialSeedData(ownerId = 'demo-operator') {
  const now = new Date();
  const isoDaysAgo = (daysAgo: number, hourOffset = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    d.setHours(Math.max(0, d.getHours() - hourOffset));
    return d.toISOString();
  };

  const plans: HotspotPlan[] = [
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
      fupLimitGb: 0,
      maxDevices: 1,
      active: true,
      ownerId,
      createdAt: isoDaysAgo(14),
      updatedAt: isoDaysAgo(1),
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
      fupLimitGb: 0,
      maxDevices: 2,
      active: true,
      ownerId,
      createdAt: isoDaysAgo(14),
      updatedAt: isoDaysAgo(1),
    },
    {
      id: 'plan-3d',
      name: 'Kifurushi cha Siku 3',
      serviceType: 'Hotspot',
      durationMinutes: 4320,
      durationLabel: 'Siku 3',
      priceTzs: 2500,
      speedLimit: '10M/10M',
      burstLimit: '15M/15M',
      burstThreshold: '6M/6M',
      burstTime: '20s/20s',
      fupLimitGb: 0,
      maxDevices: 2,
      active: true,
      ownerId,
      createdAt: isoDaysAgo(14),
      updatedAt: isoDaysAgo(1),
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
      fupLimitGb: 0,
      maxDevices: 2,
      active: true,
      ownerId,
      createdAt: isoDaysAgo(14),
      updatedAt: isoDaysAgo(1),
    },
    {
      id: 'plan-30d',
      name: 'Kifurushi cha Mwezi (PPPoE)',
      serviceType: 'PPPoE',
      durationMinutes: 43200,
      durationLabel: 'Mwezi 1 (Siku 30)',
      priceTzs: 25000,
      speedLimit: '15M/15M',
      burstLimit: '25M/25M',
      burstThreshold: '10M/10M',
      burstTime: '20s/20s',
      fupLimitGb: 120,
      fupThrottleSpeed: '5M/5M',
      maxDevices: 3,
      active: true,
      ownerId,
      createdAt: isoDaysAgo(14),
      updatedAt: isoDaysAgo(1),
    },
    {
      id: 'plan-pppoe-20m',
      name: 'Fiber Home PPPoE 20Mbps',
      serviceType: 'PPPoE',
      durationMinutes: 43200,
      durationLabel: 'Mwezi 1 (Siku 30)',
      priceTzs: 55000,
      speedLimit: '20M/20M',
      burstLimit: '30M/30M',
      burstThreshold: '12M/12M',
      burstTime: '25s/25s',
      fupLimitGb: 300,
      fupThrottleSpeed: '6M/6M',
      maxDevices: 1,
      active: true,
      ownerId,
      createdAt: isoDaysAgo(10),
      updatedAt: isoDaysAgo(1),
    },
  ];

  const routers: MikrotikRouter[] = [
    {
      id: 'rtr-sinza-main',
      name: 'MikroTik RB4011 — Sinza Hub',
      deviceType: 'MikroTik RouterOS',
      location: 'Sinza Mori, Dar es Salaam',
      address: '192.168.88.1',
      apiPort: 8729,
      useTls: true,
      username: 'bandolink-api',
      routerOsVersion: 'v7',
      hotspotInterface: 'bridge-hotspot',
      hotspotSubnet: '10.5.50.0/24',
      captiveLoginUrl: 'http://hotspot.bandolink.net/login',
      radiusSecretHint: 'BL-RAD-••••-9841',
      certFingerprint: 'SHA256:8F:3C:A1:09:E4:B2:71:CC:55:19:0A:4D',
      serialNumber: 'HE808492A1B',
      wireguardEnabled: true,
      wireguardIp: '10.99.0.11',
      status: 'Online',
      ownerId,
      createdAt: isoDaysAgo(20),
      updatedAt: isoDaysAgo(0),
    },
    {
      id: 'rtr-udsm-hostel',
      name: 'MikroTik hEX S — Mwenge Hostel',
      deviceType: 'MikroTik RouterOS',
      location: 'Mwenge TRA, Dar es Salaam',
      address: '10.20.0.1',
      apiPort: 8729,
      useTls: true,
      username: 'bandolink-api',
      routerOsVersion: 'v7',
      hotspotInterface: 'bridge-hostel-wifi',
      hotspotSubnet: '10.5.60.0/24',
      captiveLoginUrl: 'http://mwenge.bandolink.net/login',
      radiusSecretHint: 'BL-RAD-••••-4410',
      serialNumber: 'H9B07712C4E',
      wireguardEnabled: true,
      wireguardIp: '10.99.0.12',
      status: 'Configured',
      ownerId,
      createdAt: isoDaysAgo(12),
      updatedAt: isoDaysAgo(1),
    },
  ];

  const accessPoints: AccessPoint[] = [
    {
      id: 'ap-sinza-lounge',
      name: 'AP-01 Ukumbi Mkuu',
      vendor: 'Ubiquiti UniFi',
      model: 'UniFi U6-Lite',
      serialNumber: 'U6L-74AC8810',
      portalMode: 'Bridge Behind Gateway',
      routerId: 'rtr-sinza-main',
      routerName: 'MikroTik RB4011 — Sinza Hub',
      macAddress: '74:AC:B9:41:2E:10',
      ipAddress: '10.5.50.2',
      ssid: 'BandoLink.net-WiFi',
      band: 'Wi-Fi 6',
      channel: 'Auto (Ch 6 / 36)',
      vlanId: 0,
      location: 'Sinza Mori — Ghorofa ya Chini',
      connectedClients: 18,
      status: 'Online',
      ownerId,
      createdAt: isoDaysAgo(18),
      updatedAt: isoDaysAgo(0),
    },
    {
      id: 'ap-sinza-outdoor',
      name: 'AP-02 Nje / Veranda',
      vendor: 'TP-Link Omada',
      model: 'EAP225-Outdoor',
      serialNumber: 'EAP-225O4412',
      portalMode: 'Standalone Captive Portal',
      routerId: 'standalone',
      routerName: 'Standalone Captive Portal',
      macAddress: 'B0:95:75:1C:8A:44',
      ipAddress: '10.5.50.3',
      ssid: 'BandoLink.net-Outdoor',
      band: 'Dual-Band',
      channel: 'Ch 11 / 149',
      vlanId: 0,
      location: 'Sinza Mori — Bustani ya Nje',
      connectedClients: 11,
      status: 'Online',
      ownerId,
      createdAt: isoDaysAgo(16),
      updatedAt: isoDaysAgo(0),
    },
    {
      id: 'ap-mwenge-blocka',
      name: 'AP-03 Hostel Block A',
      vendor: 'MikroTik cAP/wAP',
      model: 'cAP ax',
      serialNumber: 'CAP-AX779201',
      portalMode: 'Bridge Behind Gateway',
      routerId: 'rtr-udsm-hostel',
      routerName: 'MikroTik hEX S — Mwenge Hostel',
      macAddress: 'D4:01:C3:88:1F:92',
      ipAddress: '10.5.60.2',
      ssid: 'BandoLink.net-Hostel',
      band: 'Wi-Fi 6',
      channel: 'Ch 1 / 44',
      vlanId: 20,
      location: 'Mwenge Hostel — Korido A',
      connectedClients: 24,
      status: 'Online',
      ownerId,
      createdAt: isoDaysAgo(10),
      updatedAt: isoDaysAgo(0),
    },
  ];

  const vouchers: Voucher[] = [
    {
      id: 'vch_bl24h8821',
      code: 'BL-24H-8821',
      planId: 'plan-24h',
      planName: 'Kifurushi cha Siku (Saa 24)',
      priceTzs: 1500,
      durationMinutes: 1440,
      speedLimit: '8M/8M',
      status: 'Active',
      expiresAt: 'Huanza anapoingia',
      ownerId,
      createdAt: isoDaysAgo(1),
      updatedAt: isoDaysAgo(1),
    },
    {
      id: 'vch_bl1h4490',
      code: 'BL-1H-4490',
      planId: 'plan-1h',
      planName: 'Kifurushi cha Saa 1',
      priceTzs: 500,
      durationMinutes: 60,
      speedLimit: '5M/5M',
      status: 'Active',
      expiresAt: 'Huanza anapoingia',
      ownerId,
      createdAt: isoDaysAgo(0, 2),
      updatedAt: isoDaysAgo(0, 2),
    },
    {
      id: 'vch_bl7d7304',
      code: 'BL-7D-7304',
      planId: 'plan-7d',
      planName: 'Kifurushi cha Wiki',
      priceTzs: 7000,
      durationMinutes: 10080,
      speedLimit: '10M/10M',
      status: 'Used',
      usedByPhone: '255754881209',
      expiresAt: new Date(now.getTime() + 5 * 86400000).toISOString(),
      ownerId,
      createdAt: isoDaysAgo(2),
      updatedAt: isoDaysAgo(2),
    },
    {
      id: 'vch_bl6h1955',
      code: 'BL-6H-1955',
      planId: 'plan-6h',
      planName: 'Kifurushi cha Masaa 6',
      priceTzs: 1000,
      durationMinutes: 360,
      speedLimit: '6M/6M',
      status: 'Used',
      usedByPhone: '255713402918',
      expiresAt: new Date(now.getTime() + 4 * 3600000).toISOString(),
      ownerId,
      createdAt: isoDaysAgo(0, 2),
      updatedAt: isoDaysAgo(0, 2),
    },
    {
      id: 'vch_bl30d9912',
      code: 'BL-VIP-9912',
      planId: 'plan-30d',
      planName: 'Kifurushi cha Mwezi (VIP)',
      priceTzs: 25000,
      durationMinutes: 43200,
      speedLimit: '15M/15M',
      status: 'Active',
      expiresAt: 'Huanza anapoingia',
      ownerId,
      createdAt: isoDaysAgo(3),
      updatedAt: isoDaysAgo(3),
    },
  ];

  const orders: PaymentOrder[] = [
    {
      id: 'ord_bl90a1b2c3d4',
      orderId: 'BL90A1B2C3D4',
      planId: 'plan-24h',
      planName: 'Kifurushi cha Siku (Saa 24)',
      amountTzs: 1500,
      phone: '255754881209',
      provider: 'M-Pesa',
      status: 'Paid',
      voucherCode: 'BL-24H-8821',
      ownerId,
      createdAt: isoDaysAgo(0, 1),
      updatedAt: isoDaysAgo(0, 1),
    },
    {
      id: 'ord_bl88f4e2a911',
      orderId: 'BL88F4E2A911',
      planId: 'plan-7d',
      planName: 'Kifurushi cha Wiki',
      amountTzs: 7000,
      phone: '255713402918',
      provider: 'Mixx by Yas',
      status: 'Paid',
      voucherCode: 'BL-7D-7304',
      ownerId,
      createdAt: isoDaysAgo(0, 3),
      updatedAt: isoDaysAgo(0, 3),
    },
    {
      id: 'ord_bl77c9d10042',
      orderId: 'BL77C9D10042',
      planId: 'plan-30d',
      planName: 'Kifurushi cha Mwezi (VIP)',
      amountTzs: 25000,
      phone: '255784550192',
      provider: 'Airtel Money',
      status: 'Paid',
      voucherCode: 'BL-VIP-9912',
      ownerId,
      createdAt: isoDaysAgo(1, 2),
      updatedAt: isoDaysAgo(1, 2),
    },
    {
      id: 'ord_bl61e3b81209',
      orderId: 'BL61E3B81209',
      planId: 'plan-7d',
      planName: 'Kifurushi cha Wiki',
      amountTzs: 7000,
      phone: '255621908411',
      provider: 'Halopesa',
      status: 'Paid',
      voucherCode: 'BL-7D-4102',
      ownerId,
      createdAt: isoDaysAgo(2, 4),
      updatedAt: isoDaysAgo(2, 4),
    },
    {
      id: 'ord_bl52d0a77123',
      orderId: 'BL52D0A77123',
      planId: 'plan-24h',
      planName: 'Kifurushi cha Siku (Saa 24)',
      amountTzs: 1500,
      phone: '255755129044',
      provider: 'M-Pesa',
      status: 'Paid',
      voucherCode: 'BL-24H-1094',
      ownerId,
      createdAt: isoDaysAgo(3, 1),
      updatedAt: isoDaysAgo(3, 1),
    },
    {
      id: 'ord_bl44a8c31902',
      orderId: 'BL44A8C31902',
      planId: 'plan-6h',
      planName: 'Kifurushi cha Masaa 6',
      amountTzs: 1000,
      phone: '255712883301',
      provider: 'Mixx by Yas',
      status: 'Paid',
      voucherCode: 'BL-6H-1955',
      ownerId,
      createdAt: isoDaysAgo(4, 2),
      updatedAt: isoDaysAgo(4, 2),
    },
    {
      id: 'ord_bl39b1e54408',
      orderId: 'BL39B1E54408',
      planId: 'plan-30d',
      planName: 'Kifurushi cha Mwezi (VIP)',
      amountTzs: 25000,
      phone: '255765009182',
      provider: 'M-Pesa',
      status: 'Paid',
      voucherCode: 'BL-VIP-3301',
      ownerId,
      createdAt: isoDaysAgo(5, 5),
      updatedAt: isoDaysAgo(5, 5),
    },
    {
      id: 'ord_bl21f9d00192',
      orderId: 'BL21F9D00192',
      planId: 'plan-7d',
      planName: 'Kifurushi cha Wiki',
      amountTzs: 7000,
      phone: '255688310495',
      provider: 'Airtel Money',
      status: 'Paid',
      voucherCode: 'BL-7D-2219',
      ownerId,
      createdAt: isoDaysAgo(6, 3),
      updatedAt: isoDaysAgo(6, 3),
    },
  ];

  const sessions: HotspotSession[] = [
    {
      id: 'ses_1001',
      voucherCode: 'BL-7D-7304',
      planName: 'Kifurushi cha Wiki',
      clientMac: 'A4:83:E7:2B:91:04',
      clientIp: '10.5.50.24',
      routerName: 'MikroTik RB4011 — Sinza Hub',
      apName: 'AP-01 Ukumbi Mkuu',
      deviceSerial: 'HE808492A1B',
      speedLimit: '10M/10M',
      status: 'Connected',
      expiresAt: new Date(now.getTime() + 5 * 86400000).toISOString(),
      ownerId,
      createdAt: isoDaysAgo(0, 3),
      updatedAt: isoDaysAgo(0, 0),
    },
    {
      id: 'ses_1002',
      voucherCode: 'BL-6H-1955',
      planName: 'Kifurushi cha Masaa 6',
      clientMac: 'C8:2A:14:55:0E:7C',
      clientIp: '10.5.50.47',
      routerName: 'Standalone Captive Portal',
      apName: 'AP-02 Nje / Veranda',
      deviceSerial: 'EAP-225O4412',
      speedLimit: '6M/6M',
      status: 'Connected',
      expiresAt: new Date(now.getTime() + 4 * 3600000).toISOString(),
      ownerId,
      createdAt: isoDaysAgo(0, 2),
      updatedAt: isoDaysAgo(0, 0),
    },
  ];

  const settings: PortalSettings = {
    businessName: 'BandoLink.net',
    wifiSsid: 'BandoLink.net-WiFi',
    supportPhone: '+255 754 000 112',
    captiveLoginUrl: 'http://hotspot.bandolink.net/login',
    radiusHost: 'radius.bandolink.net',
    radiusAuthPort: 1812,
    radiusAcctPort: 1813,
    welcomeMessage: 'Karibu BandoLink.net! Chagua kifurushi cha intaneti yenye kasi na lipa moja kwa moja kwa simu.',
    offlineThresholdMinutes: 5,
    ownerId,
    updatedAt: isoDaysAgo(0),
  };

  const leads: LeadRequest[] = [
    {
      id: 'lead_demo1',
      name: 'Juma Mwakyusa',
      business: 'Mbeya Express Lodge',
      contact: '0754 221 908',
      apCount: '6-15 APs',
      status: 'New',
      createdAt: isoDaysAgo(1),
    },
  ];

  const pppoeSubscribers: PppoeSubscriber[] = [
    {
      id: 'ppp_mussa01',
      fullName: 'Mussa Ramadhan (Apartment 4B)',
      phone: '255754310922',
      username: 'mussa.sinza',
      passwordHint: 'BL-PPP-••••-41',
      planId: 'plan-pppoe-20m',
      planName: 'Fiber Home PPPoE 20Mbps',
      speedLimit: '20M/20M',
      burstLimit: '30M/30M',
      fupLimitGb: 300,
      dataUsedGb: 118,
      monthlyPriceTzs: 55000,
      routerId: 'rtr-sinza-main',
      routerName: 'MikroTik RB4011 — Sinza Hub',
      staticIp: '10.88.0.21',
      status: 'Active',
      expiresAt: new Date(now.getTime() + 19 * 86400000).toISOString(),
      ownerId,
      createdAt: isoDaysAgo(40),
      updatedAt: isoDaysAgo(1),
    },
    {
      id: 'ppp_grace02',
      fullName: 'Grace Mwakalinga (Ofisi ya Sheria)',
      phone: '255713880412',
      username: 'grace.office',
      passwordHint: 'BL-PPP-••••-88',
      planId: 'plan-30d',
      planName: 'Kifurushi cha Mwezi (VIP)',
      speedLimit: '15M/15M',
      burstLimit: '25M/25M',
      fupLimitGb: 120,
      dataUsedGb: 94,
      monthlyPriceTzs: 25000,
      routerId: 'rtr-sinza-main',
      routerName: 'MikroTik RB4011 — Sinza Hub',
      staticIp: '10.88.0.22',
      status: 'Active',
      expiresAt: new Date(now.getTime() + 6 * 86400000).toISOString(),
      ownerId,
      createdAt: isoDaysAgo(24),
      updatedAt: isoDaysAgo(0),
    },
    {
      id: 'ppp_hostel03',
      fullName: 'Mwenge Student Annex C',
      phone: '255784009121',
      username: 'mwenge.annexc',
      passwordHint: 'BL-PPP-••••-19',
      planId: 'plan-pppoe-20m',
      planName: 'Fiber Home PPPoE 20Mbps',
      speedLimit: '20M/20M',
      burstLimit: '30M/30M',
      fupLimitGb: 300,
      dataUsedGb: 305,
      monthlyPriceTzs: 55000,
      routerId: 'rtr-udsm-hostel',
      routerName: 'MikroTik hEX S — Mwenge Hostel',
      staticIp: '10.88.1.14',
      status: 'Suspended',
      expiresAt: new Date(now.getTime() - 2 * 86400000).toISOString(),
      ownerId,
      createdAt: isoDaysAgo(62),
      updatedAt: isoDaysAgo(2),
    },
  ];

  const staffMembers: StaffMember[] = [
    {
      id: 'stf_admin01',
      fullName: 'Salum Mrope',
      phone: '255754000112',
      email: 'salum@bandolink.net',
      role: 'Admin',
      assignedSite: 'Matawi Yote',
      commissionRate: 0,
      posBalanceTzs: 0,
      vouchersSold: 0,
      status: 'Active',
      ownerId,
      createdAt: isoDaysAgo(30),
      updatedAt: isoDaysAgo(1),
    },
    {
      id: 'stf_tech02',
      fullName: 'Kelvin Ndimbo',
      phone: '255712445510',
      email: 'kelvin.tech@bandolink.net',
      role: 'Technician',
      assignedSite: 'Sinza Hub & Mwenge Hostel',
      commissionRate: 0,
      posBalanceTzs: 0,
      vouchersSold: 0,
      status: 'Active',
      ownerId,
      createdAt: isoDaysAgo(22),
      updatedAt: isoDaysAgo(2),
    },
    {
      id: 'stf_reseller03',
      fullName: 'Amina Duka la Vocha (POS)',
      phone: '255655890112',
      email: 'amina.pos@bandolink.net',
      role: 'Reseller',
      assignedSite: 'Sinza Mori Kiosk',
      commissionRate: 12,
      posBalanceTzs: 85000,
      vouchersSold: 146,
      status: 'Active',
      ownerId,
      createdAt: isoDaysAgo(18),
      updatedAt: isoDaysAgo(0),
    },
  ];

  const supportTickets: SupportTicket[] = [
    {
      id: 'tkt_101',
      ticketCode: 'TKT-1041',
      subject: 'Kasi ya PPPoE imepungua baada ya FUP',
      customerName: 'Mwenge Student Annex C',
      customerPhone: '255784009121',
      deviceSerial: 'H9B07712C4E',
      assignedTo: 'Kelvin Ndimbo',
      priority: 'High',
      status: 'Open',
      notes: 'Mteja amefika 305GB kati ya 300GB FUP na akaunti imeisha muda. Anahitaji kuhuisha kifurushi.',
      ownerId,
      createdAt: isoDaysAgo(0, 4),
      updatedAt: isoDaysAgo(0, 1),
    },
    {
      id: 'tkt_102',
      ticketCode: 'TKT-1040',
      subject: 'Kifaa cha mteja kilihitaji kuunganishwa tena kwenye Captive Portal',
      customerName: 'Rehema Ally',
      customerPhone: '255754998811',
      deviceSerial: 'HE808492A1B',
      assignedTo: 'Amina Duka la Vocha (POS)',
      priority: 'Medium',
      status: 'In Progress',
      notes: 'Muamala wa M-Pesa umethibitishwa kwenye Selcom; muunganisho wa Captive Portal umewashwa upya.',
      ownerId,
      createdAt: isoDaysAgo(1, 2),
      updatedAt: isoDaysAgo(0, 3),
    },
  ];

  return {
    plans,
    routers,
    accessPoints,
    vouchers,
    orders,
    sessions,
    settings,
    leads,
    pppoeSubscribers,
    staffMembers,
    supportTickets,
  };
}

export function resolveOnboardingState(params: {
  isAuthenticated: boolean;
  routersCount: number;
  accessPointsCount: number;
}): OnboardingStage {
  if (!params.isAuthenticated) {
    return 'needs_join';
  }
  if (params.routersCount <= 0 && params.accessPointsCount <= 0) {
    return 'needs_device';
  }
  return 'ready';
}

export function resolveCaptivePortalAccess(params: {
  hasUrlSerial: boolean;
  routersCount: number;
  accessPointsCount: number;
  subscriptionExpired?: boolean;
}): { ready: boolean; reason?: 'no_device_linked' | 'subscription_expired' } {
  if (params.subscriptionExpired) {
    return { ready: false, reason: 'subscription_expired' };
  }
  if (params.hasUrlSerial || params.routersCount > 0 || params.accessPointsCount > 0) {
    return { ready: true };
  }
  return { ready: false, reason: 'no_device_linked' };
}

export function canAccessSystemModule(stage: OnboardingStage, moduleId: string): boolean {
  if (stage === 'ready') return true;
  if (stage === 'needs_device') return moduleId === 'link-device';
  return false;
}

export function createEmptyWorkspaceDefaults(ownerId: string) {
  const starter = createInitialSeedData(ownerId);
  return {
    plans: starter.plans.filter((p) => p.serviceType !== 'PPPoE'),
    routers: [] as MikrotikRouter[],
    accessPoints: [] as AccessPoint[],
    vouchers: [] as Voucher[],
    orders: [] as PaymentOrder[],
    sessions: [] as HotspotSession[],
    settings: starter.settings,
    leads: [] as LeadRequest[],
    pppoeSubscribers: [] as PppoeSubscriber[],
    staffMembers: [] as StaffMember[],
    supportTickets: [] as SupportTicket[],
  };
}

export interface SubscriptionTierSpec {
  tier: SubscriptionTier;
  name: string;
  monthlyFeeTzs: number;
  setupFeeTzs: number;
  maxRoutersLabelSw: string;
  maxRoutersLabelEn: string;
}

export const SUBSCRIPTION_TIERS: Record<SubscriptionTier, SubscriptionTierSpec> = {
  Standard: {
    tier: 'Standard',
    name: 'BandoLink Standard',
    monthlyFeeTzs: 15000,
    setupFeeTzs: 35000,
    maxRoutersLabelSw: 'Router 1 ya MikroTik + Access Points zisizo na kikomo',
    maxRoutersLabelEn: '1 MikroTik Router + Unlimited Access Points',
  },
  Pro: {
    tier: 'Pro',
    name: 'BandoLink Pro (ISP)',
    monthlyFeeTzs: 30000,
    setupFeeTzs: 50000,
    maxRoutersLabelSw: 'MikroTik Routers & Matawi mengi + PPPoE + Mawakala POS',
    maxRoutersLabelEn: 'Multiple MikroTik Routers & Sites + PPPoE + Reseller POS',
  },
};

export function createInitialOperatorSubscription(
  ownerId: string,
  tier: SubscriptionTier = 'Standard',
  now: Date = new Date()
): OperatorSubscription {
  const spec = SUBSCRIPTION_TIERS[tier];
  const startIso = now.toISOString();
  const graceEnd = new Date(now.getTime() + 7 * 86400000).toISOString();
  return {
    id: 'current',
    tier: spec.tier,
    planName: spec.name,
    monthlyFeeTzs: spec.monthlyFeeTzs,
    setupFeeTzs: spec.setupFeeTzs,
    status: 'Grace',
    currentPeriodStart: startIso,
    currentPeriodEnd: graceEnd,
    autoRenewReminder: true,
    ownerId,
    createdAt: startIso,
    updatedAt: startIso,
  };
}

export function calculateSubscriptionDaysRemaining(
  currentPeriodEnd: string,
  now: Date = new Date()
): number {
  const endMs = new Date(currentPeriodEnd).getTime();
  if (!Number.isFinite(endMs)) return 0;
  const diffMs = endMs - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 86400000);
}

export function resolveSubscriptionStatus(
  sub?: Pick<OperatorSubscription, 'status' | 'currentPeriodEnd'> | null,
  now: Date = new Date()
): SubscriptionStatus {
  if (!sub) return 'Expired';
  const endMs = new Date(sub.currentPeriodEnd).getTime();
  if (!Number.isFinite(endMs) || endMs <= now.getTime()) {
    return 'Expired';
  }
  if (sub.status === 'Grace') return 'Grace';
  return 'Active';
}

export function extendSubscriptionPeriod(
  currentPeriodEnd?: string,
  months = 1,
  now: Date = new Date()
): { periodStart: string; periodEnd: string } {
  const existingEndMs = currentPeriodEnd ? new Date(currentPeriodEnd).getTime() : 0;
  const baseMs = Number.isFinite(existingEndMs) && existingEndMs > now.getTime()
    ? existingEndMs
    : now.getTime();
  const safeMonths = Math.max(1, Math.min(12, Math.floor(months)));
  const periodStart = now.toISOString();
  const periodEnd = new Date(baseMs + safeMonths * 30 * 86400000).toISOString();
  return { periodStart, periodEnd };
}

export function generateSubscriptionInvoiceNumber(): string {
  const hex = 'ABCDEF0123456789';
  let suffix = '';
  for (let i = 0; i < 8; i += 1) {
    suffix += hex[Math.floor(Math.random() * hex.length)];
  }
  return `BLSUB${suffix}`;
}

export function findOperatorAccountByIdentifier(
  accounts: OperatorProfile[],
  identifier: string
): OperatorProfile | null {
  const trimmed = String(identifier || '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const normalizedPhone = normalizeTanzanianPhone(trimmed);

  return (
    accounts.find((acc) => {
      if (acc.email.trim().toLowerCase() === lower) return true;
      const accPhone = normalizeTanzanianPhone(acc.phone || '') || acc.phone.replace(/[^\d]/g, '');
      if (normalizedPhone && accPhone === normalizedPhone) return true;
      const rawDigits = trimmed.replace(/[^\d]/g, '');
      if (rawDigits.length >= 9 && accPhone.endsWith(rawDigits.slice(-9))) return true;
      return false;
    }) || null
  );
}

export type DeviceSetupStepNumber = 1 | 2 | 3 | 4;

export interface DeviceSetupStepDescriptor {
  step: DeviceSetupStepNumber;
  title: string;
  shortLabel: string;
  subtitle: string;
}

export function getDeviceSetupSteps(
  lang: 'sw' | 'en',
  kind: 'router' | 'accessPoint'
): DeviceSetupStepDescriptor[] {
  const isSw = lang === 'sw';
  return [
    {
      step: 1,
      title: isSw ? 'Aina ya Kifaa' : 'Hardware Type',
      shortLabel: isSw ? 'Aina' : 'Type',
      subtitle: isSw
        ? kind === 'router'
          ? 'Chagua MikroTik / Gateway OS'
          : 'Chagua Kampuni ya Access Point'
        : kind === 'router'
          ? 'Choose MikroTik / Gateway OS'
          : 'Choose Access Point Vendor',
    },
    {
      step: 2,
      title: isSw ? 'Serial & Utambuzi' : 'Serial & Verify',
      shortLabel: 'Serial',
      subtitle: isSw
        ? 'Weka Serial Number & IP ya kifaa'
        : 'Enter Serial Number & Device IP',
    },
    {
      step: 3,
      title: isSw ? 'Jina, Eneo & Wi-Fi' : 'Site & Wi-Fi',
      shortLabel: isSw ? 'Eneo & SSID' : 'Site & SSID',
      subtitle: isSw
        ? 'Weka jina la tawi, eneo na SSID'
        : 'Configure site name, location & SSID',
    },
    {
      step: 4,
      title: isSw ? 'Setup & Unganisha' : 'Setup & Link',
      shortLabel: 'Setup',
      subtitle: isSw
        ? 'Kagua hatua za setup & unganisha'
        : 'Review hardware setup & complete link',
    },
  ];
}

export function validateDeviceSetupStep(params: {
  step: DeviceSetupStepNumber;
  kind: 'router' | 'accessPoint';
  serialNumber: string;
  deviceName: string;
  deviceLocation: string;
  existingSerials?: string[];
  requireMac?: boolean;
  macAddress?: string;
  setupConfirmed?: boolean;
  lang?: 'sw' | 'en';
}): { valid: boolean; error?: string } {
  const isSw = (params.lang || 'sw') === 'sw';
  const cleanSerial = normalizeSerialNumber(params.serialNumber || '');

  if (params.step >= 2) {
    if (!isValidSerialNumber(cleanSerial)) {
      return {
        valid: false,
        error: isSw
          ? 'Weka Serial Number sahihi ya kifaa (herufi/namba 4–64, mfano: HE808492A1B) ili kuendelea kwenye hatua inayofuata.'
          : 'Enter a valid Device Serial Number (4–64 alphanumeric characters, e.g. HE808492A1B) before continuing.',
      };
    }
    if (
      params.existingSerials?.some((sn) => normalizeSerialNumber(sn) === cleanSerial)
    ) {
      return {
        valid: false,
        error: isSw
          ? `Serial Number ${cleanSerial} tayari imeunganishwa kwenye mfumo.`
          : `Serial Number ${cleanSerial} is already linked to the system.`,
      };
    }
  }

  if (params.step >= 3) {
    if (params.deviceName.trim().length < 2 || params.deviceLocation.trim().length < 2) {
      return {
        valid: false,
        error: isSw
          ? 'Jaza jina la kifaa (mfano: MikroTik Sinza) na eneo kabla ya kuendelea kwenye hatua ya Setup.'
          : 'Enter a device name (e.g. Sinza MikroTik) and site location before proceeding to Setup.',
      };
    }
    if (params.requireMac) {
      const cleanMac = String(params.macAddress || '').trim().toUpperCase();
      if (!MAC_REGEX.test(cleanMac)) {
        return {
          valid: false,
          error: isSw
            ? 'Weka MAC address sahihi ya Access Point (mfano: 74:AC:B9:41:2E:10).'
            : 'Enter a valid Access Point MAC address (e.g. 74:AC:B9:41:2E:10).',
        };
      }
    }
  }

  if (params.step === 4 && params.setupConfirmed === false) {
    return {
      valid: false,
      error: isSw
        ? 'Thibitisha kuwa uko tayari kufuata hatua za setup za kifaa ili kukamilisha muunganisho.'
        : 'Confirm the device setup checklist before completing the hardware link.',
    };
  }

  return { valid: true };
}

export function buildHardwareSetupSummarySteps(params: {
  kind: 'router' | 'accessPoint';
  serialNumber: string;
  deviceType?: GatewayDeviceType;
  apVendor?: ApVendor;
  ssid: string;
  radiusHost: string;
  portalOrigin: string;
  lang?: 'sw' | 'en';
}): string[] {
  const isSw = (params.lang || 'sw') === 'sw';
  const serial = normalizeSerialNumber(params.serialNumber || 'DEVICE');
  const origin = (params.portalOrigin || 'https://bandolink.net').replace(/\/+$/, '');
  const portalUrl = `${origin}/portal?sn=${serial}`;
  const ssidName = params.ssid.trim() || 'BandoLink-WiFi';

  if (params.kind === 'router') {
    const osLabel = params.deviceType || 'MikroTik RouterOS';
    return isSw
      ? [
          `1. Fungua Terminal / WinBox ya ${osLabel} na uhakikishe ina intaneti ya WAN.`,
          `2. Nakili & bandika skripti ya setup (.rsc / RADIUS) yenye Serial Number ${serial} itakayozalishwa baada ya kubofya Kamilisha.`,
          `3. Weka RADIUS Server (${params.radiusHost}) na ruhusu Walled Garden ya BandoLink + Selcom.`,
          `4. Jaribu kuunganisha mteja kwenye SSID "${ssidName}" — ataelekezwa moja kwa moja kwenye ${portalUrl}.`,
        ]
      : [
          `1. Open Terminal / WinBox on ${osLabel} and verify WAN internet connectivity.`,
          `2. Copy & paste the auto-generated setup script (.rsc / RADIUS) bound to Serial ${serial} right after finishing.`,
          `3. Apply RADIUS (${params.radiusHost}) and Walled Garden entries for BandoLink + Selcom.`,
          `4. Connect a test phone to SSID "${ssidName}" — guests will redirect automatically to ${portalUrl}.`,
        ];
  }

  const vendorLabel = params.apVendor || 'Access Point';
  return isSw
    ? [
        `1. Ingia kwenye dashibodi ya ${vendorLabel} (au Controller yake) na uchague SSID "${ssidName}".`,
        `2. Washa External Captive Portal na uweke Portal URL: ${portalUrl}.`,
        `3. Weka NAS-Identifier = "${serial}" na RADIUS Server = ${params.radiusHost}.`,
        `4. Ruhusu Pre-Auth / Walled Garden kwa bandolink.net kisha jaribu muunganisho wa Wi-Fi.`,
      ]
    : [
        `1. Open your ${vendorLabel} dashboard/controller and select SSID "${ssidName}".`,
        `2. Enable External Captive Portal and set Portal URL to: ${portalUrl}.`,
        `3. Set NAS-Identifier = "${serial}" and RADIUS Server = ${params.radiusHost}.`,
        `4. Allow Pre-Auth / Walled Garden access for bandolink.net and test Wi-Fi login.`,
      ];
}

export function sanitizeGoogleOperatorNames(input: {
  displayName?: string | null;
  email?: string | null;
  uid: string;
}): { fullName: string; businessName: string; email: string } {
  const rawEmail = String(input.email || '').trim().toLowerCase();
  const safeEmail =
    rawEmail.includes('@') && rawEmail.length >= 5
      ? rawEmail.slice(0, 120)
      : `operator-${input.uid.slice(0, 8)}@bandolink.net`;

  const emailPrefix = safeEmail.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || '';
  const candidateName = String(input.displayName || '').trim() || emailPrefix || 'Mmiliki wa Mtandao';
  const safeFullName =
    candidateName.length >= 2 ? candidateName.slice(0, 80) : `${candidateName} Operator`.slice(0, 80);

  const bizCandidate =
    candidateName.length >= 2 ? `${candidateName.slice(0, 72)} Wi-Fi` : 'BandoLink Hotspot';
  const safeBusinessName = bizCandidate.length >= 2 ? bizCandidate.slice(0, 80) : 'BandoLink Hotspot';

  return {
    fullName: safeFullName,
    businessName: safeBusinessName,
    email: safeEmail,
  };
}

export function formatGoogleAuthErrorMessage(codeOrMessage: string, lang: 'sw' | 'en' = 'sw'): string {
  const raw = String(codeOrMessage || '').toLowerCase();
  const isSw = lang === 'sw';

  if (raw.includes('popup-closed-by-user') || raw.includes('cancelled-popup-request')) {
    return isSw
      ? 'Dirisha la Google lilifungwa kabla ya kukamilika. Bofya tena "Ingia kwa Google" na chagua akaunti yako.'
      : 'The Google sign-in window was closed before completing. Click "Sign in with Google" again and select your account.';
  }
  if (raw.includes('popup-blocked')) {
    return isSw
      ? 'Kivinjari kimezuia dirisha la Google (Popup Blocked). Ruhusu popups kwenye tovuti hii au bofya tena kitufe cha Google.'
      : 'Your browser blocked the Google sign-in popup. Allow popups for this site and click the Google button again.';
  }
  if (raw.includes('unauthorized-domain')) {
    return isSw
      ? 'Kikoa hiki hakijaidhinishwa bado kwenye Firebase Auth Authorized Domains. Akaunti yako inaweza pia kuingia kupitia fomu ya barua pepe hapa chini.'
      : 'This domain is not yet listed in Firebase Auth Authorized Domains. You can also sign in using the email/phone option below.';
  }
  if (raw.includes('network-request-failed')) {
    return isSw
      ? 'Hakuna muunganisho imara wa intaneti kuwasiliana na Google. Kagua mtandao wako kisha jaribu tena.'
      : 'Network error while contacting Google Sign-In. Check your internet connection and try again.';
  }
  if (raw.includes('account-exists-with-different-credential')) {
    return isSw
      ? 'Barua pepe hii tayari imesajiliwa kwa njia nyingine. Jaribu akaunti yako ya Google inayohusiana.'
      : 'This email is already linked to another sign-in method. Try signing in with the matching account.';
  }
  if (raw.includes('user-disabled')) {
    return isSw
      ? 'Akaunti hii ya Google imezuiwa kwenye mfumo. Wasiliana na msaada wa kiufundi.'
      : 'This Google account has been disabled. Please contact support.';
  }
  return isSw
    ? 'Kuingia kwa Google hakukukamilika. Hakikisha popups zimeruhusiwa na jaribu tena.'
    : 'Google sign-in did not complete. Please ensure popups are allowed and try again.';
}


