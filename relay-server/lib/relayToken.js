const fs = require('fs');
const crypto = require('crypto');

function normalizeToken(value) {
  return String(value ?? '').trim();
}

function createRelayToken(cryptoModule = crypto) {
  return cryptoModule.randomBytes(18).toString('hex');
}

function readOrCreateRelayToken({
  envToken = '',
  tokenPath,
  fsModule = fs,
  cryptoModule = crypto,
  onWarn = () => {},
}) {
  const normalizedEnvToken = normalizeToken(envToken);
  if (normalizedEnvToken) {
    return normalizedEnvToken;
  }

  try {
    if (fsModule.existsSync(tokenPath)) {
      const existing = normalizeToken(fsModule.readFileSync(tokenPath, 'utf8'));
      if (existing) {
        return existing;
      }
    }
  } catch (error) {
    onWarn('Failed to read existing relay token', error);
  }

  const generated = createRelayToken(cryptoModule);

  try {
    fsModule.writeFileSync(tokenPath, generated, 'utf8');
  } catch (error) {
    onWarn('Failed to persist relay token', error);
  }

  return generated;
}

function buildPairPayload(host, token) {
  return `ambient-display://pair?host=${encodeURIComponent(host)}&token=${encodeURIComponent(token)}`;
}

module.exports = {
  buildPairPayload,
  createRelayToken,
  normalizeToken,
  readOrCreateRelayToken,
};
