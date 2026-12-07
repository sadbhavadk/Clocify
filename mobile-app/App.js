import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import {
  Montserrat_200ExtraLight,
  Montserrat_400Regular,
  Montserrat_500Medium,
  Montserrat_700Bold,
  useFonts,
} from '@expo-google-fonts/montserrat';

import { ClockPanel } from './src/components/ClockPanel';
import { MusicPanel } from './src/components/MusicPanel';
import { RelaySetupCard } from './src/components/RelaySetupCard';
import { DynamicBackground, GestureFeedback, ConnectionDot } from './src/components/Overlays';
import { useSpicetifyBridge } from './src/hooks/useSpicetifyBridge';
import { buildRelayUrl, readRelayConfig, writeRelayConfig } from './src/relayConfig';

export default function App() {
  useKeepAwake();

  const [fontsLoaded] = useFonts({
    Montserrat_200ExtraLight,
    Montserrat_400Regular,
    Montserrat_500Medium,
    Montserrat_700Bold,
  });

  const [configReady, setConfigReady] = useState(false);
  const [relayHost, setRelayHost] = useState('');
  const [relayToken, setRelayToken] = useState('');
  const [draftHost, setDraftHost] = useState('');
  const [draftToken, setDraftToken] = useState('');
  const [editingRelay, setEditingRelay] = useState(false);
  const [feedbackLabel, setFeedbackLabel] = useState('');
  const [feedbackKey, setFeedbackKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadRelayHost() {
      const savedConfig = await readRelayConfig();
      if (!active) return;
      setRelayHost(savedConfig.host);
      setRelayToken(savedConfig.token);
      setDraftHost(savedConfig.host);
      setDraftToken(savedConfig.token);
      setConfigReady(true);
    }

    loadRelayHost();

    return () => {
      active = false;
    };
  }, []);

  const wsUrl = buildRelayUrl(relayHost, relayToken);
  const {
    track,
    relayConnected,
    spotifyConnected,
    artKey,
    feedbackEvent,
    connectionState,
    authRejected,
    sendCommand,
  } = useSpicetifyBridge(wsUrl);

  const handleFeedback = useCallback((label) => {
    setFeedbackLabel(label);
    setFeedbackKey((currentKey) => currentKey + 1);
  }, []);

  useEffect(() => {
    if (!feedbackEvent?.id) return;
    handleFeedback(feedbackEvent.label);
  }, [feedbackEvent, handleFeedback]);

  const openSetup = useCallback(() => {
    setDraftHost(relayHost);
    setDraftToken(relayToken);
    setEditingRelay(true);
  }, [relayHost, relayToken]);

  const handleSaveRelay = useCallback(async ({ host, token }) => {
    const savedConfig = await writeRelayConfig({ host, token });
    if (!savedConfig.host || !savedConfig.token) return false;
    setRelayHost(savedConfig.host);
    setRelayToken(savedConfig.token);
    setDraftHost(savedConfig.host);
    setDraftToken(savedConfig.token);
    setEditingRelay(false);
    return true;
  }, []);

  if (!configReady || !fontsLoaded) {
    return (
      <View style={styles.loadingScreen}>
        <StatusBar hidden />
        <Text style={styles.loadingTitle}>Clocify</Text>
        <Text style={styles.loadingText}>Loading standby view...</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <View style={styles.shell}>
        <DynamicBackground track={track}>
          <View style={styles.screen}>
            <View style={styles.clockPanelWrap}>
              <ClockPanel />
            </View>
            <View style={styles.musicPanelWrap}>
              <MusicPanel
                track={track}
                artKey={artKey}
                relayConnected={relayConnected}
                spotifyConnected={spotifyConnected}
                authRejected={authRejected}
                onCommand={sendCommand}
                onFeedback={handleFeedback}
              />
            </View>
          </View>
          <View pointerEvents="none" style={styles.centerDivider} />
          <View pointerEvents="none" style={styles.glassLine} />
          <View style={styles.homeBar} />
          <GestureFeedback key={feedbackKey} label={feedbackLabel} />
          <Pressable style={styles.connectionHitArea} onLongPress={openSetup} delayLongPress={500}>
            <ConnectionDot state={connectionState} configured={Boolean(relayHost && relayToken)} />
          </Pressable>
          {(!relayHost || !relayToken || editingRelay || authRejected) && (
            <RelaySetupCard
              hostValue={draftHost}
              tokenValue={draftToken}
              onChangeHost={setDraftHost}
              onChangeToken={setDraftToken}
              onSave={handleSaveRelay}
              onClose={relayHost && relayToken ? () => setEditingRelay(false) : null}
              currentHost={relayHost}
              currentToken={relayToken}
              authRejected={authRejected}
            />
          )}
        </DynamicBackground>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#020202',
  },
  shell: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#020202',
  },
  screen: {
    flex: 1,
    flexDirection: 'row',
  },
  clockPanelWrap: {
    flex: 1.24,
  },
  musicPanelWrap: {
    flex: 0.9,
  },
  centerDivider: {
    position: 'absolute',
    top: '12.5%',
    bottom: '11.8%',
    left: '56%',
    width: 1,
    marginLeft: -0.5,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  glassLine: {
    position: 'absolute',
    top: '12.5%',
    bottom: '11.8%',
    left: '56%',
    width: 2,
    marginLeft: -1,
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  homeBar: {
    position: 'absolute',
    bottom: 11,
    left: '50%',
    width: 68,
    height: 2.5,
    marginLeft: -34,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  connectionHitArea: {
    position: 'absolute',
    top: 0,
    right: 0,
    paddingTop: 8,
    paddingRight: 10,
    paddingBottom: 14,
    paddingLeft: 18,
    zIndex: 20,
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: '#020202',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingTitle: {
    fontFamily: 'Montserrat_500Medium',
    fontSize: 20,
    color: '#f4efeb',
    letterSpacing: 1.5,
  },
  loadingText: {
    fontFamily: 'Montserrat_400Regular',
    fontSize: 11,
    color: 'rgba(255,255,255,0.45)',
    letterSpacing: 0.8,
  },
});
