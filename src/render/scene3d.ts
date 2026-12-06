import * as THREE from 'three';
import {
  DECK_COLORS,
  DECK_HEIGHTS,
  HEX_OUTER_RADIUS,
  HEX_TILE_THICKNESS,
} from '../engine/hexGrid';
import type { ArenaEvent, ArenaSnapshot, CloudBot, HatId, HexTile } from '../engine/types';

interface BotVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  shadowDisc: THREE.Mesh;
  ringDisc: THREE.Mesh;
  dashGlow: THREE.PointLight;
  nameSprite: THREE.Sprite;
  signature: string;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  ageMs: number;
  lifeMs: number;
}

function createNameplateSprite(name: string, colorHex: string, slot: 1 | 2 | null): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  const label = slot ? `P${slot} ${name}` : name;
  ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  const textW = Math.min(220, ctx.measureText(label).width + 26);
  const bx = (256 - textW) / 2;

  ctx.fillStyle = 'rgba(5, 11, 24, 0.82)';
  ctx.beginPath();
  ctx.roundRect(bx, 14, textW, 34, 10);
  ctx.fill();

  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.3, 0.58, 1);
  sprite.position.set(0, 1.9, 0);
  return sprite;
}

function buildHatMesh(hat: HatId, color: THREE.Color, accent: THREE.Color): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.6 });
  const accentMat = new THREE.MeshBasicMaterial({ color: accent });

  switch (hat) {
    case 'antenna': {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 6), darkMat);
      stem.position.y = 1.18;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), accentMat);
      orb.position.y = 1.35;
      g.add(stem, orb);
      break;
    }
    case 'headset': {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.055, 8, 20, Math.PI),
        darkMat,
      );
      band.position.y = 0.82;
      const cupGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.11, 14);
      const cupMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color.clone().multiplyScalar(0.45),
        roughness: 0.2,
        metalness: 0.4,
      });
      const leftCup = new THREE.Mesh(cupGeo, cupMat);
      leftCup.rotation.z = Math.PI / 2;
      leftCup.position.set(-0.45, 0.82, 0);
      const rightCup = new THREE.Mesh(cupGeo, cupMat);
      rightCup.rotation.z = Math.PI / 2;
      rightCup.position.set(0.45, 0.82, 0);

      const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), darkMat);
      mic.rotation.x = Math.PI / 2.2;
      mic.rotation.z = -0.35;
      mic.position.set(-0.28, 0.68, 0.28);
      g.add(band, leftCup, rightCup, mic);
      break;
    }
    case 'crown': {
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.35,
        metalness: 0.8,
        roughness: 0.18,
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.14, 12), goldMat);
      base.position.y = 1.16;
      g.add(base);
      const spikeGeo = new THREE.ConeGeometry(0.075, 0.22, 4);
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5;
        const spike = new THREE.Mesh(spikeGeo, goldMat);
        spike.position.set(Math.cos(a) * 0.22, 1.32, Math.sin(a) * 0.22);
        g.add(spike);
      }
      break;
    }
    case 'cat_ears': {
      const earGeo = new THREE.ConeGeometry(0.14, 0.32, 4);
      const earMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color.clone().multiplyScalar(0.35),
        roughness: 0.25,
      });
      const leftEar = new THREE.Mesh(earGeo, earMat);
      leftEar.position.set(-0.24, 1.16, 0);
      leftEar.rotation.z = 0.28;
      const rightEar = new THREE.Mesh(earGeo, earMat);
      rightEar.position.set(0.24, 1.16, 0);
      rightEar.rotation.z = -0.28;
      g.add(leftEar, rightEar);
      break;
    }
    case 'halo': {
      const haloMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 24), haloMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 1.38;
      g.add(halo);
      break;
    }
  }
  return g;
}

export class Scene3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private tileMeshes = new Map<number, THREE.Mesh>();
  private tileMaterials = new Map<number, THREE.MeshStandardMaterial>();
  private tileLayoutKey = '';
  private botVisuals = new Map<string, BotVisual>();
  private shardMeshes = new Map<number, THREE.Mesh>();
  private cloudGroup = new THREE.Group();
  private skyRings: THREE.Mesh[] = [];
  private particles: BurstParticle[] = [];

  private particleGeo = new THREE.OctahedronGeometry(0.16, 0);
  private shardGeo = new THREE.OctahedronGeometry(0.42, 0);
  private shardMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x00aeef,
    emissiveIntensity: 0.9,
    metalness: 0.35,
    roughness: 0.15,
  });

  private camTargetPos = new THREE.Vector3(0, 10, 0);
  private camCurrentPos = new THREE.Vector3(0, 22, 18);
  private camLookAt = new THREE.Vector3(0, 10, 0);
  private shakeMs = 0;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060d1c);
    this.scene.fog = new THREE.FogExp2(0x060d1c, 0.017);

    const width = Math.max(320, container.clientWidth || 900);
    const height = Math.max(320, container.clientHeight || 560);
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 180);
    this.camera.position.copy(this.camCurrentPos);
    this.renderer.setSize(width, height);

    this.setupLights();
    this.setupSkyBackdrop();
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.45);
    key.position.set(14, 28, 16);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x00aeef, 0.85);
    rim.position.set(-16, 10, -14);
    this.scene.add(rim);

    const warmUnder = new THREE.PointLight(0xf59e0b, 1.1, 36);
    warmUnder.position.set(0, -3, 0);
    this.scene.add(warmUnder);
  }

  private setupSkyBackdrop(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      emissive: 0x0b1d3a,
      emissiveIntensity: 0.4,
      roughness: 0.9,
      metalness: 0.05,
      transparent: true,
      opacity: 0.72,
    });
    const puffGeo = new THREE.IcosahedronGeometry(1, 1);

    for (let i = 0; i < 26; i++) {
      const cluster = new THREE.Group();
      const angle = (i / 26) * Math.PI * 2 + (i % 3) * 0.2;
      const dist = 10 + (i % 5) * 6.5;
      const y = -8.5 - (i % 4) * 2.2;
      cluster.position.set(Math.cos(angle) * dist, y, Math.sin(angle) * dist);

      const puffs = 3 + (i % 2);
      for (let p = 0; p < puffs; p++) {
        const mesh = new THREE.Mesh(puffGeo, cloudMat);
        const s = 1.6 + ((i + p) % 3) * 0.9;
        mesh.scale.set(s * 1.45, s * 0.65, s * 1.15);
        mesh.position.set((p - 1) * 1.7, (p % 2) * 0.45, (((p * 7) % 3) - 1) * 0.7);
        cluster.add(mesh);
      }
      this.cloudGroup.add(cluster);
    }
    this.scene.add(this.cloudGroup);

    DECK_HEIGHTS.forEach((h, idx) => {
      const ringGeo = new THREE.TorusGeometry(11.4 + idx * 0.6, 0.06, 8, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(DECK_COLORS[idx]),
        transparent: true,
        opacity: 0.24,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = h;
      this.scene.add(ring);
      this.skyRings.push(ring);
    });
  }

  public resize(width: number, height: number): void {
    const w = Math.max(320, Math.floor(width));
    const h = Math.max(320, Math.floor(height));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public handleEvent(event: ArenaEvent, snapshot: ArenaSnapshot): void {
    if (event.type === 'bump') {
      this.shakeMs = 190;
      const victim = snapshot.bots.find((b) => b.id === event.victimId);
      if (victim) this.spawnBurst(victim.x, victim.y + 0.6, victim.z, 0xfacc15, 12);
    } else if (event.type === 'bounce') {
      this.spawnBurst(event.x, event.y + 0.2, event.z, 0x10b981, 14);
    } else if (event.type === 'shard') {
      this.spawnBurst(event.x, event.y, event.z, 0x38bdf8, 14);
    } else if (event.type === 'dash') {
      const bot = snapshot.bots.find((b) => b.id === event.botId);
      if (bot) this.spawnBurst(bot.x, bot.y + 0.4, bot.z, new THREE.Color(bot.colorHex).getHex(), 8);
    } else if (event.type === 'eliminated') {
      this.shakeMs = 220;
    }
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat.clone());
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 2.6 + Math.random() * 4.2;
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 2.0 + Math.random() * 3.8,
        vz: Math.sin(a) * spd,
        ageMs: 0,
        lifeMs: 420 + Math.random() * 240,
      });
    }
  }

  private ensureTiles(tiles: readonly HexTile[], stageKey: string): void {
    const key = `${stageKey}-${tiles.length}`;
    if (this.tileLayoutKey === key && this.tileMeshes.size === tiles.length) return;
    this.tileLayoutKey = key;

    for (const m of this.tileMeshes.values()) this.scene.remove(m);
    this.tileMeshes.clear();
    this.tileMaterials.clear();

    const hexGeo = new THREE.CylinderGeometry(
      HEX_OUTER_RADIUS * 0.96,
      HEX_OUTER_RADIUS * 0.9,
      HEX_TILE_THICKNESS,
      6,
    );
    const rimGeo = new THREE.EdgesGeometry(hexGeo);
    const bounceRingGeo = new THREE.RingGeometry(0.45, 0.72, 6);

    for (const t of tiles) {
      const isBounce = t.kind === 'bounce';
      const baseColor = isBounce ? new THREE.Color(0x10b981) : new THREE.Color(DECK_COLORS[t.deck]);
      const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor.clone().multiplyScalar(isBounce ? 0.65 : 0.18),
        roughness: isBounce ? 0.18 : 0.32,
        metalness: isBounce ? 0.3 : 0.22,
      });
      const mesh = new THREE.Mesh(hexGeo, mat);
      mesh.position.set(t.x, t.y, t.z);

      const rimMat = new THREE.LineBasicMaterial({
        color: isBounce ? 0xa7f3d0 : 0xffffff,
        transparent: true,
        opacity: isBounce ? 0.8 : 0.28,
      });
      mesh.add(new THREE.LineSegments(rimGeo, rimMat));

      if (isBounce) {
        const padRing = new THREE.Mesh(
          bounceRingGeo,
          new THREE.MeshBasicMaterial({ color: 0xa7f3d0, side: THREE.DoubleSide }),
        );
        padRing.rotation.x = -Math.PI / 2;
        padRing.position.y = HEX_TILE_THICKNESS * 0.52;
        mesh.add(padRing);
      }

      this.scene.add(mesh);
      this.tileMeshes.set(t.id, mesh);
      this.tileMaterials.set(t.id, mat);
    }
  }

  private ensureBots(bots: readonly CloudBot[]): void {
    for (const bot of bots) {
      const sig = `${bot.colorHex}|${bot.hat}|${bot.name}|${bot.playerSlot ?? 'ai'}`;
      const existing = this.botVisuals.get(bot.id);
      if (existing && existing.signature === sig) continue;

      if (existing) {
        this.scene.remove(existing.group);
        this.scene.remove(existing.shadowDisc);
        this.scene.remove(existing.ringDisc);
        this.botVisuals.delete(bot.id);
      }

      const group = new THREE.Group();
      const bodyGroup = new THREE.Group();
      const color = new THREE.Color(bot.colorHex);
      const accent = new THREE.Color(bot.accentHex);

      const bodyGeo = new THREE.CapsuleGeometry(0.42, 0.42, 8, 16);
      const bodyMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color.clone().multiplyScalar(0.22),
        roughness: 0.28,
        metalness: 0.18,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.64;
      bodyGroup.add(body);

      const visorMat = new THREE.MeshStandardMaterial({
        color: 0x090f1d,
        roughness: 0.15,
        metalness: 0.65,
      });
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.24), visorMat);
      visor.position.set(0, 0.78, 0.32);
      bodyGroup.add(visor);

      const eyeGeo = new THREE.SphereGeometry(0.065, 8, 8);
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
      leftEye.position.set(-0.13, 0.79, 0.44);
      const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
      rightEye.position.set(0.13, 0.79, 0.44);
      bodyGroup.add(leftEye, rightEye);

      // Custom 3D Hat / Headgear
      bodyGroup.add(buildHatMesh(bot.hat, color, accent));

      // Floating 3D nameplate
      const nameSprite = createNameplateSprite(bot.name, bot.colorHex, bot.playerSlot);
      group.add(nameSprite);

      const ringDisc = new THREE.Mesh(
        new THREE.RingGeometry(0.52, 0.66, 24),
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: bot.isHuman ? 0.92 : 0.42,
        }),
      );
      ringDisc.rotation.x = -Math.PI / 2;

      const shadowDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.48, 20),
        new THREE.MeshBasicMaterial({
          color: 0x020617,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        }),
      );
      shadowDisc.rotation.x = -Math.PI / 2;

      const dashGlow = new THREE.PointLight(color, 0, 5);
      dashGlow.position.set(0, 0.7, 0);
      bodyGroup.add(dashGlow);

      group.add(bodyGroup);
      group.position.set(bot.x, bot.y, bot.z);
      this.scene.add(group);
      this.scene.add(shadowDisc);
      this.scene.add(ringDisc);

      this.botVisuals.set(bot.id, {
        group,
        bodyGroup,
        shadowDisc,
        ringDisc,
        dashGlow,
        nameSprite,
        signature: sig,
      });
    }
  }

  public render(
    snapshot: ArenaSnapshot,
    nowMs: number,
    dtMs: number,
    smoothRemoteLerp = false,
  ): void {
    this.ensureTiles(snapshot.tiles, snapshot.stage);
    this.ensureBots(snapshot.bots);

    const dtSec = Math.min(0.05, dtMs / 1000);

    // 1. Tiles
    for (const t of snapshot.tiles) {
      const mesh = this.tileMeshes.get(t.id);
      const mat = this.tileMaterials.get(t.id);
      if (!mesh || !mat) continue;

      if (t.state === 'gone') {
        mesh.visible = false;
        continue;
      }

      mesh.visible = true;
      if (t.kind === 'bounce') {
        const pulse = 0.55 + 0.35 * Math.sin(nowMs * 0.01 + t.id);
        mesh.position.set(t.x, t.y + Math.sin(nowMs * 0.008 + t.id) * 0.04, t.z);
        mat.color.setHex(0x10b981);
        mat.emissive.setHex(0x10b981).multiplyScalar(pulse);
        continue;
      }

      const baseColor = new THREE.Color(DECK_COLORS[t.deck]);
      if (t.state === 'solid') {
        mesh.position.set(t.x, t.y, t.z);
        mesh.rotation.set(0, 0, 0);
        mat.color.copy(baseColor);
        mat.emissive.copy(baseColor).multiplyScalar(0.18);
      } else if (t.state === 'cracking') {
        const ratio = Math.min(1, t.crackTimerMs / 450);
        const jitter = Math.sin(nowMs * 0.08 + t.id) * 0.06 * ratio;
        mesh.position.set(t.x + jitter, t.y - ratio * 0.06, t.z - jitter);
        mesh.rotation.set(jitter * 0.4, 0, -jitter * 0.4);
        const flash = 0.5 + 0.5 * Math.sin(nowMs * 0.045);
        mat.color.setHex(flash > 0.4 ? 0xff4d6d : 0xffffff);
        mat.emissive.setHex(0xff3b5c).multiplyScalar(0.55 + ratio * 0.45);
      } else if (t.state === 'falling') {
        mesh.position.set(t.x, t.y, t.z);
        const fSec = t.fallTimerMs / 1000;
        mesh.rotation.set(t.rotX * fSec, 0, t.rotZ * fSec);
        mat.color.setHex(0x64748b);
        mat.emissive.setHex(0x1e293b);
      }
    }

    // 2. Bots + smooth interpolation for remote guest rendering
    const lerpAlpha = smoothRemoteLerp ? Math.min(1, dtSec * 18) : 1;
    for (const bot of snapshot.bots) {
      const vis = this.botVisuals.get(bot.id);
      if (!vis) continue;

      vis.group.visible = bot.alive;
      if (!bot.alive) {
        vis.shadowDisc.visible = false;
        vis.ringDisc.visible = false;
        continue;
      }

      if (lerpAlpha >= 1) {
        vis.group.position.set(bot.x, bot.y, bot.z);
      } else {
        vis.group.position.lerp(new THREE.Vector3(bot.x, bot.y, bot.z), lerpAlpha);
      }
      vis.bodyGroup.rotation.y = bot.facingAngle;

      const sy = bot.squashScale;
      const sxz = 1 / Math.sqrt(Math.max(0.5, sy));
      vis.bodyGroup.scale.set(sxz, sy, sxz);
      const speed = Math.hypot(bot.vx, bot.vz);
      vis.bodyGroup.rotation.x = Math.min(0.28, speed * 0.032);
      vis.dashGlow.intensity = bot.dashTimerMs > 0 ? 3.2 : 0;

      if (bot.shadowY !== null) {
        const px = vis.group.position.x;
        const pz = vis.group.position.z;
        const heightGap = Math.max(0, vis.group.position.y - bot.shadowY);
        const shadowScale = Math.max(0.45, 1 - heightGap * 0.09);
        vis.shadowDisc.visible = true;
        vis.shadowDisc.position.set(px, bot.shadowY, pz);
        vis.shadowDisc.scale.setScalar(shadowScale);

        vis.ringDisc.visible = true;
        vis.ringDisc.position.set(px, bot.shadowY + 0.01, pz);
        vis.ringDisc.scale.setScalar(shadowScale);
      } else {
        vis.shadowDisc.visible = false;
        vis.ringDisc.visible = false;
      }
    }

    // 3. Shards
    const activeShardIds = new Set(snapshot.shards.map((s) => s.id));
    for (const [id, mesh] of this.shardMeshes.entries()) {
      if (!activeShardIds.has(id)) {
        this.scene.remove(mesh);
        this.shardMeshes.delete(id);
      }
    }
    for (const s of snapshot.shards) {
      let mesh = this.shardMeshes.get(s.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.shardGeo, this.shardMat);
        this.scene.add(mesh);
        this.shardMeshes.set(s.id, mesh);
      }
      mesh.position.set(s.x, s.y + Math.sin(nowMs * 0.006 + s.id) * 0.18, s.z);
      mesh.rotation.y = nowMs * 0.003 + s.id;
      mesh.rotation.x = Math.sin(nowMs * 0.002) * 0.35;
    }

    // 4. Particles & clouds
    this.cloudGroup.rotation.y += dtSec * 0.035;
    this.skyRings.forEach((ring, i) => {
      ring.rotation.z += dtSec * (i % 2 === 0 ? 0.08 : -0.06);
    });

    const nextParticles: BurstParticle[] = [];
    for (const p of this.particles) {
      p.ageMs += dtMs;
      if (p.ageMs >= p.lifeMs) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
      } else {
        p.vy -= 14 * dtSec;
        p.mesh.position.x += p.vx * dtSec;
        p.mesh.position.y += p.vy * dtSec;
        p.mesh.position.z += p.vz * dtSec;
        p.mesh.rotation.x += 6 * dtSec;
        p.mesh.rotation.y += 6 * dtSec;
        const alpha = 1 - p.ageMs / p.lifeMs;
        p.mesh.scale.setScalar(Math.max(0.05, alpha));
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
        nextParticles.push(p);
      }
    }
    this.particles = nextParticles;

    this.updateCamera(snapshot, nowMs, dtSec);
    this.renderer.render(this.scene, this.camera);
  }

  private updateCamera(snapshot: ArenaSnapshot, nowMs: number, dtSec: number): void {
    const aliveBots = snapshot.bots.filter((b) => b.alive);
    const aliveHumans = aliveBots.filter((b) => b.isHuman);
    const focusGroup = aliveHumans.length > 0 ? aliveHumans : aliveBots;

    let focusX = 0;
    let focusY = DECK_HEIGHTS[0];
    let focusZ = 0;
    if (focusGroup.length > 0) {
      focusX = focusGroup.reduce((s, b) => s + b.x, 0) / focusGroup.length;
      focusY = focusGroup.reduce((s, b) => s + b.y, 0) / focusGroup.length;
      focusZ = focusGroup.reduce((s, b) => s + b.z, 0) / focusGroup.length;
    }

    if (snapshot.screen === 'ready' || snapshot.screen === 'attract') {
      const orbitAngle = nowMs * 0.00038;
      const orbitRadius = 18.0;
      this.camTargetPos.set(
        Math.cos(orbitAngle) * orbitRadius,
        focusY + 10.2,
        Math.sin(orbitAngle) * orbitRadius,
      );
      this.camLookAt.lerp(new THREE.Vector3(0, focusY - 0.5, 0), Math.min(1, dtSec * 3));
    } else {
      this.camTargetPos.set(focusX * 0.25, focusY + 12.2, focusZ * 0.22 + 13.8);
      this.camLookAt.lerp(
        new THREE.Vector3(focusX * 0.35, focusY - 0.6, focusZ * 0.3),
        Math.min(1, dtSec * 5.5),
      );
    }

    this.camCurrentPos.lerp(this.camTargetPos, Math.min(1, dtSec * 4.5));
    this.camera.position.copy(this.camCurrentPos);

    if (this.shakeMs > 0) {
      this.shakeMs = Math.max(0, this.shakeMs - dtSec * 1000);
      const amp = (this.shakeMs / 220) * 0.35;
      this.camera.position.x += Math.sin(nowMs * 0.09) * amp;
      this.camera.position.y += Math.cos(nowMs * 0.11) * amp;
    }

    this.camera.lookAt(this.camLookAt);
  }
}
