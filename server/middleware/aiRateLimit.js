// Applies in-memory abuse limits to AI chat and approval endpoints.

const createAiRateLimit = ({
  windowMs = 60_000,
  limit = 20,
  name = "AI",
} = {}) => {
  const requests = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const userId = req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`;
    const key = `${name}:${userId}`;
    const prior = requests.get(key);

    if (!prior || prior.expiresAt <= now) {
      requests.set(key, { count: 1, expiresAt: now + windowMs });
    } else if (prior.count >= limit) {
      res.set("Retry-After", String(Math.ceil((prior.expiresAt - now) / 1000)));
      return res.status(429).json({
        success: false,
        message: `${name} requests are temporarily limited. Please try again shortly.`,
      });
    } else {
      prior.count += 1;
    }

    if (requests.size > 10_000) {
      for (const [storedKey, value] of requests) {
        if (value.expiresAt <= now) requests.delete(storedKey);
      }
    }

    next();
  };
};

export { createAiRateLimit };
