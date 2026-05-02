# ChatFight Bot

A Telegram group activity bot that counts messages, creates leaderboards with images, runs Fast Typing and Hangman games, and uses Gemini AI for smart features.

## Features

- **Message Counting** — tracks every message per user per group
- **Leaderboard Images** — generated bar-chart images via Canvas
- **Rankings** — `/rankings`, `/today`, `/week` with image + text
- **Profile** — `/profile` shows stats, rank, and league tier
- **Fast Typing Game** — periodic image challenges, first to type the word wins
- **Hangman Game** — `/hangman [word]` classic letter-guessing game
- **AI Features** — Gemini API generates game words, quotes, and recap summaries
- **Daily/Weekly Reports** — auto-sent leaderboard at midnight / Monday
- **Settings** — admin-only `/settings` to configure everything
- **MongoDB** — all data stored in MongoDB Atlas

## Setup

### 1. Clone & install
```bash
npm install
```

### 2. Configure environment
Copy `.env.example` to `.env` and fill in:
```
BOT_TOKEN=your_telegram_bot_token
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/chatfight
GEMINI_API_KEY=your_gemini_api_key
PORT=3000
```

### 3. Run locally
```bash
npm start
# or for dev with auto-reload:
npm run dev
```

## Deploying to Render

1. Push to GitHub
2. Create a new **Web Service** on [render.com](https://render.com)
3. Connect your GitHub repo
4. Render auto-detects `render.yaml` — set your env vars in the Render dashboard
5. Deploy!

The `render.yaml` already configures:
- Build command: `npm install`
- Start command: `npm start`
- Health check: `/health`

## Commands

| Command | Description |
|---------|-------------|
| `/start` | Welcome message + menu |
| `/rankings` | Overall leaderboard with image |
| `/today` | Today's leaderboard |
| `/week` | This week's leaderboard |
| `/profile` | Your stats and league |
| `/settings` | Group settings (admin only) |
| `/topgame` | Game leaderboards |
| `/hangman [word]` | Start a hangman game |
| `/stophangman` | Stop current hangman game |
| `/recap` | AI conversation summary (requires AI Summary enabled) |

## Database (MongoDB)

Collections:
- `users` — user profiles, settings
- `groups` — group settings
- `messagestats` — daily message counts per user per group
- `gamestats` — game win counts
- `activegames` — currently running games

## File Structure

```
src/
  index.js      — Main entry point, bot setup
  db.js         — MongoDB connection
  models.js     — Mongoose schemas
  handlers.js   — Command handlers
  callbacks.js  — Inline button callbacks
  stats.js      — Stats & leaderboard queries
  imageGen.js   — Canvas leaderboard image generator
  gemini.js     — Gemini AI integration
  fastTyping.js — Fast Typing game logic
  hangman.js    — Hangman game logic
  crons.js      — Scheduled jobs
  server.js     — Express health-check server
render.yaml     — Render deployment config
```
