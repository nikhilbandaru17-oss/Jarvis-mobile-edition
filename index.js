
const express = require('express');
const { Telegraf } = require('telegraf');

const app = express();
const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN;
const PUBLIC_URL = process.env.RENDER_EXTERNAL_URL || 'https://jarvis-mobile-edition-pynx.onrender.com';

if (!BOT_TOKEN) {
  console.error('BOT_TOKEN environment variable missing.');
}

const bot = BOT_TOKEN ? new Telegraf(BOT_TOKEN) : null;

app.use(express.json());

// Render health / live check
app.get('/', (req, res) => {
  res.status(200).send('OK - J.A.R.V.I.S is live');
});

// Telegram webhook endpoint
const webhookPath = '/telegram/webhook';
app.post(webhookPath, (req, res) => {
  if (!bot) {
    return res.status(500).send('Bot not configured');
  }
  return bot.handleUpdate(req.body, res);
});

if (bot) {
  bot.start((ctx) => ctx.reply('Welcome! J.A.R.V.I.S is ready to assist.'));

  bot.on('text', async (ctx) => {
    const text = ctx.message.text;
    await ctx.reply(`Received: ${text}`);
  });
}

app.listen(PORT, async () => {
  console.log(`Server running on port ${PORT}`);

  if (bot) {
    try {
      const webhookUrl = `${PUBLIC_URL}${webhookPath}`;
      await bot.telegram.setWebhook(webhookUrl);
      console.log(`Webhook set: ${webhookUrl}`);
    } catch (err) {
      console.error('Webhook setup failed:', err.message);
    }
  }
});
