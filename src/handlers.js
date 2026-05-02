const { Markup } = require('telegraf');
const { User, Group, MessageStat } = require('./models');
const {
  incrementCount, getLeaderboard, getUserStats, getUserRank,
  getGroupTotal, getLeague, nextLeagueMessages, todayStr,
} = require('./stats');
const { generateLeaderboardImage } = require('./imageGen');
const { generateQuote, generateRecap } = require('./gemini');
const { startFastTyping, handleFastTypingGuess, getFastTypingLeaderboard } = require('./fastTyping');
const { startHangman, handleHangmanGuess, getHangmanLeaderboard } = require('./hangman');

// ── Unicode small caps helper ──────────────────────────────────
function sc(text) {
  const map = {
    A:'\u1d00',B:'\u0299',C:'\u1d04',D:'\u1d05',E:'\u1d07',F:'\ua730',G:'\u0262',
    H:'\u029c',I:'\u026a',J:'\u1d0a',K:'\u1d0b',L:'\u029f',M:'\u1d0d',N:'\u0274',
    O:'\u1d0f',P:'\u1d18',Q:'Q',R:'\u0280',S:'\ua731',T:'\u1d1b',U:'\u1d1c',
    V:'\u1d20',W:'\u1d21',X:'x',Y:'\u028f',Z:'\u1d22',
  };
  return text.toUpperCase().split('').map(c => map[c] || c).join('');
}

// ── Ensure user & group records exist ─────────────────────────
async function ensureUser(from) {
  await User.findOneAndUpdate(
    { userId: from.id },
    { $setOnInsert: { userId: from.id, username: from.username || null, firstName: from.first_name || '' } },
    { upsert: true }
  );
}

async function ensureGroup(chat) {
  await Group.findOneAndUpdate(
    { chatId: chat.id },
    { $setOnInsert: { chatId: chat.id, title: chat.title || '' } },
    { upsert: true }
  );
}

// ── Format leaderboard text ────────────────────────────────────
function formatLeaderboard(entries, period, total) {
  const medals = ['\ud83e\udd47', '\ud83e\udd48', '\ud83e\udd49'];
  let text = '\ud83d\udccf LEADERBOARD\n';
  entries.forEach((e, i) => {
    const medal = i < 3 ? medals[i] : `${i + 1}.`;
    // Always prefer username over firstName, never show raw userId
    const displayName = e.username || e.firstName || 'User';
    const name = sc(displayName);
    text += `${medal} \ud83d\udc64 ${name} \u2022 ${e.count.toLocaleString()}\n`;
  });
  text += `\n\u2709\ufe0f Total messages: ${total.toLocaleString()}`;
  return text;
}

// ── /start ─────────────────────────────────────────────────────
async function handleStart(ctx) {
  const isGroup = ctx.chat.type !== 'private';
  if (isGroup) {
    await ensureGroup(ctx.chat);
    return ctx.reply(
      '\ud83e\udd16 Thank you for adding me in this group!\n\nI will count messages, create rankings, and run games for you.',
      Markup.inlineKeyboard([
        [Markup.button.url('\ud83d\udcac Add me to another group', `https://t.me/${ctx.botInfo.username}?startgroup=true`)],
      ])
    );
  }
  await ensureUser(ctx.from);
  return ctx.reply(
    '\ud83d\udc4b Welcome! This bot counts group messages, creates rankings, and gives prizes to users!\n\n\ud83d\udcda By using this bot, you consent to the processing of your data.',
    Markup.inlineKeyboard([
      [Markup.button.url('\u2795 Add me in a group', `https://t.me/${ctx.botInfo.username}?startgroup=true`)],
      [Markup.button.callback('\u2699\ufe0f Settings', 'settings'), Markup.button.callback('\ud83d\udcca Your stats', 'mystats')],
      [Markup.button.callback('\ud83d\udce3 Updates', 'updates')],
    ])
  );
}

// ── /rankings ──────────────────────────────────────────────────
async function handleRankings(ctx, period = 'overall') {
  if (ctx.chat.type === 'private') return ctx.reply('This command works in groups only.');
  const chatId = ctx.chat.id;
  await ensureGroup(ctx.chat);

  const [entries, total] = await Promise.all([
    getLeaderboard(chatId, period, 10),
    getGroupTotal(chatId, period),
  ]);

  if (!entries.length) {
    return ctx.reply('No messages recorded yet for this period!');
  }

  const group = await Group.findOne({ chatId });

  // Generate leaderboard image — always use username or firstName, never raw userId
  const imgBuffer = generateLeaderboardImage(
    entries.map(e => ({ name: e.username || e.firstName || 'User', count: e.count })),
    'LEADERBOARD'
  );

  const text = formatLeaderboard(entries, period, total);

  await ctx.replyWithPhoto(
    { source: imgBuffer },
    {
      caption: text,
      reply_markup: Markup.inlineKeyboard([
        [
          Markup.button.callback('\ud83d\udd35 Overall \u2705', 'rankings_overall'),
          Markup.button.callback('\ud83d\udd35 Today', 'rankings_today'),
          Markup.button.callback('\ud83d\udd35 Week', 'rankings_week'),
        ],
        [Markup.button.callback('\ud83d\udcca View complete leaderboard', 'rankings_full')],
      ]).reply_markup,
    }
  );
}

// ── /profile ───────────────────────────────────────────────────
async function handleProfile(ctx) {
  if (ctx.chat.type === 'private') return ctx.reply('Use this command in a group.');
  const userId = ctx.from.id;
  const chatId = ctx.chat.id;
  await ensureUser(ctx.from);

  const stats = await getUserStats(userId, chatId);
  const [rankOverall, rankToday, rankWeek] = await Promise.all([
    getUserRank(userId, chatId, 'overall'),
    getUserRank(userId, chatId, 'today'),
    getUserRank(userId, chatId, 'week'),
  ]);

  const league = getLeague(stats.overall);
  const toNext = nextLeagueMessages(stats.overall);

  const text =
    `\ud83d\udc64 YOUR PROFILE\n` +
    `\u2022 Messages sent here: ${stats.overall} (today: ${stats.today}, this week: ${stats.week})\n` +
    `\u2022 Position here: ${rankOverall.rank || '?'}\u00b0 on ${rankOverall.total} (today: ${rankToday.rank || '?'}\u00b0, this week: ${rankWeek.rank || '?'}\u00b0)\n\n` +
    (league.level > 0
      ? `\ud83c\udf96\ufe0f ${league.name} [${league.level}]\n\u2014 ${toNext} messages to the next league`
      : `\u274c No League\n\u2014 ${toNext} messages to the next league`);

  return ctx.reply(text);
}

// ── /settings ─────────────────────────────────────────────────
async function handleSettings(ctx) {
  if (!['group', 'supergroup'].includes(ctx.chat.type)) return ctx.reply('Use in a group.');
  const member = await ctx.getChatMember(ctx.from.id);
  if (!['administrator', 'creator'].includes(member.status)) {
    return ctx.reply('Only admins can use this command.');
  }
  return ctx.reply(
    '\u2699\ufe0f GROUP SETTINGS\n\u{1F4DD} Only an admin can edit those settings',
    Markup.inlineKeyboard([
      [Markup.button.callback('\ud83d\udcf0 AI Summary', 'settings_ai')],
      [Markup.button.callback('\ud83c\udf10 Language', 'settings_lang'), Markup.button.callback('\ud83d\udc7e Games', 'settings_games')],
      [Markup.button.callback('\ud83d\udcda Other', 'settings_other'), Markup.button.callback('\ud83d\uddd1\ufe0f Reset', 'settings_reset')],
      [Markup.button.callback('\u274c Close', 'settings_close')],
    ])
  );
}

// ── /topgame ───────────────────────────────────────────────────
async function handleTopGame(ctx) {
  if (ctx.chat.type === 'private') return ctx.reply('Use in a group.');
  return ctx.reply(
    '\ud83c\udfae Choose a game to view rankings:',
    Markup.inlineKeyboard([
      [Markup.button.callback('\u26a1 Fast Typing', 'topgame_fast'), Markup.button.callback('\ud83c\udfae Hangman', 'topgame_hangman')],
    ])
  );
}

// ── /hangman ───────────────────────────────────────────────────
async function handleHangmanCmd(ctx) {
  if (ctx.chat.type === 'private') return ctx.reply('Use in a group.');
  const args = ctx.message.text.split(' ').slice(1);
  const word = args[0] || null;
  await startHangman(ctx, ctx.chat.id, word);
}

// ── /stophangman ───────────────────────────────────────────────
async function handleStopHangman(ctx) {
  const { ActiveGame } = require('./models');
  const game = await ActiveGame.findOneAndDelete({ chatId: ctx.chat.id, gameType: 'hangman' });
  if (game) return ctx.reply(`Game stopped. The word was: ${game.word}`);
  return ctx.reply('No active hangman game.');
}

// ── /recap ────────────────────────────────────────────────────
async function handleRecap(ctx) {
  if (ctx.chat.type === 'private') return ctx.reply('Use in a group.');
  const group = await Group.findOne({ chatId: ctx.chat.id });
  if (!group?.aiSummaryEnabled) {
    return ctx.reply('AI Summary is not enabled for this group. Enable it with /settings.');
  }
  return ctx.reply('AI recap feature is available with the /upgrade command.');
}

// ── Message counter ────────────────────────────────────────────
async function handleMessage(ctx) {
  if (!['group', 'supergroup'].includes(ctx.chat.type)) return;
  const { from, chat, message } = ctx;
  if (!from || from.is_bot) return;

  await ensureGroup(chat);
  await incrementCount(from.id, chat.id, from.username || null, from.first_name || '');

  // Check fast typing game
  if (message?.text) {
    const ftResult = await handleFastTypingGuess(message, chat.id);
    if (ftResult) {
      await ctx.reply(
        `\u26a1 How fast! (${ftResult.timeStr})\nYou guessed the word in record time!\n+2 in the local game ranking`,
        { reply_to_message_id: message.message_id }
      );
    }

    // Check hangman game
    const hmResult = await handleHangmanGuess(message, chat.id);
    if (hmResult) {
      if (hmResult.status === 'won') {
        await ctx.reply(`\ud83c\udf89 ${hmResult.username} guessed the word: ${hmResult.word}!\n+2 in the local game ranking`);
      } else if (hmResult.status === 'lost') {
        await ctx.reply(`\ud83d\udc80 Game over! The word was: ${hmResult.word}`);
      } else if (hmResult.status === 'correct' && hmResult.image) {
        await ctx.replyWithPhoto({ source: hmResult.image }, { caption: `\u2705 Correct letter! Attempts left: ${hmResult.attemptsLeft}` });
      } else if (hmResult.status === 'wrong' && hmResult.image) {
        await ctx.replyWithPhoto({ source: hmResult.image }, { caption: `\u274c Wrong letter! Attempts left: ${hmResult.attemptsLeft}` });
      }
    }
  }

  // Milestone notifications
  const total = await getGroupTotal(chat.id, 'today');
  if (total > 0 && total % 1000 === 0) {
    const group = await Group.findOne({ chatId: chat.id });
    await ctx.reply(`\ud83d\udcaa ${total} messages reached today! (${new Date().getHours()}:${String(new Date().getMinutes()).padStart(2, '0')})`);
  }
}

module.exports = {
  handleStart, handleRankings, handleProfile, handleSettings,
  handleTopGame, handleHangmanCmd, handleStopHangman, handleRecap, handleMessage,
  sc, ensureUser, ensureGroup, formatLeaderboard,
};
