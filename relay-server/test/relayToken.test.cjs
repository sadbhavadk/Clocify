const test = require('node:test');
const assert = require('node:assert/strict');

const {
  buildPairPayload,
  normalizeToken,
  readOrCreateRelayToken,
} = require('../lib/relayToken');

test('normalizeToken trims whitespace', () => {
  assert.equal(normalizeToken('  pair-token  '), 'pair-token');
});

test('buildPairPayload includes host and token', () => {
  assert.equal(
    buildPairPayload('192.168.1.20', 'abc 123'),
    'ambient-display://pair?host=192.168.1.20&token=abc%20123'
  );
});

test('readOrCreateRelayToken prefers env token', () => {
  const token = readOrCreateRelayToken({
    envToken: ' from-env ',
    tokenPath: 'ignored',
    fsModule: {
      existsSync() {
        throw new Error('should not read file when env token exists');
      },
    },
  });

  assert.equal(token, 'from-env');
});

test('readOrCreateRelayToken reuses persisted token when present', () => {
  const token = readOrCreateRelayToken({
    tokenPath: 'relay-token.txt',
    fsModule: {
      existsSync: () => true,
      readFileSync: () => 'persisted-token',
      writeFileSync: () => {
        throw new Error('should not rewrite existing token');
      },
    },
  });

  assert.equal(token, 'persisted-token');
});

test('readOrCreateRelayToken creates and persists token when missing', () => {
  let writtenValue = null;

  const token = readOrCreateRelayToken({
    tokenPath: 'relay-token.txt',
    fsModule: {
      existsSync: () => false,
      readFileSync: () => '',
      writeFileSync: (_path, value) => {
        writtenValue = value;
      },
    },
    cryptoModule: {
      randomBytes: () => Buffer.from('00112233445566778899aabbccddeeff0011', 'hex'),
    },
  });

  assert.equal(token, '00112233445566778899aabbccddeeff0011');
  assert.equal(writtenValue, token);
});
