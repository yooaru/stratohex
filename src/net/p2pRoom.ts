import type Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import type {
  ArenaEvent,
  ArenaSnapshot,
  BotAppearance,
  PlayerInputState,
  StageId,
} from '../engine/types';

export type NetRole = 'offline' | 'host' | 'guest';

export type NetStatus = 'idle' | 'hosting' | 'connecting' | 'connected' | 'error';

export interface GuestHello {
  name: string;
  appearance: BotAppearance;
}

type NetMessage =
  | { kind: 'hello'; guest: GuestHello }
  | { kind: 'input'; input: PlayerInputState }
  | { kind: 'snapshot'; snapshot: ArenaSnapshot }
  | { kind: 'event'; event: ArenaEvent }
  | { kind: 'stage_preview'; stage: StageId }
  | { kind: 'ping'; ts: number }
  | { kind: 'pong'; ts: number };

const PEER_PREFIX = 'stratohex-room-';

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export function sanitizeRoomCode(raw: string | null | undefined): string {
  return (raw ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export interface P2PRoomCallbacks {
  onStatusChange: (status: NetStatus, detail: string) => void;
  onPingUpdate: (pingMs: number | null) => void;
  onGuestJoined?: (guest: GuestHello) => void;
  onRemoteSnapshot?: (snapshot: ArenaSnapshot) => void;
  onRemoteEvent?: (event: ArenaEvent) => void;
  onStagePreview?: (stage: StageId) => void;
}

export class P2PRoomManager {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private role: NetRole = 'offline';
  private status: NetStatus = 'idle';
  private roomCode = '';
  private pingMs: number | null = null;
  private pingTimer: number | null = null;
  private connectGen = 0;

  private remoteInput: PlayerInputState = {
    moveX: 0,
    moveZ: 0,
    jumpPressed: false,
    dashPressed: false,
  };
  private lastGuestHello: GuestHello | null = null;
  private lastSnapshotSentAt = 0;
  private lastInputSentAt = 0;

  constructor(private callbacks: P2PRoomCallbacks) {}

  public getRole(): NetRole {
    return this.role;
  }

  public getStatus(): NetStatus {
    return this.status;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public getPingMs(): number | null {
    return this.pingMs;
  }

  public getGuestHello(): GuestHello | null {
    return this.lastGuestHello;
  }

  public isConnected(): boolean {
    return this.status === 'connected' && Boolean(this.conn?.open);
  }

  private setStatus(status: NetStatus, detail: string): void {
    this.status = status;
    this.callbacks.onStatusChange(status, detail);
  }

  public hostRoom(customCode?: string): void {
    this.disconnect();
    const gen = ++this.connectGen;
    this.role = 'host';
    this.roomCode = sanitizeRoomCode(customCode) || generateRoomCode();
    this.setStatus('hosting', `Opening room ${this.roomCode}...`);

    void import('peerjs')
      .then(({ default: PeerCtor }) => {
        if (gen !== this.connectGen || this.role !== 'host') return;
        const peer = new PeerCtor(`${PEER_PREFIX}${this.roomCode}`);
        this.peer = peer;

        peer.on('open', () => {
          this.setStatus('hosting', `Room ${this.roomCode} ready — waiting for P2 to join`);
        });

        peer.on('connection', (conn) => {
          if (this.conn && this.conn.open) {
            conn.close();
            return;
          }
          this.attachConnection(conn);
        });

        peer.on('error', (err) => {
          this.setStatus('error', `Room error: ${err.type || err.message}`);
        });
      })
      .catch((err) => {
        if (gen !== this.connectGen) return;
        this.setStatus('error', `WebRTC init failed: ${String(err)}`);
      });
  }

  public joinRoom(code: string, guestHello: GuestHello): void {
    const cleanCode = sanitizeRoomCode(code);
    if (!cleanCode) {
      this.setStatus('error', 'Enter a 4-letter Room Code first');
      return;
    }

    this.disconnect();
    const gen = ++this.connectGen;
    this.role = 'guest';
    this.roomCode = cleanCode;
    this.lastGuestHello = guestHello;
    this.setStatus('connecting', `Connecting to room ${cleanCode}...`);

    void import('peerjs')
      .then(({ default: PeerCtor }) => {
        if (gen !== this.connectGen || this.role !== 'guest') return;
        const peer = new PeerCtor();
        this.peer = peer;

        peer.on('open', () => {
          const conn = peer.connect(`${PEER_PREFIX}${cleanCode}`, { reliable: true });
          this.attachConnection(conn, guestHello);
        });

        peer.on('error', (err) => {
          this.setStatus('error', `Could not join ${cleanCode}: ${err.type || err.message}`);
        });
      })
      .catch((err) => {
        if (gen !== this.connectGen) return;
        this.setStatus('error', `WebRTC join failed: ${String(err)}`);
      });
  }

  private attachConnection(conn: DataConnection, helloToSend?: GuestHello): void {
    this.conn = conn;

    conn.on('open', () => {
      this.setStatus(
        'connected',
        this.role === 'host'
          ? `P2 connected to room ${this.roomCode}! Ready to drop!`
          : `Connected to Host (${this.roomCode})! Waiting for Host to start...`,
      );
      if (helloToSend) {
        this.send({ kind: 'hello', guest: helloToSend });
      }
      this.startPingLoop();
    });

    conn.on('data', (raw) => {
      const msg = raw as NetMessage;
      if (!msg || typeof msg !== 'object') return;
      switch (msg.kind) {
        case 'hello':
          this.lastGuestHello = msg.guest;
          this.callbacks.onGuestJoined?.(msg.guest);
          break;
        case 'input':
          this.remoteInput.moveX = msg.input.moveX;
          this.remoteInput.moveZ = msg.input.moveZ;
          if (msg.input.jumpPressed) this.remoteInput.jumpPressed = true;
          if (msg.input.dashPressed) this.remoteInput.dashPressed = true;
          break;
        case 'snapshot':
          this.callbacks.onRemoteSnapshot?.(msg.snapshot);
          break;
        case 'event':
          this.callbacks.onRemoteEvent?.(msg.event);
          break;
        case 'stage_preview':
          this.callbacks.onStagePreview?.(msg.stage);
          break;
        case 'ping':
          this.send({ kind: 'pong', ts: msg.ts });
          break;
        case 'pong': {
          const rtt = Math.max(1, Math.round(performance.now() - msg.ts));
          this.pingMs = rtt;
          this.callbacks.onPingUpdate(rtt);
          break;
        }
      }
    });

    conn.on('close', () => {
      this.stopPingLoop();
      this.pingMs = null;
      this.callbacks.onPingUpdate(null);
      if (this.role === 'host') {
        this.lastGuestHello = null;
        this.setStatus('hosting', `P2 left — Room ${this.roomCode} waiting for new player`);
      } else {
        this.setStatus('error', 'Host disconnected');
      }
    });

    conn.on('error', () => {
      this.setStatus('error', 'Connection interrupted');
    });
  }

  private send(msg: NetMessage): void {
    if (!this.conn || !this.conn.open) return;
    try {
      this.conn.send(msg);
    } catch {
      // Ignore transient send error
    }
  }

  public broadcastSnapshot(snapshot: ArenaSnapshot, nowMs: number, force = false): void {
    if (this.role !== 'host' || !this.isConnected()) return;
    if (!force && nowMs - this.lastSnapshotSentAt < 45) return;
    this.lastSnapshotSentAt = nowMs;
    this.send({ kind: 'snapshot', snapshot });
  }

  public broadcastEvent(event: ArenaEvent): void {
    if (this.role !== 'host' || !this.isConnected()) return;
    this.send({ kind: 'event', event });
  }

  public broadcastStagePreview(stage: StageId): void {
    if (this.role !== 'host' || !this.isConnected()) return;
    this.send({ kind: 'stage_preview', stage });
  }

  public sendGuestInput(input: PlayerInputState, nowMs: number): void {
    if (this.role !== 'guest' || !this.isConnected()) return;
    const urgent = input.jumpPressed || input.dashPressed;
    if (!urgent && nowMs - this.lastInputSentAt < 33) return;
    this.lastInputSentAt = nowMs;
    this.send({ kind: 'input', input });
  }

  public pollRemoteInput(): PlayerInputState {
    const out: PlayerInputState = { ...this.remoteInput };
    this.remoteInput.jumpPressed = false;
    this.remoteInput.dashPressed = false;
    return out;
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.send({ kind: 'ping', ts: performance.now() });
    this.pingTimer = window.setInterval(() => {
      this.send({ kind: 'ping', ts: performance.now() });
    }, 1000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public disconnect(): void {
    this.connectGen += 1;
    this.stopPingLoop();
    try {
      this.conn?.close();
    } catch {
      // ignore
    }
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.conn = null;
    this.peer = null;
    this.role = 'offline';
    this.roomCode = '';
    this.pingMs = null;
    this.lastGuestHello = null;
    this.callbacks.onPingUpdate(null);
    this.setStatus('idle', 'Offline');
  }
}
