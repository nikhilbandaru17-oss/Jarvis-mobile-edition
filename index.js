
const express = require('express');
const { Telegraf } = require('telegraf');

const app = express();
const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN;
const CHAT_ID = process.env.CHAT_ID; // Optional: auto updates కోసం మీ Telegram Chat ID
const WEATHER_CITY = process.env.WEATHER_CITY || 'Nellore';
const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY; // Optional
const DIGEST_INTERVAL_MINUTES = Number(process.env.DIGEST_INTERVAL_MINUTES || 360); // Default: 6 hrs
const PUBLIC_URL =
  process.env.RENDER_EXTERNAL_URL || 'https://jarvis-mobile-edition-pynx.onrender.com';

if (!BOT_TOKEN) {
  console.error('BOT_TOKEN environment variable missing.');
}

const bot = BOT_TOKEN ? new Telegraf(BOT_TOKEN) : null;

app.use(express.json());

// Node 18+ లో fetch ఉంటుంది; లేకపోతే fallback కోసం
async function fetchJson(url) {
  if (typeof fetch === 'function') {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
  const { default: nodeFetch } = await import('node-fetch');
  const res = await nodeFetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// 1. Live Weather (API key ఉంటే OpenWeather, లేకపోతే Open-Meteo fallback)
async function getWeatherUpdate(city = WEATHER_CITY) {
  try {
    if (OPENWEATHER_API_KEY) {
      const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&units=metric&appid=${OPENWEATHER_API_KEY}`;
      const data = await fetchJson(url);
      const temp = data.main?.temp;
      const desc = data.weather?.[0]?.description || 'N/A';
      const humidity = data.main?.humidity;
      return `🌤️ *Weather (${data.name}):* ${temp}°C, ${desc}, Humidity: ${humidity}%`;
    }

    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`;
    const geo = await fetchJson(geoUrl);
    const loc = geo.results?.[0];
    if (!loc) return `🌤️ *Weather (${city}):* Location not found.`;

    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`;
    const wx = await fetchJson(wxUrl);
    const cur = wx.current || {};
    return `🌤️ *Weather (${loc.name}):* ${cur.temperature_2m}°C | Humidity: ${cur.relative_humidity_2m}% | Wind: ${cur.wind_speed_10m} km/h`;
  } catch (err) {
    return `🌤️ *Weather:* Unavailable (${err.message})`;
  }
}

// 2. Live AI News (Hacker News Algolia API)
async function getAiNewsUpdate(limit = 3) {
  try {
    const url = `https://hn.algolia.com/api/v1/search_by_date?query=AI&tags=story&hitsPerPage=${limit}`;
    const data = await fetchJson(url);
    const hits = (data.hits || []).filter((h) => h.title);

    if (!hits.length) return '🤖 *AI News:* No recent stories found.';

    const lines = hits.map((h, i) => {
      const link = h.url || `https://news.ycombinator.com/item?id=${h.objectID}`;
      return `${i + 1}. [${h.title}](${link})`;
    });
    return `🤖 *Latest AI News:*\n${lines.join('\n')}`;
  } catch (err) {
    return `🤖 *AI News:* Unavailable (${err.message})`;
  }
}

async function buildLiveDigest() {
  const [weather, news] = await Promise.all([getWeatherUpdate(), getAiNewsUpdate(3)]);
  const time = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  return `⚡ *J.A.R.V.I.S Live Digest*\n🕒 ${time}\n\n${weather}\n\n${news}`;
}

// Render health / live check
app.get('/', (req, res) => {
  res.status(200).send('OK - J.A.R.V.I.S is live');
});

// Manual trigger endpoint (Render Cron Job లేదా browser తో పిలవడానికి)
app.get('/digest', async (req, res) => {
  try {
    const digest = await buildLiveDigest();
    if (bot && CHAT_ID) {
      await bot.telegram.sendMessage(CHAT_ID, digest, { parse_mode: 'Markdown' });
    }
    res.status(200).json({ ok: true, sentToChat: Boolean(bot && CHAT_ID), digest });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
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
  bot.start((ctx) =>
    ctx.reply(
      'Welcome! J.A.R.V.I.S is ready.\nCommands:\n/weather - Live weather\n/news - Latest AI news\n/digest - Full live update\n/chatid - Show your Chat ID'
    )
  );

  bot.command('chatid', (ctx) => ctx.reply(`Your Chat ID: ${ctx.chat.id}`));
  bot.command('weather', async (ctx) => {
    const msg = await getWeatherUpdate();
    await ctx.reply(msg, { parse_mode: 'Markdown' });
  });
  bot.command('news', async (ctx) => {
    const msg = await getAiNewsUpdate(3);
    await ctx.reply(msg, { parse_mode: 'Markdown', disable_web_page_preview: true });
  });
  bot.command('digest', async (ctx) => {
    const msg = await buildLiveDigest();
    await ctx.reply(msg, { parse_mode: 'Markdown', disable_web_page_preview: true });
  });

  bot.on('text', async (ctx) => {
    const text = ctx.message.text;
    if (text.startsWith('/')) return;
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

    // CHAT_ID సెట్ చేసి ఉంటే ఆటోమేటిక్ లైవ్ డైజెస్ట్
    if (CHAT_ID && DIGEST_INTERVAL_MINUTES > 0) {
      const intervalMs = DIGEST_INTERVAL_MINUTES * 60 * 1000;
      setInterval(async () => {
        try {
          const digest = await buildLiveDigest();
          await bot.telegram.sendMessage(CHAT_ID, digest, {
            parse_mode: 'Markdown',
            disable_web_page_preview: true,
          });
          console.log('Scheduled live digest sent.');
        } catch (err) {
          console.error('Scheduled digest failed:', err.message);
        }
      }, intervalMs);
    }
  }
});

