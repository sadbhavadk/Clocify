import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';

import {
  buildHealthUrl,
  normalizeRelayConfig,
  normalizeRelayHost,
  normalizeRelayToken,
} from '../relayConfig';

function parseQrConfig(data) {
  const raw = String(data ?? '').trim();
  if (!raw) return { host: '', token: '' };

  const hostMatch = raw.match(/host=([^&]+)/i);
  const tokenMatch = raw.match(/token=([^&]+)/i);

  return normalizeRelayConfig({
    host: hostMatch?.[1] ? decodeURIComponent(hostMatch[1]) : raw,
    token: tokenMatch?.[1] ? decodeURIComponent(tokenMatch[1]) : '',
  });
}

export function RelaySetupCard({
  hostValue,
  tokenValue,
  onChangeHost,
  onChangeToken,
  onSave,
  onClose,
  currentHost,
  currentToken,
  authRejected,
}) {
  const [mode, setMode] = useState('manual');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState('');
  const [scannerReady, setScannerReady] = useState(true);
  const [permission, requestPermission] = useCameraPermissions();

  const scannedHostLabel = useMemo(() => normalizeRelayHost(hostValue), [hostValue]);
  const scannedTokenLabel = useMemo(() => normalizeRelayToken(tokenValue), [tokenValue]);

  useEffect(() => {
    if (mode === 'scan') {
      setScannerReady(true);
    }
  }, [mode]);

  useEffect(() => {
    if (authRejected) {
      setMode('scan');
    }
  }, [authRejected]);

  const handleSubmit = useCallback(async (nextConfig) => {
    const normalizedConfig = normalizeRelayConfig(nextConfig);
    if (!normalizedConfig.host || !normalizedConfig.token) return;

    setSaving(true);
    const saved = await onSave(normalizedConfig);
    setSaving(false);

    if (saved) {
      setMode('manual');
    }
  }, [onSave]);

  const handleTestRelay = useCallback(async () => {
    const normalizedHost = normalizeRelayHost(hostValue);
    const normalizedToken = normalizeRelayToken(tokenValue);

    if (!normalizedHost) {
      setTestMessage('Enter a relay host first.');
      return;
    }

    setTesting(true);
    setTestMessage('');

    try {
      const response = await fetch(buildHealthUrl(normalizedHost));
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload = await response.json();
      if (payload?.ok) {
        setTestMessage(
          normalizedToken
            ? `Relay reachable at ${normalizedHost}:8085`
            : 'Relay reachable. Add the pairing token before saving.'
        );
      } else {
        setTestMessage('Relay responded, but health check was not OK.');
      }
    } catch (error) {
      setTestMessage(`Could not reach ${normalizedHost}:8085`);
    } finally {
      setTesting(false);
    }
  }, [hostValue, tokenValue]);

  const handleQrScanned = useCallback(async ({ data }) => {
    if (!scannerReady) return;
    const parsedConfig = parseQrConfig(data);
    if (!parsedConfig.host || !parsedConfig.token) return;

    setScannerReady(false);
    onChangeHost(parsedConfig.host);
    onChangeToken(parsedConfig.token);
    await handleSubmit(parsedConfig);
    setTimeout(() => setScannerReady(true), 1200);
  }, [handleSubmit, onChangeHost, onChangeToken, scannerReady]);

  const currentTokenPreview = currentToken
    ? `${currentToken.slice(0, 4)}...${currentToken.slice(-4)}`
    : 'none';

  return (
    <View style={styles.scrim}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Text style={styles.kicker}>Ambient Pairing</Text>
          <Text style={styles.title}>Pair again any time to replace the current Spotify session.</Text>
          <Text style={styles.body}>
            Long-press the top-right status label any time to reopen pairing or reconnect the relay host.
          </Text>
          {authRejected ? (
            <Text style={styles.warning}>
              Saved pairing token was rejected by the relay. Scan the QR again or enter the latest token manually.
            </Text>
          ) : null}

          <View style={styles.modeRow}>
            <Pressable
              style={[styles.modeChip, mode === 'manual' && styles.modeChipActive]}
              onPress={() => setMode('manual')}
            >
              <Text style={[styles.modeChipLabel, mode === 'manual' && styles.modeChipLabelActive]}>
                Manual
              </Text>
            </Pressable>
            <Pressable
              style={[styles.modeChip, mode === 'scan' && styles.modeChipActive]}
              onPress={() => setMode('scan')}
            >
              <Text style={[styles.modeChipLabel, mode === 'scan' && styles.modeChipLabelActive]}>
                Scan QR
              </Text>
            </Pressable>
          </View>

          {mode === 'manual' ? (
            <View>
              <Text style={styles.fieldLabel}>Relay host</Text>
              <TextInput
                value={hostValue}
                onChangeText={onChangeHost}
                placeholder="192.168.1.2"
                placeholderTextColor="rgba(255,255,255,0.28)"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="numbers-and-punctuation"
                style={styles.input}
              />
              <Text style={styles.fieldLabel}>Pairing token</Text>
              <TextInput
                value={tokenValue}
                onChangeText={onChangeToken}
                placeholder="Pairing token"
                placeholderTextColor="rgba(255,255,255,0.28)"
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, styles.secondaryInput]}
              />
              <Text style={styles.hint}>Enter the laptop Wi-Fi IP and the pairing token from the latest relay QR. Port `8085` and `/phone` are automatic.</Text>
              <View style={styles.testRow}>
                <Pressable
                  style={[styles.button, styles.secondaryButton, testing && styles.disabledButton]}
                  onPress={handleTestRelay}
                  disabled={testing}
                >
                  <Text style={styles.secondaryButtonText}>{testing ? 'Testing...' : 'Test relay'}</Text>
                </Pressable>
                {testMessage ? <Text style={styles.testMessage}>{testMessage}</Text> : null}
              </View>
            </View>
          ) : (
            <View style={styles.scannerWrap}>
              {!permission?.granted ? (
                <View style={styles.permissionPanel}>
                  <Text style={styles.permissionText}>
                    Camera access lets the phone scan the pairing QR printed by the relay.
                  </Text>
                  <Pressable style={styles.primaryButton} onPress={requestPermission}>
                    <Text style={styles.primaryButtonText}>Allow camera</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.cameraFrame}>
                  <CameraView
                    style={styles.camera}
                    facing="back"
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    onBarcodeScanned={scannerReady ? handleQrScanned : undefined}
                  />
                  <View style={styles.scanMask}>
                    <View style={styles.scanBox} />
                  </View>
                </View>
              )}
              <Text style={styles.hint}>
                Scan the QR printed by `relay-server.js`. Scanning again replaces the current Spotify session. Current host: {scannedHostLabel || currentHost || 'none'}  Current token: {scannedTokenLabel ? `${scannedTokenLabel.slice(0, 4)}...${scannedTokenLabel.slice(-4)}` : currentTokenPreview}
              </Text>
            </View>
          )}

          <View style={styles.actions}>
            {onClose ? (
              <Pressable style={[styles.button, styles.secondaryButton]} onPress={onClose}>
                <Text style={styles.secondaryButtonText}>Close</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={[styles.button, styles.primaryButton, saving && styles.disabledButton]}
              onPress={() => handleSubmit({ host: hostValue, token: tokenValue })}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#111111" />
              ) : (
                <Text style={styles.primaryButtonText}>{currentHost && currentToken ? 'Pair again' : 'Save relay'}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4,4,4,0.84)',
    zIndex: 30,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingVertical: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 520,
    borderRadius: 28,
    padding: 22,
    backgroundColor: 'rgba(16,15,14,0.98)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  kicker: {
    fontFamily: 'monospace',
    fontSize: 10,
    color: '#c7865c',
    letterSpacing: 1.8,
  },
  title: {
    marginTop: 10,
    fontSize: 24,
    fontWeight: '500',
    color: '#f5efe8',
    lineHeight: 30,
  },
  body: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(245,239,232,0.62)',
  },
  warning: {
    marginTop: 10,
    color: '#f0c28f',
    fontSize: 12,
    lineHeight: 17,
  },
  modeRow: {
    marginTop: 18,
    flexDirection: 'row',
    gap: 10,
  },
  modeChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  modeChipActive: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderColor: 'rgba(255,255,255,0.18)',
  },
  modeChipLabel: {
    fontFamily: 'monospace',
    fontSize: 10,
    color: 'rgba(255,255,255,0.52)',
    letterSpacing: 1,
  },
  modeChipLabelActive: {
    color: '#f5efe8',
  },
  input: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.04)',
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontFamily: 'monospace',
    fontSize: 18,
    color: '#ffffff',
  },
  secondaryInput: {
    fontSize: 16,
  },
  fieldLabel: {
    marginTop: 18,
    marginBottom: 8,
    fontFamily: 'monospace',
    fontSize: 10,
    color: 'rgba(255,255,255,0.52)',
    letterSpacing: 0.8,
  },
  scannerWrap: {
    marginTop: 18,
  },
  cameraFrame: {
    height: 214,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  camera: {
    flex: 1,
  },
  scanMask: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  scanBox: {
    width: 140,
    height: 140,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.78)',
    backgroundColor: 'transparent',
  },
  permissionPanel: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 18,
    backgroundColor: 'rgba(255,255,255,0.03)',
    gap: 14,
  },
  permissionText: {
    color: 'rgba(245,239,232,0.66)',
    fontSize: 13,
    lineHeight: 18,
  },
  hint: {
    marginTop: 10,
    fontFamily: 'monospace',
    fontSize: 10,
    color: 'rgba(255,255,255,0.4)',
    letterSpacing: 0.4,
  },
  actions: {
    marginTop: 18,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  testRow: {
    marginTop: 14,
    gap: 10,
  },
  button: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 112,
  },
  secondaryButton: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  primaryButton: {
    backgroundColor: '#f3ede5',
  },
  disabledButton: {
    opacity: 0.8,
  },
  testMessage: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 11,
    lineHeight: 16,
  },
  secondaryButtonText: {
    fontFamily: 'monospace',
    fontSize: 11,
    color: 'rgba(255,255,255,0.82)',
  },
  primaryButtonText: {
    fontFamily: 'monospace',
    fontSize: 11,
    color: '#111111',
  },
});
