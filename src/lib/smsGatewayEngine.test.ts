import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSmsPaymentInstructions,
  DEFAULT_SMS_GATEWAY_CONFIG,
  matchSmsToPendingOrder,
  parseTanzanianMobileMoneySms,
  sanitizeSmsGatewayConfig,
  type SmsMatchCandidate,
} from './smsGatewayEngine';

test('parses Vodacom M-Pesa Swahili incoming SMS accurately', () => {
  const sms =
    'BJL48K92MX Imethibitishwa. Umepokea Tsh1,500.00 kutoka 255754123456 - JOHN DOE mnamo 15/12/26 saa 10:15 AM. Salio lako jipya la M-Pesa ni Tsh25,500.00.';
  const parsed = parseTanzanianMobileMoneySms(sms, 'M-PESA');
  assert.equal(parsed.valid, true);
  assert.equal(parsed.isIncoming, true);
  assert.equal(parsed.provider, 'M-Pesa');
  assert.equal(parsed.amountTzs, 1500);
  assert.equal(parsed.senderPhone, '255754123456');
  assert.equal(parsed.txRef, 'BJL48K92MX');
});

test('parses Vodacom M-Pesa English incoming SMS accurately', () => {
  const sms =
    'BKM12P90QR Confirmed. You have received Tsh 500.00 from 0765112233 - JANE DOE on 15/12/26 at 11:00 AM. New M-Pesa balance is Tsh10,500.00.';
  const parsed = parseTanzanianMobileMoneySms(sms, 'M-PESA');
  assert.equal(parsed.valid, true);
  assert.equal(parsed.provider, 'M-Pesa');
  assert.equal(parsed.amountTzs, 500);
  assert.equal(parsed.senderPhone, '255765112233');
  assert.equal(parsed.txRef, 'BKM12P90QR');
});

test('parses Mixx by Yas / Tigo Pesa Swahili incoming SMS accurately', () => {
  const sms =
    'Umepokea TZS 3,000 kutoka 255713987654 - AMINA HASSAN. Salio jipya ni TZS 14,500. Kumbukumbu: 88273645190.';
  const parsed = parseTanzanianMobileMoneySms(sms, 'Mixx by Yas');
  assert.equal(parsed.valid, true);
  assert.equal(parsed.provider, 'Mixx by Yas');
  assert.equal(parsed.amountTzs, 3000);
  assert.equal(parsed.senderPhone, '255713987654');
  assert.equal(parsed.txRef, '88273645190');
});

test('parses Airtel Money and Halopesa incoming SMS accurately', () => {
  const airtelSms =
    'Umepokea TSh 1,000 kutoka 0784112233 JUMANNE ALI. Salio lako jipya ni TSh 12,000. Muamala ID: PP261215.1018.A99210.';
  const parsedAirtel = parseTanzanianMobileMoneySms(airtelSms, 'AirtelMoney');
  assert.equal(parsedAirtel.valid, true);
  assert.equal(parsedAirtel.provider, 'Airtel Money');
  assert.equal(parsedAirtel.amountTzs, 1000);
  assert.equal(parsedAirtel.senderPhone, '255784112233');
  assert.equal(parsedAirtel.txRef, 'PP261215.1018.A99210');

  const haloSms =
    'Umepokea Tsh 1,500 kutoka 0621445566. Kumbukumbu ya muamala: HP882910234.';
  const parsedHalo = parseTanzanianMobileMoneySms(haloSms, 'HaloPesa');
  assert.equal(parsedHalo.valid, true);
  assert.equal(parsedHalo.provider, 'Halopesa');
  assert.equal(parsedHalo.amountTzs, 1500);
  assert.equal(parsedHalo.senderPhone, '255621445566');
  assert.equal(parsedHalo.txRef, 'HP882910234');
});

test('rejects outgoing transfers and promotional spam SMS', () => {
  const sentSms =
    'BJL11A22BB Imethibitishwa. Umetuma Tsh1,500.00 kwenda 255754123456 JOHN DOE. Salio jipya ni Tsh5,000.';
  assert.equal(parseTanzanianMobileMoneySms(sentSms, 'M-PESA').valid, false);

  const paidSms = 'You have paid Tsh 1,500 to LIPA NAMBA 5512345. New balance Tsh 10,000.';
  assert.equal(parseTanzanianMobileMoneySms(paidSms, 'M-PESA').valid, false);

  const promoSms = 'Karibu Vodacom! Pata ofa ya Tsh 1,500 kwa kupiga *149*01# leo.';
  assert.equal(parseTanzanianMobileMoneySms(promoSms, 'Vodacom').valid, false);
});

test('matches pending order by phone + amount and blocks duplicate txRef replay', () => {
  const now = Date.parse('2026-12-15T10:20:00Z');
  const orders: SmsMatchCandidate[] = [
    {
      orderId: 'BLORDER01',
      phone: '255754123456',
      amountTzs: 1500,
      status: 'Pending',
      createdAt: '2026-12-15T10:15:00Z',
    },
    {
      orderId: 'BLORDER02',
      phone: '255713000111',
      amountTzs: 1500,
      status: 'Pending',
      createdAt: '2026-12-15T10:18:00Z',
    },
  ];
  const parsed = parseTanzanianMobileMoneySms(
    'BJL48K92MX Imethibitishwa. Umepokea Tsh1,500.00 kutoka 255754123456 - JOHN DOE.',
    'M-PESA'
  );
  const seen = new Set<string>();

  const first = matchSmsToPendingOrder(parsed, orders, seen, now, 30);
  assert.equal(first.matched, true);
  assert.equal(first.orderId, 'BLORDER01');
  assert.equal(first.matchStrategy, 'phone-and-amount');

  seen.add(parsed.txRef!);
  const replay = matchSmsToPendingOrder(parsed, orders, seen, now, 30);
  assert.equal(replay.matched, false);
  assert.match(replay.reason, /replay|tayari/i);
});

test('matches Lipa Namba masked SMS only when exact amount has a single pending order', () => {
  const now = Date.parse('2026-12-15T10:20:00Z');
  const parsedLipa = parseTanzanianMobileMoneySms(
    'BKM77P21QZ Imethibitishwa. Umepokea Tsh 1,500.00 malipo ya Lipa Namba kutoka kwa mteja.',
    'M-PESA'
  );
  assert.equal(parsedLipa.valid, true);
  assert.equal(parsedLipa.senderPhone, null);

  const singlePending: SmsMatchCandidate[] = [
    {
      orderId: 'BLSINGLE1',
      phone: '255754123456',
      amountTzs: 1500,
      status: 'Pending',
      createdAt: '2026-12-15T10:18:00Z',
    },
  ];
  const uniqueResult = matchSmsToPendingOrder(parsedLipa, singlePending, new Set(), now, 30);
  assert.equal(uniqueResult.matched, true);
  assert.equal(uniqueResult.orderId, 'BLSINGLE1');
  assert.equal(uniqueResult.matchStrategy, 'exact-amount-unique');

  const ambiguousPending: SmsMatchCandidate[] = [
    ...singlePending,
    {
      orderId: 'BLSECOND2',
      phone: '255784999888',
      amountTzs: 1500,
      status: 'Pending',
      createdAt: '2026-12-15T10:19:00Z',
    },
  ];
  const ambiguousResult = matchSmsToPendingOrder(parsedLipa, ambiguousPending, new Set(), now, 30);
  assert.equal(ambiguousResult.matched, false);
});

test('builds provider-aware payment instructions from sanitized SMS gateway config', () => {
  const cfg = sanitizeSmsGatewayConfig(
    {
      enabled: true,
      receiverName: 'Kigamboni Wi-Fi',
      lipaNamba: '5512345',
      mpesaNumber: '0754 111 222',
      mixxNumber: '0713 333 444',
    },
    DEFAULT_SMS_GATEWAY_CONFIG
  );

  const mixxInstructions = buildSmsPaymentInstructions(cfg, 'Mixx by Yas', 1500, 'BL1234');
  assert.equal(mixxInstructions.recommendedLabel, 'Mixx by Yas');
  assert.equal(mixxInstructions.recommendedNumber, '0713 333 444');

  const airtelInstructions = buildSmsPaymentInstructions(cfg, 'Airtel Money', 1500, 'BL1235');
  assert.equal(airtelInstructions.recommendedLabel, 'Lipa Namba');
  assert.equal(airtelInstructions.recommendedNumber, '5512345');
});
