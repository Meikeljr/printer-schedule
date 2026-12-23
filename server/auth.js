const crypto = require('crypto');
const express = require('express');

const COOKIE_NAME = 'printer_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map();

function getConfig() {
  const username = String(process.env.ADMIN_USERNAME || 'admin').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  const secret = process.env.SESSION_SECRET || password;
  return { username, password, secret };
}

function hash(value, salt = 'printer-auth') {
  return crypto.scryptSync(String(value), salt, 32);
}

function safeEqual(a, b) {
  const left = crypto.createHash('sha256').update(String(a)).digest();
  const right = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(left, right);
}

function verifyCredentials(username, password) {
  const config = getConfig();
  if (!config.password) return false;
  const userOk = safeEqual(username, config.username);
  const passOk = crypto.timingSafeEqual(hash(password), hash(config.password));
  return userOk && passOk;
}

function sign(payload) {
  const { secret } = getConfig();
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

function createToken(username) {
  const payload = Buffer.from(JSON.stringify({
    u: username,
    exp: Date.now() + SESSION_TTL_MS,
  })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function readToken(req) {
  const cookieHeader = req.headers.cookie || '';
  const cookie = cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith(`${COOKIE_NAME}=`));
  if (!cookie) return null;

  const token = decodeURIComponent(cookie.slice(COOKIE_NAME.length + 1));
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  if (!safeEqual(signature, sign(payload))) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    const { username } = getConfig();
    if (data.u !== username || !data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

function setSessionCookie(req, res, username) {
  const token = createToken(username);
  const secure = req.secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}${secure}`
  );
}

function clearSessionCookie(req, res) {
  const secure = req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`);
}

function requireAuth(req, res, next) {
  const session = readToken(req);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Sesi login tidak valid atau telah berakhir.' });
  }
  req.sessionUser = session.u;
  next();
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt < now) return null;
  if (entry.count >= MAX_ATTEMPTS) return Math.ceil((entry.resetAt - now) / 1000);
  return null;
}

function recordFailure(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
  if (loginAttempts.size > 1000) {
    for (const [key, value] of loginAttempts) {
      if (value.resetAt < now) loginAttempts.delete(key);
    }
  }
}

const router = express.Router();

router.post('/login', (req, res) => {
  if (!getConfig().password) {
    return res.status(503).json({ success: false, message: 'Login belum dikonfigurasi. Atur ADMIN_PASSWORD di server.' });
  }

  const ip = req.ip || 'unknown';
  const retryAfter = checkRateLimit(ip);
  if (retryAfter) {
    res.setHeader('Retry-After', String(retryAfter));
    return res.status(429).json({
      success: false,
      message: `Terlalu banyak percobaan login. Coba lagi dalam ${Math.ceil(retryAfter / 60)} menit.`,
    });
  }

  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!verifyCredentials(username, password)) {
    recordFailure(ip);
    return res.status(401).json({ success: false, message: 'Username atau password salah.' });
  }

  loginAttempts.delete(ip);
  setSessionCookie(req, res, getConfig().username);
  res.json({ success: true, username: getConfig().username });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ success: true, username: req.sessionUser });
});

router.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ success: true });
});

module.exports = { router, requireAuth };
