import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Static & Policy Verification Suite for BandoLink Firestore Security Rules.
 * Verifies the "Dirty Dozen" invariants and structural guarantees against the deployed ruleset.
 */
const rulesPath = fs.existsSync('firestore.rules') ? 'firestore.rules' : 'DRAFT_firestore.rules';
const rulesText = fs.readFileSync(rulesPath, 'utf8');

test('Global default-deny safety net is declared first', () => {
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('Email spoofing guard requires email_verified == true on admin & verified checks', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /function isAdmin\(\)\s*\{\s*return isVerified\(\)/);
});

test('PII collections enforce strict owner or admin isolation without blanket isSignedIn reads', () => {
  assert.doesNotMatch(rulesText, /allow read:\s*if\s+isSignedIn\(\)\s*;/);
  assert.doesNotMatch(rulesText, /allow list:\s*if\s+isSignedIn\(\)\s*;/);
  assert.match(rulesText, /match \/leads\/\{leadId\}[\s\S]*allow get: if isValidId\(leadId\) && isAdmin\(\);/);
  assert.match(rulesText, /match \/leads\/\{leadId\}[\s\S]*allow list: if isAdmin\(\);/);
});

test('Shadow update & value poisoning guards use hasOnly and validation helpers on every entity', () => {
  const requiredHelpers = [
    'isValidHotspotPlan',
    'isValidVoucher',
    'isValidRouter',
    'isValidAccessPoint',
    'isValidPppoeSubscriber',
    'isValidStaffMember',
    'isValidSupportTicket',
    'isValidPaymentOrder',
    'isValidSession',
    'isValidPortalSettings',
    'isValidOperatorProfile',
    'isValidOperatorSubscription',
    'isValidSubscriptionInvoice',
    'isValidLead'
  ];
  for (const helper of requiredHelpers) {
    assert.ok(rulesText.includes(`function ${helper}`), `Missing validation blueprint ${helper}`);
  }
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rulesText, /monthlyFeeTzs in \[15000, 30000\]/);
});

test('Relational integrity verifies router exists when creating an AccessPoint', () => {
  assert.match(
    rulesText,
    /exists\(\/databases\/\$\(database\)\/documents\/workspaces\/\$\(ownerId\)\/routers\/\$\(incoming\(\)\.routerId\)\)/
  );
});

test('Terminal state locking protects Paid/Failed orders and Used/Revoked vouchers', () => {
  assert.match(rulesText, /existing\(\)\.status == 'Pending'/);
  assert.match(rulesText, /existing\(\)\.status == 'Active'/);
  assert.match(rulesText, /existing\(\)\.status == 'Connected'/);
});

test('Temporal integrity requires request.time for server timestamps', () => {
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
});
