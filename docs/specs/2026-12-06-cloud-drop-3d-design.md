# CLOUD DROP 3D — Fall-Guys Style 3D Hex-Arena Survival Spec

**Date:** 2026-12-06  
**Hackathon:** Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 (Category 3: Event Mini Game)  
**Target Directory:** `/home/yooardana/hackathon/cloud-drop-3d`  
**License:** MIT (OSI Open Source)

---

## 1. Concept & Goals

**CLOUD DROP 3D** is an original Three.js WebGL 3D collapsing-hexagon survival mini-game built for Cloud9 live event booths and mobile queue play. Up to 4 stylized 3D **Cloud-Bots** battle across 3 floating sky decks (`ORBIT`, `STRATO`, `CLOUD`): stepping on any hex tile causes it to crack (`0.55s`) and drop into the clouds below. Last Cloud-Bot standing (or highest score at `60s`) claims the **Sky Crown**.

### Modes
- **SOLO (1P vs 3 AI Bots):** Play with `WASD`/Arrows + `Space` (Jump) + `Shift` (Dash), or on mobile with virtual joystick + `JUMP` & `DASH` buttons.
- **2P BOOTH DUEL (2 Humans + 2 AI Bots on 1 Screen):** P1 (`WASD` + `Space` + `Shift`) vs P2 (`Arrows` + `Enter` + `/`) sharing one dynamic 3D arena camera — zero split-screen clutter, maximum booth hype.
- **BOOTH KIOSK MODE (`?mode=kiosk`):** Auto-enters 3D live AI-vs-AI Attract Mode after 20s idle with cinematic orbiting camera, displays local SVG Queue QR Code synced to `?seed=C9-YYYYMMDD`, Booth Leaderboard, PNG Victory Card export, and instant reset (`NEXT PLAYER` / 15s auto-reset).

---

## 2. 3D Arena, Physics & Gameplay Mechanics

### 2.1 Hexagonal 3-Deck Layout
- **3 Decks** spaced vertically by `5.5` world units:
  - Deck `0` (`ORBIT`, `y = 11.0`): Electric Sky Blue `#00AEEF`
  - Deck `1` (`STRATO`, `y = 5.5`): Neon Indigo `#6366F1`
  - Deck `2` (`CLOUD`, `y = 0.0`): Solar Amber `#F59E0B`
- Each deck has axial hex radius `4` → **61 hex tiles per deck** (`183` tiles total). Hex outer radius `R = 1.05`, tile height `0.38`, slight gap for crisp beveled visual separation.
- **Tile Lifecycle:** `solid` → stepped on by grounded bot → `cracking` (`550ms` vibration + glowing pulse) → `falling` (drops with gravity & tumble for `1.2s`) → `gone`.

### 2.2 Movement, Jump, Dash & Knockback
- Fixed-safe `dt` clamped to `<= 0.05s` (`50ms`) with deterministic seeded RNG (`mulberry32`).
- Horizontal speed: `6.4 u/s` with crisp acceleration & air control.
- Gravity: `-28 u/s²`, Jump velocity: `11.2 u/s`, **Coyote Time** `120ms`, **Jump Buffer** `120ms`.
- **Dash (`2.2s` cooldown):** `0.18s` burst at `15.5 u/s` with slight upward hop (`+2.4 u/s`) so players can clear 2-tile gaps **or** collide with rivals to apply strong horizontal knockback (`11.5 u/s`) and claim a **Knockout Assist (`+300`)** if that rival falls within `4.0s`.
- **Elimination:** Falling below `y = -6.5` eliminates the Cloud-Bot. Round ends immediately when `<= 1` bot remains alive (or at `60.0s`).

### 2.3 Pickups & Scoring
- **Sky Shards** spawn periodically above solid tiles (`+250` pts, spinning glowing crystal).
- Survival score: `+50 pts/sec` alive + `+10 pts` per tile triggered + `+250` per Sky Shard + `+300` Knockout Assist + `+1,500` Last-Standing Victory Crown.
- Tiers: `ROOKIE` (`< 2,500`), `CHALLENGER` (`2,500+`), `PRO` (`4,000+`), `ALL-STAR` (`5,500+`), `SKY KING` (`7,000+`).

### 2.4 Smart AI Bots
- Evaluate solid/safe tiles on current deck using neighbor safety score (number of adjacent solid tiles) + proximity to Sky Shards.
- Steer smoothly toward best safe neighbor, jump across 1-tile gaps when current tile cracks, and trigger dash defensively when stranded.

---

## 3. Architecture & Testing

```text
src/
├── engine/
│   ├── types.ts        # Pure 3D arena/bot/tile/event/result types
│   ├── rng.ts          # Seeded PRNG + daily booth seed
│   ├── hexGrid.ts      # Axial hex math, 3-deck generation, point-to-tile lookup
│   ├── aiBot.ts        # Smart bot steering, gap jumping, shard seeking
│   └── arenaEngine.ts  # Headless 3D physics, dash/knockback, tile decay, win logic
├── render/
│   └── scene3d.ts      # Three.js WebGL 3D renderer (3 decks, Cloud-Bots, shadows, clouds, particles, dynamic camera)
├── audio/
│   └── sfx.ts          # Procedural Web Audio SFX
├── booth/
│   ├── leaderboard.ts  # Safe localStorage booth leaderboard + pro benchmarks
│   ├── qr.ts           # Offline SVG QR generator
│   └── shareCard.ts    # Offscreen Canvas 1200x630 PNG Victory Card exporter
├── ui/
│   ├── input.ts        # Unified Keyboard (1P & 2P) + Mobile Virtual Joystick/Buttons
│   └── uiController.ts # Overlays, HUD, Attract mode, Kiosk controls
└── main.ts             # Bootstrap & 60fps loop
```

All modules in `src/engine/*` and `src/booth/leaderboard.ts` are DOM-free and verified via Vitest unit tests.
