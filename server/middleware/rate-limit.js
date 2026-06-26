const config = require('../config');

const hits = new Map();

// Cleanup expired entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of hits) {
    if (now - entry.start > entry.windowMs) {
      hits.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

function rateLimit(windowMs = config.RATE_LIMIT_WINDOW_MS, max = config.RATE_LIMIT_MAX) {
  return (req, res, next) => {
    const key = req.ip;
    const now = Date.now();
    const entry = hits.get(key) || { count: 0, start: now, windowMs };

    if (now - entry.start > entry.windowMs) {
      entry.count = 0;
      entry.start = now;
    }

    entry.count++;
    hits.set(key, entry);

    if (entry.count > max) {
      return res.status(429).json({ error: '请求过于频繁，请稍后再试' });
    }

    next();
  };
}

function authRateLimit(req, res, next) {
  const key = req.ip;
  const now = Date.now();
  const entry = hits.get(key) || { count: 0, start: now, windowMs: config.AUTH_RATE_LIMIT_WINDOW_MS };

  if (now - entry.start > entry.windowMs) {
    entry.count = 0;
    entry.start = now;
  }

  entry.count++;
  hits.set(key, entry);

  if (entry.count > config.AUTH_RATE_LIMIT_MAX) {
    return res.status(429).json({ error: '请求过于频繁，请稍后再试' });
  }

  next();
}

module.exports = { rateLimit, authRateLimit };
