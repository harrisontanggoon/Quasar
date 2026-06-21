/**
 * Quasar backend
 * ──────────────
 * Real accounts (bcrypt-hashed passwords), cookie/JWT auth, plan-gated
 * downloads, and Stripe checkout.
 *
 * Stripe runs in MOCK mode automatically whenever STRIPE_SECRET_KEY is unset,
 * so the entire flow (sign up → "buy" → unlock downloads) works locally with
 * zero configuration. Drop real keys into .env to go live.
 */
'use strict';

const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { DatabaseSync } = require('node:sqlite');

// ───────────────────────── config ─────────────────────────
const PORT = Number(process.env.PORT) || 8123;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-insecure-secret-change-me';
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || '';
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const MOCK_STRIPE = !STRIPE_SECRET_KEY;
const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${PORT}`;
const PRICE_IDS = {
  monthly: process.env.STRIPE_PRICE_MONTHLY || '',
  lifetime: process.env.STRIPE_PRICE_LIFETIME || '',
};
const stripe = MOCK_STRIPE ? null : require('stripe')(STRIPE_SECRET_KEY);

// ───────────────────────── database ─────────────────────────
const DATA_DIR = path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'quasar.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    username           TEXT    NOT NULL,
    email              TEXT    NOT NULL UNIQUE,
    password_hash      TEXT    NOT NULL,
    plan               TEXT,
    plan_since         TEXT,
    stripe_customer_id TEXT,
    created_at         TEXT    NOT NULL
  );
`);
const Q = {
  byEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
  byId: db.prepare('SELECT * FROM users WHERE id = ?'),
  insert: db.prepare(
    'INSERT INTO users (username, email, password_hash, created_at) VALUES (?, ?, ?, ?)'
  ),
  setPlanById: db.prepare('UPDATE users SET plan = ?, plan_since = ? WHERE id = ?'),
  setPlanByEmail: db.prepare('UPDATE users SET plan = ?, plan_since = ? WHERE email = ?'),
};

function publicUser(u) {
  return {
    username: u.username,
    email: u.email,
    plan: u.plan || null,
    joinedAt: new Date(u.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
  };
}

// ───────────── plan-gated download catalog (id → file) ─────────────
const DOWNLOADS_DIR = path.join(__dirname, 'downloads');
const CATALOG = {
  main: { file: 'quasar-client-1.21.11.zip', name: 'Quasar Client — Fabric 1.21.11' },
  injector: { file: 'quasar-injector.zip', name: 'Quasar Injector' },
  config: { file: 'config-pack-ghost.zip', name: 'Config Pack — Ghost Mode' },
};

// ───────────────────────── app ─────────────────────────
const app = express();
app.disable('x-powered-by');

// Stripe webhooks need the raw body for signature verification, so this route
// is mounted BEFORE express.json().
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (MOCK_STRIPE) return res.json({ received: true, mock: true });
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers['stripe-signature'],
      STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    return res.status(400).send(`Webhook signature verification failed: ${err.message}`);
  }
  if (event.type === 'checkout.session.completed') {
    const s = event.data.object;
    const plan = s.metadata && s.metadata.plan;
    const email = ((s.customer_details && s.customer_details.email) || (s.metadata && s.metadata.email) || '').toLowerCase();
    if (plan && email) Q.setPlanByEmail.run(plan, new Date().toISOString(), email);
  }
  res.json({ received: true });
});

app.use(express.json());
app.use(cookieParser());

// Attach req.user from the auth cookie when present and valid.
app.use((req, res, next) => {
  const token = req.cookies && req.cookies.qsr_token;
  if (token) {
    try {
      req.user = Q.byId.get(jwt.verify(token, JWT_SECRET).uid);
    } catch {
      /* invalid/expired token → treated as logged out */
    }
  }
  next();
});

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated.' });
  next();
}

function setAuthCookie(res, userId) {
  const token = jwt.sign({ uid: Number(userId) }, JWT_SECRET, { expiresIn: '30d' });
  res.cookie('qsr_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    secure: process.env.SECURE_COOKIES === '1',
  });
}

// ───────────────────────── auth routes ─────────────────────────
app.post('/api/auth/register', async (req, res) => {
  const username = String(req.body.username || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (username.length < 3) return res.status(400).json({ error: 'Username must be at least 3 characters.' });
  if (!email.includes('@')) return res.status(400).json({ error: 'Please enter a valid email.' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  if (Q.byEmail.get(email)) return res.status(409).json({ error: 'An account with that email already exists.' });

  const hash = await bcrypt.hash(password, 10);
  const info = Q.insert.run(username, email, hash, new Date().toISOString());
  setAuthCookie(res, info.lastInsertRowid);
  res.json({ user: publicUser(Q.byId.get(info.lastInsertRowid)) });
});

app.post('/api/auth/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = Q.byEmail.get(email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  setAuthCookie(res, user.id);
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('qsr_token');
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// ───────────────────────── checkout ─────────────────────────
app.post('/api/checkout', requireAuth, async (req, res) => {
  const plan = req.body.plan;
  if (!['monthly', 'lifetime'].includes(plan)) return res.status(400).json({ error: 'Unknown plan.' });

  if (MOCK_STRIPE) {
    // No Stripe keys configured: return a local URL that completes the purchase,
    // mirroring the "redirect to Stripe and come back" flow.
    return res.json({ url: `/api/checkout/mock-complete?plan=${plan}`, mock: true });
  }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: plan === 'lifetime' ? 'payment' : 'subscription',
      line_items: [{ price: PRICE_IDS[plan], quantity: 1 }],
      customer_email: req.user.email,
      metadata: { plan, email: req.user.email },
      success_url: `${PUBLIC_URL}/?payment=success`,
      cancel_url: `${PUBLIC_URL}/?payment=cancelled`,
    });
    res.json({ url: session.url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mock-only: stands in for Stripe checkout + webhook during local development.
app.get('/api/checkout/mock-complete', requireAuth, (req, res) => {
  if (!MOCK_STRIPE) return res.status(404).end();
  const plan = req.query.plan;
  if (!['monthly', 'lifetime'].includes(plan)) return res.status(400).send('Unknown plan');
  Q.setPlanById.run(plan, new Date().toISOString(), req.user.id);
  res.redirect('/?payment=success');
});

// ───────────────────────── gated downloads ─────────────────────────
app.get('/api/download/:item', requireAuth, (req, res) => {
  const item = CATALOG[req.params.item];
  if (!item) return res.status(404).json({ error: 'Unknown download.' });
  if (!req.user.plan) return res.status(403).json({ error: 'An active plan is required to download.' });

  const filePath = path.join(DOWNLOADS_DIR, item.file);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not available yet.' });
  res.download(filePath, item.file);
});

// ───────────────────────── static frontend ─────────────────────────
const SITE_DIR = path.join(__dirname, '..', 'Website');
app.use(express.static(SITE_DIR));
app.get('/', (req, res) => res.sendFile(path.join(SITE_DIR, 'quasarindex.html')));

app.listen(PORT, () => {
  console.log(`Quasar backend listening on ${PUBLIC_URL}`);
  console.log(`Stripe: ${MOCK_STRIPE ? 'MOCK mode (no keys — purchases auto-complete)' : 'LIVE'}`);
});
