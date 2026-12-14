import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCaptiveAutoLoginPayload,
  buildDailyRevenueSeries,
  buildHardwareSetupSummarySteps,
  calculateRevenueMetrics,
  canAccessSystemModule,
  computeResellerCommission,
  createEmptyWorkspaceDefaults,
  createInitialSeedData,
  detectHardwareBySerialPrefix,
  detectMobileProvider,
  formatDuration,
  formatMikrotikRateLimit,
  formatTzs,
  generateCaptiveLoginHtml,
  generateGatewayConfig,
  generateMikrotikScript,
  generatePppoeMikrotikScript,
  generateVoucherBatch,
  generateWireguardOnboardScript,
  getDeviceSetupSteps,
  getVendorApGuide,
  identifyDeviceBySerial,
  isSafeHttpUrl,
  isValidSerialNumber,
  isValidVoucherCode,
  normalizeSerialNumber,
  normalizeTanzanianPhone,
  parseCaptivePortalParams,
  resolveCaptivePortalAccess,
  resolveOnboardingState,
  SUBSCRIPTION_TIERS,
  createInitialOperatorSubscription,
  calculateSubscriptionDaysRemaining,
  resolveSubscriptionStatus,
  extendSubscriptionPeriod,
  findOperatorAccountByIdentifier,
  formatGoogleAuthErrorMessage,
  sanitizeGoogleOperatorNames,
  validateDeviceSetupStep,
} from './hotspotEngine';

test('normalizes Tanzanian phone numbers and detects mobile money network', () => {
  assert.equal(normalizeTanzanianPhone('0754 123 456'), '255754123456');
  assert.equal(normalizeTanzanianPhone('+255 713 000 999'), '255713000999');
  assert.equal(normalizeTanzanianPhone('0784112233'), '255784112233');
  assert.equal(normalizeTanzanianPhone('0621998877'), '255621998877');
  assert.equal(normalizeTanzanianPhone('12345'), null);

  assert.equal(detectMobileProvider('0754123456'), 'M-Pesa');
  assert.equal(detectMobileProvider('0713123456'), 'Mixx by Yas');
  assert.equal(detectMobileProvider('0784123456'), 'Airtel Money');
  assert.equal(detectMobileProvider('0621123456'), 'Halopesa');
});

test('validates voucher codes and generates unique batches', () => {
  assert.equal(isValidVoucherCode('BL-24H-8821'), true);
  assert.equal(isValidVoucherCode('A1'), false);
  assert.equal(isValidVoucherCode('-BAD-CODE-'), false);

  const seed = createInitialSeedData('op-1');
  const batch = generateVoucherBatch({
    prefix: 'VIP',
    count: 15,
    plan: seed.plans[0],
    ownerId: 'op-1',
  });
  assert.equal(batch.length, 15);
  const uniqueCodes = new Set(batch.map((v) => v.code));
  assert.equal(uniqueCodes.size, 15);
  for (const v of batch) {
    assert.equal(isValidVoucherCode(v.code), true);
    assert.ok(v.code.startsWith('VIP-'));
    assert.equal(v.status, 'Active');
  }
});

test('formats currency and durations accurately', () => {
  assert.equal(formatTzs(25000), 'TZS 25,000');
  assert.equal(formatDuration(60), 'Saa 1');
  assert.equal(formatDuration(1440), 'Siku 1 (Saa 24)');
  assert.equal(formatDuration(10080), 'Wiki 1 (Siku 7)');
});

test('computes revenue metrics and 7-day series accurately', () => {
  const seed = createInitialSeedData('op-1');
  const metrics = calculateRevenueMetrics(seed.orders, seed.vouchers, seed.sessions);
  assert.equal(metrics.paidOrdersCount, 8);
  assert.equal(metrics.totalRevenueTzs, 75000);
  assert.equal(metrics.activeVouchers, 3);
  assert.equal(metrics.connectedSessions, 2);

  const series = buildDailyRevenueSeries(seed.orders, 7);
  assert.equal(series.length, 7);
  const seriesSum = series.reduce((sum, day) => sum + day.revenueTzs, 0);
  assert.equal(seriesSum, 75000);
});

test('validates and identifies MikroTik, compatible gateways, and Access Points by Serial Number', () => {
  assert.equal(normalizeSerialNumber(' he80 8492 a1b '), 'HE808492A1B');
  assert.equal(isValidSerialNumber('HE808492A1B'), true);
  assert.equal(isValidSerialNumber('OWRT-9988-TZ1'), true);
  assert.equal(isValidSerialNumber('AB'), false);
  assert.equal(isValidSerialNumber('-BAD-'), false);

  const mtHint = detectHardwareBySerialPrefix('HE808492A1B');
  assert.equal(mtHint.suggestedDeviceType, 'MikroTik RouterOS');

  const owrtHint = detectHardwareBySerialPrefix('OWRT-9988-TZ1');
  assert.equal(owrtHint.suggestedDeviceType, 'OpenWrt / CoovaChilli');

  const ruijieHint = detectHardwareBySerialPrefix('G1RJ88442211');
  assert.equal(ruijieHint.suggestedApVendor, 'Ruijie Reyee');

  const genericHint = detectHardwareBySerialPrefix('XYZ-2026-0099');
  assert.equal(genericHint.suggestedDeviceType, 'Generic RADIUS NAS');

  const seed = createInitialSeedData('op-1');
  const foundRouter = identifyDeviceBySerial('he808492a1b', seed.routers, seed.accessPoints);
  assert.equal(foundRouter.found, true);
  assert.equal(foundRouter.kind, 'router');
  assert.equal(foundRouter.router?.id, 'rtr-sinza-main');

  const foundAp = identifyDeviceBySerial('EAP-225O4412', seed.routers, seed.accessPoints);
  assert.equal(foundAp.found, true);
  assert.equal(foundAp.kind, 'accessPoint');
  assert.equal(foundAp.accessPoint?.id, 'ap-sinza-outdoor');

  const unknown = identifyDeviceBySerial('PF-SENSE-7788', seed.routers, seed.accessPoints);
  assert.equal(unknown.found, false);
  assert.equal(unknown.kind, 'unregistered');
  assert.equal(unknown.hardwareHint.suggestedDeviceType, 'pfSense / OPNsense');
});

test('generates valid MikroTik, OpenWrt, pfSense, and Generic RADIUS configs embedding Serial Number', () => {
  const seed = createInitialSeedData('op-1');
  const script = generateMikrotikScript({
    router: seed.routers[0],
    settings: seed.settings,
    plans: seed.plans,
    portalOrigin: 'https://bandolink.net',
    radiusSecret: 'SuperSecretKey1234',
  });
  assert.match(script, /\/system identity set name="HE808492A1B"/);
  assert.match(script, /\/radius add service=hotspot address=radius\.bandolink\.net/);
  assert.match(script, /authentication-port=1812 accounting-port=1813/);
  assert.match(script, /\/ip hotspot walled-garden add dst-host="bandolink\.net"/);
  assert.match(script, /\/ip hotspot walled-garden add dst-host="\*\.bandolink\.net"/);
  assert.match(script, /\/api\/devices\/checkin\?sn=/);
  assert.match(script, /\/ip hotspot user profile add name="plan-24h" rate-limit="8M\/8M 12M\/12M 5M\/5M 20s\/20s"/);

  const openWrtConfig = generateGatewayConfig({
    router: {
      ...seed.routers[0],
      name: 'OpenWrt Mbezi',
      deviceType: 'OpenWrt / CoovaChilli',
      serialNumber: 'OWRT-9988-TZ1',
    },
    settings: seed.settings,
    plans: seed.plans,
    portalOrigin: 'https://bandolink.net',
    radiusSecret: 'SuperSecretKey1234',
  });
  assert.match(openWrtConfig, /HS_NASID="OWRT-9988-TZ1"/);
  assert.match(openWrtConfig, /HS_UAMFORMAT="https:\/\/bandolink\.net\/portal\?sn=OWRT-9988-TZ1"/);

  const pfSenseConfig = generateGatewayConfig({
    router: {
      ...seed.routers[0],
      name: 'pfSense Hotel',
      deviceType: 'pfSense / OPNsense',
      serialNumber: 'PF-HOTEL-2026',
    },
    settings: seed.settings,
    plans: seed.plans,
    portalOrigin: 'https://bandolink.net',
    radiusSecret: 'SuperSecretKey1234',
  });
  assert.match(pfSenseConfig, /RADIUS NAS Identifier \(Serial Number\): PF-HOTEL-2026/);

  const html = generateCaptiveLoginHtml({
    portalUrl: 'https://bandolink.net/portal',
    businessName: 'BandoLink.net',
    deviceSerial: 'HE808492A1B',
  });
  assert.match(html, /sn=HE808492A1B/);
  assert.match(html, /\$\(mac\)/);
  assert.match(html, /\$\(link-login-only\)/);
});

test('produces Bridge Mode and Standalone Captive Portal AP setup steps with Serial Number', () => {
  const seed = createInitialSeedData('op-1');
  const unifiSteps = getVendorApGuide('Ubiquiti UniFi', seed.accessPoints[0], seed.routers[0], 'https://bandolink.net');
  assert.ok(unifiSteps.length >= 5);
  assert.ok(unifiSteps.some((step) => step.includes('UniFi Network Controller')));

  const standaloneOmadaSteps = getVendorApGuide(
    'TP-Link Omada',
    seed.accessPoints[1],
    undefined,
    'https://bandolink.net'
  );
  assert.ok(standaloneOmadaSteps.some((step) => step.includes('https://bandolink.net/portal?sn=EAP-225O4412')));
  assert.ok(standaloneOmadaSteps.some((step) => step.includes('NAS-Identifier (Serial Number) = "EAP-225O4412"')));
});

test('formats MikroTik Burst/FUP rate limits, generates WireGuard & PPPoE scripts, and computes reseller commissions', () => {
  const seed = createInitialSeedData('op-1');
  assert.equal(
    formatMikrotikRateLimit({ speedLimit: '10M/10M', burstLimit: '15M/15M', burstThreshold: '6M/6M', burstTime: '20s/20s' }),
    '10M/10M 15M/15M 6M/6M 20s/20s'
  );
  assert.equal(formatMikrotikRateLimit({ speedLimit: '5M/5M' }), '5M/5M');

  const wgScript = generateWireguardOnboardScript({
    router: seed.routers[0],
    settings: seed.settings,
    portalOrigin: 'https://bandolink.net',
  });
  assert.match(wgScript, /\/interface wireguard add name="wg-bandolink"/);
  assert.match(wgScript, /10\.99\.0\.11\/24/);
  assert.match(wgScript, /HE808492A1B/);

  const pppoeScript = generatePppoeMikrotikScript({
    router: seed.routers[0],
    plans: seed.plans,
    subscribers: seed.pppoeSubscribers,
    settings: seed.settings,
  });
  assert.match(pppoeScript, /\/interface pppoe-server server add/);
  assert.match(pppoeScript, /\/ppp secret add name="mussa\.sinza"/);
  assert.match(pppoeScript, /FUP 300GB/);

  assert.equal(computeResellerCommission(100000, 12), 12000);
  assert.equal(computeResellerCommission(50000, 0), 0);
});

test('parses MikroTik/AP captive portal redirect parameters and builds safe auto-login payloads', () => {
  assert.equal(isSafeHttpUrl('http://10.5.50.1/login'), true);
  assert.equal(isSafeHttpUrl('https://hotspot.bandolink.net/login'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,hi'), false);

  const mikrotik = parseCaptivePortalParams(
    '?sn=HE808492A1B&mac=AA:BB:CC:DD:EE:FF&ip=10.5.50.88&link-login=http%3A%2F%2F10.5.50.1%2Flogin&link-orig=https%3A%2F%2Fgoogle.com',
    'http://hotspot.bandolink.net/login'
  );
  assert.equal(mikrotik.serial, 'HE808492A1B');
  assert.equal(mikrotik.mac, 'AA:BB:CC:DD:EE:FF');
  assert.equal(mikrotik.ip, '10.5.50.88');
  assert.equal(mikrotik.linkLogin, 'http://10.5.50.1/login');
  assert.equal(mikrotik.linkOrig, 'https://google.com');
  assert.equal(mikrotik.hasExplicitRouterRedirect, true);

  const autoPayload = buildCaptiveAutoLoginPayload({
    linkLogin: mikrotik.linkLogin,
    linkOrig: mikrotik.linkOrig,
    voucherCode: 'bl-24h-9001',
    hasExplicitRouterRedirect: mikrotik.hasExplicitRouterRedirect,
  });
  assert.equal(autoPayload.shouldAutoSubmit, true);
  assert.equal(autoPayload.actionUrl, 'http://10.5.50.1/login');
  assert.deepEqual(autoPayload.fields, {
    username: 'BL-24H-9001',
    password: 'BL-24H-9001',
    dst: 'https://google.com',
    popup: 'true',
  });

  // Preview mode (no explicit link-login from router) should NOT auto-submit an external form
  const preview = parseCaptivePortalParams('?sn=HE808492A1B', 'http://hotspot.bandolink.net/login');
  assert.equal(preview.hasExplicitRouterRedirect, false);
  const previewPayload = buildCaptiveAutoLoginPayload({
    linkLogin: preview.linkLogin,
    linkOrig: preview.linkOrig,
    voucherCode: 'BL-24H-9001',
    hasExplicitRouterRedirect: preview.hasExplicitRouterRedirect,
  });
  assert.equal(previewPayload.shouldAutoSubmit, false);

  // Malicious link-login URL must be rejected cleanly
  const malicious = parseCaptivePortalParams(
    '?link-login=javascript:alert(1)&link-orig=javascript:void(0)',
    'http://hotspot.bandolink.net/login'
  );
  assert.equal(malicious.hasExplicitRouterRedirect, false);
  assert.equal(malicious.linkLogin, 'http://hotspot.bandolink.net/login');
  assert.equal(malicious.linkOrig, 'https://bandolink.net');
});

test('enforces account join and MikroTik/AP linking before unlocking dashboard and captive portal', () => {
  assert.equal(
    resolveOnboardingState({ isAuthenticated: false, routersCount: 0, accessPointsCount: 0 }),
    'needs_join'
  );
  assert.equal(
    resolveOnboardingState({ isAuthenticated: true, routersCount: 0, accessPointsCount: 0 }),
    'needs_device'
  );
  assert.equal(
    resolveOnboardingState({ isAuthenticated: true, routersCount: 1, accessPointsCount: 0 }),
    'ready'
  );
  assert.equal(
    resolveOnboardingState({ isAuthenticated: true, routersCount: 0, accessPointsCount: 1 }),
    'ready'
  );

  assert.deepEqual(
    resolveCaptivePortalAccess({ hasUrlSerial: false, routersCount: 0, accessPointsCount: 0 }),
    { ready: false, reason: 'no_device_linked' }
  );
  assert.deepEqual(
    resolveCaptivePortalAccess({ hasUrlSerial: true, routersCount: 0, accessPointsCount: 0 }),
    { ready: true }
  );
  assert.deepEqual(
    resolveCaptivePortalAccess({ hasUrlSerial: false, routersCount: 1, accessPointsCount: 0 }),
    { ready: true }
  );
  assert.deepEqual(
    resolveCaptivePortalAccess({
      hasUrlSerial: true,
      routersCount: 1,
      accessPointsCount: 1,
      subscriptionExpired: true,
    }),
    { ready: false, reason: 'subscription_expired' }
  );
  assert.equal(canAccessSystemModule('needs_join', 'overview'), false);
  assert.equal(canAccessSystemModule('needs_join', 'link-device'), false);
  assert.equal(canAccessSystemModule('needs_device', 'link-device'), true);
  assert.equal(canAccessSystemModule('needs_device', 'overview'), false);
  assert.equal(canAccessSystemModule('needs_device', 'plans'), false);
  assert.equal(canAccessSystemModule('needs_device', 'vouchers'), false);
  assert.equal(canAccessSystemModule('needs_device', 'pppoe'), false);
  assert.equal(canAccessSystemModule('needs_device', 'subscription'), false);
  assert.equal(canAccessSystemModule('ready', 'overview'), true);
  assert.equal(canAccessSystemModule('ready', 'subscription'), true);

  const empty = createEmptyWorkspaceDefaults('owner_1');
  assert.equal(empty.routers.length, 0);
  assert.equal(empty.accessPoints.length, 0);
  assert.equal(empty.vouchers.length, 0);
  assert.equal(empty.orders.length, 0);
  assert.equal(empty.sessions.length, 0);
  assert.deepEqual(
    empty.plans.map((p) => ({
      id: p.id,
      durationMinutes: p.durationMinutes,
      priceTzs: p.priceTzs,
    })),
    [
      { id: 'plan-10h', durationMinutes: 600, priceTzs: 500 },
      { id: 'plan-24h', durationMinutes: 1440, priceTzs: 1000 },
      { id: 'plan-3d', durationMinutes: 4320, priceTzs: 2500 },
      { id: 'plan-7d', durationMinutes: 10080, priceTzs: 5000 },
    ]
  );
});

test('manages monthly subscription tiers, days remaining, renewals, and returning operator lookup', () => {
  const fixedNow = new Date('2026-12-01T10:00:00.000Z');
  assert.equal(SUBSCRIPTION_TIERS.Standard.monthlyFeeTzs, 15000);
  assert.equal(SUBSCRIPTION_TIERS.Pro.monthlyFeeTzs, 30000);

  const sub = createInitialOperatorSubscription('op_1', 'Pro', fixedNow);
  assert.equal(sub.tier, 'Pro');
  assert.equal(sub.monthlyFeeTzs, 30000);
  assert.equal(sub.status, 'Grace');
  assert.equal(calculateSubscriptionDaysRemaining(sub.currentPeriodEnd, fixedNow), 7);
  assert.equal(resolveSubscriptionStatus(sub, fixedNow), 'Grace');

  const futureExpired = new Date('2026-12-20T10:00:00.000Z');
  assert.equal(calculateSubscriptionDaysRemaining(sub.currentPeriodEnd, futureExpired), 0);
  assert.equal(resolveSubscriptionStatus(sub, futureExpired), 'Expired');

  const extended = extendSubscriptionPeriod(sub.currentPeriodEnd, 1, fixedNow);
  assert.equal(
    calculateSubscriptionDaysRemaining(extended.periodEnd, fixedNow),
    37
  );

  const accounts = [
    {
      id: 'op_1',
      fullName: 'Asha Juma',
      businessName: 'Kilimanjaro Wi-Fi',
      phone: '0754 111 222',
      email: 'asha@kilimanjaro.co.tz',
      selectedTier: 'Standard' as const,
      authMethod: 'account' as const,
      joinedAt: fixedNow.toISOString(),
      lastLoginAt: fixedNow.toISOString(),
      ownerId: 'op_1',
    },
  ];
  assert.equal(findOperatorAccountByIdentifier(accounts, 'ASHA@KILIMANJARO.CO.TZ')?.id, 'op_1');
  assert.equal(findOperatorAccountByIdentifier(accounts, '+255 754 111 222')?.id, 'op_1');
  assert.equal(findOperatorAccountByIdentifier(accounts, 'unknown@test.tz'), null);
});

test('enforces step-by-step device setup validation and builds hardware setup checklist', () => {
  const swSteps = getDeviceSetupSteps('sw', 'router');
  assert.equal(swSteps.length, 4);
  assert.equal(swSteps[0].step, 1);
  assert.equal(swSteps[3].step, 4);

  assert.equal(
    validateDeviceSetupStep({
      step: 2,
      kind: 'router',
      serialNumber: 'ab',
      deviceName: '',
      deviceLocation: '',
      lang: 'sw',
    }).valid,
    false
  );

  assert.equal(
    validateDeviceSetupStep({
      step: 2,
      kind: 'router',
      serialNumber: 'HE808492A1B',
      deviceName: '',
      deviceLocation: '',
      existingSerials: ['HE808492A1B'],
      lang: 'sw',
    }).valid,
    false
  );

  assert.equal(
    validateDeviceSetupStep({
      step: 2,
      kind: 'router',
      serialNumber: 'HE808492A1B',
      deviceName: '',
      deviceLocation: '',
      lang: 'sw',
    }).valid,
    true
  );

  assert.equal(
    validateDeviceSetupStep({
      step: 3,
      kind: 'router',
      serialNumber: 'HE808492A1B',
      deviceName: 'Sinza RB4011',
      deviceLocation: '',
      lang: 'sw',
    }).valid,
    false
  );

  assert.equal(
    validateDeviceSetupStep({
      step: 4,
      kind: 'router',
      serialNumber: 'HE808492A1B',
      deviceName: 'Sinza RB4011',
      deviceLocation: 'Sinza Mori',
      setupConfirmed: false,
      lang: 'sw',
    }).valid,
    false
  );

  assert.equal(
    validateDeviceSetupStep({
      step: 4,
      kind: 'router',
      serialNumber: 'HE808492A1B',
      deviceName: 'Sinza RB4011',
      deviceLocation: 'Sinza Mori',
      setupConfirmed: true,
      lang: 'sw',
    }).valid,
    true
  );

  const routerSteps = buildHardwareSetupSummarySteps({
    kind: 'router',
    serialNumber: 'HE808492A1B',
    deviceType: 'MikroTik RouterOS',
    ssid: 'Kilimanjaro-WiFi',
    radiusHost: 'radius.bandolink.net',
    portalOrigin: 'https://bandolink.net',
    lang: 'sw',
  });
  assert.equal(routerSteps.length, 4);
  assert.ok(routerSteps.some((s) => s.includes('HE808492A1B')));
  assert.ok(routerSteps.some((s) => s.includes('https://bandolink.net/portal?sn=HE808492A1B')));
});

test('normalizes Google account operator names for Firestore rules and formats Google auth errors cleanly', () => {
  // Single-character or empty Google display names must still meet >= 2 and <= 80 rule bounds
  const shortName = sanitizeGoogleOperatorNames({
    displayName: 'J',
    email: 'j@gmail.com',
    uid: 'uid_abc123456',
  });
  assert.ok(shortName.fullName.length >= 2 && shortName.fullName.length <= 80);
  assert.ok(shortName.businessName.length >= 2 && shortName.businessName.length <= 80);
  assert.equal(shortName.email, 'j@gmail.com');

  const emptyName = sanitizeGoogleOperatorNames({
    displayName: '',
    email: '   ',
    uid: 'uid_xyz987654',
  });
  assert.ok(emptyName.fullName.length >= 2 && emptyName.fullName.length <= 80);
  assert.ok(emptyName.businessName.length >= 2 && emptyName.businessName.length <= 80);
  assert.ok(emptyName.email.includes('@bandolink.net'));

  const longName = sanitizeGoogleOperatorNames({
    displayName: 'A'.repeat(120),
    email: 'LONG.USER@Gmail.Com',
    uid: 'uid_long111',
  });
  assert.equal(longName.fullName.length, 80);
  assert.ok(longName.businessName.length >= 2 && longName.businessName.length <= 80);
  assert.equal(longName.email, 'long.user@gmail.com');

  assert.match(formatGoogleAuthErrorMessage('auth/popup-blocked', 'sw'), /Popup Blocked/i);
  assert.match(formatGoogleAuthErrorMessage('auth/popup-closed-by-user', 'en'), /closed/i);
  assert.match(formatGoogleAuthErrorMessage('auth/network-request-failed', 'sw'), /intaneti/i);
});



