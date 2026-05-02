require('dotenv').config();
const { Telegraf } = require('telegraf');
const { connectDB } = require('./db');
const {
  handleStart, handleRankings, handleProfile,
  handleSettings, handleTopGame, handleHangmanCmd,
  handleStopHangman, handleRecap, handleMessage,
} = require('./handlers');
const { handleCallback } = require('./callbacks');
const { initCrons } = require('./crons');
const { createServer } = require('./server');

// ── Validate required env vars ─────────────────────────────────
const required = ['BOT_TOKEN', 'MONGODB_URI', 'GEMINI_API_KEY'];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`[Config] Missing required env var: ${key}`);
    process.exit(1);
  }
}

async function main() {
  // 1. Connect to MongoDB
  await connectDB();

  // 2. Create bot
  const bot = new Telegraf(process.env.BOT_TOKEN);

  // 3. Commands
  bot.start(handleStart);
  bot.command('rankings', (ctx) => handleRankings(ctx, 'overall'));
  bot.command('profile', handleProfile);
  bot.command('settings', handleSettings);
  bot.command('topgame', handleTopGame);
  bot.command('hangman', handleHangmanCmd);
  bot.command('stophangman', handleStopHangman);
  bot.command('recap', handleRecap);

  // /rankings shortcut aliases
  bot.command('rank', (ctx) => handleRankings(ctx, 'overall'));
  bot.command('top', (ctx) => handleRankings(ctx, 'overall'));
  bot.command('today', (ctx) => handleRankings(ctx, 'today'));
  bot.command('week', (ctx) => handleRankings(ctx, 'week'));

  // 4. Callback queries
  bot.on('callback_query', handleCallback);

  // 5. Message counter + game handler (all messages in groups)
  bot.on('message', handleMessage);

  // 6. Error handling
  bot.catch((err, ctx) => {
    console.error(`[Bot] Error for ${ctx.updateType}:`, err.message);
  });

  // 7. Start Express server (for Render health check)
  const PORT = parseInt(process.env.PORT || '3000', 10);
  const app = createServer(bot);
  app.listen(PORT, () => {
    console.log(`[Server] Express server listening on port ${PORT}`);
  });

  // 8. Init cron jobs
  initCrons(bot);

  // 9. Launch bot
  await bot.launch();
  console.log('[Bot] ChatFight bot is running!');

  // Graceful shutdown
  process.once('SIGINT', () => bot.stop('SIGINT'));
  process.once('SIGTERM', () => bot.stop('SIGTERM'));
}

main().catch(err => {
  console.error('[Fatal]', err);
  process.exit(1);
});
