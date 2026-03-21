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

const SWIPE_THRESHOLD = 55;
const VOLUME_REGION_RATIO = 0.34;
const VOLUME_STEP_DISTANCE = 38;

function formatSeconds(seconds) {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  return `${Math.floor(safe / 60)}:${String(Math.floor(safe % 60)).padStart(2, '0')}`;
}

export function MusicPanel({ track, artKey, onCommand, onFeedback }) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const slideX = useRef(new Animated.Value(0)).current;
  const [panelWidth, setPanelWidth] = useState(0);
  const gestureMode = useRef(null);
  const volumeStepsSent = useRef(0);

  const handleTap = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.98, duration: 75, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 8, tension: 105, useNativeDriver: true }),
    ]).start();

    onCommand(track.isPlaying ? 'pause' : 'play');
    onFeedback(track.isPlaying ? '||' : '>');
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
    onFeedback(goNext ? '>>' : '<<');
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
        const steps = Math.floor(Math.abs(gestureState.dy) / VOLUME_STEP_DISTANCE);
        while (volumeStepsSent.current < steps) {
          if (gestureState.dy < 0) {
            onCommand('volume_up');
            onFeedback('VOL+');
          } else {
            onCommand('volume_down');
            onFeedback('VOL-');
          }
          volumeStepsSent.current += 1;
        }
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
    },
    onPanResponderTerminate: () => {
      gestureMode.current = null;
      volumeStepsSent.current = 0;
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

  const pct = track.duration > 0 ? Math.min(track.progress / track.duration, 1) * 100 : 0;

  return (
    <View
      style={styles.touchArea}
      onLayout={(event) => setPanelWidth(event.nativeEvent.layout.width)}
      {...panResponder.panHandlers}
    >
      <Pressable style={styles.pressArea} onPress={handleTap}>
        <Animated.View style={[styles.container, animStyle]}>
          <View style={styles.stack}>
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
    paddingLeft: 34,
    paddingRight: 44,
    paddingTop: 10,
    paddingBottom: 24,
  },
  stack: {
    width: '100%',
    alignItems: 'center',
  },
  artWrap: {
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.34,
    shadowRadius: 22,
    elevation: 10,
  },
  art: {
    width: 100,
    height: 100,
    borderRadius: 22,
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
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  artist: {
    marginTop: 6,
    color: 'rgba(255,255,255,0.92)',
    fontSize: 12,
    fontFamily: 'Montserrat_500Medium',
    fontWeight: '500',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  progressWrap: {
    marginTop: 28,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  track: {
    flex: 1,
    height: 1.4,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 999,
    position: 'relative',
    overflow: 'visible',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: '100%',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 999,
  },
  dot: {
    position: 'absolute',
    top: -2.3,
    width: 6,
    height: 6,
    marginLeft: -3,
    borderRadius: 999,
    backgroundColor: '#f9f4f0',
  },
  timeLabel: {
    color: '#a7a7a7',
    fontSize: 8,
    fontFamily: 'Montserrat_400Regular',
    fontWeight: '400',
    lineHeight: 18,
  },
});
