const { GoogleGenerativeAI } = require('@google/generative-ai');

let genAI = null;

function getClient() {
  if (!genAI) {
    genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  }
  return genAI;
}

/**
 * Generate a random word for Fast Typing / Hangman games.
 * Uses Gemini to pick a creative, readable word appropriate for the game.
 * Falls back to a static word list if API fails.
 */
async function generateGameWord(gameType = 'fasttyping') {
  try {
    const model = getClient().getGenerativeModel({ model: 'gemini-1.5-flash' });
    const prompt = gameType === 'hangman'
      ? 'Give me exactly ONE English word (5-9 letters) suitable for a hangman game. It should be a common noun or adjective. Reply with ONLY the single word in UPPERCASE, nothing else.'
      : 'Give me exactly ONE English word (4-8 letters) that is easy to type quickly. It should be a common word. Reply with ONLY the single word in UPPERCASE, nothing else.';

    const result = await model.generateContent(prompt);
    const word = result.response.text().trim().replace(/[^A-Z]/g, '');
    if (word.length >= 3) return word;
  } catch (e) {
    console.error('[Gemini] generateGameWord error:', e.message);
  }
  // Fallback word lists
  const fastWords = ['STORM', 'BRAVE', 'QUICK', 'FLAME', 'FROST', 'GHOST', 'LIGHT', 'SPARK', 'BLAZE', 'CRISP'];
  const hangWords = ['BALLOON', 'CRYSTAL', 'DOLPHIN', 'EMPEROR', 'FANTASY', 'GLACIER', 'HARMONY', 'ISLAND', 'JOURNEY', 'KINGDOM'];
  const list = gameType === 'hangman' ? hangWords : fastWords;
  return list[Math.floor(Math.random() * list.length)];
}

/**
 * Generate a motivational quote for the leaderboard or daily report.
 */
async function generateQuote() {
  try {
    const model = getClient().getGenerativeModel({ model: 'gemini-1.5-flash' });
    const prompt = 'Write a short motivational quote (max 12 words) about chat, conversation, or community. No author credit. Just the quote text.';
    const result = await model.generateContent(prompt);
    return result.response.text().trim().replace(/^"|"$/g, '');
  } catch (e) {
    console.error('[Gemini] generateQuote error:', e.message);
  }
  const fallback = [
    'Every message builds the community.',
    'Words connect worlds.',
    'Keep typing, keep growing.',
    'Your voice matters here.',
    'Chat brings us together.',
  ];
  return fallback[Math.floor(Math.random() * fallback.length)];
}

/**
 * Generate a group conversation summary.
 */
async function generateRecap(messages) {
  try {
    const model = getClient().getGenerativeModel({ model: 'gemini-1.5-flash' });
    const content = messages.slice(-60).map(m => `${m.name}: ${m.text}`).join('\n');
    const prompt = `Summarize the following Telegram group conversation in 3-5 bullet points (plain text, no markdown, no emojis):\n\n${content}`;
    const result = await model.generateContent(prompt);
    return result.response.text().trim();
  } catch (e) {
    console.error('[Gemini] generateRecap error:', e.message);
    return 'Could not generate recap at this time.';
  }
}

module.exports = { generateGameWord, generateQuote, generateRecap };
