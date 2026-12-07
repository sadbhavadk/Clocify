/**
 * relay-server.js - Ambient Display Relay
 *
 * Sits between the Spicetify extension (inside Spotify) and your phone.
 * Spicetify connects to /spotify as a client and pushes track data.
 * Your phone connects to /phone and receives that data.
 * Commands from the phone are forwarded back to Spicetify.
 */

const http = require('http');
const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');
const { networkInterfaces } = require('os');
const qrcode = require('qrcode-terminal');
const {
  getDefaultRouteAddress,
  getPreferredIp,
  listCandidateIps,
} = require('./lib/networkSelection');
const {
  buildPairPayload,
  normalizeToken,
  readOrCreateRelayToken,
} = require('./lib/relayToken');

const PORT = Number(process.env.CLOCIFY_PORT ?? 8085);
const HOST = process.env.CLOCIFY_HOST ?? '0.0.0.0';
const MAX_PAYLOAD_BYTES = 16 * 1024;
const CLOSE_REPLACED = 4000;
const CLOSE_UNAUTHORIZED = 4401;
const TOKEN_PATH = path.join(__dirname, 'relay-token.txt');
const STATUS = Object.freeze({
  COMMAND_RECEIVED: 'command_received',
  SPOTIFY_DISCONNECTED: 'spotify_disconnected',
  SPOTIFY_OFFLINE: 'spotify_offline',
  VOLUME_CHANGED: 'volume_changed',
  VOLUME_LIMIT: 'volume_limit',
});
const ALLOWED_COMMANDS = new Set([
  'play',
  'pause',
  'next',
  'previous',
  'volume_up',
  'volume_down',
]);

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      port: PORT,
      spotifyConnected: Boolean(spotifySocket?.readyState === WebSocket.OPEN),
      phoneConnected: phoneClients.size > 0,
      time: new Date().toISOString(),
    }));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'not_found' }));
});

const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES });

let spotifySocket = null;
const phoneClients = new Set();
let lastNowPlaying = null;
const relayToken = readOrCreateRelayToken({
  envToken: process.env.CLOCIFY_PAIR_TOKEN,
  tokenPath: TOKEN_PATH,
  onWarn: (message, error) => warn('relay', message, error?.message ?? error),
});

function log(scope, message, extra) {
  if (extra === undefined) {
    console.log(`[${scope}] ${message}`);
    return;
  }

  console.log(`[${scope}] ${message}`, extra);
}

function warn(scope, message, error) {
  if (!error) {
    console.warn(`[${scope}] ${message}`);
    return;
  }

  console.warn(`[${scope}] ${message}:`, error);
}

function buildStatus(code, extra = {}) {
  return {
    type: 'status',
    data: { code, ...extra },
  };
}

function parseRequestUrl(rawUrl) {
  return new URL(rawUrl ?? '/', 'http://127.0.0.1');
}

function parseJson(raw, scope) {
  try {
    return JSON.parse(raw);
  } catch (error) {
    warn(scope, 'Invalid JSON payload', error.message);
    return null;
  }
}

function sendPayload(ws, payload, scope) {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return false;
  }

  const message = typeof payload === 'string' ? payload : JSON.stringify(payload);

  try {
    ws.send(message, (error) => {
      if (!error) return;
      warn(scope, 'Send failed', error.message);

      if (ws === spotifySocket) {
        spotifySocket = null;
        lastNowPlaying = null;
      }

      if (phoneClients.has(ws)) {
        phoneClients.delete(ws);
      }

      try {
        ws.close();
      } catch (closeError) {
        warn(scope, 'Failed to close socket after send failure', closeError.message);
      }
    });

    return true;
  } catch (error) {
    warn(scope, 'Send threw synchronously', error.message);
    return false;
  }
}

function broadcastToPhones(payload) {
  for (const phone of phoneClients) {
    sendPayload(phone, payload, 'phone');
  }
}

function setSpotifyOffline(reason = 'disconnected') {
  spotifySocket = null;
  lastNowPlaying = null;
  broadcastToPhones(buildStatus(STATUS.SPOTIFY_DISCONNECTED, { reason }));
}

function replacePhoneClients(nextPhone) {
  for (const existingPhone of phoneClients) {
    if (existingPhone === nextPhone) continue;
    phoneClients.delete(existingPhone);

    try {
      existingPhone.close(CLOSE_REPLACED, 'replaced by newer phone session');
    } catch (error) {
      warn('phone', 'Failed to close replaced phone session', error.message);
    }
  }

  phoneClients.add(nextPhone);
}

server.on('upgrade', (req, socket, head) => {
  const requestUrl = parseRequestUrl(req.url);
  const requestPath = requestUrl.pathname;

  if (requestPath !== '/spotify' && requestPath !== '/phone') {
    warn('relay', `Rejected websocket upgrade for unknown path "${req.url}"`);
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

wss.on('connection', (ws, req) => {
  const requestUrl = parseRequestUrl(req.url);
  const requestPath = requestUrl.pathname;

  if (requestPath === '/spotify') {
    if (spotifySocket && spotifySocket !== ws) {
      log('spotify', 'Replacing existing Spotify session with a newer connection');
      try {
        spotifySocket.close(CLOSE_REPLACED, 'replaced by newer spotify session');
      } catch (error) {
        warn('spotify', 'Failed to close replaced Spotify session', error.message);
      }
      spotifySocket = null;
      lastNowPlaying = null;
    }

    spotifySocket = ws;
    log('spotify', 'Spicetify connected');

    ws.on('message', (raw) => {
      const msg = raw.toString();
      const parsed = parseJson(msg, 'spotify');
      if (!parsed) return;

      if (parsed.type === 'nowPlaying') {
        lastNowPlaying = parsed;
      } else if (
        parsed.type !== 'progress' &&
        parsed.type !== 'status'
      ) {
        warn('spotify', `Ignored unexpected message type "${parsed.type}"`);
        return;
      }

      broadcastToPhones(parsed);

      if (parsed.type === 'nowPlaying' && parsed.data?.title) {
        log('track', `${parsed.data.artist} - ${parsed.data.title}`);
        log(
          'visuals',
          `art=${parsed.data.albumArt ? 'yes' : 'no'} accent=${parsed.data.accentColor || 'none'}`
        );
      }
    });

    ws.on('close', (code, reasonBuffer) => {
      if (spotifySocket !== ws) return;
      const reason = reasonBuffer?.toString() || `socket_closed_${code}`;
      log('spotify', `Disconnected (${reason}), waiting to reconnect`);
      setSpotifyOffline(reason);
    });

    ws.on('error', (error) => {
      warn('spotify', 'Socket error', error.message);
      if (spotifySocket === ws) {
        spotifySocket = null;
        lastNowPlaying = null;
      }
    });
  } else if (requestPath === '/phone') {
    const suppliedToken = normalizeToken(requestUrl.searchParams.get('token'));
    if (suppliedToken !== relayToken) {
      warn('phone', `Rejected phone session from ${req.socket.remoteAddress} with invalid token`);
      ws.close(CLOSE_UNAUTHORIZED, 'invalid pairing token');
      return;
    }

    replacePhoneClients(ws);
    const ip = req.socket.remoteAddress;
    log('phone', `Connected from ${ip}. Total: ${phoneClients.size}`);

    if (lastNowPlaying) {
      sendPayload(ws, lastNowPlaying, 'phone');
    } else {
      sendPayload(ws, buildStatus(STATUS.SPOTIFY_DISCONNECTED), 'phone');
    }

    ws.on('message', (raw) => {
      const parsed = parseJson(raw.toString(), 'phone');
      if (!parsed) return;

      if (parsed.type !== 'command' || !ALLOWED_COMMANDS.has(parsed.action)) {
        warn('phone', `Ignored unexpected phone payload "${parsed.type}"`);
        return;
      }

      if (spotifySocket?.readyState !== WebSocket.OPEN) {
        sendPayload(ws, buildStatus(STATUS.SPOTIFY_OFFLINE), 'phone');
        return;
      }

      const forwarded = sendPayload(spotifySocket, {
        type: 'command',
        action: parsed.action,
      }, 'spotify');

      if (!forwarded) {
        sendPayload(ws, buildStatus(STATUS.SPOTIFY_OFFLINE), 'phone');
        return;
      }

      sendPayload(ws, buildStatus(STATUS.COMMAND_RECEIVED, { action: parsed.action }), 'phone');
    });

    ws.on('close', () => {
      phoneClients.delete(ws);
      log('phone', `Disconnected. Total: ${phoneClients.size}`);
    });

    ws.on('error', (error) => {
      warn('phone', 'Socket error', error.message);
      phoneClients.delete(ws);
    });
  }
});

function getPairPayload(ip) {
  return buildPairPayload(ip, relayToken);
}

const defaultRouteAddress = getDefaultRouteAddress();
const candidates = listCandidateIps({
  interfaces: networkInterfaces(),
  preferredAddress: defaultRouteAddress,
});
const preferredIp = getPreferredIp(candidates);
const pairPayload = getPairPayload(preferredIp);

server.listen(PORT, HOST, () => {
  console.log('\nAmbient Display Relay');
  console.log('----------------------------------------');
  console.log(`Running on ${HOST}:${PORT}`);
  console.log(`Preferred pairing IP: ${preferredIp}`);
  if (defaultRouteAddress) {
    console.log(`Default-route IPv4: ${defaultRouteAddress}`);
  }
  console.log(`Pairing token: ${relayToken}`);

  if (candidates.length > 0) {
    console.log('Available IPv4 addresses:');
    for (const candidate of candidates) {
      const label = candidate.isDefaultRoute ? ' (default route)' : '';
      console.log(`  - ${candidate.name}: ${candidate.address}${label}`);
    }
  }

  console.log('\nPhone pairing QR:');
  qrcode.generate(pairPayload, { small: true });

  console.log(`\nQR payload: ${pairPayload}`);
  console.log(`Health check: http://${preferredIp}:${PORT}/health`);
  console.log('Scan this from the phone setup screen, or enter the preferred IP manually.\n');
  console.log('Waiting for Spicetify and phone to connect...\n');
});
