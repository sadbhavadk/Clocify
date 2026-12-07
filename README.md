# Clocify

Clocify turns an Android phone into a landscape ambient display that shows a large bedside-style clock alongside live Spotify playback. It uses a local relay server plus a Spicetify extension instead of the Spotify Web API, which keeps the experience fast, gesture-driven, and closer to a dedicated hardware display than a normal music app.

## Screenshot

Add a screenshot or mockup here, for example `docs/clocify-mockup.png`.

## Features

- Large minimal landscape clock inspired by Apple StandBy
- Live Spotify now playing data via Spicetify
- Album art and color-driven ambient background glow
- Gesture controls with no visible playback buttons
- QR pairing plus manual relay host entry
- Local network and Tailscale remote support
- Relay health check from inside the app
- Volume control by vertical swipe on the right side
- Windows relay auto-start helper scripts

## Architecture

Clocify works in three pieces:

1. `spicetify-extension/ambient-bridge.js`
   - Runs inside Spotify through Spicetify
   - Reads current track/player state from `Spicetify.Player`
   - Sends now-playing updates to the relay
   - Accepts play, pause, skip, and volume commands back from the phone

2. `relay-server/relay-server.js`
   - Runs on the laptop with Node.js
   - Accepts Spotify/Spicetify on `/spotify`
   - Accepts phone clients on `/phone`
   - Exposes `/health` for reachability checks
   - Prints a pairing QR code and prefers Tailscale when available

3. `mobile-app/`
   - Expo / React Native Android app
   - Shows the clock, music panel, and animated ambient background
   - Connects to the relay over WebSocket
   - Saves the relay host locally so IP changes do not require a rebuild

## Requirements

- Node.js 18+ recommended
- Spotify desktop app
- [Spicetify](https://spicetify.app/)
- Android phone
- Expo / EAS CLI for rebuilding the mobile app
- Optional: Tailscale for remote access outside the home network

## Folder Layout

```text
Clocify/
├─ README.md
├─ .gitignore
├─ mobile-app/
│  ├─ App.js
│  ├─ app.json
│  ├─ babel.config.js
│  ├─ eas.json
│  ├─ package.json
│  ├─ package-lock.json
│  ├─ assets/
│  │  ├─ adaptive-icon.png
│  │  └─ icon.png
│  ├─ android/
│  │  ├─ build.gradle
│  │  ├─ gradle.properties
│  │  ├─ gradlew
│  │  ├─ gradlew.bat
│  │  ├─ settings.gradle
│  │  ├─ app/
│  │  │  ├─ build.gradle
│  │  │  ├─ proguard-rules.pro
│  │  │  └─ src/
│  │  │     ├─ debug/AndroidManifest.xml
│  │  │     ├─ debugOptimized/AndroidManifest.xml
│  │  │     └─ main/
│  │  │        ├─ AndroidManifest.xml
│  │  │        ├─ java/com/sadbhav/clocify/
│  │  │        │  ├─ MainActivity.kt
│  │  │        │  └─ MainApplication.kt
│  │  │        └─ res/
│  │  │           ├─ drawable/
│  │  │           ├─ mipmap-anydpi-v26/
│  │  │           ├─ mipmap-hdpi/
│  │  │           ├─ mipmap-mdpi/
│  │  │           ├─ mipmap-xhdpi/
│  │  │           ├─ mipmap-xxhdpi/
│  │  │           ├─ mipmap-xxxhdpi/
│  │  │           ├─ values/
│  │  │           ├─ values-night/
│  │  │           └─ xml/
│  │  │              └─ network_security_config.xml
│  │  └─ gradle/wrapper/
│  │     ├─ gradle-wrapper.jar
│  │     └─ gradle-wrapper.properties
│  └─ src/
│     ├─ config.js
│     ├─ mockData.js
│     ├─ relayConfig.js
│     ├─ components/
│     │  ├─ ClockPanel.js
│     │  ├─ MusicPanel.js
│     │  ├─ Overlays.js
│     │  └─ RelaySetupCard.js
│     └─ hooks/
│        ├─ useClock.js
│        └─ useSpicetifyBridge.js
├─ relay-server/
│  ├─ Disable-ClocifyRelayAutostart.ps1
│  ├─ Enable-ClocifyRelayAutostart.ps1
│  ├─ Start-ClocifyRelay.ps1
│  ├─ package.json
│  ├─ package-lock.json
│  └─ relay-server.js
└─ spicetify-extension/
   └─ ambient-bridge.js
```

## Setup

### 1. Install dependencies

```powershell
cd D:\Clocify\relay-server
npm install

cd D:\Clocify\mobile-app
npm install
```

### 2. Install the Spicetify extension

Copy `spicetify-extension/ambient-bridge.js` to your Spicetify extensions folder:

```powershell
Copy-Item .\spicetify-extension\ambient-bridge.js "$env:APPDATA\spicetify\Extensions\ambient-bridge.js" -Force
spicetify config extensions ambient-bridge.js
spicetify apply
```

Restart Spotify after applying.

### 3. Start the relay on the laptop

```powershell
cd D:\Clocify\relay-server
node relay-server.js
```

The relay prints:

- available IPs
- the preferred pairing host
- a persistent pairing token
- a pairing QR code
- a health URL like `http://<host>:8085/health`

### 4. Install and open the Android app

- Install the built APK on the phone
- Long-press the top-right status label
- Scan the QR code or enter the host and pairing token manually
- Tap `Test relay`
- Save the pairing once it succeeds

### 5. Optional remote access with Tailscale

If both laptop and phone use Tailscale, Clocify can connect remotely using the laptop’s `100.x.x.x` Tailscale IP instead of the home Wi-Fi IP.

## Development

### Run the mobile app locally

```powershell
cd D:\Clocify\mobile-app
npx expo start --lan
```

### Build an APK

```powershell
cd D:\Clocify\mobile-app
npx eas build --platform android --profile apk
```

## Gesture Reference

- Tap music panel: play / pause
- Swipe left on music panel: next track
- Swipe right on music panel: previous track
- Swipe up on the right side: volume up
- Swipe down on the right side: volume down
- Long-press top-right status label: reopen pairing/setup

## Windows Auto-Start

The repo includes helper scripts for starting the relay automatically on Windows sign-in:

- `relay-server/Enable-ClocifyRelayAutostart.ps1`
- `relay-server/Disable-ClocifyRelayAutostart.ps1`
- `relay-server/Start-ClocifyRelay.ps1`

Enable:

```powershell
powershell -ExecutionPolicy Bypass -File .\relay-server\Enable-ClocifyRelayAutostart.ps1
```

Disable:

```powershell
powershell -ExecutionPolicy Bypass -File .\relay-server\Disable-ClocifyRelayAutostart.ps1
```

## Known Issues

- Album art color extraction depends on what Spotify / Spicetify exposes for the current track
- `play` and `pause` commands still map to a toggle inside the current Spicetify bridge
- The Android project currently includes the committed `android/` folder because networking and release behavior were patched at the native layer

## Roadmap

- Improve explicit play / pause handling in the bridge instead of toggle-only behavior
- Add a prettier pairing/settings flow
- Improve album-art-based glow fidelity even further
- Add iOS support if the transport and display model make sense there
- Package the relay into an easier desktop launcher
