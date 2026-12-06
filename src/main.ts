import './styles/main.css';
import { SoundEngine } from './audio/sfx';
import { BoothLeaderboard } from './booth/leaderboard';
import { ArenaEngine } from './engine/arenaEngine';
import { getDailyBoothSeed, sanitizeSeed } from './engine/rng';
import { Scene3D } from './render/scene3d';
import { InputManager } from './ui/input';
import { UiController } from './ui/uiController';

function bootstrap(): void {
  const params = new URLSearchParams(window.location.search);
  const initialKioskMode = params.get('mode') === 'kiosk';
  const initialSeed = sanitizeSeed(params.get('seed') ?? getDailyBoothSeed());

  const arenaWrap = document.getElementById('arena-wrap') as HTMLElement;
  const sceneMount = document.getElementById('scene-mount') as HTMLElement;

  const engine = new ArenaEngine(initialSeed);
  const leaderboard = new BoothLeaderboard();
  const sound = new SoundEngine();
  const scene3d = new Scene3D(sceneMount);
  const ui = new UiController(engine, leaderboard, sound, initialKioskMode, initialSeed);
  const input = new InputManager(() => ui.getSelectedMode());

  engine.onEvent((event) => {
    const snap = engine.getSnapshot();
    sound.handleEvent(event);
    scene3d.handleEvent(event, snap);
    ui.handleEvent(event, snap);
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
  const loop = (now: number) => {
    const dtMs = now - lastTs;
    lastTs = now;

    const { p1, p2 } = input.pollInputs();
    engine.update(dtMs, p1, p2);

    const snapshot = engine.getSnapshot();
    scene3d.render(snapshot, now, dtMs);
    ui.render(snapshot);

    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
}

bootstrap();
