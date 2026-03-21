import React, { useEffect, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';

const FALLBACK_TINT = '#5a1115';

function hexToRgb(hex) {
  const normalized = String(hex ?? '').replace('#', '').trim();
  if (normalized.length !== 6) return null;
  const value = Number.parseInt(normalized, 16);
  if (Number.isNaN(value)) return null;
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
}

function rgba(hex, alpha) {
  const rgb = hexToRgb(hex);
  if (!rgb) return `rgba(90,17,21,${alpha})`;
  return `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
}

function hslToHex(h, s, l) {
  const sat = s / 100;
  const light = l / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = light - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = c; g = x; b = 0;
  } else if (h < 120) {
    r = x; g = c; b = 0;
  } else if (h < 180) {
    r = 0; g = c; b = x;
  } else if (h < 240) {
    r = 0; g = x; b = c;
  } else if (h < 300) {
    r = x; g = 0; b = c;
  } else {
    r = c; g = 0; b = x;
  }

  const toHex = (value) =>
    Math.round((value + m) * 255).toString(16).padStart(2, '0');

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hashSeed(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash);
}

function pickTint(track) {
  if (track?.accentColor) return track.accentColor;

  const seed = `${track?.albumArt ?? ''}|${track?.trackId ?? ''}|${track?.title ?? ''}|${track?.artist ?? ''}`;
  if (!seed.trim()) return FALLBACK_TINT;

  const hash = hashSeed(seed);
  const hue = hash % 360;
  return hslToHex(hue, 72, 34);
}

export function DynamicBackground({ track, children }) {
  const tint = useMemo(
    () => pickTint(track),
    [track?.accentColor, track?.albumArt, track?.trackId, track?.title, track?.artist]
  );
  const fade = useRef(new Animated.Value(0.9)).current;
  const scale = useRef(new Animated.Value(0.96)).current;
  const artOpacity = useRef(new Animated.Value(track?.albumArt ? 0.18 : 0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(fade, { toValue: 0.62, duration: 220, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 0.92, duration: 420, useNativeDriver: true }),
    ]).start();
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.02, duration: 260, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 0.96, duration: 420, useNativeDriver: true }),
    ]).start();
  }, [tint, fade, scale]);

  useEffect(() => {
    Animated.timing(artOpacity, {
      toValue: track?.albumArt ? 0.18 : 0,
      duration: 420,
      useNativeDriver: true,
    }).start();
  }, [artOpacity, track?.albumArt]);

  return (
    <View style={styles.root}>
      <View style={styles.base} />
      {track?.albumArt ? (
        <>
          <Animated.Image
            source={{ uri: track.albumArt }}
            blurRadius={110}
            resizeMode="cover"
            style={[
              styles.coverBloomWide,
              {
                opacity: artOpacity,
                transform: [{ scale }],
              },
            ]}
          />
          <Animated.Image
            source={{ uri: track.albumArt }}
            blurRadius={95}
            resizeMode="cover"
            style={[
              styles.coverBloomRight,
              {
                opacity: Animated.multiply(artOpacity, 0.78),
                transform: [{ scale }],
              },
            ]}
          />
        </>
      ) : null}
      <Animated.View
        style={[
          styles.ambientGlowLeft,
          { backgroundColor: rgba(tint, 0.18), opacity: fade },
        ]}
      />
      <Animated.View
        style={[
          styles.ambientGlowCenter,
          {
            backgroundColor: rgba(tint, 0.16),
            opacity: fade,
            transform: [{ scale }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ambientGlowRight,
          {
            backgroundColor: rgba(tint, 0.15),
            opacity: fade,
            transform: [{ scale }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.ambientGlowSoft,
          {
            backgroundColor: rgba(tint, 0.1),
            opacity: fade,
          },
        ]}
      />
      <View style={[styles.hotspot, { backgroundColor: rgba(tint, 0.08) }]} />
      <View style={styles.edgeShade} />
      <View style={styles.softGlassTop} />
      <View style={styles.softGlassBottom} />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#010101',
  },
  base: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#010101',
  },
  coverBloomWide: {
    position: 'absolute',
    top: '10%',
    left: '10%',
    width: '58%',
    height: '76%',
    borderRadius: 999,
  },
  coverBloomRight: {
    position: 'absolute',
    top: '18%',
    right: '8%',
    width: '28%',
    height: '40%',
    borderRadius: 999,
  },
  ambientGlowLeft: {
    position: 'absolute',
    top: '23%',
    left: '7%',
    width: '42%',
    height: '50%',
    borderRadius: 999,
  },
  ambientGlowCenter: {
    position: 'absolute',
    top: '12%',
    left: '19%',
    width: '50%',
    height: '72%',
    borderRadius: 999,
  },
  ambientGlowRight: {
    position: 'absolute',
    top: '22%',
    right: '7%',
    width: '31%',
    height: '44%',
    borderRadius: 999,
  },
  ambientGlowSoft: {
    position: 'absolute',
    top: '3%',
    left: '10%',
    width: '72%',
    height: '88%',
    borderRadius: 999,
  },
  hotspot: {
    position: 'absolute',
    top: '34%',
    left: '18%',
    width: '20%',
    height: '22%',
    borderRadius: 999,
  },
  edgeShade: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 76,
    borderColor: 'rgba(0,0,0,0.7)',
  },
  softGlassTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 44,
    backgroundColor: 'rgba(255,255,255,0.018)',
  },
  softGlassBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 56,
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  content: {
    ...StyleSheet.absoluteFillObject,
  },
});

export function GestureFeedback({ label }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    if (!label) return;
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 90, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 8, tension: 105, useNativeDriver: true }),
    ]).start(() => {
      setTimeout(() => {
        Animated.parallel([
          Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1.12, duration: 220, useNativeDriver: true }),
        ]).start(() => scale.setValue(0.8));
      }, 140);
    });
  }, [label, opacity, scale]);

  if (!label) return null;
  return (
    <Animated.View pointerEvents="none" style={[feedback.wrap, { opacity, transform: [{ scale }] }]}>
      <Text style={feedback.label}>{label}</Text>
    </Animated.View>
  );
}

const feedback = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 60,
  },
  label: {
    fontFamily: 'Montserrat_500Medium',
    fontSize: 28,
    color: 'rgba(255,255,255,0.68)',
  },
});

export function ConnectionDot({ connected, configured }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const color = connected ? 'rgba(255,255,255,0.55)' : configured ? 'rgba(255,214,143,0.72)' : 'rgba(255,255,255,0.34)';
  const label = connected ? 'LIVE' : configured ? 'PAIRING' : 'SETUP';

  useEffect(() => {
    opacity.setValue(1);
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0.15, duration: 1200, useNativeDriver: true }).start();
    }, 2600);
    return () => clearTimeout(timer);
  }, [connected, configured, opacity]);

  return (
    <Animated.View style={[status.wrap, { opacity }]}>
      <Text style={[status.label, { color }]}>{label}</Text>
      <View style={[status.dot, { backgroundColor: color }]} />
    </Animated.View>
  );
}

const status = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontFamily: 'Montserrat_500Medium',
    fontSize: 8,
    letterSpacing: 1.8,
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 999,
  },
});
