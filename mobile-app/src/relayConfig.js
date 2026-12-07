import AsyncStorage from '@react-native-async-storage/async-storage';
import { WS_PORT } from './config';
import relayConfigCore from './relayConfigCore';

const STORAGE_KEY = 'ambient-display.relay-config';
const {
  buildHealthUrl: buildHealthUrlCore,
  buildRelayUrl: buildRelayUrlCore,
  normalizeRelayConfig,
  normalizeRelayHost,
  normalizeRelayToken,
} = relayConfigCore;

export {
  normalizeRelayConfig,
  normalizeRelayHost,
  normalizeRelayToken,
};

export function buildRelayUrl(host, token) {
  return buildRelayUrlCore(host, token, WS_PORT);
}

export function buildHealthUrl(host) {
  return buildHealthUrlCore(host, WS_PORT);
}

export async function readRelayConfig() {
  try {
    const storedValue = await AsyncStorage.getItem(STORAGE_KEY);
    if (!storedValue) {
      return { host: '', token: '' };
    }

    try {
      return normalizeRelayConfig(JSON.parse(storedValue));
    } catch {
      return normalizeRelayConfig(storedValue);
    }
  } catch (error) {
    console.warn('Failed to read relay config from storage:', error);
    return { host: '', token: '' };
  }
}

export async function writeRelayConfig(config) {
  const normalized = normalizeRelayConfig(config);
  if (!normalized.host || !normalized.token) {
    return { host: '', token: '' };
  }

  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    return normalized;
  } catch (error) {
    console.warn('Failed to save relay config:', error);
    return { host: '', token: '' };
  }
}
