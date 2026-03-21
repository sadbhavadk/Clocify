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

  let socket = null;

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

  async function pickAccentColor(track) {
    try {
      const uri = track?.uri ?? track?.id;
      if (!uri || typeof Spicetify?.colorExtractor !== 'function') return null;
      const palette = await Spicetify.colorExtractor(uri);
      return (
        palette?.VIBRANT_NON_ALARMING
        ?? palette?.PROMINENT
        ?? palette?.VIBRANT
        ?? palette?.DARK_VIBRANT
        ?? palette?.LIGHT_VIBRANT
        ?? null
      );
    } catch (_) {
      return null;
    }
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
    const accentColor = await pickAccentColor(track);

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
      case 'pause':
        Spicetify.Player.togglePlay();
        break;
      case 'next':
        Spicetify.Player.next();
        break;
      case 'previous':
        Spicetify.Player.back();
        break;
      case 'volume_up':
        Spicetify.Player.increaseVolume();
        break;
      case 'volume_down':
        Spicetify.Player.decreaseVolume();
        break;
    }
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
        } catch (_) {}
      };

      socket.onclose = () => setTimeout(connect, RETRY_DELAY);
      socket.onerror = () => {};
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