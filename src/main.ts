import './styles/main.css';
import { SoundEngine } from './audio/sfx';
import { BoothLeaderboard } from './booth/leaderboard';
import { ArenaEngine } from './engine/arenaEngine';
import { getDailyBoothSeed, sanitizeSeed } from './engine/rng';
import type { ArenaSnapshot } from './engine/types';
import { P2PRoomManager } from './net/p2pRoom';
import { Scene3D } from './render/scene3d';
import { InputManager } from './ui/input';
import { UiController } from './ui/uiController';

function bootstrap(): void {
  const params = new URLSearchParams(window.location.search);
  const initialKioskMode = params.get('mode') === 'kiosk';
  const initialSeed = sanitizeSeed(params.get('seed') ?? getDailyBoothSeed());
  const initialRoomParam = params.get('room');

  const arenaWrap = document.getElementById('arena-wrap') as HTMLElement;
  const sceneMount = document.getElementById('scene-mount') as HTMLElement;

  const engine = new ArenaEngine(initialSeed);
  const leaderboard = new BoothLeaderboard();
  const sound = new SoundEngine();
  const scene3d = new Scene3D(sceneMount);

  let remoteSnapshot: ArenaSnapshot | null = null;
  let ui: UiController;

  const net = new P2PRoomManager({
    onStatusChange: (status, detail) => ui?.onNetStatusChange(status, detail),
    onPingUpdate: (pingMs) => ui?.onPingUpdate(pingMs),
    onGuestJoined: () => ui?.onGuestJoined(),
    onStagePreview: (stage) => ui?.onRemoteStagePreview(stage),
    onRemoteSnapshot: (snap) => {
      remoteSnapshot = snap;
    },
    onRemoteEvent: (event) => {
      const snap = remoteSnapshot ?? engine.getSnapshot();
      sound.handleEvent(event);
      scene3d.handleEvent(event, snap);
      ui?.handleEvent(event, snap);
    },
  });

  ui = new UiController(
    engine,
    leaderboard,
    sound,
    net,
    initialKioskMode,
    initialSeed,
    initialRoomParam,
    {
      onLobbyFocusSlot: (slot) => scene3d.setLobbyFocusSlot(slot),
      onLobbyCelebrate: () => scene3d.triggerLobbyCelebrate(),
      onLobbyDragRotate: (dx) => scene3d.rotateLobbyBot(dx),
    },
  );
  const input = new InputManager(() => ui.getSelectedMode());

  engine.onEvent((event) => {
    const snap = engine.getSnapshot();
    sound.handleEvent(event);
    scene3d.handleEvent(event, snap);
    ui.handleEvent(event, snap);
    if (net.getRole() === 'host') {
      net.broadcastEvent(event);
    }
  });

  const resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        scene3d.resize(width, height);
      }
    }
  });
  resizeObserver.observe(arenaWrap);

  let lastTs = performance.now();
  let fpsFrames = 0;
  let fpsLastCheck = lastTs;

  const loop = (now: number) => {
    const dtMs = now - lastTs;
    lastTs = now;

    fpsFrames += 1;
    if (now - fpsLastCheck >= 500) {
      const fps = Math.round((fpsFrames * 1000) / (now - fpsLastCheck));
      ui.updatePerfBadge(fps, input.getConnectedGamepadCount());
      fpsFrames = 0;
      fpsLastCheck = now;
    }

    const { p1, p2 } = input.pollInputs();
    const role = net.getRole();

    if (role === 'guest' && net.isConnected()) {
      net.sendGuestInput(p1, now);
      const snap = remoteSnapshot ?? engine.getSnapshot();
      scene3d.render(snap, now, dtMs, true);
      ui.render(snap);
    } else {
      remoteSnapshot = null;
      const effectiveP2 = role === 'host' && net.isConnected() ? net.pollRemoteInput() : p2;
      engine.update(dtMs, p1, effectiveP2);
      const snap = engine.getSnapshot();
      if (role === 'host' && net.isConnected()) {
        net.broadcastSnapshot(snap, now, false);
      }
      scene3d.render(snap, now, dtMs, false);
      ui.render(snap);
    }

    window.requestAnimationFrame(loop);
  };

  window.requestAnimationFrame(loop);
}

bootstrap();
