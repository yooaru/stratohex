# CLOUD DROP 3D — Fall-Guys Style 3D Hex-Arena Survival

> Built for **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026** (Category 3: Event Mini Game)

**CLOUD DROP 3D** is an original Three.js WebGL 3D collapsing-hexagon survival mini-game built for Cloud9 live event booths (LCS, VCT, conventions) and instant mobile queue play. Four stylized 3D **Cloud-Bots** battle across three floating sky decks (**ORBIT → STRATO → CLOUD**): every hex tile stepped on cracks and drops into the clouds below!

## Live Demo

- **Play Mode (Desktop & Mobile):** https://yooaru.github.io/cloud-drop-3d/
- **Booth Kiosk Mode (3D Live AI Attract Screen + Queue QR):** https://yooaru.github.io/cloud-drop-3d/?mode=kiosk

## Key Features

- **Real-Time 3D WebGL Arena (Three.js):** 183 beveled hexagonal tiles across 3 elevated decks (`ORBIT` electric cyan, `STRATO` neon indigo, `CLOUD` solar amber), stylized cute 3D Cloud-Bot characters with squash-and-stretch animations, grounded circular landing shadows for pinpoint 3D platforming, drifting low-poly clouds, and dynamic altitude-tracking camera.
- **Play Solo OR 2-Player Booth Duel on 1 Screen:**
  - **SOLO (1P vs 3 Smart AI Bots):** `WASD`/Arrows + `Space` (Jump) + `Shift` (Dash), or mobile virtual joystick + `JUMP` & `DASH` buttons.
  - **2P BOOTH DUEL (2 Humans + 2 AI Bots):** P1 (`WASD` + `Space` + `Left Shift`) vs P2 (`Arrows` + `Enter` + `/` or `Right Shift`) sharing one dynamic 3D arena camera — built to draw crowds at physical booths.
- **Dash-Bump Knockouts & Sky Shards:** Use Dash (`2.2s` cooldown) to leap across 2-tile gaps or slam rivals off the edge for `+300` Knockout bonuses, while grabbing spinning **Sky Shards** (`+250`).
- **Built for Physical Event Booths:**
  - **Live 3D AI-vs-AI Attract Mode** automatically activates after 20s idle in Booth Mode with a 360° cinematic orbiting camera.
  - **Offline Queue QR Code** synced to the Daily Booth Seed (`?seed=C9-YYYYMMDD`).
  - **Booth Leaderboard** (`localStorage` with 5 pro benchmarks) + **Downloadable 1200×630 PNG Victory Card**.
  - **100% Original IP, Zero Backend, Procedural Web Audio SFX** — loads fast even on congested event Wi-Fi.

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

## JetBrains Workflow

Structured as a clean strict TypeScript + Vite + Vitest workspace ready for **JetBrains WebStorm / Rider** and **JetBrains Junie**:
- Strict separation between DOM-free 3D physics/AI engine (`src/engine/*`), Three.js renderer (`src/render/scene3d.ts`), procedural audio (`src/audio/sfx.ts`), and booth utilities (`src/booth/*`).
- Run built-in Vitest configurations and Vite live debugging directly inside WebStorm.

## License

MIT — see [LICENSE](./LICENSE).
