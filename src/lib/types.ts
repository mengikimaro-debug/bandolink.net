export type PaymentProvider = 'M-Pesa' | 'Mixx by Yas' | 'Airtel Money' | 'Halopesa' | 'Cash';
export type VoucherStatus = 'Active' | 'Used' | 'Expired' | 'Revoked';
export type RouterStatus = 'Online' | 'Configured' | 'Offline';
export type ApStatus = 'Online' | 'Offline' | 'Maintenance';

export type GatewayDeviceType =
  | 'MikroTik RouterOS'
  | 'OpenWrt / CoovaChilli'
  | 'pfSense / OPNsense'
  | 'Ubiquiti Gateway'
  | 'TP-Link Omada Gateway'
  | 'Ruijie Gateway'
  | 'Generic RADIUS NAS';

export type ApPortalMode = 'Bridge Behind Gateway' | 'Standalone Captive Portal';

export type ApVendor =
  | 'Ubiquiti UniFi'
  | 'TP-Link Omada'
  | 'MikroTik cAP/wAP'
  | 'Ruijie Reyee'
  | 'Cambium'
  | 'Grandstream GWN'
  | 'Aruba / Cisco Meraki'
  | 'OpenWrt AP'
  | 'Tenda'
  | 'Other';

export type ApBand = '2.4GHz' | '5GHz' | 'Dual-Band' | 'Wi-Fi 6';
export type OrderStatus = 'Pending' | 'Paid' | 'Failed';
export type SessionStatus = 'Connected' | 'Disconnected' | 'Expired';
export type LeadStatus = 'New' | 'Contacted' | 'Closed';
export type PlanServiceType = 'Hotspot' | 'PPPoE' | 'Both';
export type PppoeStatus = 'Active' | 'Suspended' | 'Expired';
export type StaffRole = 'Admin' | 'Technician' | 'Reseller' | 'Cashier';
export type StaffStatus = 'Active' | 'Suspended';
export type TicketPriority = 'Low' | 'Medium' | 'High';
export type TicketStatus = 'Open' | 'In Progress' | 'Resolved';

export interface HotspotPlan {
  id: string;
  name: string;
  serviceType?: PlanServiceType;
  durationMinutes: number;
  durationLabel: string;
  priceTzs: number;
  speedLimit: string;
  burstLimit?: string;
  burstThreshold?: string;
  burstTime?: string;
  fupLimitGb?: number;
  fupThrottleSpeed?: string;
  maxDevices: number;
  active: boolean;
  ownerId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Voucher {
  id: string;
  code: string;
  planId: string;
  planName: string;
  priceTzs: number;
  durationMinutes: number;
  speedLimit: string;
  status: VoucherStatus;
  usedByPhone?: string;
  expiresAt?: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface MikrotikRouter {
  id: string;
  name: string;
  deviceType?: GatewayDeviceType;
  location: string;
  address: string;
  apiPort: number;
  useTls: boolean;
  username: string;
  routerOsVersion: 'v7' | 'v6';
  hotspotInterface: string;
  hotspotSubnet: string;
  captiveLoginUrl: string;
  radiusSecretHint?: string;
  certFingerprint?: string;
  serialNumber: string;
  wireguardEnabled?: boolean;
  wireguardIp?: string;
  status: RouterStatus;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccessPoint {
  id: string;
  name: string;
  vendor: ApVendor;
  model: string;
  serialNumber?: string;
  portalMode?: ApPortalMode;
  routerId: string;
  routerName: string;
  macAddress: string;
  ipAddress: string;
  ssid: string;
  band: ApBand;
  channel: string;
  vlanId: number;
  location: string;
  connectedClients: number;
  status: ApStatus;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface PppoeSubscriber {
  id: string;
  fullName: string;
  phone: string;
  username: string;
  passwordHint: string;
  planId: string;
  planName: string;
  speedLimit: string;
  burstLimit?: string;
  fupLimitGb: number;
  dataUsedGb: number;
  monthlyPriceTzs: number;
  routerId: string;
  routerName: string;
  staticIp?: string;
  status: PppoeStatus;
  expiresAt: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffMember {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  role: StaffRole;
  assignedSite: string;
  commissionRate: number;
  posBalanceTzs: number;
  vouchersSold: number;
  status: StaffStatus;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicket {
  id: string;
  ticketCode: string;
  subject: string;
  customerName: string;
  customerPhone: string;
  deviceSerial?: string;
  assignedTo: string;
  priority: TicketPriority;
  status: TicketStatus;
  notes: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentOrder {
  id: string;
  orderId: string;
  planId: string;
  planName: string;
  amountTzs: number;
  phone: string;
  provider: PaymentProvider;
  status: OrderStatus;
  voucherCode?: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface HotspotSession {
  id: string;
  voucherCode: string;
  planName: string;
  clientMac: string;
  clientIp: string;
  routerName: string;
  apName: string;
  deviceSerial?: string;
  speedLimit: string;
  status: SessionStatus;
  expiresAt: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface PortalSettings {
  businessName: string;
  wifiSsid: string;
  supportPhone: string;
  captiveLoginUrl: string;
  radiusHost: string;
  radiusAuthPort: number;
  radiusAcctPort: number;
  welcomeMessage: string;
  offlineThresholdMinutes?: number;
  ownerId: string;
  updatedAt: string;
}

export interface LeadRequest {
  id: string;
  name: string;
  business: string;
  contact: string;
  apCount: string;
  status: LeadStatus;
  createdAt: string;
}

export interface GatewayHealth {
  selcomConfigured: boolean;
  callbackConfigured: boolean;
  smsGatewayEnabled?: boolean;
  smsGatewaySecretConfigured?: boolean;
  radiusConfigured: boolean;
  routerLoginUrl: string;
  radiusHost: string;
  radiusAuthPort: number;
  radiusAcctPort: number;
}

export interface MikrotikInspectResult {
  reachable: boolean;
  mode: 'live-tls' | 'live-tcp' | 'private-lan-guidance';
  address: string;
  port: number;
  latencyMs?: number;
  certFingerprint?: string;
  certSubject?: string;
  validTo?: string;
  message: string;
  checklist?: string[];
}

export interface SerialHardwareHint {
  serialNumber: string;
  detectedVendor: string;
  suggestedDeviceType: GatewayDeviceType;
  suggestedApVendor: ApVendor;
  confidence: 'exact' | 'prefix' | 'generic';
  summary: string;
}

export interface IdentifiedDeviceResult {
  found: boolean;
  kind: 'router' | 'accessPoint' | 'unregistered';
  serialNumber: string;
  router?: MikrotikRouter;
  accessPoint?: AccessPoint;
  hardwareHint: SerialHardwareHint;
}

export type OnboardingStage = 'needs_join' | 'needs_device' | 'ready';

export type SubscriptionTier = 'Standard' | 'Pro';
export type SubscriptionStatus = 'Active' | 'Grace' | 'Expired';

export interface OperatorProfile {
  id: string;
  fullName: string;
  businessName: string;
  phone: string;
  email: string;
  selectedTier: SubscriptionTier;
  authMethod: 'owner' | 'google' | 'account' | 'device-link';
  isPlatformOwner?: boolean;
  joinedAt: string;
  lastLoginAt: string;
  lastLogoutAt?: string;
  ownerId: string;
  updatedAt?: string;
}

export interface OperatorSubscription {
  id: string;
  tier: SubscriptionTier;
  planName: string;
  monthlyFeeTzs: number;
  setupFeeTzs: number;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  autoRenewReminder: boolean;
  lastPaymentPhone?: string;
  lastPaymentProvider?: PaymentProvider;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionInvoice {
  id: string;
  invoiceNumber: string;
  tier: SubscriptionTier;
  planName: string;
  amountTzs: number;
  phone: string;
  provider: PaymentProvider;
  status: OrderStatus;
  periodStart: string;
  periodEnd: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerOrderRecord {
  id: string;
  orderId: string;
  planId: string;
  planName: string;
  durationLabel: string;
  speedLimit: string;
  amountTzs: number;
  phone: string;
  provider: PaymentProvider;
  status: OrderStatus;
  voucherCode?: string;
  createdAt: string;
}

export interface CustomerVoucherRecord {
  code: string;
  planName: string;
  speedLimit: string;
  durationMinutes: number;
  status: 'Active' | 'Used' | 'Expired';
  savedAt: string;
  expiresAt?: string;
}

export interface CustomerSessionRecord {
  id: string;
  voucherCode: string;
  planName: string;
  speedLimit: string;
  clientIp: string;
  clientMac: string;
  hotspotSsid: string;
  routerName: string;
  status: SessionStatus;
  startedAt: string;
  expiresAt: string;
}

export interface CustomerSupportMessage {
  id: string;
  subject: string;
  message: string;
  status: 'Sent' | 'Reviewed';
  createdAt: string;
}

export interface CustomerAccount {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  authMethod: 'phone-pin' | 'google';
  googleUid?: string;
  pinHash?: string;
  preferredProvider: PaymentProvider;
  orders: CustomerOrderRecord[];
  vouchers: CustomerVoucherRecord[];
  activeSession: CustomerSessionRecord | null;
  supportMessages: CustomerSupportMessage[];
  joinedAt: string;
  lastLoginAt: string;
  lastLogoutAt?: string;
  updatedAt: string;
}

export type ResellerRole = 'Reseller' | 'WiFi Operator' | 'Billing Operator';
export type ResellerEffectiveStatus = 'Active' | 'Grace' | 'Expired' | 'Suspended';

export interface ResellerMetrics {
  totalRevenueTzs: number;
  todayRevenueTzs: number;
  paidOrdersCount: number;
  connectedUsersCount: number;
  activeVouchersCount: number;
  usedVouchersCount: number;
  routersCount: number;
  accessPointsCount: number;
  daysRemaining: number;
  effectiveStatus: ResellerEffectiveStatus;
  operational: boolean;
}

export interface ResellerAccount {
  id: string;
  fullName: string;
  businessName: string;
  role: ResellerRole;
  phone: string;
  email: string;
  passwordHash?: string;
  suspendedByOwner: boolean;
  suspensionReason?: string;
  subscription: OperatorSubscription;
  invoices: SubscriptionInvoice[];
  plans: HotspotPlan[];
  routers: MikrotikRouter[];
  accessPoints: AccessPoint[];
  vouchers: Voucher[];
  orders: PaymentOrder[];
  sessions: HotspotSession[];
  settings: PortalSettings;
  metrics?: ResellerMetrics;
  joinedAt: string;
  lastLoginAt: string;
  lastLogoutAt?: string;
  updatedAt: string;
}

export interface OwnerResellerSummary {
  id: string;
  fullName: string;
  businessName: string;
  role: ResellerRole;
  phone: string;
  email: string;
  suspendedByOwner: boolean;
  suspensionReason?: string;
  tier: SubscriptionTier;
  monthlyFeeTzs: number;
  subscriptionStatus: SubscriptionStatus;
  effectiveStatus: ResellerEffectiveStatus;
  currentPeriodEnd: string;
  daysRemaining: number;
  totalRevenueTzs: number;
  todayRevenueTzs: number;
  connectedUsersCount: number;
  paidOrdersCount: number;
  activeVouchersCount: number;
  routersCount: number;
  accessPointsCount: number;
  routers: MikrotikRouter[];
  accessPoints: AccessPoint[];
  totalFeesPaidTzs: number;
  joinedAt: string;
  lastLoginAt: string;
  lastLogoutAt?: string;
}

export interface PortalContextData {
  scope: 'platform' | 'reseller';
  resellerId?: string;
  businessName: string;
  wifiSsid: string;
  supportPhone: string;
  welcomeMessage: string;
  captiveLoginUrl: string;
  operational: boolean;
  blockReason?: 'suspended' | 'subscription_expired';
  plans: HotspotPlan[];
  routers: MikrotikRouter[];
  accessPoints: AccessPoint[];
}

