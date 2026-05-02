const { MessageStat, GameStat } = require('./models');

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function weekStart() {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay());
  return d.toISOString().slice(0, 10);
}

/**
 * Increment message count for a user in a chat.
 * Always updates username/firstName so they stay current.
 */
async function incrementCount(userId, chatId, username, firstName) {
  const date = todayStr();
  // Use username if provided, never overwrite a real username with null
  const setFields = { firstName: firstName || '' };
  if (username) setFields.username = username;

  await MessageStat.findOneAndUpdate(
    { userId, chatId, date },
    { $inc: { count: 1 }, $set: setFields },
    { upsert: true, new: true }
  );
}

/**
 * Get leaderboard for a chat.
 * period: 'overall' | 'today' | 'week'
 */
async function getLeaderboard(chatId, period = 'overall', limit = 10) {
  let matchDate = {};
  if (period === 'today') matchDate = { date: todayStr() };
  else if (period === 'week') matchDate = { date: { $gte: weekStart() } };

  const results = await MessageStat.aggregate([
    { $match: { chatId, ...matchDate } },
    {
      $group: {
        _id: '$userId',
        total: { $sum: '$count' },
        // Pick the most recent non-null username
        username: {
          $max: {
            $cond: [{ $ne: ['$username', null] }, '$username', '$$REMOVE'],
          },
        },
        firstName: { $last: '$firstName' },
      },
    },
    { $sort: { total: -1 } },
    { $limit: limit },
  ]);

  return results.map(r => ({
    userId: r._id,
    name: r.username || r.firstName || String(r._id),
    username: r.username || null,
    firstName: r.firstName || '',
    count: r.total,
  }));
}

/**
 * Get stats for a single user in a group.
 */
async function getUserStats(userId, chatId) {
  const [overall, today, week, totalGroups] = await Promise.all([
    MessageStat.aggregate([
      { $match: { userId, chatId } },
      { $group: { _id: null, total: { $sum: '$count' } } },
    ]),
    MessageStat.aggregate([
      { $match: { userId, chatId, date: todayStr() } },
      { $group: { _id: null, total: { $sum: '$count' } } },
    ]),
    MessageStat.aggregate([
      { $match: { userId, chatId, date: { $gte: weekStart() } } },
      { $group: { _id: null, total: { $sum: '$count' } } },
    ]),
    MessageStat.distinct('chatId', { userId }),
  ]);

  return {
    overall: overall[0]?.total || 0,
    today: today[0]?.total || 0,
    week: week[0]?.total || 0,
    groups: totalGroups.length,
  };
}

/**
 * Get rank of a user in a group.
 */
async function getUserRank(userId, chatId, period = 'overall') {
  const board = await getLeaderboard(chatId, period, 1000);
  const idx = board.findIndex(e => e.userId === userId);
  return { rank: idx >= 0 ? idx + 1 : null, total: board.length };
}

/**
 * Get total message count for a group for a given period.
 */
async function getGroupTotal(chatId, period = 'overall') {
  let matchDate = {};
  if (period === 'today') matchDate = { date: todayStr() };
  else if (period === 'week') matchDate = { date: { $gte: weekStart() } };

  const res = await MessageStat.aggregate([
    { $match: { chatId, ...matchDate } },
    { $group: { _id: null, total: { $sum: '$count' } } },
  ]);
  return res[0]?.total || 0;
}

/**
 * Get game leaderboard for a group.
 */
async function getGameLeaderboard(chatId, gameType, limit = 10) {
  const results = await GameStat.find({ chatId, gameType })
    .sort({ wins: -1 })
    .limit(limit);
  return results.map(r => ({
    userId: r.userId,
    name: r.username || r.firstName || String(r.userId),
    wins: r.wins,
  }));
}

/**
 * Add a game win for a user.
 */
async function addGameWin(userId, chatId, username, firstName, gameType) {
  await GameStat.findOneAndUpdate(
    { userId, chatId, gameType },
    { $inc: { wins: 1 }, $set: { username, firstName, updatedAt: new Date() } },
    { upsert: true }
  );
}

/**
 * Get league based on message count.
 */
function getLeague(count) {
  if (count >= 5000) return { name: 'Diamond League', level: 5 };
  if (count >= 2000) return { name: 'Gold League', level: 4 };
  if (count >= 1000) return { name: 'Silver League', level: 3 };
  if (count >= 500) return { name: 'Bronze League', level: 2 };
  if (count >= 100) return { name: 'Iron League', level: 1 };
  return { name: 'No League', level: 0 };
}

function nextLeagueMessages(count) {
  const thresholds = [100, 500, 1000, 2000, 5000, Infinity];
  const next = thresholds.find(t => t > count);
  return next === Infinity ? 0 : next - count;
}

module.exports = {
  incrementCount, getLeaderboard, getUserStats, getUserRank,
  getGroupTotal, getGameLeaderboard, addGameWin, getLeague, nextLeagueMessages,
  todayStr,
};
