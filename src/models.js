const mongoose = require('mongoose');

// ─── User Schema ───────────────────────────────────────────────
const userSchema = new mongoose.Schema({
  userId: { type: Number, required: true, unique: true },
  username: { type: String, default: null },
  firstName: { type: String, default: '' },
  lastName: { type: String, default: '' },
  language: { type: String, default: 'EN' },
  gender: { type: String, enum: ['male', 'female', 'other', 'unspecified'], default: 'unspecified' },
  globalVisibility: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
});

// ─── Group Schema ───────────────────────────────────────────────
const groupSchema = new mongoose.Schema({
  chatId: { type: Number, required: true, unique: true },
  title: { type: String, default: '' },
  language: { type: String, default: 'EN' },
  dailyReport: { type: Boolean, default: true },
  countMedia: { type: Boolean, default: true },
  showProPic: { type: Boolean, default: true },
  showChart: { type: Boolean, default: true },
  weeklyRanking: { type: Boolean, default: true },
  fastTypingEnabled: { type: Boolean, default: true },
  fastTypingFrequency: { type: Number, default: 60 }, // minutes
  hangmanEnabled: { type: Boolean, default: true },
  hangmanMaxAttempts: { type: Number, default: 14 },
  aiSummaryEnabled: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

// ─── MessageStat Schema ─────────────────────────────────────────
const messageStatSchema = new mongoose.Schema({
  userId: { type: Number, required: true },
  chatId: { type: Number, required: true },
  username: { type: String, default: null },
  firstName: { type: String, default: '' },
  date: { type: String, required: true }, // YYYY-MM-DD
  count: { type: Number, default: 0 },
});
messageStatSchema.index({ userId: 1, chatId: 1, date: 1 }, { unique: true });

// ─── GameStat Schema ────────────────────────────────────────────
const gameStatSchema = new mongoose.Schema({
  userId: { type: Number, required: true },
  chatId: { type: Number, required: true },
  username: { type: String, default: null },
  firstName: { type: String, default: '' },
  gameType: { type: String, enum: ['fasttyping', 'hangman'], required: true },
  wins: { type: Number, default: 0 },
  updatedAt: { type: Date, default: Date.now },
});
gameStatSchema.index({ userId: 1, chatId: 1, gameType: 1 }, { unique: true });

// ─── ActiveGame Schema ──────────────────────────────────────────
const activeGameSchema = new mongoose.Schema({
  chatId: { type: Number, required: true, unique: true },
  gameType: { type: String, enum: ['fasttyping', 'hangman'], required: true },
  word: { type: String, required: true },
  imageUrl: { type: String, default: null },
  guessedLetters: { type: [String], default: [] },
  wrongAttempts: { type: Number, default: 0 },
  maxAttempts: { type: Number, default: 14 },
  messageId: { type: Number, default: null },
  startedAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
});

const User = mongoose.model('User', userSchema);
const Group = mongoose.model('Group', groupSchema);
const MessageStat = mongoose.model('MessageStat', messageStatSchema);
const GameStat = mongoose.model('GameStat', gameStatSchema);
const ActiveGame = mongoose.model('ActiveGame', activeGameSchema);

module.exports = { User, Group, MessageStat, GameStat, ActiveGame };
