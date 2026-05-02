const express = require('express');

function createServer(bot) {
  const app = express();
  app.use(express.json());

  // Health check for Render
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
  });

  app.get('/', (req, res) => {
    res.json({ name: 'ChatFight Bot', status: 'running' });
  });

  return app;
}

module.exports = { createServer };
