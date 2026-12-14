import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_SHELL_COPY,
  normalizeLocale,
  PORTAL_COPY,
  PUBLIC_COPY,
  resolveInitialLocale,
} from './i18n';

test('normalizeLocale maps English variants to en and defaults to sw', () => {
  assert.equal(normalizeLocale('en'), 'en');
  assert.equal(normalizeLocale('EN-US'), 'en');
  assert.equal(normalizeLocale('english'), 'en');
  assert.equal(normalizeLocale('sw'), 'sw');
  assert.equal(normalizeLocale('sw-TZ'), 'sw');
  assert.equal(normalizeLocale(''), 'sw');
  assert.equal(normalizeLocale(null), 'sw');
});

test('resolveInitialLocale prioritizes query param over stored value', () => {
  assert.equal(resolveInitialLocale('?lang=en', 'sw'), 'en');
  assert.equal(resolveInitialLocale('?lang=sw', 'en'), 'sw');
  assert.equal(resolveInitialLocale('', 'en'), 'en');
  assert.equal(resolveInitialLocale('', null), 'sw');
});

test('Swahili and English dictionaries stay structurally symmetric and non-empty', () => {
  assert.equal(PUBLIC_COPY.sw.faqSection.items.length, PUBLIC_COPY.en.faqSection.items.length);
  assert.equal(PUBLIC_COPY.sw.stepsSection.items.length, PUBLIC_COPY.en.stepsSection.items.length);
  assert.equal(PUBLIC_COPY.sw.nightShift.events.length, PUBLIC_COPY.en.nightShift.events.length);
  assert.equal(PUBLIC_COPY.sw.parallax.cards.length, PUBLIC_COPY.en.parallax.cards.length);
  assert.ok(PUBLIC_COPY.en.hero.headline.length > 10);
  assert.ok(PUBLIC_COPY.sw.hero.headline.length > 10);
  assert.notEqual(PUBLIC_COPY.en.hero.headline, PUBLIC_COPY.sw.hero.headline);
  assert.notEqual(PORTAL_COPY.en.tabMobileMoney, PORTAL_COPY.sw.tabMobileMoney);
  assert.notEqual(ADMIN_SHELL_COPY.en.navLabels.overview, ADMIN_SHELL_COPY.sw.navLabels.overview);
});
