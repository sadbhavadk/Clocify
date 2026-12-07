// ambient-bridge.js
// Spicetify extension for Ambient Display
//
// This runs INSIDE Spotify (injected by Spicetify).
// It connects to the Node relay server (relay-server.js) running on
// localhost:8085 and pushes track data + handles commands.
//
// Architecture:
//   Spicetify (WS client) -> relay-server.js (WS server) -> Phone (WS client)
//
// Install:
//   Copy to %APPDATA%\Spicetify\Extensions\ambient-bridge.js
//   spicetify config extensions ambient-bridge.js
//   spicetify apply

(function AmbientBridge() {
  const RELAY_URL = 'ws://127.0.0.1:8085/spotify';
  const RETRY_DELAY = 3000;
  const STATUS = Object.freeze({
    VOLUME_CHANGED: 'volume_changed',
    VOLUME_LIMIT: 'volume_limit',
  });
  const VOLUME_LIMIT_EPSILON = 0.001;

  let socket = null;
  let lastVolumeBoundary = null;
  let repeatedVolumeBoundaryHits = 0;

  function waitForPlayer(cb) {
    if (typeof Spicetify !== 'undefined' && Spicetify.Player && Spicetify.Player.data) {
      cb();
    } else {
      setTimeout(() => waitForPlayer(cb), 400);
    }
  }

  function normalizeImageUrl(url) {
    if (!url) return null;

    const raw = String(url).trim();
    if (!raw) return null;

    if (/^spotify:image:/i.test(raw)) {
      return `https://i.scdn.co/image/${raw.split(':').pop()}`;
    }

    if (/^[a-f0-9]{40}$/i.test(raw)) {
      return `https://i.scdn.co/image/${raw}`;
    }

    return raw.replace(/^http:\/\//i, 'https://');
  }

  function pickAlbumArt(track) {
    const metadata = track.metadata ?? {};
    return normalizeImageUrl(
      metadata.image_xlarge_url
      ?? metadata.image_large_url
      ?? metadata.image_url
      ?? metadata.album_cover_url
      ?? metadata.cover_uri
      ?? metadata.image_url_small
      ?? metadata.image_small_url
      ?? track.album?.images?.[0]?.url
      ?? track.images?.[0]?.url
      ?? track.image_url
      ?? null
    );
  }

  function rgbToHex(r, g, b) {
    return `#${[r, g, b].map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')).join('')}`;
  }

  async function sampleImageAccent(url) {
    if (!url || typeof document === 'undefined') return null;

    return new Promise((resolve) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';

      image.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            resolve(null);
            return;
          }

          const size = 24;
          canvas.width = size;
          canvas.height = size;
          ctx.drawImage(image, 0, 0, size, size);

          const { data } = ctx.getImageData(0, 0, size, size);
          let totalWeight = 0;
          let red = 0;
          let green = 0;
          let blue = 0;

          for (let index = 0; index < data.length; index += 4) {
            const alpha = data[index + 3] / 255;
            if (alpha < 0.45) continue;

            const r = data[index];
            const g = data[index + 1];
            const b = data[index + 2];
            const brightness = (r + g + b) / 3;
            const saturation = Math.max(r, g, b) - Math.min(r, g, b);

            // Favor colorful midtones over washed-out highlights or near-black shadows.
            const weight = alpha * ((saturation / 255) * 1.8 + 0.35) * (brightness > 28 && brightness < 232 ? 1 : 0.55);

            red += r * weight;
            green += g * weight;
            blue += b * weight;
            totalWeight += weight;
          }

          if (!totalWeight) {
            resolve(null);
            return;
          }

          resolve(rgbToHex(red / totalWeight, green / totalWeight, blue / totalWeight));
        } catch (_) {
          resolve(null);
        }
      };

      image.onerror = () => resolve(null);
      image.src = url;
    });
  }

  async function pickAccentColor(track, albumArt) {
    try {
      const uri = track?.uri ?? track?.id;
      if (uri && typeof Spicetify?.colorExtractor === 'function') {
        const palette = await Spicetify.colorExtractor(uri);
        const extracted =
          palette?.VIBRANT_NON_ALARMING
          ?? palette?.PROMINENT
          ?? palette?.VIBRANT
          ?? palette?.DARK_VIBRANT
          ?? palette?.LIGHT_VIBRANT
          ?? null;

        if (extracted) {
          return extracted;
        }
      }
    } catch (_) {
      // Fall through to image sampling.
    }

    return sampleImageAccent(albumArt);
  }

  async function buildPayload() {
    const state = Spicetify.Player.data;
    if (!state) return null;

    const track = state.item ?? state.track;
    if (!track) {
      return { type: 'nowPlaying', data: { isPlaying: false } };
    }

    const artistRaw = track.metadata?.artist_name
      ?? track.artists?.[0]?.name
      ?? '';
    const artist = Array.isArray(artistRaw) ? artistRaw.join(', ') : String(artistRaw);
    const albumArt = pickAlbumArt(track);
    const accentColor = await pickAccentColor(track, albumArt);

    return {
      type: 'nowPlaying',
      data: {
        isPlaying: state.isPaused === false,
        title: track.metadata?.title ?? track.name ?? '-',
        artist,
        album: track.metadata?.album_title ?? track.album?.name ?? '',
        albumArt,
        accentColor,
        progress: Math.floor((state.positionAsOfTimestamp ?? 0) / 1000),
        duration: Math.floor((track.duration?.milliseconds ?? track.duration_ms ?? 0) / 1000),
        trackId: track.uri ?? track.id ?? null,
      },
    };
  }

  function send(payload) {
    if (payload && socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(payload));
    }
  }

  function sendStatus(code, data = {}) {
    send({
      type: 'status',
      data: { code, ...data },
    });
  }

  async function sendNowPlaying() {
    const payload = await buildPayload();
    if (payload?.data) {
      console.log('[AmbientBridge] nowPlaying', {
        title: payload.data.title,
        albumArt: payload.data.albumArt,
        accentColor: payload.data.accentColor,
      });
    }
    send(payload);
  }

  function handleCommand(action) {
    switch (action) {
      case 'play':
        if (!Spicetify.Player.isPlaying()) {
          Spicetify.Player.play();
        }
        resetVolumeBoundary();
        break;
      case 'pause':
        if (Spicetify.Player.isPlaying()) {
          Spicetify.Player.pause();
        }
        resetVolumeBoundary();
        break;
      case 'next':
        Spicetify.Player.next();
        resetVolumeBoundary();
        break;
      case 'previous':
        Spicetify.Player.back();
        resetVolumeBoundary();
        break;
      case 'volume_up':
        handleVolumeCommand('up');
        break;
      case 'volume_down':
        handleVolumeCommand('down');
        break;
    }
  }

  function resetVolumeBoundary() {
    lastVolumeBoundary = null;
    repeatedVolumeBoundaryHits = 0;
  }

  function getCurrentVolume() {
    try {
      return Spicetify.Player.getVolume();
    } catch (_) {
      return null;
    }
  }

  function handleBlockedVolume(boundary) {
    if (lastVolumeBoundary !== boundary) {
      lastVolumeBoundary = boundary;
      repeatedVolumeBoundaryHits = 1;
      sendStatus(STATUS.VOLUME_LIMIT, {
        boundary,
        label: boundary === 'max' ? 'MAX VOL' : 'MIN VOL',
      });
      return;
    }

    repeatedVolumeBoundaryHits += 1;
  }

  function handleVolumeCommand(direction) {
    const volume = getCurrentVolume();
    if (typeof volume !== 'number') {
      resetVolumeBoundary();

      if (direction === 'up') {
        Spicetify.Player.increaseVolume();
      } else {
        Spicetify.Player.decreaseVolume();
      }

      return;
    }

    if (direction === 'up') {
      if (volume >= 1 - VOLUME_LIMIT_EPSILON) {
        handleBlockedVolume('max');
        return;
      }

      Spicetify.Player.increaseVolume();
      resetVolumeBoundary();
      sendStatus(STATUS.VOLUME_CHANGED, { direction: 'up', label: 'VOL+' });
      return;
    }

    if (volume <= VOLUME_LIMIT_EPSILON) {
      handleBlockedVolume('min');
      return;
    }

    Spicetify.Player.decreaseVolume();
    resetVolumeBoundary();
    sendStatus(STATUS.VOLUME_CHANGED, { direction: 'down', label: 'VOL-' });
  }

  function connect() {
    try {
      socket = new WebSocket(RELAY_URL);

      socket.onopen = async () => {
        Spicetify.showNotification('Ambient Bridge connected');
        await sendNowPlaying();
      };

      socket.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.type === 'command') handleCommand(msg.action);
        } catch (error) {
          console.warn('[AmbientBridge] Invalid relay payload', error);
        }
      };

      socket.onclose = () => {
        console.log('[AmbientBridge] Relay disconnected, retrying...');
        setTimeout(connect, RETRY_DELAY);
      };
      socket.onerror = (error) => {
        console.warn('[AmbientBridge] Socket error', error);
      };
    } catch (_) {
      setTimeout(connect, RETRY_DELAY);
    }
  }

  function attachEvents() {
    Spicetify.Player.addEventListener('songchange', () => {
      void sendNowPlaying();
    });
    Spicetify.Player.addEventListener('onplaypause', () => {
      void sendNowPlaying();
    });

    let lastProgress = 0;
    Spicetify.Player.addEventListener('onprogress', (e) => {
      const now = Date.now();
      if (now - lastProgress < 2000) return;
      lastProgress = now;
      send({ type: 'progress', data: { progress: Math.floor((e.data ?? 0) / 1000) } });
    });
  }

  waitForPlayer(() => {
    attachEvents();
    connect();
    console.log('[AmbientBridge] Started - connecting to relay on 127.0.0.1:8085');
  });
})();
