function normalizeRelayHost(value) {
  return String(value ?? '')
    .trim()
    .replace(/^(?:https?|wss?):\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
}

function normalizeRelayToken(value) {
  return String(value ?? '').trim();
}

function normalizeRelayConfig(value) {
  if (!value) {
    return { host: '', token: '' };
  }

  if (typeof value === 'string') {
    return { host: normalizeRelayHost(value), token: '' };
  }

  return {
    host: normalizeRelayHost(value.host),
    token: normalizeRelayToken(value.token),
  };
}

function buildRelayUrl(host, token, port) {
  const normalizedHost = normalizeRelayHost(host);
  const normalizedToken = normalizeRelayToken(token);
  if (!normalizedHost || !normalizedToken) return null;

  const query = `token=${encodeURIComponent(normalizedToken)}`;
  return `ws://${normalizedHost}:${port}/phone?${query}`;
}

function buildHealthUrl(host, port) {
  const normalizedHost = normalizeRelayHost(host);
  return normalizedHost ? `http://${normalizedHost}:${port}/health` : null;
}

module.exports = {
  buildHealthUrl,
  buildRelayUrl,
  normalizeRelayConfig,
  normalizeRelayHost,
  normalizeRelayToken,
};
