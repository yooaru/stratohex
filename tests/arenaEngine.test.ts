import { describe, expect, it } from 'vitest';
import { ArenaEngine, getTierRank } from '../src/engine/arenaEngine';
import type { ArenaEvent, PlayerInputState } from '../src/engine/types';

const IDLE_INPUT: PlayerInputState = {
  moveX: 0,
  moveZ: 0,
  jumpPressed: false,
  dashPressed: false,
};

describe('ArenaEngine v3 physics, power-ups, sky events & chassis', () => {
  it('applies custom chassis and hat and spawns initial power-up + shard', () => {
    const engine = new ArenaEngine('C9-TEST');
    engine.startRound({
      mode: 'solo',
      stage: 'classic',
      p1Name: 'STRATO',
      p1Appearance: { colorHex: '#EC4899', accentHex: '#FCE7F3', chassis: 'mech', hat: 'wings' },
      seed: 'C9-TEST',
    });
    expect(engine.getSnapshot().bots[0].chassis).toBe('mech');
    expect(engine.getSnapshot().bots[0].hat).toBe('wings');

    for (let i = 0; i < 40; i++) engine.update(50, IDLE_INPUT);
    const snap = engine.getSnapshot();
    expect(snap.screen).toBe('playing');
    expect(snap.shards.length).toBeGreaterThanOrEqual(1);
    expect(snap.powerUps.length).toBeGreaterThanOrEqual(1);
  });

  it('triggers dynamic sky events during a live match', () => {
    const engine = new ArenaEngine('C9-EVENTS');
    const events: ArenaEvent[] = [];
    engine.onEvent((e) => events.push(e));
    engine.startRound({ mode: 'solo', stage: 'classic', p1Name: 'PILOT', seed: 'C9-EVENTS' });

    // Run 15s (countdown 1.8s + 13.2s playing) moving P1 in a circle to stay alive
    for (let i = 0; i < 300; i++) {
      const ang = i * 0.12;
      engine.update(50, {
        moveX: Math.cos(ang),
        moveZ: Math.sin(ang),
        jumpPressed: i % 10 === 0,
        dashPressed: false,
      });
      if (engine.getSnapshot().screen === 'results') break;
    }

    expect(events.some((e) => e.type === 'sky_event')).toBe(true);
  });

  it('supports jump and dash burst with cooldown', () => {
    const engine = new ArenaEngine('C9-MOVE');
    const events: ArenaEvent[] = [];
    engine.onEvent((e) => events.push(e));

    engine.startRound({ mode: 'solo', stage: 'ring', p1Name: 'PILOT', seed: 'C9-MOVE' });
    for (let i = 0; i < 40; i++) engine.update(50, IDLE_INPUT);

    engine.update(30, { moveX: 1, moveZ: 0, jumpPressed: true, dashPressed: false });
    expect(events.some((e) => e.type === 'jump' && e.botId === 'p1')).toBe(true);
    expect(engine.getSnapshot().bots[0].vy).toBeGreaterThan(5);

    engine.update(30, { moveX: 1, moveZ: 0, jumpPressed: false, dashPressed: true });
    expect(events.some((e) => e.type === 'dash' && e.botId === 'p1')).toBe(true);
    expect(engine.getSnapshot().bots[0].dashCooldownMs).toBeGreaterThan(1500);
  });

  it('configures 2 human players in duel and online modes', () => {
    const engine = new ArenaEngine('C9-ONLINE');
    engine.startRound({ mode: 'online', stage: 'bridges', p1Name: 'HOST', p2Name: 'GUEST', seed: 'C9-ONLINE' });
    const bots = engine.getSnapshot().bots;
    expect(bots.filter((b) => b.isHuman).length).toBe(2);
    expect(bots[0].name).toBe('HOST');
    expect(bots[1].name).toBe('GUEST');
  });

  it('assigns tier ranks across exact thresholds', () => {
    expect(getTierRank(1000)).toBe('ROOKIE');
    expect(getTierRank(2500)).toBe('CHALLENGER');
    expect(getTierRank(4000)).toBe('PRO');
    expect(getTierRank(5500)).toBe('ALL-STAR');
    expect(getTierRank(7000)).toBe('SKY KING');
  });
});
