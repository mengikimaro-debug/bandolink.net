import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hashSessionToken,
  isValidMongoUri,
  MongoPersistenceStore,
  resolveMongoDbName,
  sanitizeMongoId,
} from './mongoStore';

test('validates MongoDB connection URIs and resolves DB name safely', () => {
  assert.equal(isValidMongoUri('mongodb+srv://user:pass@cluster0.example.mongodb.net/bandolink'), true);
  assert.equal(isValidMongoUri('mongodb://127.0.0.1:27017/hotspot_prod'), true);
  assert.equal(isValidMongoUri('https://example.com/not-mongo'), false);
  assert.equal(isValidMongoUri(''), false);

  assert.equal(
    resolveMongoDbName('mongodb+srv://user:pass@cluster0.example.mongodb.net/my_wifi_db?retryWrites=true'),
    'my_wifi_db'
  );
  assert.equal(
    resolveMongoDbName('mongodb+srv://user:pass@cluster0.example.mongodb.net/', 'custom_db'),
    'custom_db'
  );
  assert.equal(
    resolveMongoDbName('mongodb+srv://user:pass@cluster0.example.mongodb.net/'),
    'bandolink'
  );
});

test('sanitizes MongoDB identifiers to prevent operator injection', () => {
  assert.equal(sanitizeMongoId('rsl_abc123'), 'rsl_abc123');
  assert.equal(sanitizeMongoId('$gt'), 'gt');
  assert.equal(sanitizeMongoId('user\0$ne'), 'userne');
});

test('tracks login sessions and immediately revokes tokens on logout', () => {
  const store = new MongoPersistenceStore();
  const token = 'sample.token.value.12345';

  store.recordLoginSession({
    token,
    userId: 'rsl_001',
    role: 'reseller',
    ttlMs: 60_000,
    action: 'login',
    identifier: 'owner@wifi.co.tz',
  });

  assert.equal(store.isSessionTokenValid(token, 'reseller', 'rsl_001'), true);
  assert.equal(store.isSessionTokenValid(token, 'platform-owner', 'rsl_001'), false);
  assert.equal(store.isSessionTokenValid(token, 'reseller', 'rsl_other'), false);
  assert.equal(hashSessionToken(token).length, 64);

  store.revokeLoginSession({
    token,
    userId: 'rsl_001',
    role: 'reseller',
  });

  assert.equal(store.isSessionTokenValid(token, 'reseller', 'rsl_001'), false);
});

test('falls back cleanly without crashing when MONGODB_URI is unset or invalid', async () => {
  const store = new MongoPersistenceStore();
  const connectedEmpty = await store.connect('');
  assert.equal(connectedEmpty, false);
  assert.deepEqual(store.getStatus(), {
    engine: 'local-fallback',
    configured: false,
    connected: false,
    dbName: null,
  });

  const connectedBad = await store.connect('postgres://user:secret@host/db');
  assert.equal(connectedBad, false);
  const badStatus = store.getStatus();
  assert.equal(badStatus.engine, 'local-fallback');
  assert.equal(badStatus.configured, true);
  assert.equal(badStatus.connected, false);
  assert.equal(badStatus.lastError, 'Connection unavailable');
});
