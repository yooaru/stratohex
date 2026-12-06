import { describe, expect, it } from 'vitest';
import { ArenaEngine, getTierRank } from '../src/engine/arenaEngine';
import type { ArenaEvent, PlayerInputState } from '../src/engine/types';

const IDLE_INPUT: PlayerInputState = {
  moveX: 0,
  moveZ: 0,
  jumpPressed: false,
  dashPressed: false,
};

describe('ArenaEngine 3D physics & AI', () => {
  it('transitions ready -> countdown -> playing and cracks tiles underfoot', () => {
    const engine = new ArenaEngine('C9-TEST');
    expect(engine.getSnapshot().screen).toBe('ready');

    engine.startRound('solo', 'CLOUDY', undefined, 'C9-TEST');
    expect(engine.getSnapshot().screen).toBe('countdown');
    expect(engine.getSnapshot().bots.length).toBe(4);
    expect(engine.getSnapshot().bots[0].isHuman).toBe(true);
    expect(engine.getSnapshot().bots.filter((b) => !b.isHuman).length).toBe(3);

    // Finish 1.8s countdown
    for (let i = 0; i < 40; i++) engine.update(50, IDLE_INPUT);
    expect(engine.getSnapshot().screen).toBe('playing');

    // Step 200ms so grounded bots trigger tile cracking
    for (let i = 0; i < 4; i++) engine.update(50, IDLE_INPUT);
    const crackingCount = engine.getSnapshot().tiles.filter((t) => t.state === 'cracking').length;
    expect(crackingCount).toBeGreaterThan(0);

    // Step another 650ms so cracking tiles transition to falling
    for (let i = 0; i < 13; i++) engine.update(50, IDLE_INPUT);
    const fallingOrGone = engine
      .getSnapshot()
      .tiles.filter((t) => t.state === 'falling' || t.state === 'gone').length;
    expect(fallingOrGone).toBeGreaterThan(0);
  });

  it('supports jump and dash burst with cooldown', () => {
    const engine = new ArenaEngine('C9-MOVE');
    const events: ArenaEvent[] = [];
    engine.onEvent((e) => events.push(e));

    engine.startRound('solo', 'PILOT', undefined, 'C9-MOVE');
    for (let i = 0; i < 40; i++) engine.update(50, IDLE_INPUT);

    // Trigger jump
    engine.update(30, { moveX: 1, moveZ: 0, jumpPressed: true, dashPressed: false });
    expect(events.some((e) => e.type === 'jump' && e.botId === 'p1')).toBe(true);
    expect(engine.getSnapshot().bots[0].vy).toBeGreaterThan(5);

    // Trigger dash
    engine.update(30, { moveX: 1, moveZ: 0, jumpPressed: false, dashPressed: true });
    expect(events.some((e) => e.type === 'dash' && e.botId === 'p1')).toBe(true);
    expect(engine.getSnapshot().bots[0].dashCooldownMs).toBeGreaterThan(1500);
  });

  it('configures 2 human players + 2 AI bots in duel mode', () => {
    const engine = new ArenaEngine('C9-DUEL');
    engine.startRound('duel', 'ALPHA', 'BETA', 'C9-DUEL');
    const bots = engine.getSnapshot().bots;
    expect(bots.filter((b) => b.isHuman).length).toBe(2);
    expect(bots.filter((b) => !b.isHuman).length).toBe(2);
    expect(bots[0].name).toBe('ALPHA');
    expect(bots[1].name).toBe('BETA');
  });

  it('runs a full match to results when human stands idle and drops through all 3 decks', () => {
    const engine = new ArenaEngine('C9-FULL');
    const events: ArenaEvent[] = [];
    engine.onEvent((e) => events.push(e));
    engine.startRound('solo', 'AFK-BOT', undefined, 'C9-FULL');

    // Simulate up to 65s in 50ms steps
    for (let i = 0; i < 1300; i++) {
      engine.update(50, IDLE_INPUT);
      if (engine.getSnapshot().screen === 'results') break;
    }

    const snap = engine.getSnapshot();
    expect(snap.screen).toBe('results');
    expect(snap.lastResult).not.toBeNull();
    expect(snap.lastResult?.standings.length).toBe(4);
    expect(events.some((e) => e.type === 'round_end')).toBe(true);
  });

  it('assigns tier ranks across exact thresholds', () => {
    expect(getTierRank(1000)).toBe('ROOKIE');
    expect(getTierRank(2500)).toBe('CHALLENGER');
    expect(getTierRank(4000)).toBe('PRO');
    expect(getTierRank(5500)).toBe('ALL-STAR');
    expect(getTierRank(7000)).toBe('SKY KING');
  });
});
