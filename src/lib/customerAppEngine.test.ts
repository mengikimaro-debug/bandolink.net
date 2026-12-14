import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomerReceiptText,
  computeCustomerStats,
  createDemoCustomerAccount,
  findCustomerByPhone,
  formatCountdownHms,
  hashCustomerPin,
  isCustomerSessionActive,
  sanitizeCustomerAccountForClient,
  validateCustomerPin,
  validateCustomerRegistration,
  verifyCustomerPin,
} from './customerAppEngine';

test('validateCustomerPin accepts only exact 4 digits', () => {
  assert.equal(validateCustomerPin('1234'), true);
  assert.equal(validateCustomerPin('0000'), true);
  assert.equal(validateCustomerPin('123'), false);
  assert.equal(validateCustomerPin('12345'), false);
  assert.equal(validateCustomerPin('12ab'), false);
  assert.equal(validateCustomerPin(''), false);
});

test('hashCustomerPin and verifyCustomerPin deterministically validate customer PINs', () => {
  const hash = hashCustomerPin('4321', '0754223344');
  assert.ok(hash.startsWith('pinv1_'));
  assert.equal(verifyCustomerPin('4321', '255754223344', hash), true);
  assert.equal(verifyCustomerPin('4321', '0754223344', hash), true);
  assert.equal(verifyCustomerPin('9999', '0754223344', hash), false);
  assert.equal(verifyCustomerPin('4321', '0712000111', hash), false);
});

test('validateCustomerRegistration rejects invalid fields and normalizes valid Tanzanian phones', () => {
  const emptyName = validateCustomerRegistration({ fullName: 'A', phone: '0754223344', pin: '1234' }, 'sw');
  assert.equal(emptyName.ok, false);

  const badPhone = validateCustomerRegistration({ fullName: 'Amina Juma', phone: '12345', pin: '1234' }, 'en');
  assert.equal(badPhone.ok, false);

  const badPin = validateCustomerRegistration({ fullName: 'Amina Juma', phone: '0754223344', pin: '12' }, 'sw');
  assert.equal(badPin.ok, false);

  const badEmail = validateCustomerRegistration(
    { fullName: 'Amina Juma', phone: '0754223344', pin: '1234', email: 'not-an-email' },
    'en'
  );
  assert.equal(badEmail.ok, false);

  const valid = validateCustomerRegistration(
    { fullName: 'Amina Juma', phone: '0754223344', pin: '1234', email: 'amina@tz.co' },
    'sw'
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.normalizedPhone, '255754223344');
  assert.equal(valid.provider, 'M-Pesa');
});

test('findCustomerByPhone matches local and international Tanzanian phone formats', () => {
  const demo = createDemoCustomerAccount();
  assert.equal(findCustomerByPhone([demo], '0754112233')?.id, demo.id);
  assert.equal(findCustomerByPhone([demo], '+255754112233')?.id, demo.id);
  assert.equal(findCustomerByPhone([demo], 'neema@example.tz')?.id, demo.id);
  assert.equal(findCustomerByPhone([demo], '0788000999'), null);
});

test('formatCountdownHms formats sub-day and multi-day countdowns cleanly', () => {
  const now = Date.UTC(2026, 5, 1, 12, 0, 0);
  const in2h15m = new Date(now + (2 * 3600 + 15 * 60 + 9) * 1000).toISOString();
  assert.equal(formatCountdownHms(in2h15m, now), '02:15:09');

  const in2d3h = new Date(now + (2 * 86400 + 3 * 3600 + 5 * 60 + 4) * 1000).toISOString();
  assert.equal(formatCountdownHms(in2d3h, now), '2d 03:05:04');

  const expired = new Date(now - 5000).toISOString();
  assert.equal(formatCountdownHms(expired, now), '00:00:00');
});

test('computeCustomerStats and isCustomerSessionActive calculate spent totals and active state', () => {
  const demo = createDemoCustomerAccount('BandoLink-Guest');
  const now = Date.now();
  assert.equal(isCustomerSessionActive(demo.activeSession, now), true);

  const stats = computeCustomerStats(demo, now);
  assert.equal(stats.totalSpentTzs, 1000);
  assert.equal(stats.paidOrderCount, 1);
  assert.equal(stats.savedVoucherCount, 1);
  assert.equal(stats.hasActiveSession, true);
  assert.ok(stats.remainingMs > 0);

  const futureMs = now + 48 * 3600 * 1000;
  assert.equal(isCustomerSessionActive(demo.activeSession, futureMs), false);
});

test('buildCustomerReceiptText and sanitizeCustomerAccountForClient output safe, complete info', () => {
  const demo = createDemoCustomerAccount();
  const safe = sanitizeCustomerAccountForClient(demo);
  assert.equal(safe.pinHash, undefined);
  assert.equal(safe.fullName, 'Neema Mteja');

  const receiptSw = buildCustomerReceiptText(demo.orders[0], 'BandoLink.net', 'sw');
  assert.ok(receiptSw.includes('RISITI YA BANDO LA WI-FI'));
  assert.ok(receiptSw.includes('BL-24HR-9042'));
  assert.ok(receiptSw.includes('TZS 1,000'));
});
