import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Animated,
  Pressable,
  PanResponder,
} from 'react-native';
import {
  MAX_VOLUME_COMMANDS_PER_GESTURE,
  VOLUME_COMMAND_COOLDOWN_MS,
  VOLUME_GESTURE_STEP_DISTANCE,
} from '../config';

const SWIPE_THRESHOLD = 55;
const VOLUME_REGION_RATIO = 0.34;

function formatSeconds(seconds) {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  return `${Math.floor(safe / 60)}:${String(Math.floor(safe % 60)).padStart(2, '0')}`;
}

export function MusicPanel({
  track,
  artKey,
  relayConnected,
  spotifyConnected,
  authRejected,
  onCommand,
  onFeedback,
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const slideX = useRef(new Animated.Value(0)).current;
  const [panelWidth, setPanelWidth] = useState(0);
  const gestureMode = useRef(null);
  const volumeStepsSent = useRef(0);
  const volumeCommandsSent = useRef(0);
  const lastVolumeCommandAt = useRef(0);

  const handleTap = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.98, duration: 75, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 8, tension: 105, useNativeDriver: true }),
    ]).start();

    const action = track?.isPlaying ? 'pause' : 'play';
    onCommand(action);

    if (spotifyConnected) {
      onFeedback(action === 'pause' ? '||' : '>');
    }
  };

  const handleSwipe = (translationX) => {
    if (Math.abs(translationX) < SWIPE_THRESHOLD) {
      Animated.spring(slideX, {
        toValue: 0,
        friction: 8,
        tension: 90,
        useNativeDriver: true,
      }).start();
      return;
    }

    const goNext = translationX < 0;
    Animated.parallel([
      Animated.sequence([
        Animated.timing(slideX, {
          toValue: goNext ? -20 : 20,
          duration: 120,
          useNativeDriver: true,
        }),
        Animated.spring(slideX, {
          toValue: 0,
          friction: 8,
          tension: 95,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.72, duration: 110, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 240, useNativeDriver: true }),
      ]),
    ]).start();

    onCommand(goNext ? 'next' : 'previous');
    if (spotifyConnected) {
      onFeedback(goNext ? '>>' : '<<');
    }
  };

  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (event, gestureState) => {
      const absDx = Math.abs(gestureState.dx);
      const absDy = Math.abs(gestureState.dy);
      const startedInVolumeRegion =
        panelWidth > 0 && event.nativeEvent.locationX >= panelWidth * (1 - VOLUME_REGION_RATIO);

      if (startedInVolumeRegion && absDy > 12 && absDy > absDx) {
        gestureMode.current = 'volume';
        volumeStepsSent.current = 0;
        return true;
      }

      if (absDx > 12 && absDx > absDy) {
        gestureMode.current = 'skip';
        return true;
      }

      return false;
    },
    onPanResponderMove: (_, gestureState) => {
      if (gestureMode.current === 'volume') {
        const steps = Math.min(
          Math.floor(Math.abs(gestureState.dy) / VOLUME_GESTURE_STEP_DISTANCE),
          MAX_VOLUME_COMMANDS_PER_GESTURE
        );
        const now = Date.now();
        const canSendCommand =
          steps > volumeStepsSent.current &&
          volumeCommandsSent.current < MAX_VOLUME_COMMANDS_PER_GESTURE &&
          now - lastVolumeCommandAt.current >= VOLUME_COMMAND_COOLDOWN_MS;

        if (!canSendCommand) return;

        onCommand(gestureState.dy < 0 ? 'volume_up' : 'volume_down');
        volumeStepsSent.current += 1;
        volumeCommandsSent.current += 1;
        lastVolumeCommandAt.current = now;
        return;
      }

      if (gestureMode.current === 'skip') {
        slideX.setValue(gestureState.dx * 0.12);
      }
    },
    onPanResponderRelease: (_, gestureState) => {
      if (gestureMode.current === 'skip') {
        handleSwipe(gestureState.dx);
      } else {
        Animated.spring(slideX, {
          toValue: 0,
          friction: 8,
          tension: 90,
          useNativeDriver: true,
        }).start();
      }
      gestureMode.current = null;
      volumeStepsSent.current = 0;
      volumeCommandsSent.current = 0;
      lastVolumeCommandAt.current = 0;
    },
    onPanResponderTerminate: () => {
      gestureMode.current = null;
      volumeStepsSent.current = 0;
      volumeCommandsSent.current = 0;
      lastVolumeCommandAt.current = 0;
      Animated.spring(slideX, {
        toValue: 0,
        friction: 8,
        tension: 90,
        useNativeDriver: true,
      }).start();
    },
  });

  const animStyle = {
    transform: [{ scale }, { translateX: slideX }],
    opacity,
  };

  const pct = track?.duration > 0 ? Math.min(track.progress / track.duration, 1) * 100 : 0;

  const emptyStateTitle = !relayConnected
    ? 'RELAY DISCONNECTED'
    : authRejected
      ? 'PAIR AGAIN'
    : !spotifyConnected
      ? 'WAITING FOR SPOTIFY'
      : 'SPOTIFY READY';
  const emptyStateBody = !relayConnected
    ? 'Retrying automatically'
    : authRejected
      ? 'Saved token was rejected'
    : !spotifyConnected
      ? 'Open Spotify on the laptop'
      : 'Start playback to continue';

  return (
    <View
      style={styles.touchArea}
      onLayout={(event) => setPanelWidth(event.nativeEvent.layout.width)}
      {...panResponder.panHandlers}
    >
      <Pressable style={styles.pressArea} onPress={handleTap}>
        <Animated.View style={[styles.container, animStyle]}>
          <View style={styles.stack}>
            {track ? (
              <>
                <View style={styles.artWrap}>
                  {track.albumArt ? (
                    <Image
                      key={artKey}
                      source={{ uri: track.albumArt }}
                      style={styles.art}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={[styles.art, styles.artPlaceholder]} />
                  )}
                </View>

                <Text style={styles.title} numberOfLines={1}>
                  {(track.title || '').toUpperCase()}
                </Text>
                <Text style={styles.artist} numberOfLines={1}>
                  {(track.artist || '').toUpperCase()}
                </Text>

                <View style={styles.progressWrap}>
                  <Text style={styles.timeLabel}>{formatSeconds(track.progress ?? 0)}</Text>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${pct}%` }]} />
                    <View style={[styles.dot, { left: `${pct}%` }]} />
                  </View>
                  <Text style={styles.timeLabel}>{formatSeconds(track.duration ?? 0)}</Text>
                </View>
              </>
            ) : (
              <View style={styles.emptyState}>
                <View style={[styles.art, styles.artPlaceholder, styles.emptyArt]} />
                <Text style={styles.emptyTitle}>{emptyStateTitle}</Text>
                <Text style={styles.emptyBody}>{emptyStateBody}</Text>
              </View>
            )}
          </View>
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  touchArea: { flex: 1 },
  pressArea: { flex: 1 },
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingLeft: 28,
    paddingRight: 38,
    paddingTop: 14,
    paddingBottom: 10,
  },
  stack: {
    width: '100%',
    alignItems: 'center',
    transform: [{ translateY: -4 }],
  },
  artWrap: {
    marginBottom: 18,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 8,
  },
  art: {
    width: 100,
    height: 100,
    borderRadius: 15,
    backgroundColor: '#d91d1d',
  },
  artPlaceholder: {
    backgroundColor: '#d91d1d',
  },
  title: {
    color: '#ffffff',
    fontSize: 16,
    fontFamily: 'Montserrat_700Bold',
    fontWeight: '700',
    letterSpacing: 0.25,
    lineHeight: 22,
    textAlign: 'center',
  },
  artist: {
    marginTop: 4,
    color: 'rgba(255,255,255,0.94)',
    fontSize: 12,
    fontFamily: 'Montserrat_500Medium',
    fontWeight: '500',
    letterSpacing: 0.3,
    lineHeight: 18,
    textAlign: 'center',
  },
  progressWrap: {
    marginTop: 26,
    width: '84%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  track: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 999,
    position: 'relative',
    overflow: 'visible',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: '100%',
    backgroundColor: '#b2b2b2',
    borderRadius: 999,
  },
  dot: {
    position: 'absolute',
    top: -2.5,
    width: 6,
    height: 6,
    marginLeft: -3,
    borderRadius: 999,
    backgroundColor: '#f5f1ee',
  },
  timeLabel: {
    color: '#a7a7a7',
    fontSize: 8,
    fontFamily: 'Montserrat_400Regular',
    fontWeight: '400',
    lineHeight: 17.6,
  },
  emptyState: {
    alignItems: 'center',
    gap: 10,
  },
  emptyArt: {
    opacity: 0.4,
  },
  emptyTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontFamily: 'Montserrat_700Bold',
    fontWeight: '700',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  emptyBody: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 11,
    fontFamily: 'Montserrat_400Regular',
    fontWeight: '400',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
});
