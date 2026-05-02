const { createCanvas } = require('canvas');

/**
 * Generate a leaderboard bar-chart image.
 * @param {Array<{name: string, count: number}>} entries  top-10 list
 * @param {string} title  e.g. 'LEADERBOARD'
 * @returns {Buffer}  PNG buffer
 */
function generateLeaderboardImage(entries, title = 'LEADERBOARD') {
  const W = 700, H = 420;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // ── Background ──────────────────────────────────────────────
  ctx.fillStyle = '#1a0a0a';
  ctx.fillRect(0, 0, W, H);

  // Dark-red radial glow
  const grd = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 360);
  grd.addColorStop(0, 'rgba(180,20,20,0.18)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);

  // Decorative circles (left & right, like reference image)
  ctx.strokeStyle = 'rgba(180,40,40,0.35)';
  ctx.lineWidth = 30;
  ctx.beginPath(); ctx.arc(-30, H / 2, 120, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(W + 30, H / 2, 120, 0, Math.PI * 2); ctx.stroke();

  // ── Title ────────────────────────────────────────────────────
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, W / 2, 48);

  if (!entries || entries.length === 0) {
    ctx.fillStyle = '#aaaaaa';
    ctx.font = '20px sans-serif';
    ctx.fillText('No data yet', W / 2, H / 2);
    return canvas.toBuffer('image/png');
  }

  // ── Bars ─────────────────────────────────────────────────────
  const maxVal = entries[0].count || 1;
  const barAreaLeft = 130;
  const barAreaRight = W - 40;
  const barAreaWidth = barAreaRight - barAreaLeft;
  const rowH = 30;
  const startY = 72;
  const gap = 4;

  entries.slice(0, 10).forEach((entry, i) => {
    const y = startY + i * (rowH + gap);
    const barW = Math.max(4, (entry.count / maxVal) * barAreaWidth);

    // Bar gradient (red shades)
    const barGrad = ctx.createLinearGradient(barAreaLeft, 0, barAreaLeft + barW, 0);
    barGrad.addColorStop(0, '#c0392b');
    barGrad.addColorStop(1, '#e74c3c');
    ctx.fillStyle = barGrad;
    ctx.beginPath();
    ctx.roundRect(barAreaLeft, y, barW, rowH - 2, 4);
    ctx.fill();

    // Username label (truncated)
    const nameDisplay = truncate(entry.name, 11);
    ctx.fillStyle = '#dddddd';
    ctx.font = '12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(nameDisplay, barAreaLeft - 6, y + rowH - 9);

    // Count label inside bar
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(entry.count.toLocaleString(), barAreaLeft + barW + 6, y + rowH - 9);
  });

  // ── Bot watermark ────────────────────────────────────────────
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('ChatFight Bot', W - 12, H - 10);

  return canvas.toBuffer('image/png');
}

function truncate(str, max) {
  if (!str) return 'unknown';
  return str.length > max ? str.slice(0, max - 1) + '\u2026' : str;
}

module.exports = { generateLeaderboardImage };
