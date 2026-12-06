import { getStagePreset } from '../engine/customization';
import type { RoundResult } from '../engine/types';

export function downloadVictoryCardPng(result: RoundResult, boothRank: number): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const stage = getStagePreset(result.stage);
  const accent = stage.theme.accentCss;

  // Deep stratosphere broadcast background
  const bg = ctx.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, '#060c1a');
  bg.addColorStop(0.55, '#0c1c3a');
  bg.addColorStop(1, '#111936');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle horizon radial glow
  const glow = ctx.createRadialGradient(980, 160, 20, 980, 160, 440);
  glow.addColorStop(0, `${accent}36`);
  glow.addColorStop(1, 'rgba(6, 12, 26, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1200, 630);

  // Architectural geometric hex cluster on right
  const drawHex = (cx: number, cy: number, r: number, alpha: number, lw = 2.5) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = lw;
    ctx.stroke();
  };
  drawHex(1010, 190, 124, 0.12, 3);
  drawHex(1010, 190, 92, 0.2, 1.5);
  drawHex(875, 315, 72, 0.1, 2);
  drawHex(1065, 355, 58, 0.14, 2);

  // Top broadcast accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1200, 7);

  // Subtle inner hairline frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(32, 32, 1136, 566);

  // Header metadata
  ctx.fillStyle = accent;
  ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`STRATOHEX  //  ${stage.name}`, 72, 86);

  ctx.fillStyle = '#8FA3BF';
  ctx.textAlign = 'right';
  ctx.font = '600 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`SEED ${result.seed}  ·  ${result.mode.toUpperCase()}`, 1128, 86);
  ctx.textAlign = 'left';

  // Player Callsign
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 72px "Chakra Petch", system-ui, -apple-system, sans-serif';
  ctx.fillText(result.primaryCallsign, 72, 178);

  // Placement & Tier tag
  const isWin = result.primaryPlacement === 1;
  ctx.fillStyle = isWin ? 'rgba(250, 204, 21, 0.16)' : 'rgba(0, 174, 239, 0.16)';
  ctx.fillRect(72, 204, 430, 44);
  ctx.fillStyle = isWin ? '#FACC15' : accent;
  ctx.fillRect(72, 204, 5, 44);
  ctx.fillStyle = isWin ? '#FEF08A' : '#E0F2FE';
  ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`#${result.primaryPlacement} PLACE  ·  ${result.primaryTier}`, 94, 233);

  // Hero Score
  ctx.fillStyle = '#8FA3BF';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('FINAL SCORE', 72, 310);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 108px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(result.primaryScore.toLocaleString('en-US'), 72, 412);

  // Metric strip
  const metrics = [
    { label: 'BOOTH RANK', value: `#${boothRank}` },
    { label: 'SURVIVED', value: `${result.primarySurvivalSec}s` },
    { label: 'SKY SHARDS', value: `${result.primaryShards}` },
    { label: 'KNOCKOUTS', value: `${result.primaryKnockouts}` },
  ];
  metrics.forEach((m, i) => {
    const mx = 72 + i * 268;
    ctx.fillStyle = 'rgba(7, 14, 29, 0.85)';
    ctx.fillRect(mx, 464, 248, 98);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(mx, 464, 248, 98);
    ctx.fillStyle = accent;
    ctx.fillRect(mx, 464, 248, 3);

    ctx.fillStyle = '#8FA3BF';
    ctx.font = '700 14px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(m.label, mx + 18, 496);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 34px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(m.value, mx + 18, 542);
  });

  const link = document.createElement('a');
  link.download = `stratohex-${result.primaryCallsign.toLowerCase()}-${result.primaryScore}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
