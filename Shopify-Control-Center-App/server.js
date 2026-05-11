const express = require('express');
const crypto = require('crypto');
const fs = require('fs/promises');
const fsSync = require('fs');
const path = require('path');

const ROOT = __dirname;
const ENV_PATH = path.join(ROOT, '.env');
const TOKENS_PATH = path.join(ROOT, 'data', 'tokens.json');
const DATA_PATH = path.join(ROOT, 'data', 'db.json');

loadEnvFile(ENV_PATH);

const PORT = Number(process.env.PORT || 3000);
const APP_BASE_URL = String(process.env.APP_BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const SHOPIFY_API_KEY = process.env.SHOPIFY_API_KEY || '';
const SHOPIFY_API_SECRET = process.env.SHOPIFY_API_SECRET || '';
const SHOPIFY_SCOPES = process.env.SHOPIFY_SCOPES || 'read_products';

const CONTROL_CENTER_SECTIONS = new Set(['banners', 'offers', 'widgets']);

const app = express();
app.use(express.json({limit: '2mb'}));
app.use('/public', express.static(path.join(ROOT, 'public')));

const transientStates = new Map();

function loadEnvFile(file) {
  if (!fsSync.existsSync(file)) {
    return;
  }
  const raw = fsSync.readFileSync(file, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) {
      continue;
    }
    const key = match[1];
    let value = match[2] || '';
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function isValidShopDomain(shop) {
  return /^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$/.test(String(shop || ''));
}

function signValue(value) {
  const digest = crypto.createHmac('sha256', SHOPIFY_API_SECRET).update(value).digest('hex');
  return `${value}.${digest}`;
}

function verifySignedValue(signedValue) {
  if (!signedValue || !SHOPIFY_API_SECRET) {
    return null;
  }
  const parts = String(signedValue).split('.');
  if (parts.length < 2) {
    return null;
  }
  const value = parts.slice(0, -1).join('.');
  const signature = parts[parts.length - 1];
  const expected = crypto.createHmac('sha256', SHOPIFY_API_SECRET).update(value).digest('hex');
  if (signature.length !== expected.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return null;
  }
  return value;
}

function parseCookieHeader(cookieHeader) {
  const out = {};
  for (const pair of String(cookieHeader || '').split(';')) {
    const [k, ...rest] = pair.trim().split('=');
    if (!k || !rest.length) {
      continue;
    }
    out[k] = decodeURIComponent(rest.join('='));
  }
  return out;
}

function getRawQueryString(req) {
  const original = req.originalUrl || req.url || '';
  const i = original.indexOf('?');
  return i >= 0 ? original.slice(i + 1) : '';
}

function validateShopifyHmac(req) {
  if (!SHOPIFY_API_SECRET) {
    return false;
  }
  const rawQuery = getRawQueryString(req);
  const params = new URLSearchParams(rawQuery);
  const hmac = params.get('hmac') || '';
  if (!hmac) {
    return false;
  }

  const pairs = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hmac' || key === 'signature') {
      continue;
    }
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const message = pairs.join('&');
  const digest = crypto.createHmac('sha256', SHOPIFY_API_SECRET).update(message).digest('hex');

  if (hmac.length !== digest.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(digest));
}

async function readTokenStore() {
  try {
    const raw = await fs.readFile(TOKENS_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function writeTokenStore(data) {
  await fs.mkdir(path.dirname(TOKENS_PATH), {recursive: true});
  await fs.writeFile(TOKENS_PATH, JSON.stringify(data, null, 2));
}

async function getAccessToken(shop) {
  const store = await readTokenStore();
  return store[shop]?.accessToken || null;
}

function ensureEnvConfigured(req, res, next) {
  if (!SHOPIFY_API_KEY || !SHOPIFY_API_SECRET) {
    return res.status(500).json({
      error: 'Missing SHOPIFY_API_KEY or SHOPIFY_API_SECRET in .env'
    });
  }
  return next();
}

function resolveShopFromRequest(req) {
  const queryShop = String(req.query.shop || '').trim();
  if (isValidShopDomain(queryShop)) {
    return queryShop;
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  const signedSession = cookies.shop_session;
  const sessionShop = verifySignedValue(signedSession || '');
  return isValidShopDomain(sessionShop) ? sessionShop : '';
}

function setCookie(res, name, value, options = {}) {
  const attrs = [`${name}=${encodeURIComponent(value)}`];
  attrs.push(`Path=${options.path || '/'}`);
  if (options.httpOnly !== false) {
    attrs.push('HttpOnly');
  }
  attrs.push('SameSite=None');
  if (String(APP_BASE_URL).startsWith('https://')) {
    attrs.push('Secure');
  }
  if (options.maxAge) {
    attrs.push(`Max-Age=${options.maxAge}`);
  }
  res.append('Set-Cookie', attrs.join('; '));
}

function requireInstalledShop(req, res, next) {
  const shop = resolveShopFromRequest(req);
  if (!shop) {
    return res.status(401).json({error: 'Missing or invalid shop'});
  }

  getAccessToken(shop)
    .then(token => {
      if (!token) {
        return res.status(401).json({error: 'Shop is not installed'});
      }
      req.shop = shop;
      req.shopAccessToken = token;
      return next();
    })
    .catch(() => res.status(500).json({error: 'Unable to verify installation'}));
}

function defaultData() {
  const now = new Date().toISOString();
  return {
    homeContent: {
      banners: [
        {
          id: crypto.randomUUID(),
          title: 'Farm Fresh Week',
          subtitle: 'Up to 30% off on selected products',
          imageUrl:
            'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80',
          ctaText: 'Shop Now',
          ctaType: 'collection',
          ctaValue: 'all',
          shape: 'wide',
          active: true,
          priority: 1
        }
      ],
      offers: [
        {
          id: crypto.randomUUID(),
          title: 'WELCOME20',
          subtitle: '20% off for first order',
          badge: 'New User',
          active: true,
          priority: 1
        }
      ],
      widgets: [
        {
          id: crypto.randomUUID(),
          title: 'Free Delivery',
          subtitle: 'For orders above $35',
          icon: 'truck',
          shape: 'pill',
          active: true,
          priority: 1
        }
      ]
    },
    pushCampaigns: [],
    loyaltyProgram: {
      enabled: true,
      pointsPerCurrency: 5,
      redeemRate: 100,
      minRedeemPoints: 100,
      referralBonus: 150
    },
    customerSnapshots: {
      wishlist: {},
      cart: {}
    },
    loyaltyLedger: {
      customers: {}
    },
    meta: {
      updatedAt: now
    }
  };
}

async function readDB() {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid DB format');
    }
    const seed = defaultData();
    // Merge missing keys (like policies) from seed
    return {
      ...seed,
      ...parsed,
      policies: parsed.policies || seed.policies
    };
  } catch {
    const seed = defaultData();
    await writeDB(seed);
    return seed;
  }
}

async function writeDB(data) {
  data.meta = {updatedAt: new Date().toISOString()};
  await fs.mkdir(path.dirname(DATA_PATH), {recursive: true});
  await fs.writeFile(DATA_PATH, JSON.stringify(data, null, 2));
}

function sortActive(items = []) {
  return items
    .filter(item => item.active !== false)
    .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));
}

function validateControlCenterSection(raw) {
  const section = String(raw || '').trim().toLowerCase();
  return CONTROL_CENTER_SECTIONS.has(section) ? section : null;
}

function normalizeControlCenterItem(section, item = {}) {
  const incoming = item && typeof item === 'object' ? item : {};
  const common = {
    id: String(incoming.id || crypto.randomUUID()),
    title: String(incoming.title || ''),
    subtitle: String(incoming.subtitle || ''),
    active: incoming.active !== false,
    priority: Number.isFinite(Number(incoming.priority)) ? Number(incoming.priority) : 999
  };

  if (section === 'banners') {
    return {
      ...common,
      imageUrl: String(incoming.imageUrl || ''),
      ctaText: String(incoming.ctaText || ''),
      ctaType: String(incoming.ctaType || ''),
      ctaValue: String(incoming.ctaValue || ''),
      shape: String(incoming.shape || 'wide')
    };
  }

  if (section === 'offers') {
    return {
      ...common,
      badge: String(incoming.badge || '')
    };
  }

  return {
    ...common,
    icon: String(incoming.icon || ''),
    shape: String(incoming.shape || 'pill')
  };
}

function ensureCustomer(db, customerId) {
  if (!db.loyaltyLedger.customers[customerId]) {
    db.loyaltyLedger.customers[customerId] = {
      points: 0,
      referralCount: 0,
      history: []
    };
  }
  return db.loyaltyLedger.customers[customerId];
}

app.get('/health', (_req, res) => {
  res.json({ok: true, appBaseUrl: APP_BASE_URL});
});

app.get('/auth', ensureEnvConfigured, (req, res) => {
  const shop = String(req.query.shop || '').trim();
  if (!isValidShopDomain(shop)) {
    return res.status(400).send('Invalid shop domain');
  }

  const state = crypto.randomBytes(16).toString('hex');
  transientStates.set(state, {shop, createdAt: Date.now()});
  setCookie(res, 'shopify_oauth_state', state, {maxAge: 300});

  const redirectUri = `${APP_BASE_URL}/auth/callback`;
  const installUrl = `https://${shop}/admin/oauth/authorize?client_id=${encodeURIComponent(
    SHOPIFY_API_KEY
  )}&scope=${encodeURIComponent(SHOPIFY_SCOPES)}&redirect_uri=${encodeURIComponent(
    redirectUri
  )}&state=${encodeURIComponent(state)}`;

  return res.redirect(installUrl);
});

app.get('/auth/callback', ensureEnvConfigured, async (req, res) => {
  const shop = String(req.query.shop || '').trim();
  const code = String(req.query.code || '').trim();
  const state = String(req.query.state || '').trim();

  if (!isValidShopDomain(shop) || !code || !state) {
    return res.status(400).send('Missing required OAuth params');
  }

  if (!validateShopifyHmac(req)) {
    return res.status(400).send('Invalid OAuth signature (hmac)');
  }

  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieState = String(cookies.shopify_oauth_state || '');
  const saved = transientStates.get(state);
  transientStates.delete(state);

  if (!saved || saved.shop !== shop || cookieState !== state) {
    return res.status(400).send('Invalid OAuth state');
  }

  const tokenResp = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      client_id: SHOPIFY_API_KEY,
      client_secret: SHOPIFY_API_SECRET,
      code
    })
  });

  if (!tokenResp.ok) {
    const text = await tokenResp.text();
    return res.status(500).send(`Token exchange failed: ${text}`);
  }

  const tokenPayload = await tokenResp.json();
  if (!tokenPayload.access_token) {
    return res.status(500).send('No access token returned by Shopify');
  }

  const store = await readTokenStore();
  store[shop] = {
    accessToken: tokenPayload.access_token,
    scope: tokenPayload.scope || SHOPIFY_SCOPES,
    installedAt: new Date().toISOString()
  };
  await writeTokenStore(store);

  setCookie(res, 'shop_session', signValue(shop), {maxAge: 60 * 60 * 24 * 7});
  return res.redirect(`/app?shop=${encodeURIComponent(shop)}`);
});

app.get('/app', ensureEnvConfigured, async (req, res) => {
  const shop = resolveShopFromRequest(req);

  if (!isValidShopDomain(shop)) {
    return res
      .status(400)
      .send('Missing shop. Open from Shopify Admin or use /auth?shop=your-shop.myshopify.com');
  }

  const accessToken = await getAccessToken(shop);
  if (!accessToken) {
    return res.redirect(`/auth?shop=${encodeURIComponent(shop)}`);
  }

  setCookie(res, 'shop_session', signValue(shop), {maxAge: 60 * 60 * 24 * 7});
  return res.sendFile(path.join(ROOT, 'public', 'app.html'));
});

app.get('/api/session', requireInstalledShop, async (req, res) => {
  res.json({ok: true, shop: req.shop});
});

app.get('/api/control-center', requireInstalledShop, async (_req, res) => {
  const db = await readDB();
  return res.json({ok: true, homeContent: db.homeContent, meta: db.meta});
});

app.put('/api/control-center', requireInstalledShop, async (req, res) => {
  const db = await readDB();
  const payload = req.body ?? {};

  if (Array.isArray(payload.banners)) {
    db.homeContent.banners = payload.banners.map(item => normalizeControlCenterItem('banners', item));
  }
  if (Array.isArray(payload.offers)) {
    db.homeContent.offers = payload.offers.map(item => normalizeControlCenterItem('offers', item));
  }
  if (Array.isArray(payload.widgets)) {
    db.homeContent.widgets = payload.widgets.map(item => normalizeControlCenterItem('widgets', item));
  }

  await writeDB(db);
  return res.json({ok: true, homeContent: db.homeContent});
});

app.post('/api/control-center/:section', requireInstalledShop, async (req, res) => {
  const section = validateControlCenterSection(req.params.section);
  if (!section) {
    return res.status(400).json({error: 'Invalid section. Use banners, offers, or widgets'});
  }

  const db = await readDB();
  const entry = normalizeControlCenterItem(section, req.body || {});
  db.homeContent[section].push(entry);
  await writeDB(db);
  return res.status(201).json({ok: true, item: entry, homeContent: db.homeContent});
});

app.put('/api/control-center/:section/:id', requireInstalledShop, async (req, res) => {
  const section = validateControlCenterSection(req.params.section);
  if (!section) {
    return res.status(400).json({error: 'Invalid section. Use banners, offers, or widgets'});
  }

  const db = await readDB();
  const index = db.homeContent[section].findIndex(item => String(item.id) === String(req.params.id));
  if (index === -1) {
    return res.status(404).json({error: 'Item not found'});
  }

  const merged = {
    ...db.homeContent[section][index],
    ...(req.body && typeof req.body === 'object' ? req.body : {}),
    id: String(req.params.id)
  };
  db.homeContent[section][index] = normalizeControlCenterItem(section, merged);
  await writeDB(db);
  return res.json({ok: true, item: db.homeContent[section][index], homeContent: db.homeContent});
});

app.delete('/api/control-center/:section/:id', requireInstalledShop, async (req, res) => {
  const section = validateControlCenterSection(req.params.section);
  if (!section) {
    return res.status(400).json({error: 'Invalid section. Use banners, offers, or widgets'});
  }

  const db = await readDB();
  const before = db.homeContent[section].length;
  db.homeContent[section] = db.homeContent[section].filter(item => String(item.id) !== String(req.params.id));

  if (before === db.homeContent[section].length) {
    return res.status(404).json({error: 'Item not found'});
  }

  await writeDB(db);
  return res.json({ok: true, homeContent: db.homeContent});
});

app.get('/api/app/home-content', async (_req, res) => {
  const db = await readDB();
  return res.json({
    banners: sortActive(db.homeContent.banners),
    offers: sortActive(db.homeContent.offers),
    widgets: sortActive(db.homeContent.widgets)
  });
});

app.get('/api/app/push-campaigns', async (_req, res) => {
  const db = await readDB();
  return res.json(
    db.pushCampaigns
      .filter(item => item.active !== false)
      .slice(0, 20)
      .map(item => ({
        id: item.id,
        title: item.title,
        body: item.body,
        type: item.type,
        createdAt: item.createdAt
      }))
  );
});

app.get('/api/app/loyalty-program', async (_req, res) => {
  const db = await readDB();
  return res.json(db.loyaltyProgram);
});

app.get('/api/app/policies', async (req, res) => {
  try {
    const shop = process.env.SHOPIFY_STORE_DOMAIN;
    const accessToken = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN;

    if (!shop || !accessToken) {
      return res.status(500).json({
        error: 'Shopify admin policy integration is not configured. Set SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_ACCESS_TOKEN in .env'
      });
    }

    const response = await fetch(`https://${shop}/admin/api/2024-01/policies.json`, {
      method: 'GET',
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      const text = await response.text();
      return res.status(500).json({ error: text });
    }

    const data = await response.json();

    const policies = {
      privacyPolicy: data.policies.find(p => p.type === 'privacy_policy') || null,
      termsOfService: data.policies.find(p => p.type === 'terms_of_service') || null,
      refundPolicy: data.policies.find(p => p.type === 'refund_policy') || null,
      shippingPolicy: data.policies.find(p => p.type === 'shipping_policy') || null,
    };

    return res.json(policies);

  } catch (err) {
    console.error('Policy fetch error:', err);
    return res.status(500).json({ error: 'Failed to fetch policies' });
  }
});

app.get('/api/app/customer/:customerId/loyalty', async (req, res) => {
  const db = await readDB();
  const customer = ensureCustomer(db, req.params.customerId);
  return res.json(customer);
});

app.post('/api/app/sync/wishlist', async (req, res) => {
  const db = await readDB();
  const {customerId, items = []} = req.body ?? {};
  if (!customerId) {
    return res.status(400).json({error: 'customerId is required'});
  }

  db.customerSnapshots.wishlist[customerId] = {
    items,
    updatedAt: new Date().toISOString()
  };
  await writeDB(db);
  return res.json({ok: true});
});

app.post('/api/app/sync/cart', async (req, res) => {
  const db = await readDB();
  const {customerId, lines = [], subtotal = 0, currency = 'USD'} = req.body ?? {};
  if (!customerId) {
    return res.status(400).json({error: 'customerId is required'});
  }

  db.customerSnapshots.cart[customerId] = {
    lines,
    subtotal,
    currency,
    updatedAt: new Date().toISOString()
  };

  await writeDB(db);
  return res.json({ok: true});
});

app.post('/api/app/loyalty/checkout', async (req, res) => {
  const db = await readDB();
  const {customerId, subtotal = 0, orderId = crypto.randomUUID()} = req.body ?? {};
  if (!customerId) {
    return res.status(400).json({error: 'customerId is required'});
  }

  const loyalty = ensureCustomer(db, customerId);
  const pointsEarned = db.loyaltyProgram.enabled
    ? Math.max(0, Math.floor(Number(subtotal) * Number(db.loyaltyProgram.pointsPerCurrency || 0)))
    : 0;

  loyalty.points += pointsEarned;
  loyalty.history.unshift({
    id: crypto.randomUUID(),
    type: 'checkout',
    orderId,
    subtotal,
    points: pointsEarned,
    createdAt: new Date().toISOString()
  });

  await writeDB(db);
  return res.json({ok: true, pointsEarned, totalPoints: loyalty.points});
});

app.post('/api/app/loyalty/referral', async (req, res) => {
  const db = await readDB();
  const {referrerId, referredCustomerId} = req.body ?? {};
  if (!referrerId || !referredCustomerId) {
    return res.status(400).json({error: 'referrerId and referredCustomerId are required'});
  }

  const loyalty = ensureCustomer(db, referrerId);
  const alreadyRewarded = loyalty.history.some(
    item => item.type === 'referral' && item.referredCustomerId === referredCustomerId
  );

  if (alreadyRewarded) {
    return res.json({ok: true, pointsEarned: 0, totalPoints: loyalty.points});
  }

  const points = Number(db.loyaltyProgram.referralBonus || 0);
  loyalty.points += points;
  loyalty.referralCount += 1;
  loyalty.history.unshift({
    id: crypto.randomUUID(),
    type: 'referral',
    referredCustomerId,
    points,
    createdAt: new Date().toISOString()
  });

  await writeDB(db);
  return res.json({ok: true, pointsEarned: points, totalPoints: loyalty.points});
});

app.get('/api/app/shopify-discount-codes', async (_req, res) => {
  return res.json({codes: [], source: 'disabled'});
});

app.get('/', (_req, res) => {
  return res.redirect('/app');
});

app.listen(PORT, async () => {
  await readDB();
  console.log(`Shopify Control Center app running on ${APP_BASE_URL}`);
});
