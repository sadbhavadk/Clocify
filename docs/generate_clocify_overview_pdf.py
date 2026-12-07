from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    ListFlowable,
    ListItem,
    Paragraph,
    Preformatted,
    SimpleDocTemplate,
    Spacer,
)


OUTPUT_PATH = Path(r"D:\Clocify\docs\clocify-system-and-codebase-overview.pdf")


def bullet_list(items, style, left_indent=18):
    return ListFlowable(
        [ListItem(Paragraph(item, style)) for item in items],
        bulletType="bullet",
        leftIndent=left_indent,
    )


def add_code_block(story, text, style):
    story.append(Preformatted(text.strip("\n"), style))
    story.append(Spacer(1, 10))


def main():
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)

    doc = SimpleDocTemplate(
        str(OUTPUT_PATH),
        pagesize=A4,
        rightMargin=42,
        leftMargin=42,
        topMargin=42,
        bottomMargin=42,
        title="Clocify System and Codebase Overview",
        author="OpenAI Codex",
    )

    styles = getSampleStyleSheet()
    styles.add(
        ParagraphStyle(
            name="TitleCenter",
            parent=styles["Title"],
            alignment=TA_CENTER,
            textColor=colors.HexColor("#111111"),
            spaceAfter=14,
        )
    )
    styles.add(
        ParagraphStyle(
            name="SectionHeading",
            parent=styles["Heading1"],
            fontSize=16,
            leading=20,
            textColor=colors.HexColor("#1b1b1b"),
            spaceBefore=8,
            spaceAfter=8,
        )
    )
    styles.add(
        ParagraphStyle(
            name="SubHeading",
            parent=styles["Heading2"],
            fontSize=12,
            leading=15,
            textColor=colors.HexColor("#202020"),
            spaceBefore=6,
            spaceAfter=4,
        )
    )
    styles.add(
        ParagraphStyle(
            name="BodyTight",
            parent=styles["BodyText"],
            fontSize=10,
            leading=14,
            spaceAfter=6,
        )
    )
    styles.add(
        ParagraphStyle(
            name="CodeBlock",
            fontName="Courier",
            fontSize=8.5,
            leading=11,
            textColor=colors.HexColor("#0f172a"),
            backColor=colors.HexColor("#f3f4f6"),
            borderPadding=8,
            borderWidth=0.5,
            borderColor=colors.HexColor("#d1d5db"),
            spaceAfter=6,
        )
    )

    story = []
    story.append(Paragraph("Clocify System and Codebase Overview", styles["TitleCenter"]))
    story.append(
        Paragraph(
            "A compact technical overview of how Clocify works today and how the codebase is organized.",
            styles["BodyTight"],
        )
    )
    story.append(Spacer(1, 6))

    story.append(Paragraph("1. Big Picture", styles["SectionHeading"]))
    add_code_block(
        story,
        """
Spotify Desktop App
    ->
Spicetify Extension (ambient-bridge.js)
    ->
Node Relay Server (relay-server.js :8085)
    ->
Clocify Android App

Clocify Android App
    ->
Node Relay Server
    ->
Spicetify Extension
    ->
Spotify Desktop App
        """,
        styles["CodeBlock"],
    )
    story.append(
        Paragraph(
            "In simple words: Spotify is the music source, the Spicetify bridge extracts song data from Spotify, the relay server passes data between laptop and phone, and the Android app displays everything and sends controls back.",
            styles["BodyTight"],
        )
    )

    story.append(Paragraph("2. What Each Part Does", styles["SectionHeading"]))
    story.append(Paragraph("Spotify + Spicetify bridge", styles["SubHeading"]))
    story.append(
        bullet_list(
            [
                "Reads the current song.",
                "Reads progress and play/pause state.",
                "Reads album art and accent information when available.",
                "Sends track data to the relay.",
                "Receives commands such as play/pause, next, previous, volume up, and volume down.",
            ],
            styles["BodyTight"],
        )
    )
    story.append(Paragraph("Relay server", styles["SubHeading"]))
    story.append(
        bullet_list(
            [
                "Runs on the laptop on port 8085.",
                "Accepts the Spotify-side WebSocket on /spotify.",
                "Accepts the phone-side WebSocket on /phone.",
                "Forwards song data from Spotify to the phone.",
                "Forwards control commands from the phone back to Spotify.",
                "Also exposes a health endpoint at http://<laptop-ip>:8085/health.",
            ],
            styles["BodyTight"],
        )
    )
    story.append(Paragraph("Phone app", styles["SubHeading"]))
    story.append(
        bullet_list(
            [
                "Connects to the relay using a saved host or IP.",
                "Displays the clock, song title, artist, album art, progress, and reactive background.",
                "Sends gestures back as playback or volume commands.",
            ],
            styles["BodyTight"],
        )
    )

    story.append(Paragraph("3. Data Flow", styles["SectionHeading"]))
    add_code_block(
        story,
        """
Spotify song changes
-> Spicetify bridge builds payload
-> relay receives nowPlaying / progress
-> phone app updates UI

Phone gesture
-> app sends command to relay
-> relay forwards command to Spicetify bridge
-> bridge controls Spotify player
        """,
        styles["CodeBlock"],
    )

    story.append(Paragraph("4. Network Layout", styles["SectionHeading"]))
    add_code_block(
        story,
        """
Laptop
  - Spotify
  - Spicetify bridge
  - Node relay server (:8085)

Phone
  - Clocify app

Connections
  Phone  -> ws://<laptop-ip>:8085/phone
  Bridge -> ws://127.0.0.1:8085/spotify
        """,
        styles["CodeBlock"],
    )
    story.append(
        Paragraph(
            "Important detail: the Spotify bridge talks to 127.0.0.1 because it runs on the same laptop as the relay. The phone talks to the laptop IP, for example 192.168.x.x on local Wi-Fi or 100.x.x.x when using Tailscale.",
            styles["BodyTight"],
        )
    )

    story.append(Paragraph("5. UI Modes Idea", styles["SectionHeading"]))
    add_code_block(
        story,
        """
Clocify App
  - Mode 1: Clock + Spotify
  - Mode 2: Lyrics + Spotify
  - Mode 3: Big Center Clock
  - Mode 4: Controls / Volume
        """,
        styles["CodeBlock"],
    )
    story.append(
        Paragraph(
            "If the app grows into multiple modes later, the backend can stay mostly the same. The main changes would happen in the phone UI layer.",
            styles["BodyTight"],
        )
    )

    story.append(Paragraph("6. Codebase Structure", styles["SectionHeading"]))
    story.append(
        Paragraph("Top-level folders and their purpose:", styles["BodyTight"])
    )
    add_code_block(
        story,
        r"""
D:\Clocify
  README.md
  .gitignore
  dist\
  mobile-app\
  relay-server\
  spicetify-extension\
        """,
        styles["CodeBlock"],
    )

    story.append(Paragraph("mobile-app/", styles["SubHeading"]))
    story.append(
        Paragraph(
            "This is the Expo React Native Android app that runs on the phone.",
            styles["BodyTight"],
        )
    )
    story.append(
        bullet_list(
            [
                "<b>App.js</b>: main app shell and layout.",
                "<b>app.json</b>: Expo app configuration, name, icon, build settings.",
                "<b>package.json</b>: mobile app dependencies.",
                "<b>babel.config.js</b>: Babel configuration.",
                "<b>eas.json</b>: cloud build profiles.",
                "<b>assets/</b>: app icons and visual assets.",
                "<b>src/components/</b>: UI pieces such as clock panel, music panel, overlays, and pairing card.",
                "<b>src/hooks/</b>: logic such as the clock timer and WebSocket bridge.",
                "<b>src/relayConfig.js</b>: reads and saves the relay host.",
                "<b>android/</b>: native Android project files used for APK builds.",
            ],
            styles["BodyTight"],
        )
    )

    story.append(Paragraph("relay-server/", styles["SubHeading"]))
    story.append(
        Paragraph(
            "This is the Node.js relay running on the laptop.",
            styles["BodyTight"],
        )
    )
    story.append(
        bullet_list(
            [
                "<b>relay-server.js</b>: WebSocket relay server on port 8085.",
                "<b>package.json</b>: relay dependencies.",
                "<b>Start-ClocifyRelay.ps1</b>: start relay script.",
                "<b>Enable-ClocifyRelayAutostart.ps1</b>: adds relay to Windows startup.",
                "<b>Disable-ClocifyRelayAutostart.ps1</b>: removes relay startup.",
            ],
            styles["BodyTight"],
        )
    )

    story.append(Paragraph("spicetify-extension/", styles["SubHeading"]))
    story.append(
        Paragraph(
            "This is the bridge code that runs inside Spotify through Spicetify.",
            styles["BodyTight"],
        )
    )
    story.append(
        bullet_list(
            [
                "<b>ambient-bridge.js</b>: reads Spotify track data, sends it to the relay, and receives control commands back.",
            ],
            styles["BodyTight"],
        )
    )

    story.append(Paragraph("dist/", styles["SubHeading"]))
    story.append(
        Paragraph(
            "This folder contains generated APK outputs such as clocify.apk and older backup builds. It is build output, not source code.",
            styles["BodyTight"],
        )
    )

    story.append(Paragraph("7. Most Important Files", styles["SectionHeading"]))
    story.append(
        bullet_list(
            [
                r"<b>D:\Clocify\mobile-app\App.js</b>",
                r"<b>D:\Clocify\mobile-app\src\components\ClockPanel.js</b>",
                r"<b>D:\Clocify\mobile-app\src\components\MusicPanel.js</b>",
                r"<b>D:\Clocify\mobile-app\src\components\Overlays.js</b>",
                r"<b>D:\Clocify\mobile-app\src\hooks\useSpicetifyBridge.js</b>",
                r"<b>D:\Clocify\mobile-app\src\relayConfig.js</b>",
                r"<b>D:\Clocify\relay-server\relay-server.js</b>",
                r"<b>D:\Clocify\spicetify-extension\ambient-bridge.js</b>",
            ],
            styles["BodyTight"],
        )
    )

    story.append(Paragraph("8. Mental Model", styles["SectionHeading"]))
    add_code_block(
        story,
        """
mobile-app/          -> phone UI
relay-server/        -> laptop middleman
spicetify-extension/ -> Spotify bridge

Spotify
-> spicetify-extension/ambient-bridge.js
-> relay-server/relay-server.js
-> mobile-app/
        """,
        styles["CodeBlock"],
    )

    doc.build(story)
    print(OUTPUT_PATH)


if __name__ == "__main__":
    main()
