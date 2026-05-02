const cron = require('node-cron');
const { Group } = require('./models');
const { getLeaderboard, getGroupTotal } = require('./stats');
const { generateLeaderboardImage } = require('./imageGen');
const { generateQuote } = require('./gemini');
const { startFastTyping } = require('./fastTyping');
const { formatLeaderboard } = require('./handlers');

let botInstance = null;

function initCrons(bot) {
  botInstance = bot;

  // Daily leaderboard at midnight
  cron.schedule('0 0 * * *', async () => {
    console.log('[Cron] Sending daily leaderboard reports...');
    try {
      const groups = await Group.find({ dailyReport: { $ne: false } });
      const quote = await generateQuote();

      for (const group of groups) {
        try {
          const [entries, total] = await Promise.all([
            getLeaderboard(group.chatId, 'today', 10),
            getGroupTotal(group.chatId, 'today'),
          ]);
          if (!entries.length) continue;

          const imgBuffer = generateLeaderboardImage(
            entries.map(e => ({ name: e.username || e.firstName || 'User', count: e.count })),
            'DAILY LEADERBOARD'
          );

          const text = formatLeaderboard(entries, 'today', total) + `\n\n"${quote}"`;

          await botInstance.telegram.sendPhoto(group.chatId, { source: imgBuffer }, { caption: text });
        } catch (err) {
          // Group may have removed the bot
          if (!err.message.includes('bot was kicked') && !err.message.includes('chat not found')) {
            console.error(`[Cron] Daily report error for ${group.chatId}:`, err.message);
          }
        }
      }
    } catch (err) {
      console.error('[Cron] Daily report cron error:', err.message);
    }
  }, { timezone: 'UTC' });

  // Weekly leaderboard on Monday 9:00 AM
  cron.schedule('0 9 * * 1', async () => {
    console.log('[Cron] Sending weekly leaderboard reports...');
    try {
      const groups = await Group.find({ weeklyRanking: { $ne: false } });
      for (const group of groups) {
        try {
          const [entries, total] = await Promise.all([
            getLeaderboard(group.chatId, 'week', 10),
            getGroupTotal(group.chatId, 'week'),
          ]);
          if (!entries.length) continue;

          const imgBuffer = generateLeaderboardImage(
            entries.map(e => ({ name: e.username || e.firstName || 'User', count: e.count })),
            'WEEKLY LEADERBOARD'
          );

          const text = '\ud83d\udcc5 WEEKLY LEADERBOARD\n\n' + formatLeaderboard(entries, 'week', total);
          await botInstance.telegram.sendPhoto(group.chatId, { source: imgBuffer }, { caption: text });
        } catch (_) {}
      }
    } catch (err) {
      console.error('[Cron] Weekly report error:', err.message);
    }
  }, { timezone: 'UTC' });

  // Auto fast-typing games (every hour for enabled groups)
  cron.schedule('0 * * * *', async () => {
    console.log('[Cron] Scheduling fast typing games...');
    try {
      const groups = await Group.find({ fastTypingEnabled: { $ne: false } });
      for (const group of groups) {
        try {
          // Mock context for sending to group
          const mockCtx = {
            replyWithPhoto: (photo, opts) =>
              botInstance.telegram.sendPhoto(group.chatId, photo, opts),
            reply: (text, opts) =>
              botInstance.telegram.sendMessage(group.chatId, text, opts),
          };
          await startFastTyping(mockCtx, group.chatId);
        } catch (err) {
          if (!err.message.includes('bot was kicked')) {
            console.error(`[Cron] Fast typing start error for ${group.chatId}:`, err.message);
          }
        }
      }
    } catch (err) {
      console.error('[Cron] Fast typing cron error:', err.message);
    }
  });

  // Fast typing expiry reminders (every 5 min)
  cron.schedule('*/5 * * * *', async () => {
    const { ActiveGame } = require('./models');
    try {
      const soon = new Date(Date.now() + 2 * 60 * 1000);
      const expiringSoon = await ActiveGame.find({
        gameType: 'fasttyping',
        expiresAt: { $lt: soon, $gt: new Date() },
      });
      for (const game of expiringSoon) {
        try {
          await botInstance.telegram.sendMessage(game.chatId, '\u26a0\ufe0f Alarm: time is running out!!');
        } catch (_) {}
      }
      // Clean expired games
      await ActiveGame.deleteMany({ expiresAt: { $lt: new Date() } });
    } catch (err) {
      console.error('[Cron] Expiry check error:', err.message);
    }
  });

  console.log('[Cron] All cron jobs initialized.');
}

module.exports = { initCrons };
