import type { SoundEngine } from '../audio/sfx';
import type { BoothLeaderboard } from '../booth/leaderboard';
import { generateBoothQrSvg } from '../booth/qr';
import { downloadVictoryCardPng } from '../booth/shareCard';
import type { ArenaEngine } from '../engine/arenaEngine';
import { DECK_NAMES } from '../engine/hexGrid';
import { getDailyBoothSeed, sanitizeSeed } from '../engine/rng';
import type { ArenaEvent, ArenaSnapshot, PlayMode, RoundResult } from '../engine/types';

const KIOSK_IDLE_MS = 20_000;
const KIOSK_RESULT_RESET_SEC = 15;

export class UiController {
  private hudTime = document.getElementById('hud-time')!;
  private hudAlive = document.getElementById('hud-alive')!;
  private hudScore = document.getElementById('hud-score')!;
  private hudDeck = document.getElementById('hud-deck')!;
  private hudDash = document.getElementById('hud-dash')!;
  private killFeed = document.getElementById('kill-feed')!;
  private countdownBanner = document.getElementById('countdown-banner')!;
  private touchControls = document.getElementById('touch-controls')!;

  private overlayReady = document.getElementById('overlay-ready')!;
  private overlayAttract = document.getElementById('overlay-attract')!;
  private overlayResults = document.getElementById('overlay-results')!;

  private btnModeSolo = document.getElementById('btn-mode-solo') as HTMLButtonElement;
  private btnModeDuel = document.getElementById('btn-mode-duel') as HTMLButtonElement;
  private fieldP2 = document.getElementById('field-p2')!;
  private inputP1 = document.getElementById('input-p1') as HTMLInputElement;
  private inputP2 = document.getElementById('input-p2') as HTMLInputElement;
  private inputSeed = document.getElementById('input-seed') as HTMLInputElement;
  private controlsHelp = document.getElementById('controls-help')!;

  private btnStart = document.getElementById('btn-start') as HTMLButtonElement;
  private btnBoothMode = document.getElementById('btn-booth-mode') as HTMLButtonElement;
  private btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private btnPlayAgain = document.getElementById('btn-play-again') as HTMLButtonElement;
  private btnNextPlayer = document.getElementById('btn-next-player') as HTMLButtonElement;
  private btnDownloadCard = document.getElementById('btn-download-card') as HTMLButtonElement;
  private btnResetLb = document.getElementById('btn-reset-lb') as HTMLButtonElement;
  private btnCopySeedLink = document.getElementById('btn-copy-seed-link') as HTMLButtonElement;

  private resBanner = document.getElementById('res-banner')!;
  private resWinner = document.getElementById('res-winner')!;
  private resTier = document.getElementById('res-tier')!;
  private resScore = document.getElementById('res-score')!;
  private resRank = document.getElementById('res-rank')!;
  private resStandings = document.getElementById('res-standings')!;
  private kioskResetNote = document.getElementById('kiosk-reset-note')!;

  private lbList = document.getElementById('lb-list')!;
  private qrBox = document.getElementById('qr-box')!;
  private qrSeedPill = document.getElementById('qr-seed-pill')!;

  private selectedMode: PlayMode = 'solo';
  private kioskMode: boolean;
  private lastScreen = '';
  private lastRecordedId: string | null = null;
  private lastBoothRank = 1;
  private lastResult: RoundResult | null = null;
  private feedTimer: number | null = null;
  private idleTimer: number | null = null;
  private resultResetTimer: number | null = null;
  private resultResetSecLeft = KIOSK_RESULT_RESET_SEC;

  constructor(
    private engine: ArenaEngine,
    private leaderboard: BoothLeaderboard,
    private sound: SoundEngine,
    initialKioskMode: boolean,
    initialSeed: string,
  ) {
    this.kioskMode = initialKioskMode;
    this.inputSeed.value = initialSeed;
    this.bindEvents();
    this.syncModeUi();
    this.syncBoothModeUi();
    this.renderLeaderboard();
    void this.refreshQr(initialSeed);
    this.scheduleKioskIdle();
  }

  public getSelectedMode(): PlayMode {
    return this.selectedMode;
  }

  private bindEvents(): void {
    this.btnModeSolo.addEventListener('click', () => {
      this.selectedMode = 'solo';
      this.syncModeUi();
    });
    this.btnModeDuel.addEventListener('click', () => {
      this.selectedMode = 'duel';
      this.syncModeUi();
    });

    this.btnStart.addEventListener('click', () => {
      this.sound.unlock();
      this.startRoundFromInputs();
    });

    this.inputSeed.addEventListener('change', () => {
      const seed = sanitizeSeed(this.inputSeed.value);
      this.inputSeed.value = seed;
      this.engine.setSeed(seed);
      void this.refreshQr(seed);
    });

    this.overlayAttract.addEventListener('pointerdown', () => {
      this.sound.unlock();
      this.engine.returnToReady();
      this.scheduleKioskIdle();
    });

    this.btnBoothMode.addEventListener('click', () => {
      this.kioskMode = !this.kioskMode;
      this.syncBoothModeUi();
      if (this.kioskMode) {
        this.scheduleKioskIdle();
      } else {
        this.clearKioskTimers();
        if (this.engine.getSnapshot().screen === 'attract') {
          this.engine.returnToReady();
        }
      }
    });

    this.btnMute.addEventListener('click', () => {
      const muted = this.sound.toggleMute();
      this.btnMute.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    });

    this.btnPlayAgain.addEventListener('click', () => {
      this.clearResultResetTimer();
      this.sound.unlock();
      this.startRoundFromInputs();
    });

    this.btnNextPlayer.addEventListener('click', () => {
      this.resetForNextPlayer();
    });

    this.btnDownloadCard.addEventListener('click', () => {
      this.clearResultResetTimer();
      if (this.lastResult) {
        downloadVictoryCardPng(this.lastResult, this.lastBoothRank);
      }
    });

    this.btnResetLb.addEventListener('click', () => {
      this.leaderboard.reset();
      this.lastRecordedId = null;
      this.renderLeaderboard();
    });

    this.btnCopySeedLink.addEventListener('click', async () => {
      const url = this.buildSeedUrl(sanitizeSeed(this.inputSeed.value));
      try {
        await navigator.clipboard.writeText(url);
        this.btnCopySeedLink.textContent = 'COPIED!';
        window.setTimeout(() => {
          this.btnCopySeedLink.textContent = 'COPY SEED LINK';
        }, 1500);
      } catch {
        this.btnCopySeedLink.textContent = 'LINK IN ADDRESS BAR';
      }
    });

    window.addEventListener('pointerdown', () => {
      if (this.kioskMode && this.engine.getSnapshot().screen === 'ready') {
        this.scheduleKioskIdle();
      }
    });
  }

  private syncModeUi(): void {
    const isDuel = this.selectedMode === 'duel';
    this.btnModeSolo.classList.toggle('active', !isDuel);
    this.btnModeDuel.classList.toggle('active', isDuel);
    this.fieldP2.classList.toggle('hidden', !isDuel);
    this.controlsHelp.innerHTML = isDuel
      ? '<strong>P1 (Cyan):</strong> WASD + Space (Jump) + Left Shift (Dash)<br/><strong>P2 (Gold):</strong> Arrows + Enter (Jump) + / or Right Shift (Dash)'
      : '<strong>Desktop:</strong> WASD / Arrows + Space (Jump) + Shift (Dash)<br/><strong>Mobile:</strong> Virtual Joystick + JUMP &amp; DASH buttons';
  }

  private syncBoothModeUi(): void {
    this.btnBoothMode.classList.toggle('active', this.kioskMode);
    this.btnBoothMode.textContent = this.kioskMode ? 'BOOTH MODE: ON' : 'BOOTH MODE';
  }

  private startRoundFromInputs(): void {
    this.clearKioskTimers();
    const seed = sanitizeSeed(this.inputSeed.value || getDailyBoothSeed());
    this.inputSeed.value = seed;
    void this.refreshQr(seed);
    this.engine.startRound(this.selectedMode, this.inputP1.value, this.inputP2.value, seed);
  }

  private resetForNextPlayer(): void {
    this.clearResultResetTimer();
    this.inputP1.value = '';
    this.inputP2.value = '';
    this.engine.returnToReady();
    this.scheduleKioskIdle();
  }

  private buildSeedUrl(seed: string): string {
    const url = new URL(window.location.href);
    url.searchParams.delete('mode');
    url.searchParams.set('seed', seed);
    return url.toString();
  }

  private async refreshQr(seed: string): Promise<void> {
    this.qrSeedPill.textContent = seed;
    try {
      const svg = await generateBoothQrSvg(this.buildSeedUrl(seed));
      this.qrBox.innerHTML = svg;
    } catch {
      this.qrBox.textContent = seed;
    }
  }

  public handleEvent(event: ArenaEvent, snapshot: ArenaSnapshot): void {
    if (event.type === 'eliminated') {
      const killer = event.killerId
        ? snapshot.bots.find((b) => b.id === event.killerId)?.name
        : null;
      const msg = killer
        ? `⚡ ${killer} KNOCKED OUT ${event.name}! (+300)`
        : `☁️ ${event.name} DROPPED INTO THE CLOUDS!`;
      this.showFeed(msg);
    } else if (event.type === 'shard') {
      const bot = snapshot.bots.find((b) => b.id === event.botId);
      if (bot?.isHuman) {
        this.showFeed(`💎 ${bot.name} GRABBED A SKY SHARD! (+250)`);
      }
    } else if (event.type === 'round_end') {
      this.onRoundCompleted(event.result);
    }
  }

  private showFeed(text: string): void {
    this.killFeed.textContent = text;
    this.killFeed.classList.remove('hidden');
    if (this.feedTimer !== null) window.clearTimeout(this.feedTimer);
    this.feedTimer = window.setTimeout(() => {
      this.killFeed.classList.add('hidden');
    }, 2400);
  }

  private onRoundCompleted(result: RoundResult): void {
    this.lastResult = result;
    const { entry, rank } = this.leaderboard.recordRound(result);
    this.lastRecordedId = entry.id;
    this.lastBoothRank = rank;

    this.resBanner.textContent = result.winnerIsHuman
      ? 'CROWN CLAIMED! BOOTH VICTORY'
      : 'ROUND COMPLETE — TRY AGAIN';
    this.resWinner.textContent = `WINNER: ${result.winnerName}`;
    this.resTier.textContent = result.primaryTier;
    this.resScore.textContent = result.primaryScore.toLocaleString('en-US');
    this.resRank.textContent = `${result.primaryCallsign} · #${result.primaryPlacement} MATCH · BOOTH RANK #${rank}`;

    this.resStandings.innerHTML = '';
    for (const st of result.standings) {
      const row = document.createElement('div');
      row.className = `standing-row${st.isHuman ? ' human' : ''}`;
      row.innerHTML = `
        <span class="st-pos">#${st.placement}</span>
        <span class="st-dot" style="background:${st.colorHex}"></span>
        <span class="st-name">${st.name}${st.alive ? ' 👑' : ''}</span>
        <span class="st-meta">${st.survivalSec}s · ${st.knockouts} KO</span>
        <span class="st-score">${st.score.toLocaleString('en-US')}</span>
      `;
      this.resStandings.appendChild(row);
    }

    this.renderLeaderboard();

    if (this.kioskMode) {
      this.startResultResetCountdown();
    } else {
      this.kioskResetNote.classList.add('hidden');
    }
  }

  public render(snapshot: ArenaSnapshot): void {
    this.hudTime.textContent = `${(snapshot.remainingMs / 1000).toFixed(1)}s`;
    this.hudAlive.textContent = `${snapshot.aliveCount} / ${snapshot.bots.length}`;

    const p1 = snapshot.bots[0];
    if (p1) {
      this.hudScore.textContent = Math.round(p1.score).toLocaleString('en-US');
      const deckIdx = p1.y > 8 ? 0 : p1.y > 2.5 ? 1 : 2;
      this.hudDeck.textContent = `L${deckIdx + 1} ${DECK_NAMES[deckIdx]}`;
      this.hudDash.textContent =
        p1.dashCooldownMs <= 0 ? 'READY' : `${(p1.dashCooldownMs / 1000).toFixed(1)}s`;
      this.hudDash.classList.toggle('ready', p1.dashCooldownMs <= 0);
    }

    if (snapshot.screen === 'countdown' && snapshot.countdownValue > 0) {
      this.countdownBanner.textContent = String(snapshot.countdownValue);
      this.countdownBanner.classList.remove('hidden');
    } else {
      this.countdownBanner.classList.add('hidden');
    }

    this.touchControls.classList.toggle(
      'visible',
      snapshot.screen === 'playing' && snapshot.mode === 'solo',
    );

    if (snapshot.screen !== this.lastScreen) {
      this.lastScreen = snapshot.screen;
      this.overlayReady.classList.toggle('hidden', snapshot.screen !== 'ready');
      this.overlayAttract.classList.toggle('hidden', snapshot.screen !== 'attract');
      this.overlayResults.classList.toggle('hidden', snapshot.screen !== 'results');
    }
  }

  private renderLeaderboard(): void {
    const entries = this.leaderboard.getEntries(8);
    this.lbList.innerHTML = '';
    entries.forEach((entry, index) => {
      const li = document.createElement('li');
      li.className = `lb-item${entry.id === this.lastRecordedId ? ' highlight' : ''}`;
      li.innerHTML = `
        <span class="lb-rank">#${index + 1}</span>
        <span class="lb-name">${entry.callsign}${entry.isBenchmark ? '<span class="lb-tag">PRO</span>' : ''}</span>
        <span class="lb-score">${entry.score.toLocaleString('en-US')}</span>
      `;
      this.lbList.appendChild(li);
    });
  }

  private scheduleKioskIdle(): void {
    this.clearIdleTimer();
    if (!this.kioskMode) return;
    this.idleTimer = window.setTimeout(() => {
      if (this.kioskMode && this.engine.getSnapshot().screen === 'ready') {
        this.engine.enterAttract();
      }
    }, KIOSK_IDLE_MS);
  }

  private startResultResetCountdown(): void {
    this.clearResultResetTimer();
    this.resultResetSecLeft = KIOSK_RESULT_RESET_SEC;
    this.kioskResetNote.classList.remove('hidden');
    this.kioskResetNote.textContent = `Booth auto-reset for next player in ${this.resultResetSecLeft}s...`;
    this.resultResetTimer = window.setInterval(() => {
      this.resultResetSecLeft -= 1;
      if (this.resultResetSecLeft <= 0) {
        this.resetForNextPlayer();
      } else {
        this.kioskResetNote.textContent = `Booth auto-reset for next player in ${this.resultResetSecLeft}s...`;
      }
    }, 1000);
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private clearResultResetTimer(): void {
    if (this.resultResetTimer !== null) {
      window.clearInterval(this.resultResetTimer);
      this.resultResetTimer = null;
    }
    this.kioskResetNote.classList.add('hidden');
  }

  private clearKioskTimers(): void {
    this.clearIdleTimer();
    this.clearResultResetTimer();
  }
}
