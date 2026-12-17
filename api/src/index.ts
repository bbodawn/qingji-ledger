import { Hono } from 'hono';
import { cors } from 'hono/cors';
import {
  calculateDailyRemainingCents,
  formatCentsToYuan,
  getCurrentCstMonth,
  getMonthRange,
  normalizeOccurredAt,
} from './budget';
import { classifyTransaction, parseIngestPayload } from './parser';
import {
  CATEGORIES,
  isValidCategory,
  isValidSource,
  isValidSummaryScope,
  isValidTheme,
  type Category,
  type CategoryBreakdownItem,
  type Env,
  type IngestPayload,
  type MerchantRule,
  type SettingScope,
  type SummaryResponse,
  type SummaryScope,
  type ThemeName,
  type TopImpulsiveItem,
  type TransactionRecord,
  type TransactionWithOwnership,
  type UserId,
} from './types';

const DEFAULT_PERSONAL_BUDGET_CENTS = 300000; // ¥3000.00
const DEFAULT_THEME: ThemeName = 'retro';

const app = new Hono<{
  Bindings: Env;
  Variables: { currentUser: UserId };
}>();

// 全局 CORS
app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'X-API-Key'],
    maxAge: 86400,
  }),
);

// 健康检查（无需鉴权）
app.get('/api/health', (c) => {
  return c.json({ ok: true, service: 'qingji-api', mode: 'dual-user' });
});

// 所有 /api/* 路由校验双 API Key，并自动解析 currentUser ('me' | 'partner')
app.use('/api/*', async (c, next) => {
  if (c.req.method === 'OPTIONS') {
    return next();
  }

  const keyMe = c.env.API_KEY_ME?.trim();
  const keyPartner = c.env.API_KEY_PARTNER?.trim();
  const providedKey = c.req.header('X-API-Key')?.trim();

  if (!keyMe && !keyPartner) {
    return c.json(
      { ok: false, error: 'Server API_KEY_ME / API_KEY_PARTNER is not configured' },
      500,
    );
  }

  if (!providedKey) {
    return c.json({ ok: false, error: 'Unauthorized: missing X-API-Key' }, 401);
  }

  if (keyMe && providedKey === keyMe) {
    c.set('currentUser', 'me');
    return next();
  }

  if (keyPartner && providedKey === keyPartner) {
    c.set('currentUser', 'partner');
    return next();
  }

  return c.json({ ok: false, error: 'Unauthorized: invalid X-API-Key' }, 401);
});

async function getAllSettings(db: D1Database): Promise<{
  budgets: { me: number; partner: number; all: number | null };
  themes: { me: ThemeName; partner: ThemeName };
}> {
  const { results } = await db
    .prepare('SELECT scope, key, value FROM settings')
    .all<{ scope: SettingScope; key: string; value: string }>();

  const budgets: { me: number; partner: number; all: number | null } = {
    me: DEFAULT_PERSONAL_BUDGET_CENTS,
    partner: DEFAULT_PERSONAL_BUDGET_CENTS,
    all: null,
  };
  const themes: { me: ThemeName; partner: ThemeName } = {
    me: DEFAULT_THEME,
    partner: DEFAULT_THEME,
  };

  for (const row of results ?? []) {
    if (row.key === 'monthly_budget_cents') {
      const parsed = Number.parseInt(row.value, 10);
      if (Number.isFinite(parsed) && parsed >= 0) {
        if (row.scope === 'me') budgets.me = parsed;
        else if (row.scope === 'partner') budgets.partner = parsed;
        else if (row.scope === 'all') budgets.all = parsed;
      }
    } else if (row.key === 'theme' && isValidTheme(row.value)) {
      if (row.scope === 'me') themes.me = row.value;
      else if (row.scope === 'partner') themes.partner = row.value;
    }
  }

  return { budgets, themes };
}

async function getUserMonthSpentCents(
  db: D1Database,
  userId: UserId,
  month: string,
): Promise<number> {
  const { start, end } = getMonthRange(month);
  const row = await db
    .prepare(
      `SELECT COALESCE(SUM(amount_cents), 0) AS total
       FROM transactions
       WHERE user_id = ? AND occurred_at >= ? AND occurred_at < ?`,
    )
    .bind(userId, start, end)
    .first<{ total: number }>();

  return Number(row?.total ?? 0);
}

function attachOwnership(
  tx: TransactionRecord,
  currentUser: UserId,
): TransactionWithOwnership {
  return {
    ...tx,
    is_mine: tx.user_id === currentUser,
  };
}

// 1. POST /api/ingest/text（供 iOS 快捷指令调用）
app.post('/api/ingest/text', async (c) => {
  const currentUser = c.get('currentUser');

  let body: IngestPayload;
  try {
    body = await c.req.json<IngestPayload>();
  } catch {
    return c.json({ ok: false, error: 'Invalid JSON payload' }, 400);
  }

  const source = body.source;
  if (source !== 'wechat_ocr' && source !== 'alipay_ocr' && source !== 'apple_pay') {
    return c.json(
      { ok: false, error: 'source must be wechat_ocr, alipay_ocr, or apple_pay' },
      400,
    );
  }

  let parsed;
  try {
    parsed = parseIngestPayload(body);
  } catch (err) {
    return c.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to parse input' },
      400,
    );
  }

  if (parsed.skipped) {
    return c.json({ ok: true, skipped: true, reason: parsed.reason });
  }

  // 仅读取当前用户自己的商户习惯规则
  const { results: rules } = await c.env.DB.prepare(
    'SELECT user_id, keyword, category, is_impulsive FROM merchant_rules WHERE user_id = ?',
  )
    .bind(currentUser)
    .all<MerchantRule>();

  const { category, is_impulsive } = classifyTransaction(
    parsed.merchant,
    rules ?? [],
    body.text,
  );

  const id = crypto.randomUUID();
  const occurredAt = normalizeOccurredAt(body.occurred_at);
  const rawText = body.text ?? null;

  await c.env.DB.prepare(
    `INSERT INTO transactions
      (id, user_id, amount_cents, category, merchant, is_impulsive, source, raw_text, occurred_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      currentUser,
      parsed.amount_cents,
      category,
      parsed.merchant,
      is_impulsive,
      source,
      rawText,
      occurredAt,
    )
    .run();

  const inserted = await c.env.DB.prepare('SELECT * FROM transactions WHERE id = ?')
    .bind(id)
    .first<TransactionRecord>();

  // notify_text 中的“今日还可花”按本人个人预算计算
  const currentMonth = getCurrentCstMonth();
  const [settings, userSpentCents] = await Promise.all([
    getAllSettings(c.env.DB),
    getUserMonthSpentCents(c.env.DB, currentUser, currentMonth),
  ]);

  const personalBudgetCents = settings.budgets[currentUser];
  const { dailyRemainingCents } = calculateDailyRemainingCents(
    personalBudgetCents,
    userSpentCents,
    currentMonth,
  );

  const tag = is_impulsive === 1 ? '冲动' : '必要';
  const amountStr = formatCentsToYuan(parsed.amount_cents);
  const remainingHint =
    dailyRemainingCents >= 0
      ? `今日还可花 ¥${formatCentsToYuan(dailyRemainingCents)}`
      : `今日已超支 ¥${formatCentsToYuan(Math.abs(dailyRemainingCents))}`;
  const notifyText = `已记账：${parsed.merchant} ¥${amountStr} [${tag}]，${remainingHint}`;

  return c.json(
    {
      ok: true,
      transaction: inserted ? attachOwnership(inserted, currentUser) : null,
      daily_remaining_cents: dailyRemainingCents,
      notify_text: notifyText,
    },
    201,
  );
});

// 2. GET /api/summary?month=YYYY-MM&scope=mine|all
app.get('/api/summary', async (c) => {
  const currentUser = c.get('currentUser');
  const month = c.req.query('month') || getCurrentCstMonth();
  const rawScope = c.req.query('scope') || 'mine';

  if (!isValidSummaryScope(rawScope)) {
    return c.json({ ok: false, error: 'scope must be mine or all' }, 400);
  }
  const scope: SummaryScope = rawScope;

  let range;
  try {
    range = getMonthRange(month);
  } catch {
    return c.json({ ok: false, error: 'month must be in YYYY-MM format' }, 400);
  }

  const txQuery =
    scope === 'mine'
      ? c.env.DB.prepare(
          `SELECT id, user_id, amount_cents, category, merchant, is_impulsive, source, raw_text, occurred_at, created_at
           FROM transactions
           WHERE user_id = ? AND occurred_at >= ? AND occurred_at < ?
           ORDER BY occurred_at DESC, created_at DESC`,
        ).bind(currentUser, range.start, range.end)
      : c.env.DB.prepare(
          `SELECT id, user_id, amount_cents, category, merchant, is_impulsive, source, raw_text, occurred_at, created_at
           FROM transactions
           WHERE occurred_at >= ? AND occurred_at < ?
           ORDER BY occurred_at DESC, created_at DESC`,
        ).bind(range.start, range.end);

  const [settings, txResult] = await Promise.all([
    getAllSettings(c.env.DB),
    txQuery.all<TransactionRecord>(),
  ]);

  const personalBudgetCents = settings.budgets[currentUser];
  const sharedBudgetCents = settings.budgets.all;
  const effectiveBudgetCents =
    scope === 'mine'
      ? personalBudgetCents
      : (sharedBudgetCents ?? settings.budgets.me + settings.budgets.partner);

  const transactions = (txResult.results ?? []).map((tx) =>
    attachOwnership(tx, currentUser),
  );

  let totalSpentCents = 0;
  let impulsiveSpentCents = 0;
  const categoryTotals = new Map<Category, { amount_cents: number; count: number }>();

  for (const cat of CATEGORIES) {
    categoryTotals.set(cat, { amount_cents: 0, count: 0 });
  }

  for (const tx of transactions) {
    totalSpentCents += tx.amount_cents;
    if (tx.is_impulsive === 1) {
      impulsiveSpentCents += tx.amount_cents;
    }
    const bucket = categoryTotals.get(tx.category);
    if (bucket) {
      bucket.amount_cents += tx.amount_cents;
      bucket.count += 1;
    }
  }

  const necessarySpentCents = totalSpentCents - impulsiveSpentCents;
  const remainingBudgetCents = effectiveBudgetCents - totalSpentCents;
  const { remainingDays, dailyRemainingCents } = calculateDailyRemainingCents(
    effectiveBudgetCents,
    totalSpentCents,
    month,
  );

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(categoryTotals.entries())
    .filter(([, data]) => data.amount_cents > 0)
    .map(([category, data]) => ({
      category,
      amount_cents: data.amount_cents,
      ratio: totalSpentCents > 0 ? Number((data.amount_cents / totalSpentCents).toFixed(4)) : 0,
      count: data.count,
    }))
    .sort((a, b) => b.amount_cents - a.amount_cents);

  const topImpulsive: TopImpulsiveItem[] = transactions
    .filter((tx) => tx.is_impulsive === 1)
    .sort((a, b) => b.amount_cents - a.amount_cents)
    .slice(0, 3)
    .map((tx) => ({
      id: tx.id,
      user_id: tx.user_id,
      is_mine: tx.is_mine,
      merchant: tx.merchant,
      category: tx.category,
      amount_cents: tx.amount_cents,
      occurred_at: tx.occurred_at,
    }));

  const response: SummaryResponse = {
    month,
    scope,
    current_user: currentUser,
    monthly_budget_cents: effectiveBudgetCents,
    personal_budget_cents: personalBudgetCents,
    shared_budget_cents: sharedBudgetCents,
    total_spent_cents: totalSpentCents,
    remaining_budget_cents: remainingBudgetCents,
    remaining_days: remainingDays,
    daily_remaining_cents: dailyRemainingCents,
    impulsive_spent_cents: impulsiveSpentCents,
    necessary_spent_cents: necessarySpentCents,
    theme: settings.themes[currentUser],
    category_breakdown: categoryBreakdown,
    top_impulsive: topImpulsive,
    transactions,
  };

  return c.json(response);
});

// 3. POST /api/transactions（前端手动记账）
app.post('/api/transactions', async (c) => {
  const currentUser = c.get('currentUser');

  let body: {
    amount_cents?: number;
    amount?: number;
    category?: string;
    merchant?: string;
    is_impulsive?: number | boolean;
    source?: string;
    raw_text?: string;
    occurred_at?: string;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: 'Invalid JSON payload' }, 400);
  }

  let amountCents: number;
  if (typeof body.amount_cents === 'number' && Number.isInteger(body.amount_cents)) {
    amountCents = body.amount_cents;
  } else if (typeof body.amount === 'number' && Number.isFinite(body.amount)) {
    amountCents = Math.round(body.amount * 100);
  } else {
    return c.json({ ok: false, error: 'amount_cents (integer) or amount is required' }, 400);
  }

  if (amountCents <= 0) {
    return c.json({ ok: false, error: 'amount must be greater than 0' }, 400);
  }

  const merchant = (body.merchant ?? '').trim();
  if (!merchant) {
    return c.json({ ok: false, error: 'merchant is required' }, 400);
  }

  const category: Category = isValidCategory(body.category) ? body.category : '其他';
  const isImpulsive: 0 | 1 =
    body.is_impulsive === 1 || body.is_impulsive === true ? 1 : 0;
  const source = isValidSource(body.source) ? body.source : 'manual';
  const occurredAt = normalizeOccurredAt(body.occurred_at);
  const id = crypto.randomUUID();

  await c.env.DB.prepare(
    `INSERT INTO transactions
      (id, user_id, amount_cents, category, merchant, is_impulsive, source, raw_text, occurred_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      currentUser,
      amountCents,
      category,
      merchant,
      isImpulsive,
      source,
      body.raw_text ?? null,
      occurredAt,
    )
    .run();

  const transaction = await c.env.DB.prepare('SELECT * FROM transactions WHERE id = ?')
    .bind(id)
    .first<TransactionRecord>();

  return c.json(
    {
      ok: true,
      transaction: transaction ? attachOwnership(transaction, currentUser) : null,
    },
    201,
  );
});

// 4. PATCH /api/transactions/:id（仅本人可修改，并独立学习到自己的 merchant_rules）
app.patch('/api/transactions/:id', async (c) => {
  const currentUser = c.get('currentUser');
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM transactions WHERE id = ?')
    .bind(id)
    .first<TransactionRecord>();

  if (!existing) {
    return c.json({ ok: false, error: 'Transaction not found' }, 404);
  }
  if (existing.user_id !== currentUser) {
    return c.json({ ok: false, error: 'Forbidden: cannot modify another user transaction' }, 403);
  }

  let body: {
    is_impulsive?: number | boolean;
    category?: string;
    merchant?: string;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: 'Invalid JSON payload' }, 400);
  }

  const nextMerchant =
    typeof body.merchant === 'string' && body.merchant.trim()
      ? body.merchant.trim()
      : existing.merchant;

  let nextCategory: Category = existing.category;
  let categoryChanged = false;
  if (body.category !== undefined) {
    if (!isValidCategory(body.category)) {
      return c.json({ ok: false, error: 'Invalid category' }, 400);
    }
    nextCategory = body.category;
    categoryChanged = true;
  }

  let nextIsImpulsive: 0 | 1 = existing.is_impulsive;
  let impulsiveChanged = false;
  if (body.is_impulsive !== undefined) {
    nextIsImpulsive = body.is_impulsive === 1 || body.is_impulsive === true ? 1 : 0;
    impulsiveChanged = true;
  }

  await c.env.DB.prepare(
    'UPDATE transactions SET merchant = ?, category = ?, is_impulsive = ? WHERE id = ? AND user_id = ?',
  )
    .bind(nextMerchant, nextCategory, nextIsImpulsive, id, currentUser)
    .run();

  // 按 (user_id, keyword) 独立学习商户规则
  if ((categoryChanged || impulsiveChanged) && nextMerchant && nextMerchant !== '未知商户') {
    await c.env.DB.prepare(
      `INSERT INTO merchant_rules (user_id, keyword, category, is_impulsive)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, keyword) DO UPDATE SET
         category = excluded.category,
         is_impulsive = excluded.is_impulsive`,
    )
      .bind(currentUser, nextMerchant, nextCategory, nextIsImpulsive)
      .run();
  }

  const updated = await c.env.DB.prepare('SELECT * FROM transactions WHERE id = ?')
    .bind(id)
    .first<TransactionRecord>();

  return c.json({
    ok: true,
    transaction: updated ? attachOwnership(updated, currentUser) : null,
  });
});

// 5. DELETE /api/transactions/:id（仅本人可删除）
app.delete('/api/transactions/:id', async (c) => {
  const currentUser = c.get('currentUser');
  const id = c.req.param('id');

  const existing = await c.env.DB.prepare('SELECT id, user_id FROM transactions WHERE id = ?')
    .bind(id)
    .first<{ id: string; user_id: UserId }>();

  if (!existing) {
    return c.json({ ok: false, error: 'Transaction not found' }, 404);
  }
  if (existing.user_id !== currentUser) {
    return c.json({ ok: false, error: 'Forbidden: cannot delete another user transaction' }, 403);
  }

  await c.env.DB.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?')
    .bind(id, currentUser)
    .run();

  return c.json({ ok: true, id });
});

// 6. PUT /api/settings（支持 scope: "mine" | "all" 分别保存个人预算或共同预算）
app.put('/api/settings', async (c) => {
  const currentUser = c.get('currentUser');

  let body: {
    scope?: string;
    monthly_budget_cents?: number | null;
    theme?: string;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ ok: false, error: 'Invalid JSON payload' }, 400);
  }

  const rawScope = body.scope ?? 'mine';
  if (!isValidSummaryScope(rawScope)) {
    return c.json({ ok: false, error: 'scope must be mine or all' }, 400);
  }
  const dbScope: SettingScope = rawScope === 'all' ? 'all' : currentUser;

  const statements: D1PreparedStatement[] = [];

  if (body.monthly_budget_cents !== undefined) {
    if (body.monthly_budget_cents === null && dbScope === 'all') {
      statements.push(
        c.env.DB.prepare(
          `DELETE FROM settings WHERE scope = 'all' AND key = 'monthly_budget_cents'`,
        ),
      );
    } else if (
      typeof body.monthly_budget_cents === 'number' &&
      Number.isInteger(body.monthly_budget_cents) &&
      body.monthly_budget_cents >= 0
    ) {
      statements.push(
        c.env.DB.prepare(
          `INSERT INTO settings (scope, key, value) VALUES (?, 'monthly_budget_cents', ?)
           ON CONFLICT(scope, key) DO UPDATE SET value = excluded.value`,
        ).bind(dbScope, String(body.monthly_budget_cents)),
      );
    } else {
      return c.json(
        { ok: false, error: 'monthly_budget_cents must be a non-negative integer' },
        400,
      );
    }
  }

  if (body.theme !== undefined) {
    if (!isValidTheme(body.theme)) {
      return c.json({ ok: false, error: 'theme must be retro, matcha, or manga' }, 400);
    }
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO settings (scope, key, value) VALUES (?, 'theme', ?)
         ON CONFLICT(scope, key) DO UPDATE SET value = excluded.value`,
      ).bind(currentUser, body.theme),
    );
  }

  if (statements.length === 0) {
    return c.json({ ok: false, error: 'No valid settings provided' }, 400);
  }

  await c.env.DB.batch(statements);
  const current = await getAllSettings(c.env.DB);

  return c.json({
    ok: true,
    settings: {
      scope: rawScope,
      personal_budget_cents: current.budgets[currentUser],
      shared_budget_cents: current.budgets.all,
      monthly_budget_cents:
        rawScope === 'all'
          ? (current.budgets.all ?? current.budgets.me + current.budgets.partner)
          : current.budgets[currentUser],
      theme: current.themes[currentUser],
    },
  });
});

export default app;
