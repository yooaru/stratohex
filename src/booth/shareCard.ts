import type { RoundResult } from '../engine/types';

export function downloadVictoryCardPng(result: RoundResult, boothRank: number): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, '#071022');
  bg.addColorStop(0.55, '#0D2144');
  bg.addColorStop(1, '#1A1340');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 630);

  // Decorative hex silhouettes
  ctx.strokeStyle = 'rgba(0, 174, 239, 0.16)';
  ctx.lineWidth = 3;
  const drawHex = (cx: number, cy: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  };
  drawHex(1020, 180, 110);
  drawHex(920, 320, 72);
  drawHex(1080, 360, 56);

  // Frame
  ctx.strokeStyle = '#00AEEF';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, 1144, 574);

  ctx.fillStyle = '#38BDF8';
  ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('CLOUD DROP 3D // 3-DECK HEX SURVIVAL BOOTH', 72, 92);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`SEED: ${result.seed} • ${result.mode.toUpperCase()} MODE`, 780, 92);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '900 68px system-ui, -apple-system, sans-serif';
  ctx.fillText(result.primaryCallsign, 72, 180);

  // Placement + Tier pill
  ctx.fillStyle = result.primaryPlacement === 1 ? 'rgba(250, 204, 21, 0.2)' : 'rgba(0, 174, 239, 0.2)';
  ctx.fillRect(72, 206, 460, 48);
  ctx.strokeStyle = result.primaryPlacement === 1 ? '#FACC15' : '#00AEEF';
  ctx.lineWidth = 2;
  ctx.strokeRect(72, 206, 460, 48);
  ctx.fillStyle = result.primaryPlacement === 1 ? '#FDE047' : '#38BDF8';
  ctx.font = '800 23px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `#${result.primaryPlacement} PLACE  •  ${result.primaryTier}`,
    92,
    238,
  );

  // Score
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('FINAL SCORE', 72, 318);

  ctx.fillStyle = '#00AEEF';
  ctx.font = '900 104px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(result.primaryScore.toLocaleString('en-US'), 72, 420);

  const metrics = [
    { label: 'BOOTH RANK', value: `#${boothRank}` },
    { label: 'SURVIVED', value: `${result.primarySurvivalSec}s` },
    { label: 'SKY SHARDS', value: `${result.primaryShards}` },
    { label: 'KNOCKOUTS', value: `${result.primaryKnockouts}` },
  ];
  metrics.forEach((m, i) => {
    const mx = 72 + i * 270;
    ctx.fillStyle = 'rgba(7, 16, 34, 0.88)';
    ctx.fillRect(mx, 468, 245, 96);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(mx, 468, 245, 96);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(m.label, mx + 18, 498);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 34px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(m.value, mx + 18, 544);
  });

  const link = document.createElement('a');
  link.download = `clouddrop3d-${result.primaryCallsign.toLowerCase()}-${result.primaryScore}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
