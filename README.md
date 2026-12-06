# CLOUD DROP 3D — Fall-Guys Style 3D Hex-Arena Survival

> Built for **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026** (Category 3: Event Mini Game)

**CLOUD DROP 3D** is an original Three.js WebGL 3D collapsing-hexagon survival mini-game built for Cloud9 live event booths (LCS, VCT, conventions) and cross-device multiplayer queue play. Four customizable 3D **Cloud-Bots** battle across 3 floating sky decks (**ORBIT → STRATO → CLOUD**): every hex tile stepped on cracks and drops into the clouds below!

## Live Demo

- **Play Mode (Desktop, Mobile & Online P2P):** https://yooaru.github.io/cloud-drop-3d/
- **Booth Kiosk Mode (Live 3D AI Attract Screen + Queue QR):** https://yooaru.github.io/cloud-drop-3d/?mode=kiosk

## Key Features

- **4 Unique 3D Hex Stages (Instant Live 3D Preview):**
  1. **SKYLINE CLASSIC** — 3 full stacked hex decks (`183` beveled 3D tiles).
  2. **HOLLOW RING** — Massive center void on every deck for high-risk edge duels.
  3. **HYPER BOUNCE** — Faster crumble (`380ms`) + glowing green **Bounce Pads** that launch players back UP a deck!
  4. **TWIN BRIDGES** — Two floating hex islands joined by a narrow central bridge — built for 2P cutoffs.
- **Real-Time 3D Character Customizer:** 6 esports skin palettes + 5 procedural 3D headgear options (`Antenna`, `Pro Headset`, `Sky Crown`, `Cyber Ears`, `Neon Halo`) saved automatically in `localStorage` with floating 3D nameplates.
- **3 Ways to Play (Including Serverless Online P2P Multiplayer!):**
  - **SOLO (1P vs 3 Smart AI Bots):** Keyboard (`WASD`/Arrows + `Space` + `Shift`), Gamepad, or Mobile Virtual Joystick + `JUMP`/`DASH` buttons.
  - **2P LOCAL BOOTH DUEL:** Shared 1-screen dynamic 3D camera — P1 (`WASD`+`Space`+`LShift` / Gamepad 1) vs P2 (`Arrows`+`Enter`+`/` / Gamepad 2) with dual P1/P2 HUD.
  - **ONLINE ROOM P2P (WebRTC / PeerJS):** Host creates a 4-letter Room Code + auto-generated QR link (`?room=XXXX`). Friends (or a 2nd browser tab / phone) join in 1 tap with live **FPS + Ping (`ms`)** telemetry — zero backend server required!
- **Booth Kiosk Ready:** 20s idle triggers live 3D AI-vs-AI Attract Mode with 360° orbiting camera, offline Queue QR Code, Booth Leaderboard, and **1200×630 PNG Victory Card** download.

## Quick Start

```bash
npm install
npm run dev
```

### Scripts

- `npm run dev` — Run Vite dev server
- `npm run test` — Run Vitest unit test suite (`hexGrid`, `arenaEngine`, `leaderboard`)
- `npm run typecheck` — Strict TypeScript check (`tsc --noEmit`)
- `npm run build` — Typecheck and build production bundle (`dist/`)

## License

MIT — see [LICENSE](./LICENSE).
