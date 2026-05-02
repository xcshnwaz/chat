const { Markup } = require('telegraf');
const { Group } = require('./models');
const { getLeaderboard, getGroupTotal } = require('./stats');
const { generateLeaderboardImage } = require('./imageGen');
const { formatLeaderboard } = require('./handlers');
const { getFastTypingLeaderboard } = require('./fastTyping');
const { getHangmanLeaderboard } = require('./hangman');
const { startFastTyping } = require('./fastTyping');

async function handleCallback(ctx) {
  const data = ctx.callbackQuery?.data;
  if (!data) return;

  try {
    // ── Rankings period buttons ─────────────────────────────
    if (data.startsWith('rankings_')) {
      const period = data.replace('rankings_', ''); // overall / today / week / full
      const chatId = ctx.chat?.id || ctx.callbackQuery.message.chat.id;

      if (period === 'full') {
        const entries = await getLeaderboard(chatId, 'overall', 50);
        const lines = entries.map((e, i) => `${i + 1}. ${e.username || e.firstName || String(e.userId)} \u2022 ${e.count}`);
        await ctx.answerCbQuery();
        return ctx.reply('COMPLETE LEADERBOARD\n\n' + lines.join('\n'));
      }

      const [entries, total] = await Promise.all([
        getLeaderboard(chatId, period, 10),
        getGroupTotal(chatId, period),
      ]);

      const imgBuffer = generateLeaderboardImage(
        entries.map(e => ({ name: e.username || e.firstName || 'User', count: e.count })),
        'LEADERBOARD'
      );

      await ctx.answerCbQuery();
      return ctx.replyWithPhoto(
        { source: imgBuffer },
        {
          caption: formatLeaderboard(entries, period, total),
          reply_markup: Markup.inlineKeyboard([
            [
              Markup.button.callback(`\ud83d\udd35 Overall${period === 'overall' ? ' \u2705' : ''}`, 'rankings_overall'),
              Markup.button.callback(`\ud83d\udd35 Today${period === 'today' ? ' \u2705' : ''}`, 'rankings_today'),
              Markup.button.callback(`\ud83d\udd35 Week${period === 'week' ? ' \u2705' : ''}`, 'rankings_week'),
            ],
            [Markup.button.callback('\ud83d\udcca View complete leaderboard', 'rankings_full')],
          ]).reply_markup,
        }
      );
    }

    // ── Settings menu ───────────────────────────────────────
    if (data === 'settings_games') {
      await ctx.answerCbQuery();
      return ctx.editMessageText(
        '\ud83d\udc7e Choose the game to manage\nView the local score leaderboard with the command /topgame.',
        Markup.inlineKeyboard([
          [Markup.button.callback('\u26a1 Fast Typing', 'game_fasttyping'), Markup.button.callback('\ud83c\udfae Hangman', 'game_hangman')],
          [Markup.button.callback('\u2b05\ufe0f Back', 'settings_back')],
        ])
      );
    }

    if (data === 'game_fasttyping') {
      const chatId = ctx.callbackQuery.message.chat.id;
      const group = await Group.findOne({ chatId }) || {};
      await ctx.answerCbQuery();
      return ctx.editMessageText(
        `\u26a1 FAST TYPING\nThe bot will send an image containing a word that users must retype as a text message as quickly as possible. The first one to type it wins.\n\n\u23f1 Frequency: 1 hour`,
        Markup.inlineKeyboard([
          [Markup.button.callback(`State: ${group.fastTypingEnabled !== false ? '\u2705' : '\u274c'}`, 'toggle_fasttyping')],
          [Markup.button.callback('\ud83d\udd3d Message Frequency \ud83d\udd3d', 'ft_freq')],
          [Markup.button.callback('\u2b05\ufe0f Back', 'settings_games')],
        ])
      );
    }

    if (data === 'game_hangman') {
      const chatId = ctx.callbackQuery.message.chat.id;
      const group = await Group.findOne({ chatId }) || {};
      await ctx.answerCbQuery();
      return ctx.editMessageText(
        `\ud83c\udfae HANGMAN\nRelive the experience of the classic Hangman game in your group. Use /hangman to start, /stophangman to stop.\n\n\u270f\ufe0f Maximum number of attempts: ${group.hangmanMaxAttempts || 14}`,
        Markup.inlineKeyboard([
          [Markup.button.callback(`State: ${group.hangmanEnabled !== false ? '\u2705' : '\u274c'}`, 'toggle_hangman')],
          [Markup.button.callback('\ud83d\udd3d Maximum Number of Attempts \ud83d\udd3d', 'hm_attempts')],
          [Markup.button.callback('\u2b05\ufe0f Back', 'settings_games')],
        ])
      );
    }

    if (data === 'toggle_fasttyping') {
      const chatId = ctx.callbackQuery.message.chat.id;
      const group = await Group.findOneAndUpdate(
        { chatId },
        [{ $set: { fastTypingEnabled: { $not: '$fastTypingEnabled' } } }],
        { new: true, upsert: true }
      );
      await ctx.answerCbQuery(`Fast Typing ${group.fastTypingEnabled ? 'enabled' : 'disabled'}`);
      return;
    }

    if (data === 'toggle_hangman') {
      const chatId = ctx.callbackQuery.message.chat.id;
      const group = await Group.findOneAndUpdate(
        { chatId },
        [{ $set: { hangmanEnabled: { $not: '$hangmanEnabled' } } }],
        { new: true, upsert: true }
      );
      await ctx.answerCbQuery(`Hangman ${group.hangmanEnabled ? 'enabled' : 'disabled'}`);
      return;
    }

    if (data === 'settings_ai') {
      const chatId = ctx.callbackQuery.message.chat.id;
      const group = await Group.findOne({ chatId }) || {};
      await ctx.answerCbQuery();
      return ctx.editMessageText(
        '\ud83d\udcf0 AI Summary\n\nGet daily (23:00) AI-powered recaps of your group conversations.\n\nSend /recap to generate an instant recap!',
        Markup.inlineKeyboard([
          [Markup.button.callback(`State: ${group.aiSummaryEnabled ? '\u2705' : '\u274c'}`, 'toggle_ai')],
          [Markup.button.callback('\u2b05\ufe0f Back', 'settings_back')],
        ])
      );
    }

    if (data === 'toggle_ai') {
      const chatId = ctx.callbackQuery.message.chat.id;
      const group = await Group.findOneAndUpdate(
        { chatId },
        [{ $set: { aiSummaryEnabled: { $not: '$aiSummaryEnabled' } } }],
        { new: true, upsert: true }
      );
      await ctx.answerCbQuery(`AI Summary ${group.aiSummaryEnabled ? 'enabled' : 'disabled'}`);
      return;
    }

    if (data === 'settings_other') {
      const chatId = ctx.callbackQuery.message.chat.id;
      const group = await Group.findOne({ chatId }) || {};
      await ctx.answerCbQuery();
      return ctx.editMessageText(
        '\ud83d\udcda Manage other bot settings\n\n' +
        `${group.dailyReport !== false ? '\u2705' : '\u274c'} Daily report: Send daily leaderboard at midnight\n` +
        `${group.countMedia !== false ? '\u2705' : '\u274c'} Count media: Count photos, videos, etc.\n` +
        `${group.showProPic !== false ? '\u2705' : '\u274c'} Show propic: Show profile picture with /profile\n` +
        `${group.showChart !== false ? '\u2705' : '\u274c'} Show chart: Show message graph with /rankings`,
        Markup.inlineKeyboard([
          [Markup.button.callback('\u23f1 Daily messages', 'toggle_daily'), Markup.button.callback('\ud83d\uddbc\ufe0f Media', 'toggle_media')],
          [Markup.button.callback('\ud83d\udcca Chart', 'toggle_chart'), Markup.button.callback('\ud83e\udd35 Show propic', 'toggle_propic')],
          [Markup.button.callback('\u2705 Send weekly ranking on Monday', 'toggle_weekly')],
          [Markup.button.callback('\u2b05\ufe0f Back', 'settings_back')],
        ])
      );
    }

    if (data === 'settings_back') {
      await ctx.answerCbQuery();
      return ctx.editMessageText(
        '\u2699\ufe0f GROUP SETTINGS\n\u{1F4DD} Only an admin can edit those settings',
        Markup.inlineKeyboard([
          [Markup.button.callback('\ud83d\udcf0 AI Summary', 'settings_ai')],
          [Markup.button.callback('\ud83c\udf10 Language', 'settings_lang'), Markup.button.callback('\ud83d\udc7e Games', 'settings_games')],
          [Markup.button.callback('\ud83d\udcda Other', 'settings_other'), Markup.button.callback('\ud83d\uddd1\ufe0f Reset', 'settings_reset')],
          [Markup.button.callback('\u274c Close', 'settings_close')],
        ])
      );
    }

    if (data === 'settings_close') {
      await ctx.answerCbQuery();
      return ctx.deleteMessage();
    }

    // ── Top game buttons ────────────────────────────────────
    if (data === 'topgame_fast') {
      const chatId = ctx.callbackQuery.message.chat.id;
      const text = await getFastTypingLeaderboard(chatId);
      await ctx.answerCbQuery();
      return ctx.reply(text);
    }

    if (data === 'topgame_hangman') {
      const chatId = ctx.callbackQuery.message.chat.id;
      const text = await getHangmanLeaderboard(chatId);
      await ctx.answerCbQuery();
      return ctx.reply(text);
    }

    // ── Personal stats ──────────────────────────────────────
    if (data === 'mystats') {
      await ctx.answerCbQuery();
      return ctx.reply('Use /profile in a group to see your stats there!');
    }

    if (data === 'updates') {
      await ctx.answerCbQuery();
      return ctx.reply('\ud83d\udce3 Follow our updates channel for the latest news!');
    }

    await ctx.answerCbQuery();
  } catch (err) {
    console.error('[Callback]', err.message);
    try { await ctx.answerCbQuery('An error occurred.'); } catch (_) {}
  }
}

module.exports = { handleCallback };
