export const WS_PORT = 8085;
export const PROGRESS_TICK_MS = 1000;
export const RECONNECT_BASE_DELAY_MS = 1500;
export const RECONNECT_MAX_DELAY_MS = 8000;
export const VOLUME_GESTURE_STEP_DISTANCE = 38;
export const VOLUME_COMMAND_COOLDOWN_MS = 120;
export const MAX_VOLUME_COMMANDS_PER_GESTURE = 8;

export const STATUS_CODES = Object.freeze({
  COMMAND_RECEIVED: 'command_received',
  RELAY_CONNECTED: 'relay_connected',
  RELAY_RECONNECTING: 'relay_reconnecting',
  SPOTIFY_DISCONNECTED: 'spotify_disconnected',
  SPOTIFY_OFFLINE: 'spotify_offline',
  VOLUME_CHANGED: 'volume_changed',
  VOLUME_LIMIT: 'volume_limit',
});

export const CONNECTION_STATES = Object.freeze({
  SETUP: 'setup',
  AUTH: 'auth',
  RETRYING: 'retrying',
  WAITING: 'waiting',
  LIVE: 'live',
});

export const CLOSE_CODES = Object.freeze({
  REPLACED: 4000,
  UNAUTHORIZED: 4401,
});
