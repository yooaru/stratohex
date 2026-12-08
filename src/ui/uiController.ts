import type { SoundEngine } from '../audio/sfx';
import type { BoothLeaderboard } from '../booth/leaderboard';
import { generateBoothQrSvg } from '../booth/qr';
import { downloadVictoryCardPng } from '../booth/shareCard';
import type { ArenaEngine } from '../engine/arenaEngine';
import {
  CHASSIS_PRESETS,
  HAT_PRESETS,
  SKIN_PRESETS,
  STAGE_PRESETS,
  getStagePreset,
  loadCustomPrefs,
  saveCustomPrefs,
} from '../engine/customization';
import { DECK_NAMES } from '../engine/hexGrid';
import { getDailyBoothSeed, sanitizeSeed } from '../engine/rng';
import type {
  ArenaEvent,
  ArenaSnapshot,
  BotAppearance,
  PlayMode,
  RoundResult,
  StageId,
} from '../engine/types';
import { type NetStatus, type P2PRoomManager, sanitizeRoomCode } from '../net/p2pRoom';

const KIOSK_IDLE_MS = 20_000;
const KIOSK_RESULT_RESET_SEC = 15;
const DASH_COOLDOWN_REF_MS = 2200;

const CROWN_SVG =
  '<svg class="crown-ico" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M2.5 15.5h15l1-9-4.5 3.5L10 4l-4 6-4.5-3.5 1 9Z"/></svg>';
const SHIELD_SVG =
  '<svg class="ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10 2.5 16 5v4.8c0 3.7-2.5 6.8-6 7.7-3.5-.9-6-4-6-7.7V5l6-2.5Z"/></svg>';
const BOLT_SVG =
  '<svg class="ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M11 2.5 4.5 11h5l-.5 6.5L15.5 9h-5l.5-6.5Z" stroke-linejoin="round"/></svg>';
const CRYO_SVG =
  '<svg class="ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10 2.5v15M3.5 6.25l13 7.5M16.5 6.25l-13 7.5" stroke-linecap="round"/></svg>';

export interface UiSceneHooks {
  onLobbyFocusSlot?: (slot: 1 | 2) => void;
  onLobbyCelebrate?: () => void;
  onLobbyDragRotate?: (deltaX: number) => void;
}

export class UiController {
  private hudScoreboard = document.getElementById('hud-scoreboard')!;
  private hudClockUnit = document.getElementById('hud-clock-unit')!;
  private hudBottom = document.getElementById('hud-bottom')!;
  private hudTime = document.getElementById('hud-time')!;
  private hudAlive = document.getElementById('hud-alive')!;
  private hudScore = document.getElementById('hud-score')!;
  private hudDash = document.getElementById('hud-dash')!;
  private hudP1Label = document.getElementById('hud-p1-label')!;
  private hudP1Stripe = document.getElementById('hud-p1-stripe')!;
  private hudP1DashBar = document.getElementById('hud-p1-dash-bar')!;
  private hudP2Plate = document.getElementById('hud-p2-plate')!;
  private hudP2Stripe = document.getElementById('hud-p2-stripe')!;
  private hudP2Score = document.getElementById('hud-p2-score')!;
  private hudP2Dash = document.getElementById('hud-p2-dash')!;
  private hudP2DashBar = document.getElementById('hud-p2-dash-bar')!;
  private hudDeck = document.getElementById('hud-deck')!;

  private perfBadge = document.getElementById('perf-badge')!;
  private eventBanner = document.getElementById('event-banner')!;
  private buffStrip = document.getElementById('buff-strip')!;
  private killFeed = document.getElementById('kill-feed')!;
  private countdownBanner = document.getElementById('countdown-banner')!;
  private touchControls = document.getElementById('touch-controls')!;

  private overlayReady = document.getElementById('overlay-ready')!;
  private overlayAttract = document.getElementById('overlay-attract')!;
  private overlayResults = document.getElementById('overlay-results')!;

  private boothDrawer = document.getElementById('booth-drawer')!;
  private btnBoothDrawer = document.getElementById('btn-booth-drawer') as HTMLButtonElement;
  private btnCloseDrawer = document.getElementById('btn-close-drawer') as HTMLButtonElement;

  private btnModeSolo = document.getElementById('btn-mode-solo') as HTMLButtonElement;
  private btnModeDuel = document.getElementById('btn-mode-duel') as HTMLButtonElement;
  private btnModeOnline = document.getElementById('btn-mode-online') as HTMLButtonElement;

  private stageGrid = document.getElementById('stage-grid')!;
  private stageMetaTag = document.getElementById('stage-meta-tag')!;
  private stageDesc = document.getElementById('stage-desc')!;
  private showcaseStageName = document.getElementById('showcase-stage-name')!;
  private showcaseBotSpec = document.getElementById('showcase-bot-spec')!;

  private customTargetTabs = document.getElementById('custom-target-tabs')!;
  private tabEditP1 = document.getElementById('tab-edit-p1') as HTMLButtonElement;
  private tabEditP2 = document.getElementById('tab-edit-p2') as HTMLButtonElement;
  private swatchRow = document.getElementById('swatch-row')!;
  private chassisRow = document.getElementById('chassis-row')!;
  private hatRow = document.getElementById('hat-row')!;

  private labelP1Name = document.getElementById('label-p1-name')!;
  private fieldP2 = document.getElementById('field-p2')!;
  private inputP1 = document.getElementById('input-p1') as HTMLInputElement;
  private inputP2 = document.getElementById('input-p2') as HTMLInputElement;
  private inputSeed = document.getElementById('input-seed') as HTMLInputElement;
  private controlsHelp = document.getElementById('controls-help')!;
  private gamepadHint = document.getElementById('gamepad-hint')!;

  private onlinePanel = document.getElementById('online-panel')!;
  private btnHostRoom = document.getElementById('btn-host-room') as HTMLButtonElement;
  private btnJoinRoom = document.getElementById('btn-join-room') as HTMLButtonElement;
  private btnLeaveRoom = document.getElementById('btn-leave-room') as HTMLButtonElement;
  private inputRoomCode = document.getElementById('input-room-code') as HTMLInputElement;
  private onlineStatus = document.getElementById('online-status')!;

  private arenaWrap = document.getElementById('arena-wrap')!;
  private sceneMount = document.getElementById('scene-mount')!;
  private dragHint = document.getElementById('drag-hint')!;
  private deckRadar = document.getElementById('deck-radar')!;
  private radarFills = [
    document.getElementById('radar-fill-0')!,
    document.getElementById('radar-fill-1')!,
    document.getElementById('radar-fill-2')!,
  ];
  private radarDots = [
    document.getElementById('radar-dots-0')!,
    document.getElementById('radar-dots-1')!,
    document.getElementById('radar-dots-2')!,
  ];

  private btnStart = document.getElementById('btn-start') as HTMLButtonElement;
  private btnBoothMode = document.getElementById('btn-booth-mode') as HTMLButtonElement;
  private btnMusic = document.getElementById('btn-music') as HTMLButtonElement;
  private btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private icoSoundOn = document.getElementById('ico-sound-on')!;
  private icoSoundOff = document.getElementById('ico-sound-off')!;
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
  private qrTitle = document.getElementById('qr-title')!;
  private qrCaption = document.getElementById('qr-caption')!;
  private qrBox = document.getElementById('qr-box')!;
  private qrSeedPill = document.getElementById('qr-seed-pill')!;

  private selectedMode: PlayMode = 'solo';
  private selectedStage: StageId;
  private p1Appearance: BotAppearance;
  private p2Appearance: BotAppearance;
  private editingSlot: 1 | 2 = 1;

  private kioskMode: boolean;
  private showDebugFps: boolean;
  private drawerOpen = false;
  private lastScreen = '';
  private lastCountdownShown = -1;
  private lastRecordedId: string | null = null;
  private lastTimeText = '';
  private lastAliveText = '';
  private lastP1Score = '';
  private lastP2Score = '';
  private lastP1Deck = '';
  private lastP1Dash = '';
  private lastP2Dash = '';
  private lastBuffHtml = '';
  private lastEventText = '';
  private lastRadarPct = [-1, -1, -1];
  private lastRadarDots = ['', '', ''];
  private lastBoothRank = 1;
  private lastResult: RoundResult | null = null;
  private feedTimer: number | null = null;
  private idleTimer: number | null = null;
  private resultResetTimer: number | null = null;
  private resultResetSecLeft = KIOSK_RESULT_RESET_SEC;
  private currentPingMs: number | null = null;

  constructor(
    private engine: ArenaEngine,
    private leaderboard: BoothLeaderboard,
    private sound: SoundEngine,
    private net: P2PRoomManager,
    initialKioskMode: boolean,
    initialSeed: string,
    initialRoomParam: string | null,
    private sceneHooks: UiSceneHooks = {},
  ) {
    const saved = loadCustomPrefs();
    this.selectedStage = saved.stage;
    this.p1Appearance = { ...saved.p1 };
    this.p2Appearance = { ...saved.p2 };
    this.kioskMode = initialKioskMode;
    this.showDebugFps = new URLSearchParams(window.location.search).get('debug') === '1';
    this.inputSeed.value = initialSeed;

    this.buildStageCards();
    this.buildCustomizerControls();
    this.bindEvents();
    this.syncStageUi();
    this.syncCustomizerUi();
    this.syncModeUi();
    this.syncBoothModeUi();
    this.renderLeaderboard();
    this.pushPreviewToEngine();
    void this.refreshQr();
    this.scheduleKioskIdle();

    if (initialRoomParam) {
      const code = sanitizeRoomCode(initialRoomParam);
      if (code) {
        this.selectedMode = 'online';
        this.syncModeUi();
        this.inputRoomCode.value = code;
        this.net.joinRoom(code, {
          name: this.inputP1.value || 'GUEST-2',
          appearance: { ...this.p1Appearance },
        });
      }
    }
  }

  public getSelectedMode(): PlayMode {
    return this.selectedMode;
  }

  private setDrawerOpen(open: boolean): void {
    this.drawerOpen = open;
    this.boothDrawer.classList.toggle('open', open);
    this.boothDrawer.setAttribute('aria-hidden', String(!open));
    this.btnBoothDrawer.classList.toggle('active', open);
    document.getElementById('arena-wrap')?.classList.toggle('drawer-open', open);
  }

  private buildStageCards(): void {
    this.stageGrid.innerHTML = '';
    for (const st of STAGE_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stage-card';
      btn.dataset.stage = st.id;
      btn.style.setProperty('--stage-color', st.theme.accentCss);
      btn.innerHTML = `<span class="stage-name">${st.name}</span><span class="stage-tag">${st.tag}</span>`;
      btn.addEventListener('click', () => {
        if (this.net.getRole() === 'guest') return;
        this.sound.playUiClick(740);
        this.selectedStage = st.id;
        this.savePrefs();
        this.syncStageUi();
        this.pushPreviewToEngine();
        this.net.broadcastStagePreview(st.id);
      });
      this.stageGrid.appendChild(btn);
    }
  }

  private buildCustomizerControls(): void {
    this.swatchRow.innerHTML = '';
    for (const skin of SKIN_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch';
      btn.title = skin.label;
      btn.style.background = skin.colorHex;
      btn.dataset.color = skin.colorHex;
      btn.addEventListener('click', () => {
        const target = this.editingSlot === 1 ? this.p1Appearance : this.p2Appearance;
        target.colorHex = skin.colorHex;
        target.accentHex = skin.accentHex;
        this.sound.playUiClick(820);
        this.savePrefs();
        this.syncCustomizerUi();
        this.pushPreviewToEngine();
        this.sceneHooks.onLobbyCelebrate?.();
      });
      this.swatchRow.appendChild(btn);
    }

    this.chassisRow.innerHTML = '';
    for (const ch of CHASSIS_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chassis-pill';
      btn.textContent = ch.label;
      btn.dataset.chassis = ch.id;
      btn.addEventListener('click', () => {
        const target = this.editingSlot === 1 ? this.p1Appearance : this.p2Appearance;
        target.chassis = ch.id;
        this.sound.playUiClick(660);
        this.savePrefs();
        this.syncCustomizerUi();
        this.pushPreviewToEngine();
        this.sceneHooks.onLobbyCelebrate?.();
      });
      this.chassisRow.appendChild(btn);
    }

    this.hatRow.innerHTML = '';
    for (const hat of HAT_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hat-pill';
      btn.textContent = hat.label;
      btn.dataset.hat = hat.id;
      btn.addEventListener('click', () => {
        const target = this.editingSlot === 1 ? this.p1Appearance : this.p2Appearance;
        target.hat = hat.id;
        this.sound.playUiClick(900);
        this.savePrefs();
        this.syncCustomizerUi();
        this.pushPreviewToEngine();
        this.sceneHooks.onLobbyCelebrate?.();
      });
      this.hatRow.appendChild(btn);
    }
  }

  private bindEvents(): void {
    this.btnBoothDrawer.addEventListener('click', () => this.setDrawerOpen(!this.drawerOpen));
    this.btnCloseDrawer.addEventListener('click', () => this.setDrawerOpen(false));

    this.btnModeSolo.addEventListener('click', () => this.switchMode('solo'));
    this.btnModeDuel.addEventListener('click', () => this.switchMode('duel'));
    this.btnModeOnline.addEventListener('click', () => this.switchMode('online'));

    this.tabEditP1.addEventListener('click', () => {
      this.editingSlot = 1;
      this.sceneHooks.onLobbyFocusSlot?.(1);
      this.syncCustomizerUi();
    });
    this.tabEditP2.addEventListener('click', () => {
      this.editingSlot = 2;
      this.sceneHooks.onLobbyFocusSlot?.(2);
      this.syncCustomizerUi();
    });

    this.inputP1.addEventListener('change', () => this.pushPreviewToEngine());
    this.inputP2.addEventListener('change', () => this.pushPreviewToEngine());

    this.btnStart.addEventListener('click', () => {
      this.sound.unlock();
      this.startRoundFromInputs();
    });

    this.btnHostRoom.addEventListener('click', () => {
      this.sound.unlock();
      this.net.hostRoom();
      void this.refreshQr();
      this.setDrawerOpen(true);
      this.syncModeUi();
    });

    this.btnJoinRoom.addEventListener('click', () => {
      this.sound.unlock();
      const code = sanitizeRoomCode(this.inputRoomCode.value);
      this.inputRoomCode.value = code;
      this.net.joinRoom(code, {
        name: this.inputP1.value || 'GUEST-2',
        appearance: { ...this.p1Appearance },
      });
      this.syncModeUi();
    });

    this.btnLeaveRoom.addEventListener('click', () => {
      this.net.disconnect();
      void this.refreshQr();
      this.syncModeUi();
    });

    this.inputSeed.addEventListener('change', () => {
      const seed = sanitizeSeed(this.inputSeed.value);
      this.inputSeed.value = seed;
      this.engine.setSeed(seed);
      void this.refreshQr();
    });

    this.overlayAttract.addEventListener('pointerdown', () => {
      this.sound.unlock();
      this.engine.returnToReady();
      this.pushPreviewToEngine();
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
          this.pushPreviewToEngine();
        }
      }
    });

    this.btnMusic.addEventListener('click', () => {
      this.sound.unlock();
      const musicMuted = this.sound.toggleMusic();
      this.btnMusic.classList.toggle('active', !musicMuted);
      const lbl = this.btnMusic.querySelector('span');
      if (lbl) lbl.textContent = musicMuted ? 'BGM OFF' : 'BGM';
    });
    this.btnMusic.classList.add('active');

    this.btnMute.addEventListener('click', () => {
      const muted = this.sound.toggleMute();
      this.icoSoundOn.classList.toggle('hidden', muted);
      this.icoSoundOff.classList.toggle('hidden', !muted);
      this.btnMute.classList.toggle('active', muted);
    });

    // Interactive 360° drag-to-rotate showcased Cloud-Bot on the open right side of Hangar Lobby
    let draggingBot = false;
    let lastDragX = 0;
    this.sceneMount.addEventListener('pointerdown', (e) => {
      if (this.lastScreen !== 'ready') return;
      draggingBot = true;
      lastDragX = e.clientX;
      this.arenaWrap.classList.add('dragging');
      this.dragHint.classList.add('dismissed');
    });
    window.addEventListener('pointermove', (e) => {
      if (!draggingBot) return;
      const dx = e.clientX - lastDragX;
      lastDragX = e.clientX;
      this.sceneHooks.onLobbyDragRotate?.(dx);
    });
    window.addEventListener('pointerup', () => {
      if (!draggingBot) return;
      draggingBot = false;
      this.arenaWrap.classList.remove('dragging');
    });

    this.btnPlayAgain.addEventListener('click', () => {
      this.clearResultResetTimer();
      this.sound.unlock();
      if (this.net.getRole() === 'guest') return;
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
      const url = this.buildInviteUrl();
      try {
        await navigator.clipboard.writeText(url);
        this.btnCopySeedLink.textContent = 'LINK COPIED';
        window.setTimeout(() => {
          this.btnCopySeedLink.textContent = 'COPY INVITE LINK';
        }, 1500);
      } catch {
        this.btnCopySeedLink.textContent = 'LINK IN URL';
      }
    });

    window.addEventListener('pointerdown', () => {
      if (this.kioskMode && this.engine.getSnapshot().screen === 'ready') {
        this.scheduleKioskIdle();
      }
    });
  }

  private switchMode(mode: PlayMode): void {
    if (this.net.getRole() !== 'offline' && mode !== 'online') {
      this.net.disconnect();
    }
    this.selectedMode = mode;
    if (mode !== 'duel') {
      this.editingSlot = 1;
      this.sceneHooks.onLobbyFocusSlot?.(1);
    }
    this.syncModeUi();
    this.syncCustomizerUi();
    this.pushPreviewToEngine();
    void this.refreshQr();
  }

  private savePrefs(): void {
    saveCustomPrefs({
      p1: this.p1Appearance,
      p2: this.p2Appearance,
      stage: this.selectedStage,
    });
  }

  private resolveP2Appearance(): BotAppearance {
    const guest = this.net.getGuestHello();
    if (this.selectedMode === 'online' && guest) {
      if (guest.appearance.colorHex.toLowerCase() === this.p1Appearance.colorHex.toLowerCase()) {
        const alt =
          SKIN_PRESETS.find(
            (s) => s.colorHex.toLowerCase() !== this.p1Appearance.colorHex.toLowerCase(),
          ) ?? SKIN_PRESETS[1];
        return { ...guest.appearance, colorHex: alt.colorHex, accentHex: alt.accentHex };
      }
      return guest.appearance;
    }
    return this.p2Appearance;
  }

  private pushPreviewToEngine(): void {
    const guest = this.net.getGuestHello();
    this.engine.previewConfig({
      mode: this.selectedMode,
      stage: this.selectedStage,
      p1Appearance: this.p1Appearance,
      p2Appearance: this.resolveP2Appearance(),
      p1Name: this.inputP1.value || 'PLAYER-1',
      p2Name:
        this.selectedMode === 'online' && guest
          ? guest.name
          : this.inputP2.value || 'PLAYER-2',
    });
  }

  private syncStageUi(): void {
    const preset = getStagePreset(this.selectedStage);
    this.stageMetaTag.textContent = preset.tag;
    this.showcaseStageName.textContent = preset.name;
    this.stageDesc.textContent = preset.description;
    this.stageGrid.querySelectorAll<HTMLButtonElement>('.stage-card').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.stage === this.selectedStage);
    });
  }

  private syncCustomizerUi(): void {
    const activeApp = this.editingSlot === 1 ? this.p1Appearance : this.p2Appearance;
    this.tabEditP1.classList.toggle('active', this.editingSlot === 1);
    this.tabEditP2.classList.toggle('active', this.editingSlot === 2);

    this.swatchRow.querySelectorAll<HTMLButtonElement>('.swatch').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.color === activeApp.colorHex);
    });
    this.chassisRow.querySelectorAll<HTMLButtonElement>('.chassis-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.chassis === activeApp.chassis);
    });
    this.hatRow.querySelectorAll<HTMLButtonElement>('.hat-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.hat === activeApp.hat);
    });

    const chLabel = CHASSIS_PRESETS.find((c) => c.id === activeApp.chassis)?.label ?? activeApp.chassis;
    const hatLabel = HAT_PRESETS.find((h) => h.id === activeApp.hat)?.label ?? activeApp.hat;
    const slotTag = this.selectedMode === 'duel' ? `P${this.editingSlot} · ` : '';
    this.showcaseBotSpec.textContent = `${slotTag}${chLabel.toUpperCase()} · ${hatLabel.toUpperCase()}`;
  }

  private syncModeUi(): void {
    const isDuel = this.selectedMode === 'duel';
    const isOnline = this.selectedMode === 'online';
    const role = this.net.getRole();

    this.btnModeSolo.classList.toggle('active', this.selectedMode === 'solo');
    this.btnModeDuel.classList.toggle('active', isDuel);
    this.btnModeOnline.classList.toggle('active', isOnline);

    this.fieldP2.classList.toggle('hidden', !isDuel);
    this.customTargetTabs.classList.toggle('hidden', !isDuel);
    this.onlinePanel.classList.toggle('hidden', !isOnline);
    this.btnLeaveRoom.classList.toggle('hidden', role === 'offline');

    this.labelP1Name.textContent = isDuel
      ? 'PLAYER 1'
      : isOnline && role === 'guest'
        ? 'GUEST (P2)'
        : 'CALLSIGN';

    if (isDuel) {
      this.controlsHelp.innerHTML =
        '<strong>P1</strong> <kbd>WASD</kbd> <kbd>SPACE</kbd> <kbd>L-SHIFT</kbd> &nbsp;|&nbsp; <strong>P2</strong> <kbd>ARROWS</kbd> <kbd>ENTER</kbd> <kbd>/</kbd>';
    } else if (isOnline) {
      this.controlsHelp.innerHTML =
        '<strong>P2P</strong> Both players move with <kbd>WASD</kbd>/<kbd>ARROWS</kbd> · <kbd>SPACE</kbd> Jump · <kbd>SHIFT</kbd> Dash';
    } else {
      this.controlsHelp.innerHTML =
        '<kbd>WASD</kbd> Move &nbsp;·&nbsp; <kbd>SPACE</kbd> Jump &nbsp;·&nbsp; <kbd>SHIFT</kbd> Dash-Bump';
    }

    const startLabel = this.btnStart.querySelector('span');
    if (isOnline && role === 'guest') {
      this.btnStart.disabled = true;
      if (startLabel) startLabel.textContent = 'WAITING FOR HOST...';
    } else if (isOnline && role === 'host') {
      this.btnStart.disabled = !this.net.isConnected();
      if (startLabel) {
        startLabel.textContent = this.net.isConnected()
          ? 'LAUNCH 2P ONLINE MATCH'
          : `WAITING FOR P2 · CODE ${this.net.getRoomCode()}`;
      }
    } else if (isOnline) {
      this.btnStart.disabled = true;
      if (startLabel) startLabel.textContent = 'CREATE OR JOIN ROOM ABOVE';
    } else {
      this.btnStart.disabled = false;
      if (startLabel) startLabel.textContent = 'DROP INTO ARENA';
    }
  }

  public onNetStatusChange(status: NetStatus, detail: string): void {
    this.onlineStatus.textContent = detail;
    this.onlineStatus.className = `online-status${status === 'connected' ? ' ok' : status === 'error' ? ' err' : ''}`;
    this.syncModeUi();
    void this.refreshQr();
  }

  public onGuestJoined(): void {
    this.pushPreviewToEngine();
    this.syncModeUi();
    this.showFeed(`${this.net.getGuestHello()?.name ?? 'PLAYER-2'} JOINED ROOM`);
  }

  public onRemoteStagePreview(stage: StageId): void {
    this.selectedStage = stage;
    this.syncStageUi();
    this.pushPreviewToEngine();
  }

  public onPingUpdate(pingMs: number | null): void {
    this.currentPingMs = pingMs;
  }

  private syncBoothModeUi(): void {
    this.btnBoothMode.classList.toggle('active', this.kioskMode);
    this.btnBoothMode.textContent = this.kioskMode ? 'KIOSK: ON' : 'KIOSK';
  }

  private startRoundFromInputs(): void {
    this.clearKioskTimers();
    this.setDrawerOpen(false);
    const seed = sanitizeSeed(this.inputSeed.value || getDailyBoothSeed());
    this.inputSeed.value = seed;
    const guest = this.net.getGuestHello();
    this.engine.startRound({
      mode: this.selectedMode,
      stage: this.selectedStage,
      p1Name: this.inputP1.value || 'PLAYER-1',
      p2Name:
        this.selectedMode === 'online' && guest
          ? guest.name
          : this.inputP2.value || 'PLAYER-2',
      p1Appearance: this.p1Appearance,
      p2Appearance: this.resolveP2Appearance(),
      seed,
    });
    this.net.broadcastSnapshot(this.engine.getSnapshot(), performance.now(), true);
  }

  private resetForNextPlayer(): void {
    this.clearResultResetTimer();
    this.engine.returnToReady();
    this.pushPreviewToEngine();
    this.net.broadcastSnapshot(this.engine.getSnapshot(), performance.now(), true);
    this.scheduleKioskIdle();
  }

  private buildInviteUrl(): string {
    const url = new URL(window.location.href);
    url.searchParams.delete('mode');
    if (this.selectedMode === 'online' && this.net.getRoomCode()) {
      url.searchParams.delete('seed');
      url.searchParams.set('room', this.net.getRoomCode());
    } else {
      url.searchParams.delete('room');
      url.searchParams.set('seed', sanitizeSeed(this.inputSeed.value));
    }
    return url.toString();
  }

  private async refreshQr(): Promise<void> {
    const isRoom = this.selectedMode === 'online' && Boolean(this.net.getRoomCode());
    if (isRoom) {
      this.qrTitle.textContent = 'SCAN TO JOIN ROOM';
      this.qrSeedPill.textContent = `ROOM ${this.net.getRoomCode()}`;
      this.qrCaption.innerHTML = `Scan on your phone or open in a 2nd tab to join <strong>Room ${this.net.getRoomCode()}</strong> live.`;
    } else {
      const seed = sanitizeSeed(this.inputSeed.value);
      this.qrTitle.textContent = 'QUEUE QR CHALLENGE';
      this.qrSeedPill.textContent = seed;
      this.qrCaption.innerHTML =
        'Scan on your phone to play the same <strong>3D Hex Arena seed</strong> while waiting in line.';
    }
    try {
      const svg = await generateBoothQrSvg(this.buildInviteUrl());
      this.qrBox.innerHTML = svg;
    } catch {
      this.qrBox.textContent = this.qrSeedPill.textContent;
    }
  }

  public handleEvent(event: ArenaEvent, snapshot: ArenaSnapshot): void {
    if (event.type === 'eliminated') {
      const killer = event.killerId
        ? snapshot.bots.find((b) => b.id === event.killerId)?.name
        : null;
      const msg = killer
        ? `KO · ${killer} ELIMINATED ${event.name} (+300)`
        : `OUT · ${event.name} FELL BELOW DECK`;
      this.showFeed(msg);
    } else if (event.type === 'bounce') {
      const bot = snapshot.bots.find((b) => b.id === event.botId);
      if (bot?.isHuman) this.showFeed(`UPDRAFT · ${bot.name} LAUNCHED UP A DECK`);
    } else if (event.type === 'powerup') {
      const bot = snapshot.bots.find((b) => b.id === event.botId);
      const label =
        event.kind === 'shield' ? 'SHIELD' : event.kind === 'turbo' ? 'TURBO' : 'CRYO LOCK';
      if (bot?.isHuman) this.showFeed(`${label} ACTIVATED · ${bot.name} (+120)`);
    } else if (event.type === 'sky_event') {
      this.showFeed(`SKY EVENT · ${event.label}`);
    } else if (event.type === 'reforge') {
      const bot = snapshot.bots.find((b) => b.id === event.botId);
      if (bot?.isHuman) this.showFeed(`CRYO RE-FORGE · ${bot.name} SAVED TILE (+60)`);
    } else if (event.type === 'callout') {
      this.showFeed(event.label);
    } else if (event.type === 'shard') {
      const bot = snapshot.bots.find((b) => b.id === event.botId);
      if (bot?.isHuman) this.showFeed(`SKY SHARD · ${bot.name} (+250)`);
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
      ? `VICTORY · ${getStagePreset(result.stage).name}`
      : `ROUND COMPLETE · ${getStagePreset(result.stage).name}`;
    this.resWinner.textContent = `WINNER: ${result.winnerName}`;
    this.resTier.textContent = result.primaryTier;
    this.resScore.textContent = result.primaryScore.toLocaleString('en-US');
    this.resRank.textContent = `${result.primaryCallsign} · PLACE #${result.primaryPlacement} · BOOTH RANK #${rank}`;

    this.resStandings.innerHTML = '';
    for (const st of result.standings) {
      const row = document.createElement('div');
      row.className = `standing-row${st.isHuman ? ' human' : ''}`;
      const isWinner = st.placement === 1;
      row.innerHTML = `
        <span class="st-pos">#${st.placement}</span>
        <span class="st-dot" style="background:${st.colorHex}"></span>
        <span class="st-name">${st.name}${isWinner ? CROWN_SVG : ''}</span>
        <span class="st-meta">${st.survivalSec}s · ${st.shardsCollected}S · ${st.knockouts}KO</span>
        <span class="st-score">${st.score.toLocaleString('en-US')}</span>
      `;
      this.resStandings.appendChild(row);
    }

    this.btnPlayAgain.disabled = this.net.getRole() === 'guest';
    this.btnPlayAgain.textContent =
      this.net.getRole() === 'guest' ? 'WAITING FOR HOST' : 'PLAY AGAIN';

    this.renderLeaderboard();

    if (this.kioskMode && this.net.getRole() === 'offline') {
      this.startResultResetCountdown();
    } else {
      this.kioskResetNote.classList.add('hidden');
    }
  }

  public updatePerfBadge(fps: number, gamepads: number): void {
    const parts: string[] = [];
    if (this.showDebugFps) {
      parts.push(`${fps} FPS`);
    }
    if (this.currentPingMs !== null) {
      parts.push(`PING ${this.currentPingMs}ms`);
    } else if (this.net.getRole() === 'host') {
      parts.push(`ROOM ${this.net.getRoomCode()}`);
    }
    if (gamepads > 0) {
      parts.push(`${gamepads} PAD`);
      this.gamepadHint.textContent = `${gamepads} Gamepad controller(s) active`;
    }
    if (parts.length > 0) {
      this.perfBadge.textContent = parts.join(' · ');
      this.perfBadge.classList.remove('hidden');
    } else {
      this.perfBadge.classList.add('hidden');
    }
  }

  public render(snapshot: ArenaSnapshot): void {
    const inMatch = snapshot.screen === 'countdown' || snapshot.screen === 'playing';
    this.hudScoreboard.classList.toggle('hidden', !inMatch);
    this.hudBottom.classList.toggle('hidden', !inMatch);
    this.deckRadar.classList.toggle('hidden', !inMatch);
    this.arenaWrap.classList.toggle('lobby-drag', snapshot.screen === 'ready');

    const secLeft = snapshot.remainingMs / 1000;
    const timeStr = secLeft.toFixed(1);
    if (timeStr !== this.lastTimeText) {
      this.lastTimeText = timeStr;
      this.hudTime.textContent = timeStr;
    }
    this.hudTime.classList.toggle('urgent', inMatch && secLeft <= 10.0);
    this.hudScoreboard.classList.toggle('overdrive', inMatch && snapshot.overdrive);
    this.hudClockUnit.classList.toggle('overdrive', inMatch && snapshot.overdrive);
    const unitText = snapshot.overdrive ? '2X' : 'SEC';
    if (this.hudClockUnit.textContent !== unitText) {
      this.hudClockUnit.textContent = unitText;
    }

    const aliveStr = `${snapshot.aliveCount} / ${snapshot.bots.length}`;
    if (aliveStr !== this.lastAliveText) {
      this.lastAliveText = aliveStr;
      this.hudAlive.textContent = aliveStr;
    }

    const p1 = snapshot.bots[0];
    const p2 = snapshot.bots[1];
    const showP2 = snapshot.mode === 'duel' || snapshot.mode === 'online';
    this.hudP2Plate.classList.toggle('hidden', !showP2);

    const p1DeckIdx = p1 ? (p1.y > 8 ? 0 : p1.y > 2.5 ? 1 : 2) : 0;
    const isIntense = secLeft <= 15.0 || p1DeckIdx === 2 || snapshot.aliveCount <= 2;
    this.sound.setMatchMusicState(snapshot.screen === 'playing', isIntense);

    if (inMatch) {
      const deckColors = getStagePreset(snapshot.stage).theme.deckColors;
      const totals = [0, 0, 0];
      const solids = [0, 0, 0];
      for (let i = 0; i < snapshot.tiles.length; i++) {
        const t = snapshot.tiles[i];
        totals[t.deck] += 1;
        if (t.state === 'solid' || t.state === 'cracking') solids[t.deck] += 1;
      }
      const dotsByDeck: string[][] = [[], [], []];
      for (let i = 0; i < snapshot.bots.length; i++) {
        const b = snapshot.bots[i];
        if (!b.alive) continue;
        const dIdx = b.y > 8 ? 0 : b.y > 2.5 ? 1 : 2;
        dotsByDeck[dIdx].push(
          `<span class="radar-dot${b.isHuman ? ' human' : ''}" style="background:${b.colorHex};color:${b.colorHex}"></span>`,
        );
      }
      for (let d = 0; d < 3; d++) {
        const pct = totals[d] > 0 ? Math.round((solids[d] / totals[d]) * 100) : 0;
        if (pct !== this.lastRadarPct[d]) {
          this.lastRadarPct[d] = pct;
          this.radarFills[d].style.width = `${pct}%`;
          this.radarFills[d].style.background = deckColors[d];
        }
        const dotsHtml = dotsByDeck[d].join('');
        if (dotsHtml !== this.lastRadarDots[d]) {
          this.lastRadarDots[d] = dotsHtml;
          this.radarDots[d].innerHTML = dotsHtml;
        }
      }
    }

    if (p1) {
      if (this.hudP1Label.textContent !== p1.name) this.hudP1Label.textContent = p1.name;
      this.hudP1Stripe.style.background = p1.colorHex;
      const p1ScoreStr = Math.round(p1.score).toLocaleString('en-US');
      if (p1ScoreStr !== this.lastP1Score) {
        this.lastP1Score = p1ScoreStr;
        this.hudScore.textContent = p1ScoreStr;
      }
      const deckText = `L${p1DeckIdx + 1} ${DECK_NAMES[p1DeckIdx]}`;
      if (deckText !== this.lastP1Deck) {
        this.lastP1Deck = deckText;
        this.hudDeck.textContent = deckText;
      }

      const p1Ready = p1.dashCooldownMs <= 0;
      const p1Pct = p1Ready ? 100 : Math.max(4, Math.round((1 - p1.dashCooldownMs / DASH_COOLDOWN_REF_MS) * 100));
      this.hudP1DashBar.style.width = `${Math.min(100, p1Pct)}%`;
      const p1DashText = p1Ready ? 'READY' : `${(p1.dashCooldownMs / 1000).toFixed(1)}s`;
      if (p1DashText !== this.lastP1Dash) {
        this.lastP1Dash = p1DashText;
        this.hudDash.textContent = p1DashText;
        this.hudDash.classList.toggle('ready', p1Ready);
      }

      let buffHtml = '';
      if (snapshot.screen === 'playing') {
        if (p1.shieldMs > 0) {
          buffHtml += `<span class="buff-pill">${SHIELD_SVG}SHIELD ${(p1.shieldMs / 1000).toFixed(1)}s</span>`;
        }
        if (p1.turboMs > 0) {
          buffHtml += `<span class="buff-pill turbo">${BOLT_SVG}TURBO ${(p1.turboMs / 1000).toFixed(1)}s</span>`;
        }
        if (p1.cryoMs > 0) {
          buffHtml += `<span class="buff-pill cryo">${CRYO_SVG}CRYO ${(p1.cryoMs / 1000).toFixed(1)}s</span>`;
        }
      }
      if (buffHtml !== this.lastBuffHtml) {
        this.lastBuffHtml = buffHtml;
        if (buffHtml) {
          this.buffStrip.innerHTML = buffHtml;
          this.buffStrip.classList.remove('hidden');
        } else {
          this.buffStrip.classList.add('hidden');
        }
      }
    }

    const evText =
      snapshot.screen === 'playing' && snapshot.activeEvent
        ? `${snapshot.activeEvent.label} · ${(snapshot.activeEvent.remainingMs / 1000).toFixed(1)}s`
        : '';
    if (evText !== this.lastEventText) {
      this.lastEventText = evText;
      if (evText) {
        this.eventBanner.textContent = evText;
        this.eventBanner.classList.remove('hidden');
      } else {
        this.eventBanner.classList.add('hidden');
      }
    }

    if (p2 && showP2) {
      this.hudP2Stripe.style.background = p2.colorHex;
      const p2ScoreStr = Math.round(p2.score).toLocaleString('en-US');
      if (p2ScoreStr !== this.lastP2Score) {
        this.lastP2Score = p2ScoreStr;
        this.hudP2Score.textContent = p2ScoreStr;
      }
      const p2Ready = p2.dashCooldownMs <= 0;
      const p2Pct = p2Ready ? 100 : Math.max(4, Math.round((1 - p2.dashCooldownMs / DASH_COOLDOWN_REF_MS) * 100));
      this.hudP2DashBar.style.width = `${Math.min(100, p2Pct)}%`;
      const p2DashText = p2Ready ? 'READY' : `${(p2.dashCooldownMs / 1000).toFixed(1)}s`;
      if (p2DashText !== this.lastP2Dash) {
        this.lastP2Dash = p2DashText;
        this.hudP2Dash.textContent = p2DashText;
        this.hudP2Dash.classList.toggle('ready', p2Ready);
      }
    }

    if (snapshot.screen === 'countdown' && snapshot.countdownValue > 0) {
      if (this.lastCountdownShown !== snapshot.countdownValue) {
        this.lastCountdownShown = snapshot.countdownValue;
        this.countdownBanner.textContent = String(snapshot.countdownValue);
        this.countdownBanner.classList.remove('pop');
        void this.countdownBanner.offsetWidth;
        this.countdownBanner.classList.add('pop');
      }
      this.countdownBanner.classList.remove('hidden');
    } else {
      this.lastCountdownShown = -1;
      this.countdownBanner.classList.add('hidden');
    }

    this.touchControls.classList.toggle(
      'visible',
      snapshot.screen === 'playing' && (snapshot.mode === 'solo' || snapshot.mode === 'online'),
    );

    if (snapshot.screen !== this.lastScreen) {
      this.lastScreen = snapshot.screen;
      this.overlayReady.classList.toggle('hidden', snapshot.screen !== 'ready');
      this.overlayAttract.classList.toggle('hidden', snapshot.screen !== 'attract');
      this.overlayResults.classList.toggle('hidden', snapshot.screen !== 'results');
      if (snapshot.screen === 'attract' && this.kioskMode) {
        this.setDrawerOpen(true);
      } else if (snapshot.screen === 'countdown' || snapshot.screen === 'playing') {
        this.setDrawerOpen(false);
      }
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
    if (!this.kioskMode || this.net.getRole() !== 'offline') return;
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
