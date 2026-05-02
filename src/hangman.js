const { createCanvas } = require('canvas');
const { ActiveGame } = require('./models');
const { addGameWin, getGameLeaderboard } = require('./stats');
const { generateGameWord } = require('./gemini');

/**
 * Build hangman board image.
 */
function buildHangmanImage(word, guessedLetters, wrongAttempts, maxAttempts) {
  const W = 600, H = 340;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#0d0d0d';
  ctx.fillRect(0, 0, W, H);
  const grd = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 280);
  grd.addColorStop(0, 'rgba(60,10,80,0.4)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);

  // Title
  ctx.fillStyle = '#cc88ff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('\u{1F3AE} HANGMAN', W / 2, 34);

  // Draw gallows
  ctx.strokeStyle = '#888888';
  ctx.lineWidth = 3;
  // Base
  ctx.beginPath(); ctx.moveTo(60, 280); ctx.lineTo(200, 280); ctx.stroke();
  // Pole
  ctx.beginPath(); ctx.moveTo(120, 280); ctx.lineTo(120, 80); ctx.stroke();
  // Top beam
  ctx.beginPath(); ctx.moveTo(120, 80); ctx.lineTo(220, 80); ctx.stroke();
  // Rope
  ctx.beginPath(); ctx.moveTo(220, 80); ctx.lineTo(220, 110); ctx.stroke();

  // Draw hangman parts based on wrongAttempts
  ctx.strokeStyle = '#e74c3c';
  ctx.lineWidth = 3;
  if (wrongAttempts >= 1) { ctx.beginPath(); ctx.arc(220, 126, 16, 0, Math.PI * 2); ctx.stroke(); } // head
  if (wrongAttempts >= 2) { ctx.beginPath(); ctx.moveTo(220, 142); ctx.lineTo(220, 210); ctx.stroke(); } // body
  if (wrongAttempts >= 3) { ctx.beginPath(); ctx.moveTo(220, 160); ctx.lineTo(180, 190); ctx.stroke(); } // left arm
  if (wrongAttempts >= 4) { ctx.beginPath(); ctx.moveTo(220, 160); ctx.lineTo(260, 190); ctx.stroke(); } // right arm
  if (wrongAttempts >= 5) { ctx.beginPath(); ctx.moveTo(220, 210); ctx.lineTo(190, 250); ctx.stroke(); } // left leg
  if (wrongAttempts >= 6) { ctx.beginPath(); ctx.moveTo(220, 210); ctx.lineTo(250, 250); ctx.stroke(); } // right leg

  // Word display
  const letters = word.split('');
  const boxSize = Math.min(38, Math.floor(320 / letters.length) - 4);
  const totalW = letters.length * (boxSize + 6);
  const startX = W / 2 - totalW / 2 + 60;
  const wordY = 180;

  letters.forEach((letter, i) => {
    const x = startX + i * (boxSize + 6);
    const revealed = guessedLetters.includes(letter);
    ctx.strokeStyle = '#aaaaaa';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, wordY, boxSize, boxSize);
    if (revealed) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${boxSize - 8}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(letter, x + boxSize / 2, wordY + boxSize - 6);
    }
  });

  // Guessed letters
  const wrongLetters = guessedLetters.filter(l => !word.includes(l));
  ctx.fillStyle = '#ff6666';
  ctx.font = '14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`Wrong: ${wrongLetters.join(' ') || '-'}`, W / 2 + 60, 260);

  // Attempts left
  ctx.fillStyle = '#aaaaaa';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Attempts left: ${maxAttempts - wrongAttempts}`, W / 2 + 60, 280);

  ctx.fillStyle = '#666666';
  ctx.font = '11px sans-serif';
  ctx.fillText('Reply with a letter or the full word', W / 2 + 60, 310);

  return canvas.toBuffer('image/png');
}

/**
 * Start a new hangman game.
 */
async function startHangman(ctx, chatId, wordOverride = null) {
  await ActiveGame.deleteOne({ chatId });

  const word = wordOverride ? wordOverride.toUpperCase() : await generateGameWord('hangman');
  const group = await require('./models').Group.findOne({ chatId });
  const maxAttempts = group?.hangmanMaxAttempts || 14;

  const img = buildHangmanImage(word, [], 0, maxAttempts);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  const sent = await ctx.replyWithPhoto(
    { source: img },
    { caption: `\u{1F3AE} Hangman started! Guess the ${word.length}-letter word.\n\nReply with a single letter or the full word.\nMax attempts: ${maxAttempts}` }
  );

  await ActiveGame.create({
    chatId,
    gameType: 'hangman',
    word,
    guessedLetters: [],
    wrongAttempts: 0,
    maxAttempts,
    messageId: sent.message_id,
    expiresAt,
  });

  return word;
}

/**
 * Handle a guess in an active hangman game.
 * Returns: { status: 'correct'|'wrong'|'won'|'lost'|'already'|'invalid', ... }
 */
async function handleHangmanGuess(msg, chatId) {
  const game = await ActiveGame.findOne({ chatId, gameType: 'hangman' });
  if (!game) return null;
  if (new Date() > game.expiresAt) {
    await ActiveGame.deleteOne({ chatId });
    return { status: 'expired', word: game.word };
  }

  const raw = (msg.text || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (!raw) return null;

  const user = msg.from;
  const username = user.username || user.first_name || String(user.id);

  // Full word guess
  if (raw.length > 1) {
    if (raw === game.word) {
      await ActiveGame.deleteOne({ chatId });
      await addGameWin(user.id, chatId, user.username || null, user.first_name || '', 'hangman');
      return { status: 'won', word: game.word, username, userId: user.id };
    } else {
      game.wrongAttempts += 1;
      await game.save();
      if (game.wrongAttempts >= game.maxAttempts) {
        await ActiveGame.deleteOne({ chatId });
        return { status: 'lost', word: game.word };
      }
      const img = buildHangmanImage(game.word, game.guessedLetters, game.wrongAttempts, game.maxAttempts);
      return { status: 'wrong_word', image: img, attemptsLeft: game.maxAttempts - game.wrongAttempts };
    }
  }

  // Single letter
  const letter = raw[0];
  if (game.guessedLetters.includes(letter)) {
    return { status: 'already', letter };
  }

  game.guessedLetters.push(letter);
  const correct = game.word.includes(letter);
  if (!correct) game.wrongAttempts += 1;
  await game.save();

  // Check win: all letters revealed
  const allRevealed = game.word.split('').every(l => game.guessedLetters.includes(l));
  if (allRevealed) {
    await ActiveGame.deleteOne({ chatId });
    await addGameWin(user.id, chatId, user.username || null, user.first_name || '', 'hangman');
    return { status: 'won', word: game.word, username, userId: user.id };
  }

  // Check loss
  if (game.wrongAttempts >= game.maxAttempts) {
    await ActiveGame.deleteOne({ chatId });
    return { status: 'lost', word: game.word };
  }

  const img = buildHangmanImage(game.word, game.guessedLetters, game.wrongAttempts, game.maxAttempts);
  return {
    status: correct ? 'correct' : 'wrong',
    letter,
    image: img,
    attemptsLeft: game.maxAttempts - game.wrongAttempts,
    username,
  };
}

async function getHangmanLeaderboard(chatId) {
  const board = await getGameLeaderboard(chatId, 'hangman', 10);
  if (!board.length) return 'No hangman wins yet in this group!';
  let text = '\u{1F3AE} HANGMAN LEADERBOARD\n\n';
  board.forEach((e, i) => {
    text += `${i + 1}. ${e.name} \u2022 ${e.wins} win${e.wins !== 1 ? 's' : ''}\n`;
  });
  return text;
}

module.exports = { startHangman, handleHangmanGuess, getHangmanLeaderboard };
