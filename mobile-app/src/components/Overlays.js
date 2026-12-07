import React, { useEffect, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { CONNECTION_STATES } from '../config';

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
  const glowOpacity = useRef(new Animated.Value(0.76)).current;
  const glowScale = useRef(new Animated.Value(0.98)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(glowOpacity, { toValue: 0.58, duration: 220, useNativeDriver: true }),
      Animated.timing(glowOpacity, { toValue: 0.86, duration: 420, useNativeDriver: true }),
    ]).start();
    Animated.sequence([
      Animated.timing(glowScale, { toValue: 1.02, duration: 260, useNativeDriver: true }),
      Animated.timing(glowScale, { toValue: 0.98, duration: 420, useNativeDriver: true }),
    ]).start();
  }, [glowOpacity, glowScale, tint]);

  return (
    <View style={styles.root}>
      <Animated.View style={[styles.base, { backgroundColor: rgba(tint, 0.42), opacity: glowOpacity, transform: [{ scale: glowScale }] }]} />
      <View style={styles.globalVeil} />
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
  globalVeil: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(3,3,3,0.56)',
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

export function ConnectionDot({ configured, state }) {
  const opacity = useRef(new Animated.Value(1)).current;

  let color = 'rgba(255,255,255,0.34)';
  let label = 'SETUP';

  if (configured && state === CONNECTION_STATES.LIVE) {
    color = 'rgba(255,255,255,0.55)';
    label = 'LIVE';
  } else if (configured && state === CONNECTION_STATES.AUTH) {
    color = 'rgba(240,194,143,0.78)';
    label = 'PAIR';
  } else if (configured && state === CONNECTION_STATES.WAITING) {
    color = 'rgba(255,214,143,0.72)';
    label = 'WAITING';
  } else if (configured && state === CONNECTION_STATES.RETRYING) {
    color = 'rgba(255,255,255,0.42)';
    label = 'RETRY';
  }

  useEffect(() => {
    opacity.setValue(1);
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0.15, duration: 1200, useNativeDriver: true }).start();
    }, 2600);
    return () => clearTimeout(timer);
  }, [configured, opacity, state]);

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
