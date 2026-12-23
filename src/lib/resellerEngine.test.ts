import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateCaptiveLoginHtml,
  generateGatewayConfig,
  getVendorApGuide,
} from './hotspotEngine';
import {
  buildResellerPortalContext,
  canResellerOperateHotspot,
  computeResellerLiveMetrics,
  createNewResellerAccount,
  resolveResellerEffectiveStatus,
  sanitizeResellerForClient,
  summarizeResellerForOwner,
} from './resellerEngine';

test('createNewResellerAccount seeds default plans, settings, and 7-day starter grace period', () => {
  const now = new Date('2026-06-01T10:00:00.000Z');
  const acc = createNewResellerAccount({
    id: 'res_sinza01',
    fullName: 'Hassan Mwageni',
    businessName: 'Sinza Speed Wi-Fi',
    role: 'WiFi Operator',
    phone: '255754112233',
    email: 'hassan@sinzawifi.tz',
    passwordHash: 'salt:secret-hash',
    tier: 'Standard',
    now,
  });

  assert.equal(acc.role, 'WiFi Operator');
  assert.equal(acc.suspendedByOwner, false);
  assert.equal(acc.subscription.status, 'Grace');
  assert.equal(acc.subscription.monthlyFeeTzs, 15000);
  assert.ok(acc.plans.length >= 3);
  assert.equal(acc.settings.businessName, 'Sinza Speed Wi-Fi');
  assert.equal(canResellerOperateHotspot(acc, now).allowed, true);
});

test('sanitizeResellerForClient strips passwordHash and marks expired sessions', () => {
  const now = new Date('2026-06-01T10:00:00.000Z');
  const acc = createNewResellerAccount({
    id: 'res_test02',
    fullName: 'Neema Juma',
    businessName: 'Mbezi Hotspot',
    role: 'Reseller',
    phone: '255712334455',
    email: 'neema@mbezi.tz',
    passwordHash: 'abcdef:1234567890',
    now,
  });
  acc.sessions.push(
    {
      id: 'ses_live',
      voucherCode: 'BL-LIVE-1111',
      planName: 'Saa 24',
      clientMac: 'AA:BB:CC:DD:EE:01',
      clientIp: '10.5.50.10',
      routerName: 'MikroTik Main',
      apName: 'AP-1',
      speedLimit: '8M/8M',
      status: 'Connected',
      expiresAt: '2026-06-02T10:00:00.000Z',
      ownerId: acc.id,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      id: 'ses_old',
      voucherCode: 'BL-OLD-2222',
      planName: 'Masaa 10',
      clientMac: 'AA:BB:CC:DD:EE:02',
      clientIp: '10.5.50.11',
      routerName: 'MikroTik Main',
      apName: 'AP-1',
      speedLimit: '6M/6M',
      status: 'Connected',
      expiresAt: '2026-06-01T08:00:00.000Z',
      ownerId: acc.id,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    }
  );

  const safe = sanitizeResellerForClient(acc, now);
  assert.equal('passwordHash' in safe && safe.passwordHash !== undefined, false);
  assert.equal(safe.sessions.find((s) => s.id === 'ses_live')?.status, 'Connected');
  assert.equal(safe.sessions.find((s) => s.id === 'ses_old')?.status, 'Expired');
  assert.equal(safe.metrics?.connectedUsersCount, 1);
});

test('computeResellerLiveMetrics calculates today and total revenue accurately', () => {
  const now = new Date('2026-06-05T12:00:00.000Z');
  const acc = createNewResellerAccount({
    id: 'res_rev03',
    fullName: 'Baraka K.',
    businessName: 'Baraka Wi-Fi',
    role: 'WiFi Operator',
    phone: '255765001122',
    email: 'baraka@wifi.tz',
    passwordHash: 's:h',
    now,
  });

  acc.orders.push(
    {
      id: 'o1',
      orderId: 'BL111111111111',
      planId: 'plan-24h',
      planName: 'Saa 24',
      amountTzs: 1000,
      phone: '255754000001',
      provider: 'M-Pesa',
      status: 'Paid',
      ownerId: acc.id,
      createdAt: '2026-06-05T09:00:00.000Z',
      updatedAt: '2026-06-05T09:00:00.000Z',
    },
    {
      id: 'o2',
      orderId: 'BL222222222222',
      planId: 'plan-7d',
      planName: 'Wiki 1',
      amountTzs: 5000,
      phone: '255754000002',
      provider: 'Mixx by Yas',
      status: 'Paid',
      ownerId: acc.id,
      createdAt: '2026-06-04T18:00:00.000Z',
      updatedAt: '2026-06-04T18:00:00.000Z',
    },
    {
      id: 'o3',
      orderId: 'BL333333333333',
      planId: 'plan-10h',
      planName: 'Masaa 10',
      amountTzs: 500,
      phone: '255754000003',
      provider: 'Airtel Money',
      status: 'Pending',
      ownerId: acc.id,
      createdAt: '2026-06-05T11:00:00.000Z',
      updatedAt: '2026-06-05T11:00:00.000Z',
    }
  );

  const metrics = computeResellerLiveMetrics(acc, now);
  assert.equal(metrics.todayRevenueTzs, 1000);
  assert.equal(metrics.totalRevenueTzs, 6000);
  assert.equal(metrics.paidOrdersCount, 2);
});

test('Owner suspension and subscription expiry block reseller portal operations immediately', () => {
  const now = new Date('2026-06-01T10:00:00.000Z');
  const acc = createNewResellerAccount({
    id: 'res_lock04',
    fullName: 'Ally S.',
    businessName: 'Ally Spot',
    role: 'Reseller',
    phone: '255784998877',
    email: 'ally@spot.tz',
    passwordHash: 's:h',
    now,
  });

  // Suspended by Platform Owner overrides active/grace period
  acc.suspendedByOwner = true;
  assert.equal(resolveResellerEffectiveStatus(acc, now), 'Suspended');
  assert.deepEqual(canResellerOperateHotspot(acc, now), { allowed: false, reason: 'suspended' });
  const portalCtx = buildResellerPortalContext(acc, now);
  assert.equal(portalCtx.operational, false);
  assert.equal(portalCtx.blockReason, 'suspended');

  // Unsuspend, then expire subscription date
  acc.suspendedByOwner = false;
  acc.subscription.currentPeriodEnd = '2026-05-30T10:00:00.000Z';
  assert.equal(resolveResellerEffectiveStatus(acc, now), 'Expired');
  assert.deepEqual(canResellerOperateHotspot(acc, now), {
    allowed: false,
    reason: 'subscription_expired',
  });

  const ownerRow = summarizeResellerForOwner(acc, now);
  assert.equal(ownerRow.effectiveStatus, 'Expired');
  assert.equal(ownerRow.daysRemaining, 0);
});

test('Billing Operator role initializes and generates reseller+serial-scoped MikroTik & AP setup', () => {
  const now = new Date('2026-06-10T09:00:00.000Z');
  const acc = createNewResellerAccount({
    id: 'res_bill09',
    fullName: 'Juma Mwita',
    businessName: 'Mwita Fiber Billing',
    role: 'Billing Operator',
    phone: '255754889900',
    email: 'juma@mwitabilling.tz',
    passwordHash: 'salt:hash',
    tier: 'Standard',
    now,
  });

  assert.equal(acc.role, 'Billing Operator');
  assert.equal(acc.subscription.monthlyFeeTzs, 15000);
  const ownerRow = summarizeResellerForOwner(acc, now);
  assert.equal(ownerRow.role, 'Billing Operator');

  const routerCfg = generateGatewayConfig({
    router: {
      id: 'rtr_1',
      name: 'MikroTik Kuu',
      deviceType: 'OpenWrt / CoovaChilli',
      location: 'Mwanza',
      address: '192.168.88.1',
      apiPort: 8729,
      useTls: true,
      username: 'bandolink',
      routerOsVersion: 'v7',
      hotspotInterface: 'bridge-hotspot',
      hotspotSubnet: '10.5.50.0/24',
      captiveLoginUrl: 'https://bandolink.net/portal?reseller=res_bill09&sn=OWRT9988',
      serialNumber: 'OWRT9988',
      status: 'Configured',
      ownerId: acc.id,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    settings: acc.settings,
    plans: acc.plans,
    portalOrigin: 'https://bandolink.net',
    resellerId: acc.id,
  });
  assert.match(routerCfg, /reseller=res_bill09&sn=OWRT9988/);

  const loginHtml = generateCaptiveLoginHtml({
    portalUrl: 'https://bandolink.net/portal',
    businessName: acc.businessName,
    deviceSerial: 'HE808492A1B',
    resellerId: acc.id,
  });
  assert.match(loginHtml, /reseller=res_bill09&sn=HE808492A1B/);

  const apSteps = getVendorApGuide(
    'Ubiquiti UniFi',
    {
      id: 'ap_1',
      name: 'UniFi U6',
      vendor: 'Ubiquiti UniFi',
      model: 'U6-Pro',
      serialNumber: 'U6PRO1234',
      portalMode: 'Standalone Captive Portal',
      routerId: 'standalone',
      routerName: 'Standalone Portal',
      macAddress: '74:AC:B9:00:11:22',
      ipAddress: '192.168.88.2',
      ssid: 'Mwita-WiFi',
      band: 'Wi-Fi 6',
      channel: 'Auto',
      vlanId: 0,
      location: 'Mwanza',
      connectedClients: 0,
      status: 'Online',
      ownerId: acc.id,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    undefined,
    'https://bandolink.net',
    acc.id
  );
  assert.ok(apSteps.some((step) => step.includes('reseller=res_bill09&sn=U6PRO1234')));
});

