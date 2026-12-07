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

function shiftTint(hex, hueShift, lightness) {
  const rgb = hexToRgb(hex);
  if (!rgb) return FALLBACK_TINT;

  const max = Math.max(rgb.r, rgb.g, rgb.b) / 255;
  const min = Math.min(rgb.r, rgb.g, rgb.b) / 255;
  const delta = max - min;
  let hue = 0;

  if (delta) {
    if (max === rgb.r / 255) hue = 60 * (((rgb.g - rgb.b) / 255 / delta) % 6);
    else if (max === rgb.g / 255) hue = 60 * (((rgb.b - rgb.r) / 255 / delta) + 2);
    else hue = 60 * (((rgb.r - rgb.g) / 255 / delta) + 4);
  }

  if (hue < 0) hue += 360;
  const saturation = max === 0 ? 0 : (delta / (1 - Math.abs(2 * ((max + min) / 2) - 1))) * 100;
  return hslToHex((hue + hueShift + 360) % 360, Math.min(78, saturation || 54), lightness);
}

export function DynamicBackground({ track, children }) {
  const tint = useMemo(
    () => pickTint(track),
    [track?.accentColor, track?.albumArt, track?.trackId, track?.title, track?.artist]
  );
  const secondaryTint = useMemo(() => shiftTint(tint, 26, 28), [tint]);
  const tertiaryTint = useMemo(() => shiftTint(tint, -24, 22), [tint]);
  const glowOpacity = useRef(new Animated.Value(0.76)).current;
  const glowScale = useRef(new Animated.Value(0.98)).current;
  const mainArtOpacity = useRef(new Animated.Value(track?.albumArt ? 0.34 : 0)).current;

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

  useEffect(() => {
    Animated.timing(mainArtOpacity, {
      toValue: track?.albumArt ? 0.34 : 0,
      duration: 380,
      useNativeDriver: true,
    }).start();
  }, [mainArtOpacity, track?.albumArt]);

  return (
    <View style={styles.root}>
      <View style={styles.base} />
      {track?.albumArt ? (
        <Animated.Image
          source={{ uri: track.albumArt }}
          resizeMode="cover"
          blurRadius={120}
          style={[styles.artGradient, { opacity: mainArtOpacity }]}
        />
      ) : null}
      <Animated.View
        style={[
          styles.gradientWash,
          {
            backgroundColor: rgba(tint, track?.albumArt ? 0.2 : 0.16),
            opacity: glowOpacity,
            transform: [{ scale: glowScale }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.gradientWashSecondary,
          {
            backgroundColor: rgba(secondaryTint, track?.albumArt ? 0.16 : 0.2),
            opacity: glowOpacity,
            transform: [{ scale: glowScale }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.gradientWashTertiary,
          {
            backgroundColor: rgba(tertiaryTint, track?.albumArt ? 0.14 : 0.18),
            opacity: glowOpacity,
            transform: [{ scale: glowScale }],
          },
        ]}
      />
      <View style={[styles.globalVeil, { backgroundColor: rgba('#030303', 0.36) }]} />
      <View style={styles.topShade} />
      <View style={styles.bottomShade} />
      <View style={styles.edgeVignette} />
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
  artGradient: {
    position: 'absolute',
    ...StyleSheet.absoluteFillObject,
    transform: [{ scale: 1.35 }],
  },
  gradientWash: {
    position: 'absolute',
    ...StyleSheet.absoluteFillObject,
    transform: [{ scale: 1.12 }],
  },
  gradientWashSecondary: {
    position: 'absolute',
    top: '-15%',
    right: '-20%',
    width: '95%',
    height: '125%',
    borderRadius: 999,
  },
  gradientWashTertiary: {
    position: 'absolute',
    bottom: '-18%',
    left: '-24%',
    width: '96%',
    height: '112%',
    borderRadius: 999,
  },
  globalVeil: {
    ...StyleSheet.absoluteFillObject,
  },
  topShade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '12%',
    backgroundColor: 'rgba(0,0,0,0.66)',
  },
  bottomShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '14%',
    backgroundColor: 'rgba(0,0,0,0.84)',
  },
  edgeVignette: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 64,
    borderColor: 'rgba(0,0,0,0.5)',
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
