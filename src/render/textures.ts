import * as THREE from 'three';

export type BotExpression = 'normal' | 'blink' | 'dash' | 'fall' | 'win' | 'shield';

export interface ProceduralTexturePack {
  hexTopMap: THREE.CanvasTexture;
  hexTopRoughness: THREE.CanvasTexture;
  hexTopBump: THREE.CanvasTexture;
  hexCrackEmissive: THREE.CanvasTexture;
  bouncePadMap: THREE.CanvasTexture;
  bouncePadEmissive: THREE.CanvasTexture;
  botArmorRoughness: THREE.CanvasTexture;
  botArmorBump: THREE.CanvasTexture;
  shadowBlob: THREE.CanvasTexture;
  faces: Record<BotExpression, THREE.CanvasTexture>;
}

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function traceHex(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rotation = 0,
): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + rotation;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function buildHexPbrMaps(): {
  map: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const S = 512;
  const C = S / 2;

  // 1. Albedo map (neutral high-value luminance so material.color tints cleanly with depth)
  const [cColor, ctx] = makeCanvas(S);
  const bgGrad = ctx.createRadialGradient(C, C, 24, C, C, 250);
  bgGrad.addColorStop(0, '#f4f8fc');
  bgGrad.addColorStop(0.55, '#dce7f2');
  bgGrad.addColorStop(0.84, '#b8cadc');
  bgGrad.addColorStop(1, '#8ea6bf');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, S, S);

  // Subtle aerospace diagonal micro-weave inside center pad
  ctx.save();
  traceHex(ctx, C, C, 184, 0);
  ctx.clip();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.065)';
  ctx.lineWidth = 2;
  for (let i = -S; i < S * 2; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - S, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();
  }
  ctx.restore();

  // Outer machined chamfer border
  traceHex(ctx, C, C, 214, 0);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Recessed groove trench
  traceHex(ctx, C, C, 192, 0);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.36)';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Inner bright energy channel outline
  traceHex(ctx, C, C, 180, 0);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Central machined core octagon/hex hub
  traceHex(ctx, C, C, 72, Math.PI / 6);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 6 precision spokes + corner micro-fastener rivets
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    const x1 = C + Math.cos(a) * 82;
    const y1 = C + Math.sin(a) * 82;
    const x2 = C + Math.cos(a) * 176;
    const y2 = C + Math.sin(a) * 176;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Specular highlight next to spoke
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1 + 2, y1 + 2);
    ctx.lineTo(x2 + 2, y2 + 2);
    ctx.stroke();

    // Vertex bolt socket
    const rx = C + Math.cos(a) * 158;
    const ry = C + Math.sin(a) * 158;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(rx - 1.5, ry - 1.5, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Roughness map (darker = glossier, lighter = matte)
  const [cRough, rCtx] = makeCanvas(S);
  rCtx.fillStyle = '#707070'; // Satin metallic outer collar
  rCtx.fillRect(0, 0, S, S);
  traceHex(rCtx, C, C, 184, 0);
  rCtx.fillStyle = '#9c9c9c'; // Matte composite grip center
  rCtx.fill();
  traceHex(rCtx, C, C, 212, 0);
  rCtx.strokeStyle = '#383838'; // Glossy chamfer bevel
  rCtx.lineWidth = 14;
  rCtx.stroke();
  traceHex(rCtx, C, C, 72, Math.PI / 6);
  rCtx.fillStyle = '#484848'; // Polished core plate
  rCtx.fill();

  // 3. Bump map (higher value = raised, lower = recessed groove)
  const [cBump, bCtx] = makeCanvas(S);
  bCtx.fillStyle = '#b4b4b4';
  bCtx.fillRect(0, 0, S, S);
  traceHex(bCtx, C, C, 214, 0);
  bCtx.strokeStyle = '#efefef';
  bCtx.lineWidth = 16;
  bCtx.stroke();
  traceHex(bCtx, C, C, 192, 0);
  bCtx.strokeStyle = '#262626';
  bCtx.lineWidth = 8;
  bCtx.stroke();
  traceHex(bCtx, C, C, 72, Math.PI / 6);
  bCtx.strokeStyle = '#3c3c3c';
  bCtx.lineWidth = 6;
  bCtx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    bCtx.strokeStyle = '#484848';
    bCtx.lineWidth = 5;
    bCtx.beginPath();
    bCtx.moveTo(C + Math.cos(a) * 82, C + Math.sin(a) * 82);
    bCtx.lineTo(C + Math.cos(a) * 176, C + Math.sin(a) * 176);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughness = new THREE.CanvasTexture(cRough);
  roughness.anisotropy = 4;

  const bump = new THREE.CanvasTexture(cBump);
  bump.anisotropy = 4;

  return { map, roughness, bump };
}

function buildCrackEmissiveMap(): THREE.CanvasTexture {
  const S = 512;
  const C = S / 2;
  const [canvas, ctx] = makeCanvas(S);

  // Pure black base (non-emissive) so ONLY fracture fissures + hot core glow!
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, S, S);

  // Hot unstable perimeter & center glow
  const coreGlow = ctx.createRadialGradient(C, C, 4, C, C, 195);
  coreGlow.addColorStop(0, 'rgba(255, 240, 190, 0.95)');
  coreGlow.addColorStop(0.22, 'rgba(255, 115, 30, 0.65)');
  coreGlow.addColorStop(0.55, 'rgba(244, 42, 78, 0.25)');
  coreGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = coreGlow;
  ctx.fillRect(0, 0, S, S);

  // Glowing outer hex warning rim
  traceHex(ctx, C, C, 192, 0);
  ctx.strokeStyle = 'rgba(255, 90, 40, 0.72)';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Jagged branching tectonic fractures (outer orange aura + inner incandescent white core)
  const paths: Array<Array<[number, number]>> = [
    [[C, C], [295, 210], [342, 178], [412, 116], [468, 92]],
    [[C, C], [212, 208], [166, 168], [108, 122], [58, 90]],
    [[C, C], [308, 286], [362, 344], [420, 412]],
    [[C, C], [214, 308], [156, 358], [94, 422]],
    [[C, C], [250, 184], [268, 122], [254, 42]],
    [[C, C], [266, 336], [244, 402], [262, 474]],
    [[342, 178], [398, 214], [462, 224]],
    [[166, 168], [112, 214], [52, 232]],
    [[214, 308], [148, 296], [84, 314]],
    [[308, 286], [378, 296], [446, 322]],
  ];

  const drawPaths = (stroke: string, width: number, blur: number) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = stroke;
    ctx.shadowBlur = blur;
    for (const path of paths) {
      ctx.beginPath();
      path.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    }
    ctx.restore();
  };

  drawPaths('#ff2e4c', 18, 22);
  drawPaths('#ff8a1e', 9, 10);
  drawPaths('#fff7d6', 3.5, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildBouncePadMaps(): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const S = 512;
  const C = S / 2;

  const [cMap, ctx] = makeCanvas(S);
  const g = ctx.createRadialGradient(C, C, 12, C, C, 240);
  g.addColorStop(0, '#d1fae5');
  g.addColorStop(0.4, '#10b981');
  g.addColorStop(0.75, '#065f46');
  g.addColorStop(1, '#042f2e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // Outer machined hex collar
  traceHex(ctx, C, C, 206, 0);
  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Concentric repulsor coils
  [148, 104, 58].forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(C, C, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx === 2 ? '#ffffff' : '#a7f3d0';
    ctx.lineWidth = idx === 0 ? 12 : 8;
    ctx.stroke();
  });

  // Updraft chevron symbols around center
  ctx.strokeStyle = '#ecfdf5';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const yy = C + 36 - i * 32;
    ctx.beginPath();
    ctx.moveTo(C - 34, yy + 14);
    ctx.lineTo(C, yy - 12);
    ctx.lineTo(C + 34, yy + 14);
    ctx.stroke();
  }

  const [cEm, eCtx] = makeCanvas(S);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, S, S);
  const eg = eCtx.createRadialGradient(C, C, 10, C, C, 175);
  eg.addColorStop(0, '#ecfdf5');
  eg.addColorStop(0.45, '#10b981');
  eg.addColorStop(1, '#000000');
  eCtx.fillStyle = eg;
  eCtx.fillRect(0, 0, S, S);

  [148, 104].forEach((r) => {
    eCtx.beginPath();
    eCtx.arc(C, C, r, 0, Math.PI * 2);
    eCtx.strokeStyle = '#6ee7b7';
    eCtx.lineWidth = 10;
    eCtx.stroke();
  });

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissive = new THREE.CanvasTexture(cEm);
  emissive.colorSpace = THREE.SRGBColorSpace;
  return { map, emissive };
}

function buildBotArmorMaps(): { roughness: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 256;
  const [cR, rCtx] = makeCanvas(S);
  rCtx.fillStyle = '#505050';
  rCtx.fillRect(0, 0, S, S);
  // Subtle micro horizontal seam bands for vinyl/ceramic panel texture
  rCtx.fillStyle = '#888888';
  rCtx.fillRect(0, 96, S, 5);
  rCtx.fillRect(0, 168, S, 4);

  const [cB, bCtx] = makeCanvas(S);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 96, S, 4);
  bCtx.fillRect(0, 168, S, 3);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 100, S, 2);

  const roughness = new THREE.CanvasTexture(cR);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  const bump = new THREE.CanvasTexture(cB);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { roughness, bump };
}

function buildShadowBlob(): THREE.CanvasTexture {
  const S = 128;
  const C = S / 2;
  const [canvas, ctx] = makeCanvas(S);
  const g = ctx.createRadialGradient(C, C, 6, C, C, C);
  g.addColorStop(0, 'rgba(3, 8, 18, 0.72)');
  g.addColorStop(0.5, 'rgba(3, 8, 18, 0.36)');
  g.addColorStop(0.82, 'rgba(3, 8, 18, 0.08)');
  g.addColorStop(1, 'rgba(3, 8, 18, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFaceTexture(expression: BotExpression): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const [canvas, ctx] = makeCanvas(W, H);

  // Glossy obsidian OLED visor glass background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#071122');
  bg.addColorStop(0.5, '#030812');
  bg.addColorStop(1, '#09162b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal OLED micro-scanlines
  ctx.fillStyle = 'rgba(56, 189, 248, 0.045)';
  for (let y = 0; y < H; y += 4) {
    ctx.fillRect(0, y, W, 1);
  }

  // Glossy top-left visor glass reflection streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.beginPath();
  ctx.moveTo(16, 10);
  ctx.lineTo(132, 10);
  ctx.lineTo(104, 34);
  ctx.lineTo(10, 34);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawGlowEye = (cx: number, cy: number, rx: number, ry: number, color = '#7dd3fc') => {
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(cx - rx, cy - ry, rx * 2, ry * 2, Math.min(rx, ry));
    ctx.fill();

    // Inner white core
    ctx.shadowBlur = 4;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(cx - rx * 0.72, cy - ry * 0.72, rx * 1.44, ry * 1.44, Math.min(rx, ry) * 0.7);
    ctx.fill();

    // Cute specular glint dot
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.arc(cx - rx * 0.28, cy - ry * 0.34, 4.5, 0, Math.PI * 2);
    ctx.fill();
  };

  if (expression === 'normal') {
    drawGlowEye(82, 66, 22, 27, '#38bdf8');
    drawGlowEye(174, 66, 22, 27, '#38bdf8');
  } else if (expression === 'blink') {
    ctx.strokeStyle = '#7dd3fc';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(82, 74, 22, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(174, 74, 22, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (expression === 'dash') {
    // Fierce kinetic slanted esports eyes
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#fef08a';
    // Left angled eye
    ctx.beginPath();
    ctx.moveTo(52, 48);
    ctx.lineTo(108, 62);
    ctx.lineTo(100, 86);
    ctx.lineTo(54, 78);
    ctx.closePath();
    ctx.fill();
    // Right angled eye
    ctx.beginPath();
    ctx.moveTo(204, 48);
    ctx.lineTo(148, 62);
    ctx.lineTo(156, 86);
    ctx.lineTo(202, 78);
    ctx.closePath();
    ctx.fill();
  } else if (expression === 'fall') {
    // Wide surprised O_O rings
    ctx.shadowColor = '#fb7185';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#fda4af';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(82, 66, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(174, 66, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(82, 66, 7, 0, Math.PI * 2);
    ctx.arc(174, 66, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'win') {
    // Joyful ^ ^ happy arcs
    ctx.shadowColor = '#34d399';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(58, 78);
    ctx.quadraticCurveTo(82, 38, 106, 78);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(150, 78);
    ctx.quadraticCurveTo(174, 38, 198, 78);
    ctx.stroke();
  } else if (expression === 'shield') {
    // Tactical glowing visor bar
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.roundRect(42, 54, 172, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(54, 60, 148, 12, 6);
    ctx.fill();
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTextures(): ProceduralTexturePack {
  const hex = buildHexPbrMaps();
  const hexCrackEmissive = buildCrackEmissiveMap();
  const bounce = buildBouncePadMaps();
  const botArmor = buildBotArmorMaps();
  const shadowBlob = buildShadowBlob();

  const faces: Record<BotExpression, THREE.CanvasTexture> = {
    normal: buildFaceTexture('normal'),
    blink: buildFaceTexture('blink'),
    dash: buildFaceTexture('dash'),
    fall: buildFaceTexture('fall'),
    win: buildFaceTexture('win'),
    shield: buildFaceTexture('shield'),
  };

  return {
    hexTopMap: hex.map,
    hexTopRoughness: hex.roughness,
    hexTopBump: hex.bump,
    hexCrackEmissive,
    bouncePadMap: bounce.map,
    bouncePadEmissive: bounce.emissive,
    botArmorRoughness: botArmor.roughness,
    botArmorBump: botArmor.bump,
    shadowBlob,
    faces,
  };
}
