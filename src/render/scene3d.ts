import * as THREE from 'three';
import { getStagePreset } from '../engine/customization';
import {
  DECK_HEIGHTS,
  HEX_OUTER_RADIUS,
  HEX_TILE_THICKNESS,
} from '../engine/hexGrid';
import type {
  ArenaEvent,
  ArenaSnapshot,
  ChassisId,
  CloudBot,
  HatId,
  HexTile,
  PowerUpKind,
  StageId,
} from '../engine/types';
import { type ProceduralTexturePack, createProceduralTextures } from './textures';

interface BotVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftFoot: THREE.Object3D | null;
  rightFoot: THREE.Object3D | null;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  shieldBubble: THREE.Mesh;
  turboRing: THREE.Mesh;
  cryoRing: THREE.Mesh;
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

interface ShockwaveRing {
  mesh: THREE.Mesh;
  ageMs: number;
  lifeMs: number;
  maxScale: number;
}

interface MeteorVisual {
  rock: THREE.Mesh;
  warningRing: THREE.Mesh;
}

function createNameplateSprite(name: string, colorHex: string, slot: 1 | 2 | null): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  const label = slot ? `P${slot} ${name}` : name;
  ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  const textW = Math.min(224, ctx.measureText(label).width + 26);
  const bx = (256 - textW) / 2;

  ctx.fillStyle = 'rgba(5, 11, 24, 0.84)';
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
  sprite.scale.set(2.35, 0.58, 1);
  sprite.position.set(0, 2.02, 0);
  return sprite;
}

function buildHatMesh(hat: HatId, color: THREE.Color, accent: THREE.Color): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.65 });
  const accentMat = new THREE.MeshBasicMaterial({ color: accent });
  const mainMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color.clone().multiplyScalar(0.4),
    roughness: 0.22,
    metalness: 0.35,
  });

  switch (hat) {
    case 'antenna': {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.28, 6), darkMat);
      stem.position.y = 1.24;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), accentMat);
      orb.position.y = 1.4;
      g.add(stem, orb);
      break;
    }
    case 'headset': {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.055, 8, 20, Math.PI), darkMat);
      band.position.y = 0.86;
      const cupGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.11, 14);
      const leftCup = new THREE.Mesh(cupGeo, mainMat);
      leftCup.rotation.z = Math.PI / 2;
      leftCup.position.set(-0.46, 0.86, 0);
      const rightCup = new THREE.Mesh(cupGeo, mainMat);
      rightCup.rotation.z = Math.PI / 2;
      rightCup.position.set(0.46, 0.86, 0);
      const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), darkMat);
      mic.rotation.x = Math.PI / 2.2;
      mic.rotation.z = -0.35;
      mic.position.set(-0.28, 0.72, 0.28);
      g.add(band, leftCup, rightCup, mic);
      break;
    }
    case 'crown': {
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.38,
        metalness: 0.82,
        roughness: 0.16,
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.14, 12), goldMat);
      base.position.y = 1.22;
      g.add(base);
      const spikeGeo = new THREE.ConeGeometry(0.075, 0.22, 4);
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5;
        const spike = new THREE.Mesh(spikeGeo, goldMat);
        spike.position.set(Math.cos(a) * 0.22, 1.38, Math.sin(a) * 0.22);
        g.add(spike);
      }
      break;
    }
    case 'cat_ears': {
      const earGeo = new THREE.ConeGeometry(0.15, 0.34, 4);
      const leftEar = new THREE.Mesh(earGeo, mainMat);
      leftEar.position.set(-0.24, 1.24, 0);
      leftEar.rotation.z = 0.28;
      const rightEar = new THREE.Mesh(earGeo, mainMat);
      rightEar.position.set(0.24, 1.24, 0);
      rightEar.rotation.z = -0.28;
      g.add(leftEar, rightEar);
      break;
    }
    case 'halo': {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.38, 0.045, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 1.44;
      g.add(halo);
      break;
    }
    case 'crest': {
      const bladeGeo = new THREE.BoxGeometry(0.08, 0.38, 0.62);
      const blade = new THREE.Mesh(bladeGeo, accentMat);
      blade.position.set(0, 1.3, -0.02);
      const vFinL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.06), mainMat);
      vFinL.position.set(-0.18, 1.26, 0.26);
      vFinL.rotation.z = -0.45;
      const vFinR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.06), mainMat);
      vFinR.position.set(0.18, 1.26, 0.26);
      vFinR.rotation.z = 0.45;
      g.add(blade, vFinL, vFinR);
      break;
    }
    case 'horns': {
      const hornGeo = new THREE.ConeGeometry(0.1, 0.42, 6);
      const hornMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      });
      const hL = new THREE.Mesh(hornGeo, hornMat);
      hL.position.set(-0.3, 1.24, 0.04);
      hL.rotation.z = 0.55;
      hL.rotation.x = 0.25;
      const hR = new THREE.Mesh(hornGeo, hornMat);
      hR.position.set(0.3, 1.24, 0.04);
      hR.rotation.z = -0.55;
      hR.rotation.x = 0.25;
      g.add(hL, hR);
      break;
    }
    case 'wings': {
      const wingGeo = new THREE.BoxGeometry(0.54, 0.26, 0.07);
      const wingMat = new THREE.MeshStandardMaterial({
        color: accent,
        emissive: color,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.9,
      });
      const wL = new THREE.Mesh(wingGeo, wingMat);
      wL.position.set(-0.48, 0.85, -0.34);
      wL.rotation.y = 0.42;
      wL.rotation.z = 0.24;
      const wR = new THREE.Mesh(wingGeo, wingMat);
      wR.position.set(0.48, 0.85, -0.34);
      wR.rotation.y = -0.42;
      wR.rotation.z = -0.24;
      g.add(wL, wR);
      break;
    }
  }
  return g;
}

function buildChassisMesh(
  chassis: ChassisId,
  color: THREE.Color,
  accent: THREE.Color,
): {
  meshGroup: THREE.Group;
  leftFoot: THREE.Object3D | null;
  rightFoot: THREE.Object3D | null;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
} {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color.clone().multiplyScalar(0.22),
    roughness: 0.26,
    metalness: 0.22,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x090f1d,
    roughness: 0.15,
    metalness: 0.7,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: color,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  let leftFoot: THREE.Object3D | null = null;
  let rightFoot: THREE.Object3D | null = null;

  if (chassis === 'mech') {
    // Chibi armored mech cube + shoulder pauldrons + back thrusters + blocky feet
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.68), bodyMat);
    torso.position.y = 0.76;
    const shoulderGeo = new THREE.BoxGeometry(0.24, 0.28, 0.48);
    const shL = new THREE.Mesh(shoulderGeo, trimMat);
    shL.position.set(-0.48, 0.92, 0);
    const shR = new THREE.Mesh(shoulderGeo, trimMat);
    shR.position.set(0.48, 0.92, 0);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.22), darkMat);
    pack.position.set(0, 0.76, -0.42);
    g.add(torso, shL, shR, pack);

    const footGeo = new THREE.BoxGeometry(0.24, 0.24, 0.34);
    leftFoot = new THREE.Mesh(footGeo, darkMat);
    leftFoot.position.set(-0.2, 0.16, 0.04);
    rightFoot = new THREE.Mesh(footGeo, darkMat);
    rightFoot.position.set(0.2, 0.16, 0.04);
    g.add(leftFoot, rightFoot);
  } else if (chassis === 'aero') {
    // Hovering Aero Bot with sleek swept side fins & glowing thruster cone
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 16), bodyMat);
    pod.scale.set(1.0, 1.15, 1.05);
    pod.position.y = 0.78;
    const finGeo = new THREE.BoxGeometry(0.42, 0.09, 0.46);
    const fL = new THREE.Mesh(finGeo, trimMat);
    fL.position.set(-0.52, 0.68, -0.06);
    fL.rotation.z = -0.22;
    const fR = new THREE.Mesh(finGeo, trimMat);
    fR.position.set(0.52, 0.68, -0.06);
    fR.rotation.z = 0.22;
    const jet = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.38, 12),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.85 }),
    );
    jet.rotation.x = Math.PI;
    jet.position.y = 0.24;
    g.add(pod, fL, fR, jet);
  } else {
    // Runner: sleek rounded cyber-bot + 2 animated running boots
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 0.38, 8, 16), bodyMat);
    body.position.y = 0.74;
    g.add(body);

    const footGeo = new THREE.CapsuleGeometry(0.12, 0.12, 6, 10);
    leftFoot = new THREE.Mesh(footGeo, darkMat);
    leftFoot.rotation.x = Math.PI / 2;
    leftFoot.position.set(-0.18, 0.14, 0.05);
    rightFoot = new THREE.Mesh(footGeo, darkMat);
    rightFoot.rotation.x = Math.PI / 2;
    rightFoot.position.set(0.18, 0.14, 0.05);
    g.add(leftFoot, rightFoot);
  }

  // Visor & dynamic eyes
  const visorZ = chassis === 'mech' ? 0.33 : 0.34;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.18), darkMat);
  visor.position.set(0, 0.84, visorZ);
  g.add(visor);

  const eyeGeo = new THREE.SphereGeometry(0.068, 10, 10);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.13, 0.85, visorZ + 0.09);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.13, 0.85, visorZ + 0.09);
  g.add(leftEye, rightEye);

  return { meshGroup: g, leftFoot, rightFoot, leftEye, rightEye };
}

function createPowerUpMesh(kind: PowerUpKind): THREE.Group {
  const g = new THREE.Group();
  const color = kind === 'shield' ? 0x00aeef : kind === 'turbo' ? 0xfacc15 : 0x67e8f9;
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.75,
    roughness: 0.18,
    metalness: 0.4,
  });

  if (kind === 'shield') {
    g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), mat));
  } else if (kind === 'turbo') {
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 6), mat);
    core.rotation.z = -0.35;
    g.add(core);
  } else {
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), mat));
  }

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.045, 8, 24),
    new THREE.MeshBasicMaterial({ color }),
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  return g;
}

export class Scene3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTexturePack;

  private tileMeshes = new Map<number, THREE.Mesh>();
  private tileMaterials = new Map<number, THREE.MeshStandardMaterial>();
  private tileLayoutKey = '';
  private activeStageTheme: StageId | null = null;

  private botVisuals = new Map<string, BotVisual>();
  private shardMeshes = new Map<number, THREE.Mesh>();
  private powerUpMeshes = new Map<number, THREE.Group>();
  private meteorVisuals = new Map<number, MeteorVisual>();

  private cloudGroup = new THREE.Group();
  private cloudMat!: THREE.MeshStandardMaterial;
  private skyRings: THREE.Mesh[] = [];
  private spotlightBeams: THREE.Mesh[] = [];
  private pylonStripMats: THREE.MeshBasicMaterial[] = [];
  private starField!: THREE.Points;

  private particles: BurstParticle[] = [];
  private shockwaves: ShockwaveRing[] = [];

  private particleGeo = new THREE.OctahedronGeometry(0.16, 0);
  private shockwaveGeo = new THREE.RingGeometry(0.45, 0.68, 24);
  private shardGeo = new THREE.OctahedronGeometry(0.42, 0);
  private shardMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x00aeef,
    emissiveIntensity: 0.9,
    metalness: 0.35,
    roughness: 0.15,
  });
  private meteorGeo = new THREE.DodecahedronGeometry(0.68, 0);
  private meteorMat = new THREE.MeshStandardMaterial({
    color: 0xff4500,
    emissive: 0xff2a00,
    emissiveIntensity: 1.1,
    roughness: 0.4,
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
    this.renderer.toneMappingExposure = 1.18;
    this.container.appendChild(this.renderer.domElement);

    this.textures = createProceduralTextures();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060d1c);
    this.scene.fog = new THREE.FogExp2(0x060d1c, 0.0155);

    const width = Math.max(320, container.clientWidth || 900);
    const height = Math.max(320, container.clientHeight || 560);
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 200);
    this.camera.position.copy(this.camCurrentPos);
    this.renderer.setSize(width, height);

    this.setupLights();
    this.setupSkyStadium();
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 1.0);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.45);
    key.position.set(14, 28, 16);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x00aeef, 0.9);
    rim.position.set(-16, 12, -14);
    this.scene.add(rim);

    const warmUnder = new THREE.PointLight(0xf59e0b, 1.15, 38);
    warmUnder.position.set(0, -3, 0);
    this.scene.add(warmUnder);
  }

  private setupSkyStadium(): void {
    // 1. Starfield sky dome (350 stars)
    const starCount = 350;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const rad = 55 + Math.random() * 35;
      starPositions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = rad * Math.cos(phi) + 8;
      starPositions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.45, transparent: true, opacity: 0.75 }),
    );
    this.scene.add(this.starField);

    // 2. 4 Tall Cyber Stadium Pylons + Sweeping Spotlight Cones
    const pylonBodyMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.7,
    });
    const beamGeo = new THREE.ConeGeometry(3.8, 22, 16, 1, true);
    beamGeo.translate(0, -11, 0);

    for (let i = 0; i < 4; i++) {
      const ang = (Math.PI / 2) * i + Math.PI / 4;
      const dist = 14.5;
      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist;

      const pylon = new THREE.Group();
      pylon.position.set(px, 4.5, pz);
      pylon.lookAt(0, 4.5, 0);

      const tower = new THREE.Mesh(new THREE.BoxGeometry(1.1, 22, 1.1), pylonBodyMat);
      const stripMat = new THREE.MeshBasicMaterial({ color: 0x00aeef });
      this.pylonStripMats.push(stripMat);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 20, 0.14), stripMat);
      strip.position.z = 0.56;
      const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), stripMat);
      cap.position.y = 11.6;
      pylon.add(tower, strip, cap);
      this.scene.add(pylon);

      // Volumetric translucent spotlight beam from pylon top toward arena
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x00aeef,
        transparent: true,
        opacity: 0.075,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(px, 16.5, pz);
      beam.lookAt(0, 6, 0);
      beam.rotateX(Math.PI / 2);
      this.scene.add(beam);
      this.spotlightBeams.push(beam);
    }

    // 3. Drifting Low-Poly Cloud Sea
    this.cloudMat = new THREE.MeshStandardMaterial({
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
        const mesh = new THREE.Mesh(puffGeo, this.cloudMat);
        const s = 1.6 + ((i + p) % 3) * 0.9;
        mesh.scale.set(s * 1.45, s * 0.65, s * 1.15);
        mesh.position.set((p - 1) * 1.7, (p % 2) * 0.45, (((p * 7) % 3) - 1) * 0.7);
        cluster.add(mesh);
      }
      this.cloudGroup.add(cluster);
    }
    this.scene.add(this.cloudGroup);

    // 4. Altitude Hologram Rings
    DECK_HEIGHTS.forEach((h, idx) => {
      const ringGeo = new THREE.TorusGeometry(11.4 + idx * 0.6, 0.065, 8, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x00aeef,
        transparent: true,
        opacity: 0.25,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = h;
      this.scene.add(ring);
      this.skyRings.push(ring);
    });
  }

  private applyStageTheme(stage: StageId): void {
    if (this.activeStageTheme === stage) return;
    this.activeStageTheme = stage;
    const theme = getStagePreset(stage).theme;
    this.scene.background = new THREE.Color(theme.bgHex);
    this.scene.fog = new THREE.FogExp2(theme.fogHex, 0.0155);
    this.cloudMat.color.setHex(theme.cloudHex);
    this.cloudMat.emissive.setHex(theme.cloudEmissiveHex);

    for (const m of this.pylonStripMats) m.color.setHex(theme.beamHex);
    for (const b of this.spotlightBeams) {
      (b.material as THREE.MeshBasicMaterial).color.setHex(theme.beamHex);
    }
    this.skyRings.forEach((ring, idx) => {
      (ring.material as THREE.MeshBasicMaterial).color.set(theme.deckColors[idx]);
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
      this.shakeMs = 210;
      const victim = snapshot.bots.find((b) => b.id === event.victimId);
      if (victim) {
        this.spawnBurst(victim.x, victim.y + 0.6, victim.z, 0xfacc15, 14);
        this.spawnShockwave(victim.x, victim.y + 0.15, victim.z, 0xfacc15, 2.8);
      }
    } else if (event.type === 'land') {
      this.spawnShockwave(event.x, event.y + 0.05, event.z, 0x38bdf8, 1.5);
    } else if (event.type === 'bounce') {
      this.spawnBurst(event.x, event.y + 0.2, event.z, 0x10b981, 16);
      this.spawnShockwave(event.x, event.y + 0.08, event.z, 0x10b981, 3.0);
    } else if (event.type === 'shard') {
      this.spawnBurst(event.x, event.y, event.z, 0x38bdf8, 14);
    } else if (event.type === 'powerup') {
      const hex = event.kind === 'shield' ? 0x00aeef : event.kind === 'turbo' ? 0xfacc15 : 0x67e8f9;
      this.spawnBurst(event.x, event.y, event.z, hex, 16);
      this.spawnShockwave(event.x, event.y - 0.5, event.z, hex, 2.6);
    } else if (event.type === 'meteor_impact') {
      this.shakeMs = 260;
      this.spawnBurst(event.x, event.y + 0.3, event.z, 0xff4500, 22);
      this.spawnShockwave(event.x, event.y + 0.1, event.z, 0xff3b5c, 4.2);
    } else if (event.type === 'dash') {
      const bot = snapshot.bots.find((b) => b.id === event.botId);
      if (bot) this.spawnBurst(bot.x, bot.y + 0.4, bot.z, new THREE.Color(bot.colorHex).getHex(), 8);
    } else if (event.type === 'eliminated') {
      this.shakeMs = 220;
    }
  }

  private spawnShockwave(x: number, y: number, z: number, colorHex: number, maxScale: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, ageMs: 0, lifeMs: 360, maxScale });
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

  private ensureTiles(tiles: readonly HexTile[], stage: StageId): void {
    const key = `${stage}-${tiles.length}`;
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
    const deckColors = getStagePreset(stage).theme.deckColors;

    for (const t of tiles) {
      const isBounce = t.kind === 'bounce';
      const baseColor = isBounce ? new THREE.Color(0x10b981) : new THREE.Color(deckColors[t.deck]);
      const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        map: isBounce ? this.textures.bouncePad : this.textures.hexCircuit,
        emissive: baseColor.clone().multiplyScalar(isBounce ? 0.55 : 0.16),
        roughness: isBounce ? 0.18 : 0.3,
        metalness: isBounce ? 0.25 : 0.28,
      });
      const mesh = new THREE.Mesh(hexGeo, mat);
      mesh.position.set(t.x, t.y, t.z);

      const rimMat = new THREE.LineBasicMaterial({
        color: isBounce ? 0xa7f3d0 : 0xffffff,
        transparent: true,
        opacity: isBounce ? 0.85 : 0.26,
      });
      mesh.add(new THREE.LineSegments(rimGeo, rimMat));

      this.scene.add(mesh);
      this.tileMeshes.set(t.id, mesh);
      this.tileMaterials.set(t.id, mat);
    }
  }

  private ensureBots(bots: readonly CloudBot[]): void {
    for (const bot of bots) {
      const sig = `${bot.colorHex}|${bot.chassis}|${bot.hat}|${bot.name}|${bot.playerSlot ?? 'ai'}`;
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

      const { meshGroup, leftFoot, rightFoot, leftEye, rightEye } = buildChassisMesh(
        bot.chassis,
        color,
        accent,
      );
      bodyGroup.add(meshGroup);
      bodyGroup.add(buildHatMesh(bot.hat, color, accent));

      // Power-Up Visual Auras
      const shieldBubble = new THREE.Mesh(
        new THREE.SphereGeometry(0.86, 16, 14),
        new THREE.MeshBasicMaterial({
          color: 0x00aeef,
          transparent: true,
          opacity: 0.24,
          wireframe: true,
        }),
      );
      shieldBubble.position.y = 0.78;
      shieldBubble.visible = false;
      bodyGroup.add(shieldBubble);

      const turboRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.05, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
      );
      turboRing.rotation.x = Math.PI / 2;
      turboRing.position.y = 0.52;
      turboRing.visible = false;
      bodyGroup.add(turboRing);

      const cryoRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.05, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9 }),
      );
      cryoRing.rotation.x = Math.PI / 2;
      cryoRing.position.y = 0.25;
      cryoRing.visible = false;
      bodyGroup.add(cryoRing);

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
        leftFoot,
        rightFoot,
        leftEye,
        rightEye,
        shieldBubble,
        turboRing,
        cryoRing,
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
    this.applyStageTheme(snapshot.stage);
    this.ensureTiles(snapshot.tiles, snapshot.stage);
    this.ensureBots(snapshot.bots);

    const dtSec = Math.min(0.05, dtMs / 1000);
    const deckColors = getStagePreset(snapshot.stage).theme.deckColors;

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
        const pulse = 0.45 + 0.35 * Math.sin(nowMs * 0.01 + t.id);
        mesh.position.set(t.x, t.y + Math.sin(nowMs * 0.008 + t.id) * 0.04, t.z);
        mat.color.setHex(0x10b981);
        mat.emissive.setHex(0x10b981).multiplyScalar(pulse);
        continue;
      }

      const baseColor = new THREE.Color(deckColors[t.deck]);
      if (t.state === 'solid') {
        mesh.position.set(t.x, t.y, t.z);
        mesh.rotation.set(0, 0, 0);
        if (mat.map !== this.textures.hexCircuit) {
          mat.map = this.textures.hexCircuit;
          mat.needsUpdate = true;
        }
        mat.color.copy(baseColor);
        mat.emissive.copy(baseColor).multiplyScalar(0.16);
      } else if (t.state === 'cracking') {
        const ratio = Math.min(1, t.crackTimerMs / 450);
        const jitter = Math.sin(nowMs * 0.08 + t.id) * 0.06 * ratio;
        mesh.position.set(t.x + jitter, t.y - ratio * 0.06, t.z - jitter);
        mesh.rotation.set(jitter * 0.4, 0, -jitter * 0.4);
        if (mat.map !== this.textures.hexCrack) {
          mat.map = this.textures.hexCrack;
          mat.needsUpdate = true;
        }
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

    // 2. Bots + foot running cycle + dynamic eye expressions + power-up auras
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
      vis.dashGlow.intensity = bot.dashTimerMs > 0 || bot.turboMs > 0 ? 3.2 : 0;

      // Running foot animation
      if (vis.leftFoot && vis.rightFoot) {
        const stride = bot.grounded && speed > 0.6 ? Math.sin(nowMs * 0.022) * 0.16 : 0;
        vis.leftFoot.position.z = 0.05 + stride;
        vis.rightFoot.position.z = 0.05 - stride;
      }

      // Dynamic Eye Expressions (Normal / Determined Dash / Surprised Falling!)
      const fallingDanger = !bot.grounded && bot.vy < -7 && bot.shadowY === null;
      const hyped = bot.dashTimerMs > 0 || bot.turboMs > 0;
      if (fallingDanger) {
        vis.leftEye.scale.set(1.45, 1.45, 1);
        vis.rightEye.scale.set(1.45, 1.45, 1);
      } else if (hyped) {
        vis.leftEye.scale.set(1.25, 0.55, 1);
        vis.rightEye.scale.set(1.25, 0.55, 1);
      } else {
        vis.leftEye.scale.set(1, 1, 1);
        vis.rightEye.scale.set(1, 1, 1);
      }

      // Power-Up Auras
      vis.shieldBubble.visible = bot.shieldMs > 0;
      if (vis.shieldBubble.visible) vis.shieldBubble.rotation.y = nowMs * 0.0025;
      vis.turboRing.visible = bot.turboMs > 0;
      if (vis.turboRing.visible) vis.turboRing.rotation.z = nowMs * 0.008;
      vis.cryoRing.visible = bot.cryoMs > 0;
      if (vis.cryoRing.visible) vis.cryoRing.rotation.z = -nowMs * 0.006;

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
    }

    // 4. Power-Up Pickups
    const activePuIds = new Set(snapshot.powerUps.map((p) => p.id));
    for (const [id, g] of this.powerUpMeshes.entries()) {
      if (!activePuIds.has(id)) {
        this.scene.remove(g);
        this.powerUpMeshes.delete(id);
      }
    }
    for (const p of snapshot.powerUps) {
      let g = this.powerUpMeshes.get(p.id);
      if (!g) {
        g = createPowerUpMesh(p.kind);
        this.scene.add(g);
        this.powerUpMeshes.set(p.id, g);
      }
      g.position.set(p.x, p.y + Math.sin(nowMs * 0.007 + p.id) * 0.2, p.z);
      g.rotation.y = nowMs * 0.0035 + p.id;
    }

    // 5. Meteors + Crimson Warning Rings
    const activeMeteorIds = new Set(snapshot.meteors.map((m) => m.id));
    for (const [id, mv] of this.meteorVisuals.entries()) {
      if (!activeMeteorIds.has(id)) {
        this.scene.remove(mv.rock);
        this.scene.remove(mv.warningRing);
        this.meteorVisuals.delete(id);
      }
    }
    for (const m of snapshot.meteors) {
      let mv = this.meteorVisuals.get(m.id);
      if (!mv) {
        const rock = new THREE.Mesh(this.meteorGeo, this.meteorMat);
        const warningRing = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.92, 6),
          new THREE.MeshBasicMaterial({
            color: 0xff3b5c,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
          }),
        );
        warningRing.rotation.x = -Math.PI / 2;
        this.scene.add(rock, warningRing);
        mv = { rock, warningRing };
        this.meteorVisuals.set(m.id, mv);
      }
      mv.rock.position.set(m.x, m.y, m.z);
      mv.rock.rotation.x += dtSec * 5;
      mv.rock.rotation.y += dtSec * 4;
      mv.warningRing.position.set(m.x, m.targetY + 0.06, m.z);
      const pulse = 0.75 + 0.35 * Math.sin(nowMs * 0.025);
      mv.warningRing.scale.setScalar(pulse);
    }

    // 6. Ambient stadium motion, particles & 3D shockwaves
    this.cloudGroup.rotation.y += dtSec * 0.035;
    this.starField.rotation.y += dtSec * 0.008;
    this.skyRings.forEach((ring, i) => {
      ring.rotation.z += dtSec * (i % 2 === 0 ? 0.08 : -0.06);
    });
    this.spotlightBeams.forEach((beam, i) => {
      beam.rotation.z = Math.sin(nowMs * 0.0007 + i * 1.5) * 0.25;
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
        const alpha = 1 - p.ageMs / p.lifeMs;
        p.mesh.scale.setScalar(Math.max(0.05, alpha));
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
        nextParticles.push(p);
      }
    }
    this.particles = nextParticles;

    const nextWaves: ShockwaveRing[] = [];
    for (const w of this.shockwaves) {
      w.ageMs += dtMs;
      if (w.ageMs >= w.lifeMs) {
        this.scene.remove(w.mesh);
        (w.mesh.material as THREE.Material).dispose();
      } else {
        const ratio = w.ageMs / w.lifeMs;
        w.mesh.scale.setScalar(0.5 + ratio * w.maxScale);
        (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - ratio) * 0.85;
        nextWaves.push(w);
      }
    }
    this.shockwaves = nextWaves;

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
      const amp = (this.shakeMs / 240) * 0.38;
      this.camera.position.x += Math.sin(nowMs * 0.09) * amp;
      this.camera.position.y += Math.cos(nowMs * 0.11) * amp;
    }

    this.camera.lookAt(this.camLookAt);
  }
}
