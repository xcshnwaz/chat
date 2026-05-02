const { createCanvas } = require('canvas');
const { ActiveGame, Group } = require('./models');
const { addGameWin, getGameLeaderboard } = require('./stats');
const { generateGameWord, generateQuote } = require('./gemini');

/**
 * Generate a Fast Typing challenge image with the word overlaid.
 */
async function buildFastTypingImage(word) {
  const W = 600, H = 220;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#0d0d0d';
  ctx.fillRect(0, 0, W, H);

  // Glow effect
  const grd = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 220);
  grd.addColorStop(0, 'rgba(180,20,20,0.4)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);

  // ChatFight logo text top-left
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('\u{1F4AC} CHATFIGHT', 16, 28);
  ctx.font = '11px sans-serif';
  ctx.fillStyle = '#aaaaaa';
  ctx.fillText('BOT', 16, 44);

  // Word
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${word.length > 8 ? 52 : 68}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(word, W / 2, H / 2 + 22);

  // Underline
  const tw = ctx.measureText(word).width;
  ctx.strokeStyle = '#e74c3c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2 - tw / 2, H / 2 + 34);
  ctx.lineTo(W / 2 + tw / 2, H / 2 + 34);
  ctx.stroke();

  // Footer
  ctx.fillStyle = '#888888';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Type this word first to win!', W / 2, H - 14);

  return canvas.toBuffer('image/png');
}

/**
 * Start a fast typing game in a group.
 */
async function startFastTyping(ctx, chatId) {
  // Remove any existing game
  await ActiveGame.deleteOne({ chatId });

  const word = await generateGameWord('fasttyping');
  const img = await buildFastTypingImage(word);

  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 min

  const sent = await ctx.replyWithPhoto(
    { source: img },
    {
      caption:
        '\u26a1 Be the first to write the word shown in the photo to climb the mini-game leaderboard.\n\n\u23f1 Time remaining: 10 minutes',
    }
  );

  await ActiveGame.create({
    chatId,
    gameType: 'fasttyping',
    word,
    messageId: sent.message_id,
    expiresAt,
  });

  return word;
}

/**
 * Handle a message in a fast-typing game.
 * Returns winner info or null.
 */
async function handleFastTypingGuess(msg, chatId) {
  const game = await ActiveGame.findOne({ chatId, gameType: 'fasttyping' });
  if (!game) return null;
  if (new Date() > game.expiresAt) {
    await ActiveGame.deleteOne({ chatId });
    return null;
  }

  const text = (msg.text || '').trim().toUpperCase();
  if (text === game.word) {
    const elapsed = Math.floor((Date.now() - game.startedAt.getTime()) / 1000);
    const mins = Math.floor(elapsed / 60);
    const secs = elapsed % 60;
    const timeStr = mins > 0 ? `${mins} minute${mins > 1 ? 's' : ''} ${secs} seconds` : `${secs} seconds`;

    await ActiveGame.deleteOne({ chatId });

    const user = msg.from;
    const username = user.username || user.first_name || String(user.id);
    await addGameWin(user.id, chatId, user.username || null, user.first_name || '', 'fasttyping');

    return { username, timeStr, userId: user.id };
  }
  return null;
}

/**
 * Build top-game leaderboard text for fast typing.
 */
async function getFastTypingLeaderboard(chatId) {
  const board = await getGameLeaderboard(chatId, 'fasttyping', 10);
  if (!board.length) return 'No fast typing wins yet in this group!';
  let text = '\u26a1 FAST TYPING LEADERBOARD\n\n';
  board.forEach((e, i) => {
    text += `${i + 1}. ${e.name} \u2022 ${e.wins} win${e.wins !== 1 ? 's' : ''}\n`;
  });
  return text;
}

module.exports = { startFastTyping, handleFastTypingGuess, getFastTypingLeaderboard };
