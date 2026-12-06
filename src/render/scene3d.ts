import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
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
import {
  type BotExpression,
  type ProceduralTexturePack,
  createProceduralTextures,
} from './textures';

interface BotVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftFoot: THREE.Object3D | null;
  rightFoot: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  thrusterFlames: THREE.Mesh[];
  visorMat: THREE.MeshStandardMaterial;
  currentExpression: BotExpression;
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

interface FloatingPopup {
  sprite: THREE.Sprite;
  ageMs: number;
  lifeMs: number;
  startY: number;
}

interface TrailRing {
  mesh: THREE.Mesh;
  ageMs: number;
  lifeMs: number;
}

interface WindStreak {
  mesh: THREE.Mesh;
  speed: number;
  baseX: number;
  baseZ: number;
}

function createFloatingPopupSprite(text: string, colorHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 384, 96);

  ctx.font = '800 38px "Chakra Petch", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(4, 10, 22, 0.9)';
  ctx.strokeText(text, 192, 48);

  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 12;
  ctx.fillStyle = colorHex;
  ctx.fillText(text, 192, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.8, 0.7, 1);
  return sprite;
}

function createBeveledHexGeometry(radius: number, thickness: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const bevelSize = 0.055;
  const innerR = radius - bevelSize;
  // Pointy-top hex in 2D (x, y) -> after rotateX(-PI/2), y becomes -z (pointy along Z)
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const bevelThickness = 0.055;
  const depth = Math.max(0.06, thickness - bevelThickness * 2);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness,
  });

  geo.center();
  geo.rotateX(-Math.PI / 2);

  // Planar top-down UVs rotated 30deg so 2D flat-top canvas hex aligns cleanly with pointy-top 3D hex
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const cos30 = Math.cos(Math.PI / 6);
  const sin30 = Math.sin(Math.PI / 6);
  const invSpan = 1 / (radius * 2.02);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const rx = x * cos30 - z * sin30;
    const rz = x * sin30 + z * cos30;
    uv.setXY(i, rx * invSpan + 0.5, rz * invSpan + 0.5);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createNameplateSprite(name: string, colorHex: string, slot: 1 | 2 | null): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 128);

  const label = slot ? `P${slot} · ${name}` : name;
  ctx.font = '800 34px "Chakra Petch", system-ui, -apple-system, sans-serif';
  const textW = Math.min(440, ctx.measureText(label).width + 58);
  const bx = (512 - textW) / 2;
  const by = 26;
  const bh = 58;

  // Sleek chamfered esports pill
  ctx.save();
  ctx.fillStyle = 'rgba(7, 13, 28, 0.84)';
  ctx.beginPath();
  ctx.moveTo(bx + 12, by);
  ctx.lineTo(bx + textW, by);
  ctx.lineTo(bx + textW - 12, by + bh);
  ctx.lineTo(bx, by + bh);
  ctx.closePath();
  ctx.fill();

  // Subtle top highlight edge
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Left color bar accent
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.moveTo(bx + 12, by);
  ctx.lineTo(bx + 22, by);
  ctx.lineTo(bx + 10, by + bh);
  ctx.lineTo(bx, by + bh);
  ctx.closePath();
  ctx.fill();

  // Small downward pointer triangle
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.moveTo(246, by + bh + 2);
  ctx.lineTo(266, by + bh + 2);
  ctx.lineTo(256, by + bh + 14);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 260, by + bh / 2 + 1);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.5, 0.62, 1);
  sprite.position.set(0, 2.22, 0);
  return sprite;
}

function buildHatMesh(
  hat: HatId,
  chassis: ChassisId,
  color: THREE.Color,
  accent: THREE.Color,
): THREE.Group {
  const g = new THREE.Group();
  const topOffsetY = chassis === 'mech' ? 0.06 : chassis === 'aero' ? 0.04 : 0.0;

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x162033,
    roughness: 0.28,
    metalness: 0.82,
  });
  const ceramicMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.22,
    metalness: 0.14,
    clearcoat: 0.6,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: color,
    emissiveIntensity: 1.6,
    roughness: 0.18,
    toneMapped: false,
  });
  const mainMat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.26,
    metalness: 0.22,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
  });

  switch (hat) {
    case 'antenna': {
      const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.08, 12), titaniumMat);
      mount.position.y = 1.2 + topOffsetY;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.24), ceramicMat);
      fin.position.set(0, 1.37 + topOffsetY, -0.04);
      fin.rotation.x = -0.22;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.28, 0.05), glowMat);
      strip.position.set(0, 1.38 + topOffsetY, 0.05);
      strip.rotation.x = -0.22;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 20), glowMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, 1.56 + topOffsetY, -0.08);
      g.add(mount, fin, strip, halo);
      break;
    }
    case 'headset': {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.055, 10, 28, Math.PI), titaniumMat);
      band.position.y = 0.88 + topOffsetY * 0.5;
      const padBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.43, 0.032, 8, 20, Math.PI * 0.6),
        mainMat,
      );
      padBand.rotation.z = Math.PI * 0.2;
      padBand.position.y = 0.88 + topOffsetY * 0.5;

      const cupGeo = new THREE.CylinderGeometry(0.18, 0.16, 0.13, 18);
      const cushionGeo = new THREE.TorusGeometry(0.16, 0.045, 8, 18);
      const ledRingGeo = new THREE.TorusGeometry(0.12, 0.018, 8, 20);

      for (const side of [-1, 1]) {
        const cup = new THREE.Mesh(cupGeo, titaniumMat);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(side * 0.48, 0.86 + topOffsetY * 0.5, 0);

        const cushion = new THREE.Mesh(cushionGeo, ceramicMat);
        cushion.rotation.y = Math.PI / 2;
        cushion.position.set(side * 0.42, 0.86 + topOffsetY * 0.5, 0);

        const led = new THREE.Mesh(ledRingGeo, glowMat);
        led.rotation.y = Math.PI / 2;
        led.position.set(side * 0.55, 0.86 + topOffsetY * 0.5, 0);

        g.add(cup, cushion, led);
      }

      const micArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), titaniumMat);
      micArm.rotation.x = Math.PI / 2.2;
      micArm.rotation.z = -0.4;
      micArm.position.set(-0.32, 0.72 + topOffsetY * 0.5, 0.26);
      const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), glowMat);
      micTip.position.set(-0.19, 0.68 + topOffsetY * 0.5, 0.41);
      g.add(band, padBand, micArm, micTip);
      break;
    }
    case 'crown': {
      const goldMat = new THREE.MeshPhysicalMaterial({
        color: 0xfacc15,
        emissive: 0xb45309,
        emissiveIntensity: 0.25,
        metalness: 0.88,
        roughness: 0.16,
        clearcoat: 0.5,
      });
      const yBase = 1.24 + topOffsetY;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.14, 16), goldMat);
      band.position.y = yBase;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 8, 24), goldMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = yBase - 0.06;
      g.add(band, rim);

      const spikeGeo = new THREE.ConeGeometry(0.082, 0.25, 4);
      const gemGeo = new THREE.OctahedronGeometry(0.05, 0);
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5 + Math.PI / 2;
        const spike = new THREE.Mesh(spikeGeo, goldMat);
        spike.position.set(Math.cos(a) * 0.26, yBase + 0.16, Math.sin(a) * 0.26);
        spike.rotation.y = -a;
        g.add(spike);

        const gem = new THREE.Mesh(gemGeo, glowMat);
        gem.position.set(Math.cos(a) * 0.305, yBase + 0.01, Math.sin(a) * 0.305);
        g.add(gem);
      }
      break;
    }
    case 'cat_ears': {
      const outerGeo = new THREE.ConeGeometry(0.18, 0.36, 4);
      const innerGeo = new THREE.ConeGeometry(0.1, 0.24, 4);
      for (const side of [-1, 1]) {
        const earGroup = new THREE.Group();
        const outer = new THREE.Mesh(outerGeo, titaniumMat);
        const inner = new THREE.Mesh(innerGeo, glowMat);
        inner.position.set(0, -0.02, 0.06);
        earGroup.add(outer, inner);
        earGroup.position.set(side * 0.27, 1.28 + topOffsetY, 0.03);
        earGroup.rotation.z = -side * 0.26;
        earGroup.rotation.y = Math.PI / 4;
        g.add(earGroup);
      }
      break;
    }
    case 'halo': {
      const yHalo = 1.44 + topOffsetY;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.042, 12, 32), glowMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = yHalo;
      const outer = new THREE.Mesh(
        new THREE.TorusGeometry(0.44, 0.016, 8, 32),
        ceramicMat,
      );
      outer.rotation.x = Math.PI / 2;
      outer.position.y = yHalo;
      g.add(ring, outer);
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i;
        const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), glowMat);
        node.position.set(Math.cos(a) * 0.44, yHalo, Math.sin(a) * 0.44);
        g.add(node);
      }
      break;
    }
    case 'crest': {
      const goldMat = new THREE.MeshPhysicalMaterial({
        color: 0xfacc15,
        emissive: 0xa16207,
        emissiveIntensity: 0.28,
        metalness: 0.86,
        roughness: 0.18,
      });
      const yCrest = 1.26 + topOffsetY;
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.12), titaniumMat);
      mount.position.set(0, yCrest - 0.04, 0.24);
      const bladeGeo = new THREE.BoxGeometry(0.075, 0.46, 0.05);
      for (const side of [-1, 1]) {
        const blade = new THREE.Mesh(bladeGeo, goldMat);
        blade.position.set(side * 0.22, yCrest + 0.16, 0.25);
        blade.rotation.z = -side * 0.62;
        const subBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.04), ceramicMat);
        subBlade.position.set(side * 0.14, yCrest + 0.1, 0.28);
        subBlade.rotation.z = -side * 0.35;
        g.add(blade, subBlade);
      }
      const centerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat);
      centerGem.position.set(0, yCrest + 0.03, 0.3);
      g.add(mount, centerGem);
      break;
    }
    case 'horns': {
      const yHorn = 1.22 + topOffsetY;
      for (const side of [-1, 1]) {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.22, 10), titaniumMat);
        base.position.set(side * 0.27, yHorn, 0.08);
        base.rotation.z = -side * 0.55;
        base.rotation.x = 0.2;

        const band = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 16), glowMat);
        band.position.set(side * 0.33, yHorn + 0.09, 0.11);
        band.rotation.y = side * 0.4;
        band.rotation.x = Math.PI / 2;

        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.28, 10), mainMat);
        tip.position.set(side * 0.38, yHorn + 0.22, 0.14);
        tip.rotation.z = -side * 0.24;
        tip.rotation.x = 0.32;
        g.add(base, band, tip);
      }
      break;
    }
    case 'wings': {
      const yWing = 0.88;
      for (const side of [-1, 1]) {
        const wingGroup = new THREE.Group();
        wingGroup.position.set(side * 0.28, yWing, -0.34);
        wingGroup.rotation.y = side * 0.32;

        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.07), titaniumMat);
        strut.position.set(side * 0.24, 0.08, 0);
        strut.rotation.z = side * 0.24;
        wingGroup.add(strut);

        const feathers = [
          { len: 0.62, y: 0.14, rot: 0.34, mat: ceramicMat },
          { len: 0.52, y: 0.02, rot: 0.18, mat: glowMat },
          { len: 0.4, y: -0.1, rot: 0.04, mat: mainMat },
        ];
        feathers.forEach((f, idx) => {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(f.len, 0.09, 0.03), f.mat);
          blade.position.set(side * (0.28 + idx * 0.02), f.y, -idx * 0.02);
          blade.rotation.z = side * f.rot;
          wingGroup.add(blade);
        });
        g.add(wingGroup);
      }
      break;
    }
  }
  return g;
}

function buildChassisMesh(
  chassis: ChassisId,
  color: THREE.Color,
  accent: THREE.Color,
  textures: ProceduralTexturePack,
): {
  meshGroup: THREE.Group;
  leftFoot: THREE.Object3D | null;
  rightFoot: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  thrusterFlames: THREE.Mesh[];
  visorMat: THREE.MeshStandardMaterial;
} {
  const g = new THREE.Group();
  const thrusterFlames: THREE.Mesh[] = [];

  const armorMat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.34,
    metalness: 0.18,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    roughnessMap: textures.botArmorRoughness,
    bumpMap: textures.botArmorBump,
    bumpScale: 0.015,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x151e30,
    roughness: 0.28,
    metalness: 0.78,
  });
  const ceramicMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.22,
    metalness: 0.12,
    clearcoat: 0.6,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: color,
    emissiveIntensity: 1.55,
    roughness: 0.15,
    toneMapped: false,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.88,
    toneMapped: false,
  });

  const visorMat = new THREE.MeshStandardMaterial({
    map: textures.faces.normal,
    emissiveMap: textures.faces.normal,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.15,
    roughness: 0.08,
    metalness: 0.2,
  });

  let leftFoot: THREE.Object3D | null = null;
  let rightFoot: THREE.Object3D | null = null;
  let leftArm: THREE.Object3D | null = null;
  let rightArm: THREE.Object3D | null = null;

  const addCurvedVisor = (y: number, z: number, radius: number, height: number) => {
    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.012, radius + 0.012, height + 0.06, 20, 1, true, -0.78, 1.56),
      titaniumMat,
    );
    bezel.position.set(0, y, z - radius + 0.09);
    g.add(bezel);

    const screen = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.022, radius + 0.022, height, 20, 1, true, -0.72, 1.44),
      visorMat,
    );
    screen.position.set(0, y, z - radius + 0.095);
    g.add(screen);
  };

  if (chassis === 'mech') {
    const coreTorso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.64), armorMat);
    coreTorso.position.y = 0.82;
    coreTorso.castShadow = true;

    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.2, 8), titaniumMat);
    waist.position.y = 0.42;

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.24, 0.14), ceramicMat);
    chestPlate.position.set(0, 0.58, 0.3);

    const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), glowMat);
    chestCore.position.set(0, 0.58, 0.38);

    const helmetCap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.56), ceramicMat);
    helmetCap.position.set(0, 1.2, -0.02);

    g.add(coreTorso, waist, chestPlate, chestCore, helmetCap);

    for (const side of [-1, 1]) {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.5, 0.88, 0);

      const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.42), ceramicMat);
      pauldron.position.set(0, 0.06, 0);
      pauldron.rotation.z = -side * 0.12;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.32), glowMat);
      trim.position.set(0, 0.18, 0);
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.22), armorMat);
      forearm.position.set(0, -0.18, 0.06);
      const fist = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.18), titaniumMat);
      fist.position.set(0, -0.35, 0.08);
      armPivot.add(pauldron, trim, forearm, fist);
      g.add(armPivot);
      if (side === -1) leftArm = armPivot;
      else rightArm = armPivot;
    }

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.24), titaniumMat);
    pack.position.set(0, 0.82, -0.4);
    g.add(pack);
    for (const side of [-1, 1]) {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.16, 10), ceramicMat);
      nozzle.position.set(side * 0.16, 0.56, -0.42);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 10), flameMat.clone());
      flame.rotation.x = Math.PI;
      flame.position.set(side * 0.16, 0.36, -0.42);
      g.add(nozzle, flame);
      thrusterFlames.push(flame);
    }

    for (const side of [-1, 1]) {
      const foot = new THREE.Group();
      foot.position.set(side * 0.21, 0.18, 0.04);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.36), titaniumMat);
      const toe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.14), ceramicMat);
      toe.position.set(0, -0.03, 0.16);
      const soleGlow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.34), glowMat);
      soleGlow.position.y = -0.12;
      foot.add(boot, toe, soleGlow);
      g.add(foot);
      if (side === -1) leftFoot = foot;
      else rightFoot = foot;
    }

    addCurvedVisor(0.92, 0.33, 0.42, 0.28);
  } else if (chassis === 'aero') {
    const upperShell = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 20), armorMat);
    upperShell.scale.set(1.04, 1.08, 1.06);
    upperShell.position.y = 0.84;
    upperShell.castShadow = true;

    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.055, 10, 28), ceramicMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.y = 0.56;

    const lowerTurbine = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.18, 0.26, 18), titaniumMat);
    lowerTurbine.position.y = 0.42;

    const turbineRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 24), glowMat);
    turbineRing.rotation.x = Math.PI / 2;
    turbineRing.position.y = 0.29;

    const mainFlame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 14), flameMat.clone());
    mainFlame.rotation.x = Math.PI;
    mainFlame.position.y = 0.1;
    thrusterFlames.push(mainFlame);

    g.add(upperShell, collarRing, lowerTurbine, turbineRing, mainFlame);

    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.46, 0.72, -0.06);
      const foil = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.075, 0.38), ceramicMat);
      foil.rotation.z = side * 0.22;
      foil.rotation.y = -side * 0.25;
      const strobe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.34), glowMat);
      strobe.position.set(side * 0.21, side * 0.04, 0.04);
      strobe.rotation.z = side * 0.22;
      wing.add(foil, strobe);
      g.add(wing);

      const pod = new THREE.Group();
      pod.position.set(side * 0.54, 0.54, 0.2);
      const podMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.12, 8, 12), armorMat);
      const podTip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), ceramicMat);
      podTip.position.y = -0.1;
      pod.add(podMesh, podTip);
      g.add(pod);
      if (side === -1) leftArm = pod;
      else rightArm = pod;
    }

    addCurvedVisor(0.88, 0.42, 0.46, 0.27);
  } else {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.43, 24, 20), ceramicMat);
    head.scale.set(1.06, 0.96, 1.02);
    head.position.y = 0.96;
    head.castShadow = true;

    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.445, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.58),
      armorMat,
    );
    hood.scale.set(1.06, 0.98, 1.04);
    hood.position.y = 0.98;
    hood.rotation.x = -0.25;

    const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 8, 20), titaniumMat);
    neckRing.rotation.x = Math.PI / 2;
    neckRing.position.y = 0.62;

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.22, 10, 18), armorMat);
    torso.position.y = 0.44;
    torso.castShadow = true;

    const chestBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 6), glowMat);
    chestBadge.rotation.x = Math.PI / 2;
    chestBadge.position.set(0, 0.48, 0.27);

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 20), ceramicMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.34;

    g.add(head, hood, neckRing, torso, chestBadge, belt);

    const jetpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.18), ceramicMat);
    jetpack.position.set(0, 0.52, -0.31);
    const jetTrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.2), glowMat);
    jetTrim.position.set(0, 0.62, -0.31);
    g.add(jetpack, jetTrim);

    for (const side of [-1, 1]) {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.12, 10), titaniumMat);
      nozzle.position.set(side * 0.11, 0.33, -0.33);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 10), flameMat.clone());
      flame.rotation.x = Math.PI;
      flame.position.set(side * 0.11, 0.18, -0.33);
      g.add(nozzle, flame);
      thrusterFlames.push(flame);
    }

    for (const side of [-1, 1]) {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.35, 0.55, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.18, 6, 10), ceramicMat);
      upper.position.y = -0.12;
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 12), armorMat);
      glove.position.set(0, -0.26, 0.03);
      armPivot.add(upper, glove);
      g.add(armPivot);
      if (side === -1) leftArm = armPivot;
      else rightArm = armPivot;
    }

    for (const side of [-1, 1]) {
      const foot = new THREE.Group();
      foot.position.set(side * 0.16, 0.14, 0.03);
      const sneaker = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.14, 8, 12), ceramicMat);
      sneaker.rotation.x = Math.PI / 2;
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.3), glowMat);
      sole.position.y = -0.09;
      foot.add(sneaker, sole);
      g.add(foot);
      if (side === -1) leftFoot = foot;
      else rightFoot = foot;
    }

    addCurvedVisor(0.95, 0.39, 0.44, 0.28);
  }

  return { meshGroup: g, leftFoot, rightFoot, leftArm, rightArm, thrusterFlames, visorMat };
}

function createPowerUpMesh(kind: PowerUpKind): THREE.Group {
  const g = new THREE.Group();
  const color = kind === 'shield' ? 0x00aeef : kind === 'turbo' ? 0xfacc15 : 0x67e8f9;
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1.45,
    roughness: 0.14,
    metalness: 0.3,
    toneMapped: false,
  });

  if (kind === 'shield') {
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 1), mat));
  } else if (kind === 'turbo') {
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 6), mat);
    core.rotation.z = -0.32;
    g.add(core);
  } else {
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 0), mat));
  }

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.04, 10, 28),
    new THREE.MeshBasicMaterial({ color, toneMapped: false }),
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.02, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 }),
  );
  ring2.rotation.y = Math.PI / 3;
  g.add(ring2);

  return g;
}

function createSkyDomeMesh(): { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform> } {
  const uniforms: Record<string, THREE.IUniform> = {
    uTopColor: { value: new THREE.Color(0x061024) },
    uHorizonColor: { value: new THREE.Color(0x1a4b8c) },
    uBottomColor: { value: new THREE.Color(0x09162e) },
    uSunColor: { value: new THREE.Color(0x7dd3fc) },
    uTime: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunColor;
      uniform float uTime;
      varying vec3 vWorldPos;

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;

        vec3 col = mix(uHorizonColor, uTopColor, smoothstep(-0.02, 0.65, h));
        col = mix(uBottomColor, col, smoothstep(-0.55, 0.04, h));

        float horizonGlow = exp(-abs(h - 0.02) * 7.5);
        col += uSunColor * horizonGlow * 0.28;

        float wave = sin(dir.x * 5.0 + uTime * 0.35) * cos(dir.z * 4.0 - uTime * 0.22);
        float band = smoothstep(0.05, 0.38, h) * (1.0 - smoothstep(0.38, 0.72, h));
        col += uSunColor * max(0.0, wave) * band * 0.12;

        vec3 sunDir = normalize(vec3(0.45, 0.34, -0.82));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += uSunColor * pow(sunAmt, 14.0) * 0.35;
        col += vec3(1.0) * pow(sunAmt, 140.0) * 0.45;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(125, 32, 24), mat);
  return { mesh, uniforms };
}

export class Scene3D {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTexturePack;
  private sharedHexGeo: THREE.BufferGeometry;

  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private skyDomeUniforms!: Record<string, THREE.IUniform>;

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
  private pylonStripMats: THREE.MeshStandardMaterial[] = [];
  private starField!: THREE.Points;

  private particles: BurstParticle[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private popups: FloatingPopup[] = [];
  private trailRings: TrailRing[] = [];
  private windStreaks: WindStreak[] = [];
  private lobbyPedestal = new THREE.Group();
  private lobbyPedestalInner!: THREE.Mesh;
  private lobbyPedestalOuter!: THREE.Mesh;

  private particleGeo = new THREE.OctahedronGeometry(0.15, 0);
  private confettiGeo = new THREE.BoxGeometry(0.18, 0.04, 0.12);
  private shockwaveGeo = new THREE.RingGeometry(0.45, 0.7, 28);
  private trailGeo = new THREE.TorusGeometry(0.42, 0.032, 6, 18);
  private shardGeo = new THREE.OctahedronGeometry(0.4, 0);
  private shardMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x00aeef,
    emissiveIntensity: 1.5,
    metalness: 0.3,
    roughness: 0.12,
    toneMapped: false,
  });
  private meteorGeo = new THREE.DodecahedronGeometry(0.68, 1);
  private meteorMat = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xff2a00,
    emissiveIntensity: 1.6,
    roughness: 0.35,
    toneMapped: false,
  });

  private camTargetPos = new THREE.Vector3(0, 22, 18);
  private camCurrentPos = new THREE.Vector3(0, 22, 18);
  private camLookAt = new THREE.Vector3(0, 10, 0);
  private shakeMs = 0;
  private fovKick = 0;
  private lastTrailEmitMs = 0;
  private lobbyFocusSlot: 1 | 2 = 1;
  private lobbySpinAngle = 0.35;
  private lobbySpinVel = 0;
  private lobbyUserDragged = false;
  private celebrateUntilMs = 0;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.textures = createProceduralTextures();
    this.sharedHexGeo = createBeveledHexGeometry(HEX_OUTER_RADIUS * 0.965, HEX_TILE_THICKNESS);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1730);
    this.scene.fog = new THREE.FogExp2(0x0f2042, 0.011);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = envTex;
      this.scene.environmentIntensity = 0.68;
      pmrem.dispose();
    } catch {
      // Fallback cleanly if PMREM unsupported
    }

    const width = Math.max(320, container.clientWidth || 1280);
    const height = Math.max(320, container.clientHeight || 720);
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 240);
    this.camera.position.copy(this.camCurrentPos);
    this.renderer.setSize(width, height);

    this.setupLights();
    this.setupSkyStadium();
    this.setupPostProcessing(width, height);
  }

  public setLobbyFocusSlot(slot: 1 | 2): void {
    this.lobbyFocusSlot = slot;
  }

  public rotateLobbyBot(deltaX: number): void {
    this.lobbyUserDragged = true;
    this.lobbySpinAngle += deltaX * 0.011;
    this.lobbySpinVel = deltaX * 0.008;
  }

  public triggerLobbyCelebrate(): void {
    this.celebrateUntilMs = performance.now() + 900;
  }

  private setupPostProcessing(width: number, height: number): void {
    try {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.24,
        0.38,
        0.98,
      );
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    } catch {
      this.composer = null;
      this.bloomPass = null;
    }
  }

  private setupLights(): void {
    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x1e2952, 0.92);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xf8fcff, 1.55);
    this.keyLight.position.set(14, 30, 16);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 6;
    this.keyLight.shadow.camera.far = 64;
    const d = 14;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0008;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x00aeef, 1.15);
    this.rimLight.position.set(-16, 16, -16);
    this.scene.add(this.rimLight);

    const underGlow = new THREE.PointLight(0x38bdf8, 0.9, 40);
    underGlow.position.set(0, -4, 0);
    this.scene.add(underGlow);
  }

  private setupSkyStadium(): void {
    const dome = createSkyDomeMesh();
    this.skyDomeUniforms = dome.uniforms;
    this.scene.add(dome.mesh);

    const starCount = 280;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85);
      const rad = 52 + Math.random() * 38;
      starPositions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = rad * Math.cos(phi) + 4;
      starPositions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.36, transparent: true, opacity: 0.65 }),
    );
    this.scene.add(this.starField);

    const pylonBodyMat = new THREE.MeshStandardMaterial({
      color: 0x111a2e,
      roughness: 0.3,
      metalness: 0.8,
    });
    const pylonTrimMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.72,
    });
    const beamGeo = new THREE.ConeGeometry(4.2, 24, 20, 1, true);
    beamGeo.translate(0, -12, 0);

    for (let i = 0; i < 4; i++) {
      const ang = (Math.PI / 2) * i + Math.PI / 4;
      const dist = 16.2;
      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist;

      const pylon = new THREE.Group();
      pylon.position.set(px, 4.5, pz);
      pylon.lookAt(0, 4.5, 0);

      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.85, 25, 6), pylonBodyMat);
      const collar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.45, 6), pylonTrimMat);
      collar1.position.y = 6.5;
      const collar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.45, 6), pylonTrimMat);
      collar2.position.y = 0.8;

      const stripMat = new THREE.MeshStandardMaterial({
        color: 0x00aeef,
        emissive: 0x00aeef,
        emissiveIntensity: 1.5,
        toneMapped: false,
      });
      this.pylonStripMats.push(stripMat);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 21, 0.14), stripMat);
      strip.position.z = 0.62;

      const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 24), stripMat);
      emitterRing.rotation.x = Math.PI / 2;
      emitterRing.position.y = 12.6;

      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), stripMat);
      beacon.position.y = 13.4;

      pylon.add(tower, collar1, collar2, strip, emitterRing, beacon);
      this.scene.add(pylon);

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x00aeef,
        transparent: true,
        opacity: 0.045,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(px, 17.5, pz);
      beam.lookAt(0, 6, 0);
      beam.rotateX(Math.PI / 2);
      this.scene.add(beam);
      this.spotlightBeams.push(beam);
    }

    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0x3b6ca8,
      emissive: 0x10284c,
      emissiveIntensity: 0.45,
      roughness: 0.92,
      metalness: 0.02,
      transparent: true,
      opacity: 0.78,
    });
    const puffGeo = new THREE.IcosahedronGeometry(1, 2);

    for (let i = 0; i < 30; i++) {
      const cluster = new THREE.Group();
      const angle = (i / 30) * Math.PI * 2 + (i % 3) * 0.25;
      const dist = 11 + (i % 5) * 7.2;
      const y = -8.5 - (i % 4) * 2.4;
      cluster.position.set(Math.cos(angle) * dist, y, Math.sin(angle) * dist);

      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const mesh = new THREE.Mesh(puffGeo, this.cloudMat);
        const s = 2.0 + ((i + p) % 3) * 1.1;
        mesh.scale.set(s * 1.6, s * 0.52, s * 1.25);
        mesh.position.set((p - 1.2) * 2.1, (p % 2) * 0.55, (((p * 7) % 3) - 1) * 0.9);
        cluster.add(mesh);
      }
      this.cloudGroup.add(cluster);
    }
    this.scene.add(this.cloudGroup);

    DECK_HEIGHTS.forEach((h, idx) => {
      const ringGeo = new THREE.TorusGeometry(12.2 + idx * 0.75, 0.055, 8, 72);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x00aeef,
        transparent: true,
        opacity: 0.22,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = h;
      this.scene.add(ring);
      this.skyRings.push(ring);
    });

    // 6. Rising Stratosphere Wind Streaks around the stadium perimeter
    const streakGeo = new THREE.BoxGeometry(0.045, 2.2, 0.045);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    for (let i = 0; i < 34; i++) {
      const ang = (i / 34) * Math.PI * 2 + (i % 5) * 0.13;
      const rad = 11.2 + (i % 6) * 2.1;
      const bx = Math.cos(ang) * rad;
      const bz = Math.sin(ang) * rad;
      const mesh = new THREE.Mesh(streakGeo, streakMat);
      mesh.position.set(bx, -10 + Math.random() * 28, bz);
      this.scene.add(mesh);
      this.windStreaks.push({
        mesh,
        speed: 2.2 + (i % 5) * 0.85,
        baseX: bx,
        baseZ: bz,
      });
    }

    // 7. Holographic Turntable Pedestal Emitter (visible under showcased bot in Hangar Lobby)
    this.lobbyPedestalInner = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 0.8, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
        toneMapped: false,
      }),
    );
    this.lobbyPedestalInner.rotation.x = -Math.PI / 2;

    this.lobbyPedestalOuter = new THREE.Mesh(
      new THREE.RingGeometry(1.02, 1.07, 6),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        toneMapped: false,
      }),
    );
    this.lobbyPedestalOuter.rotation.x = -Math.PI / 2;
    this.lobbyPedestal.add(this.lobbyPedestalInner, this.lobbyPedestalOuter);
    this.lobbyPedestal.visible = false;
    this.scene.add(this.lobbyPedestal);
  }

  private applyStageTheme(stage: StageId): void {
    if (this.activeStageTheme === stage) return;
    this.activeStageTheme = stage;
    const theme = getStagePreset(stage).theme;

    this.scene.background = new THREE.Color(theme.bgHex);
    this.scene.fog = new THREE.FogExp2(theme.fogHex, 0.011);

    this.skyDomeUniforms.uTopColor.value.setHex(theme.skyTopHex);
    this.skyDomeUniforms.uHorizonColor.value.setHex(theme.skyHorizonHex);
    this.skyDomeUniforms.uBottomColor.value.setHex(theme.skyBottomHex);
    this.skyDomeUniforms.uSunColor.value.setHex(theme.sunHex);

    this.hemiLight.color.setHex(theme.ambientSkyHex);
    this.hemiLight.groundColor.setHex(theme.ambientGroundHex);
    this.keyLight.color.setHex(theme.keyLightHex);
    this.rimLight.color.setHex(theme.rimLightHex);

    this.cloudMat.color.setHex(theme.cloudHex);
    this.cloudMat.emissive.setHex(theme.cloudEmissiveHex);

    for (const m of this.pylonStripMats) {
      m.color.setHex(theme.beamHex);
      m.emissive.setHex(theme.beamHex);
    }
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
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }
  }

  public handleEvent(event: ArenaEvent, snapshot: ArenaSnapshot): void {
    if (event.type === 'bump') {
      this.shakeMs = 210;
      const victim = snapshot.bots.find((b) => b.id === event.victimId);
      const attacker = snapshot.bots.find((b) => b.id === event.attackerId);
      if (attacker?.isHuman || victim?.isHuman) this.fovKick = Math.max(this.fovKick, 3.2);
      if (victim) {
        this.spawnBurst(victim.x, victim.y + 0.6, victim.z, 0xfacc15, 14);
        this.spawnShockwave(victim.x, victim.y + 0.15, victim.z, 0xfacc15, 2.8);
        this.spawnPopup(
          victim.x,
          victim.y + 1.8,
          victim.z,
          event.reflected ? 'DEFLECTED!' : 'BUMP!',
          event.reflected ? '#38BDF8' : '#FACC15',
        );
      }
    } else if (event.type === 'land') {
      this.spawnShockwave(event.x, event.y + 0.05, event.z, 0x38bdf8, 1.4);
    } else if (event.type === 'bounce') {
      const bot = snapshot.bots.find((b) => b.id === event.botId);
      if (bot?.isHuman) this.fovKick = Math.max(this.fovKick, 4.8);
      this.spawnBurst(event.x, event.y + 0.2, event.z, 0x10b981, 16);
      this.spawnShockwave(event.x, event.y + 0.08, event.z, 0x10b981, 3.0);
      this.spawnPopup(event.x, event.y + 1.6, event.z, 'UPDRAFT!', '#34D399');
    } else if (event.type === 'shard') {
      this.spawnBurst(event.x, event.y, event.z, 0x7dd3fc, 14);
      this.spawnPopup(event.x, event.y + 1.2, event.z, '+250 SHARD', '#7DD3FC');
    } else if (event.type === 'powerup') {
      const hex = event.kind === 'shield' ? 0x00aeef : event.kind === 'turbo' ? 0xfacc15 : 0x67e8f9;
      const css = event.kind === 'shield' ? '#38BDF8' : event.kind === 'turbo' ? '#FACC15' : '#67E8F9';
      const label = event.kind === 'shield' ? 'SHIELD +120' : event.kind === 'turbo' ? 'TURBO +120' : 'CRYO +120';
      this.spawnBurst(event.x, event.y, event.z, hex, 16);
      this.spawnShockwave(event.x, event.y - 0.4, event.z, hex, 2.6);
      this.spawnPopup(event.x, event.y + 1.3, event.z, label, css);
    } else if (event.type === 'meteor_impact') {
      this.shakeMs = 260;
      this.spawnBurst(event.x, event.y + 0.3, event.z, 0xff5a1f, 22);
      this.spawnShockwave(event.x, event.y + 0.1, event.z, 0xff3b5c, 4.2);
    } else if (event.type === 'dash') {
      const bot = snapshot.bots.find((b) => b.id === event.botId);
      if (bot) {
        if (bot.isHuman) this.fovKick = Math.max(this.fovKick, 4.2);
        this.spawnBurst(bot.x, bot.y + 0.4, bot.z, new THREE.Color(bot.colorHex).getHex(), 9);
      }
    } else if (event.type === 'eliminated') {
      this.shakeMs = 220;
      if (event.killerId) {
        const killer = snapshot.bots.find((b) => b.id === event.killerId);
        if (killer) {
          this.spawnPopup(killer.x, killer.y + 2.1, killer.z, '+300 KO!', '#FACC15');
        }
      }
    } else if (event.type === 'round_end') {
      const winner = snapshot.bots.find((b) => b.name === event.result.winnerName) ?? snapshot.bots[0];
      if (winner) {
        this.spawnConfetti(winner.x, winner.y + 2.2, winner.z);
      }
    }
  }

  private spawnPopup(x: number, y: number, z: number, text: string, colorHex: string): void {
    const sprite = createFloatingPopupSprite(text, colorHex);
    sprite.position.set(x, y, z);
    this.scene.add(sprite);
    this.popups.push({ sprite, ageMs: 0, lifeMs: 920, startY: y });
  }

  private spawnTrailRing(x: number, y: number, z: number, facingAngle: number, colorHex: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.trailGeo, mat);
    mesh.position.set(x, y + 0.65, z);
    mesh.rotation.y = facingAngle;
    this.scene.add(mesh);
    this.trailRings.push({ mesh, ageMs: 0, lifeMs: 260 });
  }

  private spawnConfetti(x: number, y: number, z: number): void {
    const palette = [0x00aeef, 0xfacc15, 0xec4899, 0x10b981, 0xf8fafc, 0xa855f7];
    for (let i = 0; i < 48; i++) {
      const col = palette[i % palette.length];
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 5.2;
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 5.5 + Math.random() * 5.5,
        vz: Math.sin(a) * spd,
        ageMs: 0,
        lifeMs: 1400 + Math.random() * 700,
      });
    }
  }

  private spawnShockwave(x: number, y: number, z: number, colorHex: number, maxScale: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, ageMs: 0, lifeMs: 360, maxScale });
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 1,
      toneMapped: false,
    });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat.clone());
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 2.6 + Math.random() * 4.2;
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 2.2 + Math.random() * 3.8,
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
    for (const mat of this.tileMaterials.values()) mat.dispose();
    this.tileMeshes.clear();
    this.tileMaterials.clear();

    const deckColors = getStagePreset(stage).theme.deckColors;

    for (const t of tiles) {
      const isBounce = t.kind === 'bounce';
      const baseColor = isBounce ? new THREE.Color(0x10b981) : new THREE.Color(deckColors[t.deck]);
      const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        map: isBounce ? this.textures.bouncePadMap : this.textures.hexTopMap,
        roughnessMap: isBounce ? null : this.textures.hexTopRoughness,
        bumpMap: isBounce ? null : this.textures.hexTopBump,
        bumpScale: isBounce ? 0 : 0.025,
        emissive: isBounce ? new THREE.Color(0x34d399) : baseColor.clone().multiplyScalar(0.14),
        emissiveMap: isBounce ? this.textures.bouncePadEmissive : null,
        emissiveIntensity: isBounce ? 1.35 : 0.45,
        roughness: isBounce ? 0.22 : 0.42,
        metalness: isBounce ? 0.25 : 0.34,
        transparent: false,
        opacity: 1,
      });

      const mesh = new THREE.Mesh(this.sharedHexGeo, mat);
      mesh.position.set(t.x, t.y, t.z);
      mesh.receiveShadow = true;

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

      const { meshGroup, leftFoot, rightFoot, leftArm, rightArm, thrusterFlames, visorMat } =
        buildChassisMesh(bot.chassis, color, accent, this.textures);
      bodyGroup.add(meshGroup);
      bodyGroup.add(buildHatMesh(bot.hat, bot.chassis, color, accent));

      const shieldBubble = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.92, 2),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.24,
          wireframe: true,
          toneMapped: false,
        }),
      );
      shieldBubble.position.y = 0.82;
      shieldBubble.visible = false;
      bodyGroup.add(shieldBubble);

      const turboRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.7, 0.045, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, toneMapped: false }),
      );
      turboRing.rotation.x = Math.PI / 2;
      turboRing.position.y = 0.54;
      turboRing.visible = false;
      bodyGroup.add(turboRing);

      const cryoRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.7, 0.045, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9, toneMapped: false }),
      );
      cryoRing.rotation.x = Math.PI / 2;
      cryoRing.position.y = 0.24;
      cryoRing.visible = false;
      bodyGroup.add(cryoRing);

      const nameSprite = createNameplateSprite(bot.name, bot.colorHex, bot.playerSlot);
      group.add(nameSprite);

      const ringDisc = new THREE.Mesh(
        new THREE.RingGeometry(0.56, 0.68, 32),
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: bot.isHuman ? 0.92 : 0.35,
          toneMapped: false,
        }),
      );
      ringDisc.rotation.x = -Math.PI / 2;

      const shadowDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(1.25, 1.25),
        new THREE.MeshBasicMaterial({
          map: this.textures.shadowBlob,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
      );
      shadowDisc.rotation.x = -Math.PI / 2;

      const dashGlow = new THREE.PointLight(color, 0, 5.5);
      dashGlow.position.set(0, 0.75, 0);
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
        leftArm,
        rightArm,
        thrusterFlames,
        visorMat,
        currentExpression: 'normal',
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
    const isLobby = snapshot.screen === 'ready';

    this.skyDomeUniforms.uTime.value = nowMs * 0.001;

    const crackMax = getStagePreset(snapshot.stage).crackMs;
    // Track lowest alive human altitude so upper-deck tiles fade cleanly instead of blocking the player
    const aliveHumans = snapshot.bots.filter((b) => b.alive && b.isHuman);
    const lowestHumanY =
      (snapshot.screen === 'playing' || snapshot.screen === 'countdown') && aliveHumans.length > 0
        ? Math.min(...aliveHumans.map((b) => b.y))
        : DECK_HEIGHTS[0];

    for (const t of snapshot.tiles) {
      const mesh = this.tileMeshes.get(t.id);
      const mat = this.tileMaterials.get(t.id);
      if (!mesh || !mat) continue;

      if (t.state === 'gone') {
        mesh.visible = false;
        continue;
      }

      mesh.visible = true;
      const isBounce = t.kind === 'bounce';
      const occludingUpperDeck = t.baseY > lowestHumanY + 2.4 && t.state !== 'falling';

      if (occludingUpperDeck) {
        if (!mat.transparent) {
          mat.transparent = true;
          mat.depthWrite = false;
          mat.needsUpdate = true;
        }
        mat.opacity = 0.2;
      } else if (mat.transparent) {
        mat.transparent = false;
        mat.depthWrite = true;
        mat.opacity = 1;
        mat.needsUpdate = true;
      }

      if (t.state === 'cracking') {
        const progress = Math.min(1, Math.max(0, 1 - t.crackTimerMs / crackMax));
        const pulse = 0.5 + 0.5 * Math.sin(nowMs * (0.025 + progress * 0.03));
        const jitter = (0.025 + progress * 0.055) * (0.7 + pulse * 0.3);
        mesh.position.set(
          t.x + Math.sin(nowMs * 0.09 + t.id) * jitter,
          t.y - progress * 0.04,
          t.z + Math.cos(nowMs * 0.11 + t.id) * jitter,
        );
        mesh.rotation.set(0, 0, 0);
        mesh.scale.setScalar(1);

        const baseCol = new THREE.Color(isBounce ? 0x10b981 : deckColors[t.deck]);
        mat.color.copy(baseCol).lerp(new THREE.Color(0x161a2b), 0.62 + progress * 0.3);
        mat.map = isBounce ? this.textures.bouncePadMap : this.textures.hexTopMap;
        mat.emissiveMap = this.textures.hexCrackEmissive;
        mat.emissive.setHex(progress > 0.6 ? 0xff3b2f : 0xff7a1a);
        mat.emissiveIntensity = 0.8 + progress * 0.95 + pulse * 0.25;
      } else if (t.state === 'falling') {
        const dropDist = Math.max(0, t.baseY - t.y);
        const fade = Math.max(0, 1 - dropDist / 3.4);
        if (fade <= 0.04) {
          mesh.visible = false;
          continue;
        }
        mesh.position.set(t.x, t.y, t.z);
        mesh.rotation.set(t.rotX, 0, t.rotZ);
        mesh.scale.setScalar(0.18 + fade * 0.82);

        mat.color.setHex(0x1b2234);
        mat.emissiveMap = this.textures.hexCrackEmissive;
        mat.emissive.setHex(0xff3b1f);
        mat.emissiveIntensity = fade * 1.1;
      } else {
        mesh.position.set(t.x, t.y, t.z);
        mesh.rotation.set(0, 0, 0);
        mesh.scale.setScalar(1);

        if (isBounce) {
          const glowPulse = 0.95 + 0.32 * Math.sin(nowMs * 0.008 + t.id);
          mat.color.setHex(0x10b981);
          mat.map = this.textures.bouncePadMap;
          mat.emissiveMap = this.textures.bouncePadEmissive;
          mat.emissive.setHex(0x34d399);
          mat.emissiveIntensity = glowPulse;
        } else {
          const baseCol = new THREE.Color(deckColors[t.deck]);
          mat.color.copy(baseCol);
          mat.map = this.textures.hexTopMap;
          mat.emissiveMap = null;
          mat.emissive.copy(baseCol).multiplyScalar(0.12);
          mat.emissiveIntensity = 0.42;
        }
      }
    }

    for (let i = 0; i < snapshot.bots.length; i++) {
      const bot = snapshot.bots[i];
      const vis = this.botVisuals.get(bot.id);
      if (!vis) continue;

      if (!bot.alive && bot.y < -12) {
        vis.group.visible = false;
        vis.shadowDisc.visible = false;
        vis.ringDisc.visible = false;
        continue;
      }

      vis.group.visible = true;
      vis.nameSprite.visible = !isLobby;

      if (smoothRemoteLerp) {
        vis.group.position.lerp(new THREE.Vector3(bot.x, bot.y, bot.z), Math.min(1, dtSec * 22));
      } else {
        vis.group.position.set(bot.x, bot.y, bot.z);
      }

      const speed = Math.hypot(bot.vx, bot.vz);
      const isFocusedLobbyBot =
        isLobby &&
        ((this.lobbyFocusSlot === 2 && snapshot.mode === 'duel' && bot.playerSlot === 2) ||
          (this.lobbyFocusSlot === 1 && bot.playerSlot === 1));

      if (isFocusedLobbyBot) {
        if (this.lobbyUserDragged) {
          this.lobbySpinAngle += this.lobbySpinVel;
          this.lobbySpinVel *= Math.pow(0.08, dtSec);
          vis.bodyGroup.rotation.y = this.lobbySpinAngle;
        } else {
          const showcaseRot = Math.sin(nowMs * 0.0011) * 0.52 + 0.35;
          this.lobbySpinAngle = showcaseRot;
          vis.bodyGroup.rotation.y = showcaseRot;
        }
        this.lobbyPedestal.visible = true;
        this.lobbyPedestal.position.set(bot.x, bot.y + 0.03, bot.z);
        this.lobbyPedestalInner.rotation.z = nowMs * 0.0012;
        this.lobbyPedestalOuter.rotation.z = -nowMs * 0.0008;
        (this.lobbyPedestalInner.material as THREE.MeshBasicMaterial).color.set(bot.colorHex);
      } else {
        vis.bodyGroup.rotation.y = bot.facingAngle;
      }

      // Emit sleek kinetic dash/turbo trail rings behind fast bots
      if (
        !isLobby &&
        bot.alive &&
        (bot.dashTimerMs > 0 || (bot.turboMs > 0 && speed > 5.5)) &&
        nowMs - this.lastTrailEmitMs > 42
      ) {
        this.lastTrailEmitMs = nowMs;
        this.spawnTrailRing(
          bot.x,
          bot.y,
          bot.z,
          bot.facingAngle,
          bot.turboMs > 0 ? 0xfacc15 : new THREE.Color(bot.colorHex).getHex(),
        );
      }

      const sy = bot.squashScale;
      const sxz = 1 / Math.sqrt(Math.max(0.6, sy));
      let bobY = bot.chassis === 'aero' ? Math.sin(nowMs * 0.006 + i) * 0.1 : 0;
      if (isFocusedLobbyBot && nowMs < this.celebrateUntilMs) {
        const tHop = 1 - (this.celebrateUntilMs - nowMs) / 900;
        bobY += Math.sin(tHop * Math.PI) * 0.45;
      } else if (isLobby) {
        bobY += Math.sin(nowMs * 0.0035 + i) * 0.05;
      }
      vis.bodyGroup.position.y = bobY;
      vis.bodyGroup.scale.set(sxz, sy, sxz);

      const targetPitch = bot.dashTimerMs > 0 ? 0.36 : Math.min(0.18, speed * 0.022);
      vis.bodyGroup.rotation.x = THREE.MathUtils.lerp(
        vis.bodyGroup.rotation.x,
        isLobby ? 0 : targetPitch,
        Math.min(1, dtSec * 12),
      );

      const stride = nowMs * 0.017 + i * 1.4;
      const runAmp = bot.grounded && !isLobby ? Math.min(1, speed / 5.5) : 0;
      if (vis.leftFoot && vis.rightFoot) {
        vis.leftFoot.position.z = 0.04 + Math.sin(stride) * 0.16 * runAmp;
        vis.rightFoot.position.z = 0.04 - Math.sin(stride) * 0.16 * runAmp;
        vis.leftFoot.position.y = 0.14 + Math.max(0, Math.cos(stride)) * 0.09 * runAmp;
        vis.rightFoot.position.y = 0.14 + Math.max(0, -Math.cos(stride)) * 0.09 * runAmp;
      }
      if (vis.leftArm && vis.rightArm) {
        if (isFocusedLobbyBot && nowMs < this.celebrateUntilMs) {
          vis.leftArm.rotation.x = -2.2 + Math.sin(nowMs * 0.028) * 0.35;
          vis.rightArm.rotation.x = -2.2 - Math.sin(nowMs * 0.028) * 0.35;
        } else if (bot.dashTimerMs > 0) {
          vis.leftArm.rotation.x = 0.95;
          vis.rightArm.rotation.x = 0.95;
        } else if (!bot.grounded && !isLobby) {
          vis.leftArm.rotation.x = -0.85;
          vis.rightArm.rotation.x = -0.85;
        } else {
          vis.leftArm.rotation.x = -Math.sin(stride) * 0.65 * runAmp;
          vis.rightArm.rotation.x = Math.sin(stride) * 0.65 * runAmp;
        }
      }

      const flameIntensity =
        bot.dashTimerMs > 0
          ? 2.2
          : !bot.grounded && !isLobby
            ? 1.45
            : bot.chassis === 'aero'
              ? 1.1
              : 0.45 + runAmp * 0.65;
      const flicker = 0.85 + 0.3 * Math.sin(nowMs * 0.05 + i * 3);
      for (const flame of vis.thrusterFlames) {
        flame.scale.set(
          0.75 + flameIntensity * 0.25,
          flameIntensity * flicker,
          0.75 + flameIntensity * 0.25,
        );
        const fMat = flame.material as THREE.MeshBasicMaterial;
        fMat.color.setHex(bot.dashTimerMs > 0 || bot.turboMs > 0 ? 0xfacc15 : 0x7dd3fc);
      }

      let expr: BotExpression = 'normal';
      if (
        (snapshot.screen === 'results' && bot.alive) ||
        (isFocusedLobbyBot && nowMs < this.celebrateUntilMs)
      ) {
        expr = 'win';
      } else if (bot.dashTimerMs > 0) {
        expr = 'dash';
      } else if (bot.vy < -5.2) {
        expr = 'fall';
      } else if (bot.shieldMs > 0) {
        expr = 'shield';
      } else {
        const blinkPhase = (nowMs + i * 900) % 3600;
        if (blinkPhase > 3440) expr = 'blink';
      }
      if (vis.currentExpression !== expr) {
        vis.currentExpression = expr;
        vis.visorMat.map = this.textures.faces[expr];
        vis.visorMat.emissiveMap = this.textures.faces[expr];
        vis.visorMat.needsUpdate = true;
      }

      vis.shieldBubble.visible = bot.shieldMs > 0;
      if (bot.shieldMs > 0) {
        vis.shieldBubble.rotation.y += dtSec * 1.8;
        vis.shieldBubble.rotation.x += dtSec * 0.7;
      }
      vis.turboRing.visible = bot.turboMs > 0;
      if (bot.turboMs > 0) vis.turboRing.rotation.z += dtSec * 5;
      vis.cryoRing.visible = bot.cryoMs > 0;
      if (bot.cryoMs > 0) vis.cryoRing.rotation.z -= dtSec * 3.5;

      vis.dashGlow.intensity = bot.dashTimerMs > 0 ? 4.2 : bot.turboMs > 0 ? 2.2 : 0;

      if (bot.shadowY !== null && bot.alive) {
        vis.shadowDisc.visible = true;
        vis.ringDisc.visible = !isLobby;
        const heightAbove = Math.max(0, bot.y - bot.shadowY);
        const shadowScale = Math.max(0.35, 1 - heightAbove * 0.14);
        vis.shadowDisc.position.set(vis.group.position.x, bot.shadowY + 0.025, vis.group.position.z);
        vis.shadowDisc.scale.setScalar(shadowScale);
        vis.ringDisc.position.set(vis.group.position.x, bot.shadowY + 0.035, vis.group.position.z);
        vis.ringDisc.scale.setScalar(0.96 + 0.05 * Math.sin(nowMs * 0.008));
      } else {
        vis.shadowDisc.visible = false;
        vis.ringDisc.visible = false;
      }
    }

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
      mesh.rotation.x = Math.sin(nowMs * 0.002) * 0.25;
    }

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
          new THREE.RingGeometry(0.45, 0.94, 6),
          new THREE.MeshBasicMaterial({
            color: 0xff3b5c,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
            toneMapped: false,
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
      const pulse = 0.78 + 0.3 * Math.sin(nowMs * 0.028);
      mv.warningRing.scale.setScalar(pulse);
    }

    this.cloudGroup.rotation.y += dtSec * 0.025;
    this.starField.rotation.y += dtSec * 0.006;
    this.skyRings.forEach((ring, i) => {
      ring.rotation.z += dtSec * (i % 2 === 0 ? 0.06 : -0.045);
    });
    this.spotlightBeams.forEach((beam, i) => {
      beam.rotation.z = Math.sin(nowMs * 0.0006 + i * 1.5) * 0.22;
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

    if (!isLobby) {
      this.lobbyPedestal.visible = false;
    }

    // Rising stratosphere wind streaks (accelerate 3x during Low-Gravity Updraft sky event!)
    const windMult = snapshot.activeEvent?.kind === 'low_grav' ? 3.2 : 1.0;
    for (const st of this.windStreaks) {
      st.mesh.position.y += st.speed * windMult * dtSec;
      if (st.mesh.position.y > 22) {
        st.mesh.position.y = -11;
      }
    }

    const nextPopups: FloatingPopup[] = [];
    for (const pop of this.popups) {
      pop.ageMs += dtMs;
      if (pop.ageMs >= pop.lifeMs) {
        this.scene.remove(pop.sprite);
        pop.sprite.material.map?.dispose();
        pop.sprite.material.dispose();
      } else {
        const r = pop.ageMs / pop.lifeMs;
        pop.sprite.position.y = pop.startY + r * 1.45;
        const popScale = r < 0.16 ? 0.65 + (r / 0.16) * 0.45 : 1.1 - r * 0.12;
        pop.sprite.scale.set(2.8 * popScale, 0.7 * popScale, 1);
        pop.sprite.material.opacity = r > 0.65 ? Math.max(0, (1 - r) / 0.35) : 1;
        nextPopups.push(pop);
      }
    }
    this.popups = nextPopups;

    const nextTrails: TrailRing[] = [];
    for (const tr of this.trailRings) {
      tr.ageMs += dtMs;
      if (tr.ageMs >= tr.lifeMs) {
        this.scene.remove(tr.mesh);
        (tr.mesh.material as THREE.Material).dispose();
      } else {
        const r = tr.ageMs / tr.lifeMs;
        tr.mesh.scale.setScalar(1 - r * 0.55);
        (tr.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - r) * 0.65;
        nextTrails.push(tr);
      }
    }
    this.trailRings = nextTrails;

    this.updateCamera(snapshot, nowMs, dtSec);

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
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

    if (snapshot.screen === 'ready') {
      const targetBot =
        (this.lobbyFocusSlot === 2 && snapshot.mode === 'duel'
          ? snapshot.bots.find((b) => b.playerSlot === 2)
          : snapshot.bots.find((b) => b.playerSlot === 1)) ?? snapshot.bots[0];

      const bx = targetBot ? targetBot.x : 0;
      const by = targetBot ? targetBot.y : DECK_HEIGHTS[0];
      const bz = targetBot ? targetBot.z : 0;

      const isWide = this.camera.aspect > 1.05;
      const sway = Math.sin(nowMs * 0.0005) * 0.9;
      const offsetX = isWide ? -1.85 : 0;
      this.camTargetPos.set(bx + offsetX + sway, by + 3.4, bz + 6.4);
      this.camLookAt.lerp(
        new THREE.Vector3(bx + offsetX * 0.78, by + 0.85, bz),
        Math.min(1, dtSec * 5),
      );
    } else if (snapshot.screen === 'attract' || snapshot.screen === 'results') {
      const orbitAngle = nowMs * 0.00042;
      const orbitRadius = snapshot.screen === 'results' ? 14.5 : 17.8;
      this.camTargetPos.set(
        focusX * 0.3 + Math.cos(orbitAngle) * orbitRadius,
        focusY + (snapshot.screen === 'results' ? 7.8 : 9.8),
        focusZ * 0.3 + Math.sin(orbitAngle) * orbitRadius,
      );
      this.camLookAt.lerp(
        new THREE.Vector3(focusX * 0.3, focusY - 0.2, focusZ * 0.3),
        Math.min(1, dtSec * 3.5),
      );
    } else {
      this.camTargetPos.set(focusX * 0.26, focusY + 12.0, focusZ * 0.22 + 13.4);
      this.camLookAt.lerp(
        new THREE.Vector3(focusX * 0.36, focusY - 0.5, focusZ * 0.3),
        Math.min(1, dtSec * 5.8),
      );
    }

    this.camCurrentPos.lerp(this.camTargetPos, Math.min(1, dtSec * 4.8));
    this.camera.position.copy(this.camCurrentPos);

    if (this.fovKick > 0.02) {
      this.fovKick = THREE.MathUtils.lerp(this.fovKick, 0, Math.min(1, dtSec * 6.5));
      this.camera.fov = 44 + this.fovKick;
      this.camera.updateProjectionMatrix();
    } else if (this.camera.fov !== 44) {
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();
    }

    if (this.shakeMs > 0) {
      this.shakeMs = Math.max(0, this.shakeMs - dtSec * 1000);
      const amp = (this.shakeMs / 240) * 0.38;
      this.camera.position.x += Math.sin(nowMs * 0.09) * amp;
      this.camera.position.y += Math.cos(nowMs * 0.11) * amp;
    }

    this.camera.lookAt(this.camLookAt);
  }
}
