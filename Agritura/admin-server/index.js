const express = require('express');
const cors = require('cors');
const fsSync = require('fs');
const fs = require('fs/promises');
const path = require('path');
const {randomUUID} = require('crypto');

const ENV_FILE = path.join(__dirname, '.env');
try {
  const envRaw = fsSync.readFileSync(ENV_FILE, 'utf8');
  for (const line of envRaw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) {
      continue;
    }
    const key = match[1];
    let value = match[2] ?? '';
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
} catch {
  // .env is optional for local development
}

const app = express();
const PORT = process.env.ADMIN_SERVER_PORT || 4000;
const DATA_FILE = path.join(__dirname, 'data', 'db.json');
const SHOPIFY_ADMIN_API_VERSION =
  process.env.SHOPIFY_ADMIN_API_VERSION || '2025-01';
const SHOPIFY_STORE_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN || '';
const SHOPIFY_ADMIN_ACCESS_TOKEN = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || '';
const SHOPIFY_APP_CONTROL_CENTER_TOKEN =
  process.env.SHOPIFY_APP_CONTROL_CENTER_TOKEN || '';

app.use(cors());
app.use(express.json({limit: '2mb'}));
app.use('/admin', express.static(path.join(__dirname, '..', 'admin')));

function defaultData() {
  const now = new Date().toISOString();
  return {
    homeContent: {
      banners: [
        {
          id: randomUUID(),
          title: 'Farm Fresh Week',
          subtitle: 'Up to 30% off on selected products',
          imageUrl:
            'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=80',
          ctaText: 'Shop Now',
          ctaType: 'collection',
          ctaValue: 'all',
          shape: 'wide',
          active: true,
          priority: 1,
        },
      ],
      offers: [
        {
          id: randomUUID(),
          title: 'WELCOME20',
          subtitle: '20% off for first order',
          badge: 'New User',
          active: true,
          priority: 1,
        },
      ],
      widgets: [
        {
          id: randomUUID(),
          title: 'Free Delivery',
          subtitle: 'For orders above $35',
          icon: 'truck',
          shape: 'pill',
          active: true,
          priority: 1,
        },
        {
          id: randomUUID(),
          title: 'Express Checkout',
          subtitle: 'Fast 1-tap purchase',
          icon: 'flash',
          shape: 'square',
          active: true,
          priority: 2,
        },
      ],
    },
    pushCampaigns: [
      {
        id: randomUUID(),
        title: 'Daily Offer',
        body: 'Fresh discounts are live today.',
        type: 'offer',
        active: true,
        createdAt: now,
      },
    ],
    loyaltyProgram: {
      enabled: true,
      pointsPerCurrency: 5,
      redeemRate: 100,
      minRedeemPoints: 100,
      referralBonus: 150,
    },
    customerSnapshots: {
      wishlist: {},
      cart: {},
    },
    loyaltyLedger: {
      customers: {},
    },
    meta: {
      updatedAt: now,
    },
  };
}

async function readDB() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    const seed = defaultData();
    await writeDB(seed);
    return seed;
  }
}

async function writeDB(data) {
  data.meta = {updatedAt: new Date().toISOString()};
  await fs.mkdir(path.dirname(DATA_FILE), {recursive: true});
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
}

function sortActive(items = []) {
  return items
    .filter(item => item.active !== false)
    .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));
}

const CONTROL_CENTER_SECTIONS = new Set(['banners', 'offers', 'widgets']);

function validateControlCenterSection(raw) {
  const section = String(raw || '')
    .trim()
    .toLowerCase();
  return CONTROL_CENTER_SECTIONS.has(section) ? section : null;
}

function requireShopifyAppToken(req, res, next) {
  if (!SHOPIFY_APP_CONTROL_CENTER_TOKEN) {
    return res.status(503).json({
      error:
        'Shopify app integration token is not configured. Set SHOPIFY_APP_CONTROL_CENTER_TOKEN in admin-server/.env',
    });
  }

  const authHeader = req.headers.authorization || '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const bearerToken = bearerMatch?.[1]?.trim();
  const headerToken = String(
    req.headers['x-agritura-control-center-token'] || '',
  ).trim();
  const token = bearerToken || headerToken;

  if (!token || token !== SHOPIFY_APP_CONTROL_CENTER_TOKEN) {
    return res.status(401).json({error: 'Unauthorized'});
  }

  return next();
}

function normalizeControlCenterItem(section, item = {}) {
  const incoming = item && typeof item === 'object' ? item : {};
  const common = {
    id: String(incoming.id || randomUUID()),
    title: String(incoming.title || ''),
    subtitle: String(incoming.subtitle || ''),
    active: incoming.active !== false,
    priority: Number.isFinite(Number(incoming.priority))
      ? Number(incoming.priority)
      : 999,
  };

  if (section === 'banners') {
    return {
      ...common,
      imageUrl: String(incoming.imageUrl || ''),
      ctaText: String(incoming.ctaText || ''),
      ctaType: String(incoming.ctaType || ''),
      ctaValue: String(incoming.ctaValue || ''),
      shape: String(incoming.shape || 'wide'),
    };
  }

  if (section === 'offers') {
    return {
      ...common,
      badge: String(incoming.badge || ''),
    };
  }

  return {
    ...common,
    icon: String(incoming.icon || ''),
    shape: String(incoming.shape || 'pill'),
  };
}

function ensureCustomer(db, customerId) {
  if (!db.loyaltyLedger.customers[customerId]) {
    db.loyaltyLedger.customers[customerId] = {
      points: 0,
      referralCount: 0,
      history: [],
    };
  }
  return db.loyaltyLedger.customers[customerId];
}

function hasShopifyAdminConfig() {
  return Boolean(SHOPIFY_STORE_DOMAIN && SHOPIFY_ADMIN_ACCESS_TOKEN);
}

async function shopifyAdminRequest(pathname) {
  const response = await fetch(
    `https://${SHOPIFY_STORE_DOMAIN}/admin/api/${SHOPIFY_ADMIN_API_VERSION}${pathname}`,
    {
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': SHOPIFY_ADMIN_ACCESS_TOKEN,
      },
    },
  );

  if (!response.ok) {
    throw new Error(`Shopify admin request failed (${response.status})`);
  }

  return response.json();
}

async function shopifyAdminGraphqlRequest(query, variables = {}) {
  const response = await fetch(
    `https://${SHOPIFY_STORE_DOMAIN}/admin/api/${SHOPIFY_ADMIN_API_VERSION}/graphql.json`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': SHOPIFY_ADMIN_ACCESS_TOKEN,
      },
      body: JSON.stringify({query, variables}),
    },
  );

  if (!response.ok) {
    throw new Error(
      `Shopify admin GraphQL request failed (${response.status})`,
    );
  }

  const payload = await response.json();
  if (Array.isArray(payload?.errors) && payload.errors.length) {
    throw new Error(payload.errors.map(item => item.message).join(', '));
  }
  if (Array.isArray(payload?.data?.shop?.shopPolicies)) {
    return payload.data;
  }
  if (payload?.data) {
    return payload.data;
  }

  throw new Error('No data returned from Shopify admin GraphQL API');
}

function parseCustomerNumericId(customerId) {
  if (!customerId) {
    return null;
  }
  const raw = String(customerId);
  const gidMatch = raw.match(/gid:\/\/shopify\/Customer\/(\d+)/);
  if (gidMatch?.[1]) {
    return Number(gidMatch[1]);
  }
  const direct = raw.match(/^(\d+)$/);
  if (direct?.[1]) {
    return Number(direct[1]);
  }
  return null;
}

async function checkCustomerInSavedSearch(customerNumericId, savedSearchId) {
  try {
    const savedSearchPayload = await shopifyAdminRequest(
      `/customer_saved_searches/${encodeURIComponent(savedSearchId)}.json`,
    );
    const query = savedSearchPayload?.customer_saved_search?.query;
    if (!query) {
      return false;
    }
    const combinedQuery = `${query} AND id:${customerNumericId}`;
    const customersPayload = await shopifyAdminRequest(
      `/customers/search.json?query=${encodeURIComponent(
        combinedQuery,
      )}&limit=1`,
    );
    const customers = Array.isArray(customersPayload?.customers)
      ? customersPayload.customers
      : [];
    return customers.some(item => Number(item?.id) === customerNumericId);
  } catch {
    return false;
  }
}

async function isRuleVisibleForCustomer(rule, customerNumericId) {
  const customerSelection = String(
    rule?.customer_selection || 'all',
  ).toLowerCase();
  if (customerSelection === 'all') {
    return true;
  }
  if (!customerNumericId) {
    return false;
  }

  const customerIds = Array.isArray(rule?.prerequisite_customer_ids)
    ? rule.prerequisite_customer_ids.map(id => Number(id))
    : [];
  if (customerIds.includes(customerNumericId)) {
    return true;
  }

  const savedSearchIds = Array.isArray(rule?.prerequisite_saved_search_ids)
    ? rule.prerequisite_saved_search_ids
    : [];
  if (!savedSearchIds.length) {
    return false;
  }

  for (const savedSearchId of savedSearchIds) {
    // Evaluate dynamic customer segment membership from saved search.
    // If this check fails, rule remains hidden to avoid leaking segment-only codes.
    const inSegment = await checkCustomerInSavedSearch(
      customerNumericId,
      savedSearchId,
    );
    if (inSegment) {
      return true;
    }
  }

  return false;
}

async function fetchActiveShopifyDiscountCodes(customerId) {
  if (!hasShopifyAdminConfig()) {
    return [];
  }

  const customerNumericId = parseCustomerNumericId(customerId);
  const now = new Date();
  const rulesPayload = await shopifyAdminRequest(
    '/price_rules.json?limit=250&status=active',
  );
  const rules = Array.isArray(rulesPayload?.price_rules)
    ? rulesPayload.price_rules
    : [];
  const activeTimeRules = rules.filter(rule => {
    const startsAt = rule?.starts_at ? new Date(rule.starts_at) : null;
    const endsAt = rule?.ends_at ? new Date(rule.ends_at) : null;
    if (startsAt && startsAt > now) {
      return false;
    }
    if (endsAt && endsAt < now) {
      return false;
    }
    return true;
  });
  const activeRules = [];
  for (const rule of activeTimeRules) {
    // Filter by customer context so segment/customer-specific codes are only shown to eligible users.
    // This keeps visibility aligned with Shopify rule targeting.
    if (await isRuleVisibleForCustomer(rule, customerNumericId)) {
      activeRules.push(rule);
    }
  }

  const codeEntries = [];
  for (const rule of activeRules) {
    const discountPayload = await shopifyAdminRequest(
      `/price_rules/${encodeURIComponent(
        rule.id,
      )}/discount_codes.json?limit=250`,
    );
    const codes = Array.isArray(discountPayload?.discount_codes)
      ? discountPayload.discount_codes
      : [];
    for (const item of codes) {
      if (!item?.code) {
        continue;
      }
      codeEntries.push({
        id: String(item.id ?? `${rule.id}-${item.code}`),
        code: item.code,
        title: rule.title ?? item.code,
        startsAt: rule.starts_at ?? null,
        endsAt: rule.ends_at ?? null,
      });
    }
  }

  return codeEntries;
}

function normalizePolicyByType(policies = []) {
  const map = {
    privacyPolicy: null,
    termsOfService: null,
    refundPolicy: null,
    shippingPolicy: null,
    contactInformation: null,
    legalNotice: null,
    subscriptionPolicy: null,
    termsOfSale: null,
    shopPolicies: [],
  };

  for (const policy of policies) {
    if (!policy?.type) {
      continue;
    }

    map.shopPolicies.push(policy);

    if (policy.type === 'PRIVACY_POLICY') {
      map.privacyPolicy = policy;
    } else if (policy.type === 'TERMS_OF_SERVICE') {
      map.termsOfService = policy;
    } else if (policy.type === 'REFUND_POLICY') {
      map.refundPolicy = policy;
    } else if (policy.type === 'SHIPPING_POLICY') {
      map.shippingPolicy = policy;
    } else if (policy.type === 'CONTACT_INFORMATION') {
      map.contactInformation = policy;
    } else if (policy.type === 'LEGAL_NOTICE') {
      map.legalNotice = policy;
    } else if (policy.type === 'SUBSCRIPTION_POLICY') {
      map.subscriptionPolicy = policy;
    } else if (policy.type === 'TERMS_OF_SALE') {
      map.termsOfSale = policy;
    }
  }

  return map;
}

async function fetchLocalizedShopPolicies(locale) {
  const policyListQuery = `
    query ShopPolicyList {
      shop {
        shopPolicies {
          id
          url
          body
          type
          title
          translations {
            key
            locale
            value
          }
        }
      }
    }
  `;

  const data = await shopifyAdminGraphqlRequest(policyListQuery);
  const policies = Array.isArray(data?.shop?.shopPolicies)
    ? data.shop.shopPolicies
    : [];
  const localizedPolicies = [];

  for (const policy of policies) {
    let translatedTitle = policy.title;
    let translatedBody = policy.body;
    const translations = Array.isArray(policy?.translations)
      ? policy.translations
      : [];
    const normalizedLocale = String(locale || '')
      .trim()
      .toLowerCase();
    const localePrefix = normalizedLocale.split(/[-_]/)[0];
    const matchingTranslations = translations.filter(entry => {
      const entryLocale = String(entry?.locale || '')
        .trim()
        .toLowerCase();
      const entryPrefix = entryLocale.split(/[-_]/)[0];
      return (
        entryLocale === normalizedLocale ||
        entryLocale === localePrefix ||
        entryPrefix === normalizedLocale ||
        entryPrefix === localePrefix
      );
    });

    for (const entry of matchingTranslations) {
      if (entry?.key === 'title' && entry.value) {
        translatedTitle = entry.value;
      } else if (entry?.key === 'body' && entry.value) {
        translatedBody = entry.value;
      }
    }

    localizedPolicies.push({
      ...policy,
      title: translatedTitle,
      body: translatedBody,
    });
  }

  return normalizePolicyByType(localizedPolicies);
}

app.get('/api/admin/dashboard', async (_req, res) => {
  const db = await readDB();
  const customerIds = Array.from(
    new Set([
      ...Object.keys(db.customerSnapshots.wishlist),
      ...Object.keys(db.customerSnapshots.cart),
      ...Object.keys(db.loyaltyLedger.customers),
    ]),
  );

  const customers = customerIds.map(customerId => ({
    customerId,
    wishlistCount:
      db.customerSnapshots.wishlist[customerId]?.items?.length ?? 0,
    cartLines: db.customerSnapshots.cart[customerId]?.lines?.length ?? 0,
    cartSubtotal: db.customerSnapshots.cart[customerId]?.subtotal ?? 0,
    points: db.loyaltyLedger.customers[customerId]?.points ?? 0,
  }));

  res.json({
    homeContent: db.homeContent,
    pushCampaigns: db.pushCampaigns,
    loyaltyProgram: db.loyaltyProgram,
    customers,
    meta: db.meta,
  });
});

app.put('/api/admin/home-content', async (req, res) => {
  const db = await readDB();
  const payload = req.body ?? {};
  db.homeContent = {
    banners: Array.isArray(payload.banners)
      ? payload.banners
      : db.homeContent.banners,
    offers: Array.isArray(payload.offers)
      ? payload.offers
      : db.homeContent.offers,
    widgets: Array.isArray(payload.widgets)
      ? payload.widgets
      : db.homeContent.widgets,
  };
  await writeDB(db);
  res.json({ok: true, homeContent: db.homeContent});
});

app.get(
  '/api/shopify-app/control-center',
  requireShopifyAppToken,
  async (_req, res) => {
    const db = await readDB();
    res.json({ok: true, homeContent: db.homeContent, meta: db.meta});
  },
);

app.put(
  '/api/shopify-app/control-center',
  requireShopifyAppToken,
  async (req, res) => {
    const db = await readDB();
    const payload = req.body ?? {};

    if (Array.isArray(payload.banners)) {
      db.homeContent.banners = payload.banners.map(item =>
        normalizeControlCenterItem('banners', item),
      );
    }
    if (Array.isArray(payload.offers)) {
      db.homeContent.offers = payload.offers.map(item =>
        normalizeControlCenterItem('offers', item),
      );
    }
    if (Array.isArray(payload.widgets)) {
      db.homeContent.widgets = payload.widgets.map(item =>
        normalizeControlCenterItem('widgets', item),
      );
    }

    await writeDB(db);
    res.json({ok: true, homeContent: db.homeContent});
  },
);

app.post(
  '/api/shopify-app/control-center/:section',
  requireShopifyAppToken,
  async (req, res) => {
    const section = validateControlCenterSection(req.params.section);
    if (!section) {
      return res
        .status(400)
        .json({error: 'Invalid section. Use banners, offers, or widgets'});
    }

    const db = await readDB();
    const entry = normalizeControlCenterItem(section, req.body);
    db.homeContent[section].push(entry);
    await writeDB(db);
    res.status(201).json({ok: true, item: entry, homeContent: db.homeContent});
  },
);

app.put(
  '/api/shopify-app/control-center/:section/:id',
  requireShopifyAppToken,
  async (req, res) => {
    const section = validateControlCenterSection(req.params.section);
    if (!section) {
      return res
        .status(400)
        .json({error: 'Invalid section. Use banners, offers, or widgets'});
    }

    const db = await readDB();
    const index = db.homeContent[section].findIndex(
      item => String(item.id) === String(req.params.id),
    );
    if (index === -1) {
      return res.status(404).json({error: 'Item not found'});
    }

    const merged = {
      ...db.homeContent[section][index],
      ...(req.body && typeof req.body === 'object' ? req.body : {}),
      id: String(req.params.id),
    };
    db.homeContent[section][index] = normalizeControlCenterItem(
      section,
      merged,
    );
    await writeDB(db);
    res.json({
      ok: true,
      item: db.homeContent[section][index],
      homeContent: db.homeContent,
    });
  },
);

app.delete(
  '/api/shopify-app/control-center/:section/:id',
  requireShopifyAppToken,
  async (req, res) => {
    const section = validateControlCenterSection(req.params.section);
    if (!section) {
      return res
        .status(400)
        .json({error: 'Invalid section. Use banners, offers, or widgets'});
    }

    const db = await readDB();
    const before = db.homeContent[section].length;
    db.homeContent[section] = db.homeContent[section].filter(
      item => String(item.id) !== String(req.params.id),
    );

    if (before === db.homeContent[section].length) {
      return res.status(404).json({error: 'Item not found'});
    }

    await writeDB(db);
    return res.json({ok: true, homeContent: db.homeContent});
  },
);

app.post('/api/admin/push-campaigns', async (req, res) => {
  const db = await readDB();
  const payload = req.body ?? {};
  const campaign = {
    id: randomUUID(),
    title: payload.title ?? 'Untitled Campaign',
    body: payload.body ?? '',
    type: payload.type ?? 'offer',
    active: payload.active !== false,
    createdAt: new Date().toISOString(),
  };
  db.pushCampaigns.unshift(campaign);
  await writeDB(db);
  res.json({ok: true, campaign});
});

app.put('/api/admin/push-campaigns/:id', async (req, res) => {
  const db = await readDB();
  const idx = db.pushCampaigns.findIndex(item => item.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({error: 'Campaign not found'});
  }
  db.pushCampaigns[idx] = {...db.pushCampaigns[idx], ...req.body};
  await writeDB(db);
  res.json({ok: true, campaign: db.pushCampaigns[idx]});
});

app.delete('/api/admin/push-campaigns/:id', async (req, res) => {
  const db = await readDB();
  db.pushCampaigns = db.pushCampaigns.filter(item => item.id !== req.params.id);
  await writeDB(db);
  res.json({ok: true});
});

app.put('/api/admin/loyalty-program', async (req, res) => {
  const db = await readDB();
  db.loyaltyProgram = {...db.loyaltyProgram, ...req.body};
  await writeDB(db);
  res.json({ok: true, loyaltyProgram: db.loyaltyProgram});
});

app.get('/api/admin/customer/:customerId', async (req, res) => {
  const db = await readDB();
  const customerId = req.params.customerId;
  res.json({
    customerId,
    wishlist: db.customerSnapshots.wishlist[customerId] ?? {items: []},
    cart: db.customerSnapshots.cart[customerId] ?? {lines: []},
    loyalty: db.loyaltyLedger.customers[customerId] ?? {points: 0, history: []},
  });
});

app.get('/api/app/home-content', async (_req, res) => {
  const db = await readDB();
  res.json({
    banners: sortActive(db.homeContent.banners),
    offers: sortActive(db.homeContent.offers),
    widgets: sortActive(db.homeContent.widgets),
  });
});

app.get('/api/app/shopify-discount-codes', async (req, res) => {
  try {
    const customerId = req.query?.customerId;
    const codes = await fetchActiveShopifyDiscountCodes(customerId);
    return res.json({codes, source: 'shopify'});
  } catch (error) {
    return res.status(500).json({
      error: error?.message ?? 'Unable to fetch Shopify discount codes',
      codes: [],
    });
  }
});

app.get('/api/app/policies', async (req, res) => {
  try {
    if (!hasShopifyAdminConfig()) {
      return res.status(503).json({
        error:
          'Shopify admin policy integration is not configured. Set SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_ACCESS_TOKEN in admin-server/.env',
      });
    }

    const rawLocale =
      String(
        req.headers['x-app-language'] ||
          req.headers['accept-language'] ||
          req.query?.lang ||
          'en',
      )
        .trim()
        .toLowerCase() || 'en';
    const locale = rawLocale.split(',')[0].trim() || 'en';
    const policies = await fetchLocalizedShopPolicies(locale);
    return res.json(policies);
  } catch (error) {
    return res.status(500).json({
      error: error?.message ?? 'Unable to fetch Shopify policies',
    });
  }
});

app.get('/api/app/push-campaigns', async (_req, res) => {
  const db = await readDB();
  res.json(
    db.pushCampaigns
      .filter(item => item.active !== false)
      .slice(0, 20)
      .map(item => ({
        id: item.id,
        title: item.title,
        body: item.body,
        type: item.type,
        createdAt: item.createdAt,
      })),
  );
});

app.get('/api/app/loyalty-program', async (_req, res) => {
  const db = await readDB();
  res.json(db.loyaltyProgram);
});

app.get('/api/app/customer/:customerId/loyalty', async (req, res) => {
  const db = await readDB();
  const customer = ensureCustomer(db, req.params.customerId);
  res.json(customer);
});

app.post('/api/app/sync/wishlist', async (req, res) => {
  const db = await readDB();
  const {customerId, items = []} = req.body ?? {};
  if (!customerId) {
    return res.status(400).json({error: 'customerId is required'});
  }
  db.customerSnapshots.wishlist[customerId] = {
    items,
    updatedAt: new Date().toISOString(),
  };
  await writeDB(db);
  res.json({ok: true});
});

app.post('/api/app/sync/cart', async (req, res) => {
  const db = await readDB();
  const {
    customerId,
    lines = [],
    subtotal = 0,
    currency = 'USD',
  } = req.body ?? {};
  if (!customerId) {
    return res.status(400).json({error: 'customerId is required'});
  }
  db.customerSnapshots.cart[customerId] = {
    lines,
    subtotal,
    currency,
    updatedAt: new Date().toISOString(),
  };
  await writeDB(db);
  res.json({ok: true});
});

app.post('/api/app/loyalty/checkout', async (req, res) => {
  const db = await readDB();
  const {customerId, subtotal = 0, orderId = randomUUID()} = req.body ?? {};
  if (!customerId) {
    return res.status(400).json({error: 'customerId is required'});
  }

  const loyalty = ensureCustomer(db, customerId);
  const pointsEarned = db.loyaltyProgram.enabled
    ? Math.max(
        0,
        Math.floor(
          Number(subtotal) * Number(db.loyaltyProgram.pointsPerCurrency || 0),
        ),
      )
    : 0;

  loyalty.points += pointsEarned;
  loyalty.history.unshift({
    id: randomUUID(),
    type: 'checkout',
    orderId,
    subtotal,
    points: pointsEarned,
    createdAt: new Date().toISOString(),
  });

  await writeDB(db);
  res.json({ok: true, pointsEarned, totalPoints: loyalty.points});
});

app.post('/api/app/loyalty/referral', async (req, res) => {
  const db = await readDB();
  const {referrerId, referredCustomerId} = req.body ?? {};
  if (!referrerId || !referredCustomerId) {
    return res
      .status(400)
      .json({error: 'referrerId and referredCustomerId are required'});
  }

  const loyalty = ensureCustomer(db, referrerId);
  const alreadyRewarded = loyalty.history.some(
    item =>
      item.type === 'referral' &&
      item.referredCustomerId === referredCustomerId,
  );

  if (alreadyRewarded) {
    return res.json({ok: true, pointsEarned: 0, totalPoints: loyalty.points});
  }

  const points = Number(db.loyaltyProgram.referralBonus || 0);
  loyalty.points += points;
  loyalty.referralCount += 1;
  loyalty.history.unshift({
    id: randomUUID(),
    type: 'referral',
    referredCustomerId,
    points,
    createdAt: new Date().toISOString(),
  });

  await writeDB(db);
  res.json({ok: true, pointsEarned: points, totalPoints: loyalty.points});
});

app.get('/', (_req, res) => {
  res.redirect('/admin');
});

app.listen(PORT, async () => {
  await readDB();
  console.log(`Admin server running on http://localhost:${PORT}`);
});
