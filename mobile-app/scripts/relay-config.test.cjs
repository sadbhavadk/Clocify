const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildHealthUrl,
  buildRelayUrl,
  normalizeRelayConfig,
  normalizeRelayHost,
  normalizeRelayToken,
} = require('../src/relayConfigCore');

test('normalizeRelayHost strips scheme, path, and port', () => {
  assert.equal(normalizeRelayHost(' ws://192.168.1.3:8085/phone '), '192.168.1.3');
});

test('normalizeRelayToken trims token values', () => {
  assert.equal(normalizeRelayToken('  abc123  '), 'abc123');
});

test('normalizeRelayConfig returns normalized host/token pair', () => {
  assert.deepEqual(
    normalizeRelayConfig({ host: 'http://10.0.0.8:8085', token: '  token-value  ' }),
    { host: '10.0.0.8', token: 'token-value' }
  );
});

test('buildRelayUrl requires both host and token', () => {
  assert.equal(buildRelayUrl('', 'abc', 8085), null);
  assert.equal(buildRelayUrl('192.168.1.5', '', 8085), null);
  assert.equal(
    buildRelayUrl('192.168.1.5', 'pair token', 8085),
    'ws://192.168.1.5:8085/phone?token=pair%20token'
  );
});

test('buildHealthUrl remains host-only', () => {
  assert.equal(buildHealthUrl('192.168.1.5', 8085), 'http://192.168.1.5:8085/health');
});
