import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'ambient-display.relay-host';
export const WS_PORT = 8085;

export function normalizeRelayHost(value) {
  return String(value ?? '')
    .trim()
    .replace(/^wss?:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
}

export function buildRelayUrl(host) {
  const normalizedHost = normalizeRelayHost(host);
  return normalizedHost ? `ws://${normalizedHost}:${WS_PORT}/phone` : null;
}

export async function readRelayHost() {
  const storedHost = await AsyncStorage.getItem(STORAGE_KEY);
  return normalizeRelayHost(storedHost);
}

export async function writeRelayHost(host) {
  const normalizedHost = normalizeRelayHost(host);
  if (!normalizedHost) return '';
  await AsyncStorage.setItem(STORAGE_KEY, normalizedHost);
  return normalizedHost;
}
