import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';

import { normalizeRelayHost } from '../relayConfig';

function parseQrHost(data) {
  const raw = String(data ?? '').trim();
  if (!raw) return '';

  const ambientMatch = raw.match(/host=([^&]+)/i);
  if (ambientMatch?.[1]) {
    return normalizeRelayHost(decodeURIComponent(ambientMatch[1]));
  }

  return normalizeRelayHost(raw);
}

export function RelaySetupCard({ value, onChangeValue, onSave, onClose, currentHost }) {
  const [mode, setMode] = useState('manual');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState('');
  const [scannerReady, setScannerReady] = useState(true);
  const [permission, requestPermission] = useCameraPermissions();

  const scannedLabel = useMemo(() => normalizeRelayHost(value), [value]);

  useEffect(() => {
    if (mode === 'scan') {
      setScannerReady(true);
    }
  }, [mode]);

  const handleSubmit = useCallback(async (nextHost) => {
    const normalizedHost = normalizeRelayHost(nextHost);
    if (!normalizedHost) return;
    setSaving(true);
    const saved = await onSave(normalizedHost);
    setSaving(false);
    if (saved) {
      setMode('manual');
    }
  }, [onSave]);

  const handleTestRelay = useCallback(async () => {
    const normalizedHost = normalizeRelayHost(value);
    if (!normalizedHost) {
      setTestMessage('Enter a relay host first.');
      return;
    }

    setTesting(true);
    setTestMessage('');

    try {
      const response = await fetch(`http://${normalizedHost}:8085/health`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload = await response.json();
      if (payload?.ok) {
        setTestMessage(`Relay reachable at ${normalizedHost}:8085`);
      } else {
        setTestMessage('Relay responded, but health check was not OK.');
      }
    } catch (error) {
      setTestMessage(`Could not reach ${normalizedHost}:8085`);
    } finally {
      setTesting(false);
    }
  }, [value]);

  const handleQrScanned = useCallback(async ({ data }) => {
    if (!scannerReady) return;
    const parsedHost = parseQrHost(data);
    if (!parsedHost) return;
    setScannerReady(false);
    onChangeValue(parsedHost);
    await handleSubmit(parsedHost);
    setTimeout(() => setScannerReady(true), 1200);
  }, [handleSubmit, onChangeValue, scannerReady]);

  return (
    <View style={styles.scrim}>
      <View style={styles.card}>
        <Text style={styles.kicker}>Ambient Pairing</Text>
        <Text style={styles.title}>Keep setup hidden. Bring it up only when you need it.</Text>
        <Text style={styles.body}>
          Long-press the top-right status label anytime to reopen pairing.
        </Text>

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
            <TextInput
              value={value}
              onChangeText={onChangeValue}
              placeholder="192.168.1.2"
              placeholderTextColor="rgba(255,255,255,0.28)"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="numbers-and-punctuation"
              style={styles.input}
            />
            <Text style={styles.hint}>Enter the laptop Wi-Fi IP. Port `8085` and `/phone` are automatic.</Text>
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
              Scan the QR printed by `relay-server.js`. Current: {scannedLabel || currentHost || 'none'}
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
            onPress={() => handleSubmit(value)}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#111111" />
            ) : (
              <Text style={styles.primaryButtonText}>Save relay</Text>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4,4,4,0.84)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
    paddingHorizontal: 18,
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
    marginTop: 18,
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
