import * as THREE from 'three';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export interface ProceduralTexturePack {
  hexCircuit: THREE.CanvasTexture;
  hexCrack: THREE.CanvasTexture;
  bouncePad: THREE.CanvasTexture;
}

export function createProceduralTextures(): ProceduralTexturePack {
  // 1. Cyber Hex Circuit tile top texture (white/gray so material.color tints cleanly)
  const [c1, ctx1] = makeCanvas(256);
  const grad1 = ctx1.createRadialGradient(128, 128, 12, 128, 128, 128);
  grad1.addColorStop(0, '#ffffff');
  grad1.addColorStop(0.65, '#d8e4f0');
  grad1.addColorStop(1, '#8fa7c2');
  ctx1.fillStyle = grad1;
  ctx1.fillRect(0, 0, 256, 256);

  // Subtle concentric tech hex & circuit traces
  ctx1.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx1.lineWidth = 4;
  ctx1.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    const x = 128 + Math.cos(a) * 86;
    const y = 128 + Math.sin(a) * 86;
    if (i === 0) ctx1.moveTo(x, y);
    else ctx1.lineTo(x, y);
  }
  ctx1.closePath();
  ctx1.stroke();

  ctx1.strokeStyle = 'rgba(15, 23, 42, 0.28)';
  ctx1.lineWidth = 3;
  ctx1.beginPath();
  ctx1.arc(128, 128, 42, 0, Math.PI * 2);
  ctx1.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    ctx1.beginPath();
    ctx1.moveTo(128 + Math.cos(a) * 42, 128 + Math.sin(a) * 42);
    ctx1.lineTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
    ctx1.stroke();
  }

  const hexCircuit = new THREE.CanvasTexture(c1);
  hexCircuit.colorSpace = THREE.SRGBColorSpace;

  // 2. Cracking fracture texture
  const [c2, ctx2] = makeCanvas(256);
  ctx2.fillStyle = '#ffe4e6';
  ctx2.fillRect(0, 0, 256, 256);
  ctx2.strokeStyle = '#ff1744';
  ctx2.lineWidth = 7;
  ctx2.lineCap = 'round';
  const rays = [
    [[128, 128], [160, 88], [218, 52]],
    [[128, 128], [86, 94], [36, 62]],
    [[128, 128], [150, 174], [198, 224]],
    [[128, 128], [92, 166], [42, 212]],
    [[128, 128], [128, 54], [142, 16]],
    [[128, 128], [202, 136], [242, 148]],
  ];
  for (const path of rays) {
    ctx2.beginPath();
    path.forEach(([x, y], idx) => (idx === 0 ? ctx2.moveTo(x, y) : ctx2.lineTo(x, y)));
    ctx2.stroke();
  }
  const hexCrack = new THREE.CanvasTexture(c2);
  hexCrack.colorSpace = THREE.SRGBColorSpace;

  // 3. Emerald Bounce Pad launch texture
  const [c3, ctx3] = makeCanvas(256);
  const grad3 = ctx3.createRadialGradient(128, 128, 10, 128, 128, 128);
  grad3.addColorStop(0, '#a7f3d0');
  grad3.addColorStop(0.55, '#10b981');
  grad3.addColorStop(1, '#065f46');
  ctx3.fillStyle = grad3;
  ctx3.fillRect(0, 0, 256, 256);
  ctx3.strokeStyle = '#ecfdf5';
  ctx3.lineWidth = 10;
  ctx3.beginPath();
  ctx3.arc(128, 128, 76, 0, Math.PI * 2);
  ctx3.stroke();
  ctx3.beginPath();
  ctx3.arc(128, 128, 40, 0, Math.PI * 2);
  ctx3.stroke();

  const bouncePad = new THREE.CanvasTexture(c3);
  bouncePad.colorSpace = THREE.SRGBColorSpace;

  return { hexCircuit, hexCrack, bouncePad };
}
