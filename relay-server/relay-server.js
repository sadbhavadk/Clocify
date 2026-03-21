/**
 * relay-server.js - Ambient Display Relay
 *
 * Sits between the Spicetify extension (inside Spotify) and your phone.
 * Spicetify connects to /spotify as a client and pushes track data.
 * Your phone connects to /phone and receives that data.
 * Commands from the phone are forwarded back to Spicetify.
 */

const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');
const { networkInterfaces } = require('os');
const qrcode = require('qrcode-terminal');

const PORT = 8085;
const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, port: PORT, time: new Date().toISOString() }));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'not_found' }));
});

const wss = new WebSocketServer({ noServer: true });

let spotifySocket = null;
const phoneClients = new Set();

server.on('upgrade', (req, socket, head) => {
  const path = req.url;

  if (path !== '/spotify' && path !== '/phone') {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

wss.on('connection', (ws, req) => {
  const path = req.url;

  if (path === '/spotify') {
    spotifySocket = ws;
    console.log('[spotify] Spicetify connected');

    ws.on('message', (raw) => {
      const msg = raw.toString();
      for (const phone of phoneClients) {
        if (phone.readyState === WebSocket.OPEN) {
          phone.send(msg);
        }
      }

      try {
        const parsed = JSON.parse(msg);
        if (parsed.type === 'nowPlaying' && parsed.data?.title) {
          console.log(`[track] ${parsed.data.artist} - ${parsed.data.title}`);
          console.log(
            `[visuals] art=${parsed.data.albumArt ? 'yes' : 'no'} accent=${parsed.data.accentColor || 'none'}`
          );
        }
      } catch (_) {}
    });

    ws.on('close', () => {
      console.log('[spotify] Disconnected, waiting to reconnect');
      spotifySocket = null;
    });

    ws.on('error', () => {
      spotifySocket = null;
    });
  } else if (path === '/phone') {
    phoneClients.add(ws);
    const ip = req.socket.remoteAddress;
    console.log(`[phone] Connected from ${ip}. Total: ${phoneClients.size}`);

    ws.on('message', (raw) => {
      if (spotifySocket?.readyState === WebSocket.OPEN) {
        spotifySocket.send(raw.toString());
      }
    });

    ws.on('close', () => {
      phoneClients.delete(ws);
      console.log(`[phone] Disconnected. Total: ${phoneClients.size}`);
    });

    ws.on('error', () => {
      phoneClients.delete(ws);
    });
  }
});

function listCandidateIps() {
  const candidates = [];

  for (const [name, entries] of Object.entries(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      const normalizedName = name.toLowerCase();
      const score =
        /tailscale/.test(normalizedName) ? 5 :
        /wi-?fi|wlan|wireless/.test(normalizedName) ? 4 :
        /ethernet|eth/.test(normalizedName) ? 3 :
        /local area/.test(normalizedName) ? 2 :
        1;

      candidates.push({ name, address: entry.address, score });
    }
  }

  return candidates.sort((left, right) => right.score - left.score);
}

function getPreferredIp(candidates) {
  return candidates[0]?.address ?? 'unknown';
}

function getPairPayload(ip) {
  return `ambient-display://pair?host=${encodeURIComponent(ip)}`;
}

const candidates = listCandidateIps();
const preferredIp = getPreferredIp(candidates);
const pairPayload = getPairPayload(preferredIp);

server.listen(PORT, '0.0.0.0', () => {
  console.log('\nAmbient Display Relay');
  console.log('----------------------------------------');
  console.log(`Running on port ${PORT}`);
  console.log(`Preferred pairing IP: ${preferredIp}`);

  if (candidates.length > 0) {
    console.log('Available IPv4 addresses:');
    for (const candidate of candidates) {
      console.log(`  - ${candidate.name}: ${candidate.address}`);
    }
  }

  console.log('\nPhone pairing QR:');
  qrcode.generate(pairPayload, { small: true });

  console.log(`\nQR payload: ${pairPayload}`);
  console.log(`Health check: http://${preferredIp}:${PORT}/health`);
  console.log('Scan this from the phone setup screen, or enter the preferred IP manually.\n');
  console.log('Waiting for Spicetify and phone to connect...\n');
});
