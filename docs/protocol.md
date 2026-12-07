# Clocify Protocol

Clocify is a single-session system:

- one relay
- one Spotify desktop bridge
- one phone display

New Spotify or phone connections replace older active sessions.

## Pairing

- The relay generates a persistent phone pairing token and stores it in `relay-server/relay-token.txt`.
- The QR payload includes both `host` and `token`.
- Phone sessions must connect with `?token=...` on the `/phone` websocket URL.
- If a saved token is rejected, the phone should re-pair by scanning the latest QR again.

## Relay Paths

- `/spotify`: Spicetify bridge connection
- `/phone`: mobile app connection
- `/health`: relay health endpoint

## Message Types

### Bridge to Relay to Phone

`nowPlaying`

```json
{
  "type": "nowPlaying",
  "data": {
    "isPlaying": true,
    "title": "Track Title",
    "artist": "Artist Name",
    "album": "Album Name",
    "albumArt": "https://...",
    "accentColor": "#8d3a2d",
    "progress": 84,
    "duration": 228,
    "trackId": "spotify:track:..."
  }
}
```

`progress`

```json
{
  "type": "progress",
  "data": {
    "progress": 85
  }
}
```

`status`

```json
{
  "type": "status",
  "data": {
    "code": "spotify_disconnected"
  }
}
```

Known status codes:

- `command_received`
- `spotify_disconnected`
- `spotify_offline`
- `volume_changed`
- `volume_limit`

### Phone to Relay to Bridge

`command`

```json
{
  "type": "command",
  "action": "play"
}
```

Allowed actions:

- `play`
- `pause`
- `next`
- `previous`
- `volume_up`
- `volume_down`
