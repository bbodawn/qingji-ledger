import {
  CATEGORIES,
  type Category,
  type SummaryResponse,
  type SummaryScope,
  type ThemeName,
  type TransactionRecord,
} from '../types';

export function createInitialDemoTransactions(month: string): TransactionRecord[] {
  return [
    {
      id: 'demo-1',
      user_id: 'me',
      is_mine: true,
      amount_cents: 1900,
      category: '餐饮',
      merchant: '瑞幸咖啡',
      is_impulsive: 1,
      source: 'wechat_ocr',
      raw_text: '支付成功 瑞幸咖啡 ￥19.00',
      occurred_at: `${month}-17T10:18:00+08:00`,
      created_at: `${month}-17T10:18:00+08:00`,
    },
    {
      id: 'demo-p1',
      user_id: 'partner',
      is_mine: false,
      amount_cents: 2600,
      category: '餐饮',
      merchant: '喜茶(万菱汇店)',
      is_impulsive: 1,
      source: 'alipay_ocr',
      raw_text: '付款成功 ¥26.00 喜茶(万菱汇店)',
      occurred_at: `${month}-17T09:40:00+08:00`,
      created_at: `${month}-17T09:40:00+08:00`,
    },
    {
      id: 'demo-2',
      user_id: 'me',
      is_mine: true,
      amount_cents: 10000,
      category: '交通',
      merchant: '岭南通充值',
      is_impulsive: 0,
      source: 'apple_pay',
      raw_text: null,
      occurred_at: `${month}-17T08:32:00+08:00`,
      created_at: `${month}-17T08:32:00+08:00`,
    },
    {
      id: 'demo-3',
      user_id: 'me',
      is_mine: true,
      amount_cents: 6900,
      category: '娱乐',
      merchant: '泡泡玛特盲盒',
      is_impulsive: 1,
      source: 'alipay_ocr',
      raw_text: '付款成功 ¥69.00 泡泡玛特',
      occurred_at: `${month}-16T20:45:00+08:00`,
      created_at: `${month}-16T20:45:00+08:00`,
    },
    {
      id: 'demo-p2',
      user_id: 'partner',
      is_mine: false,
      amount_cents: 23900,
      category: '购物',
      merchant: '优衣库春季外套',
      is_impulsive: 1,
      source: 'wechat_ocr',
      raw_text: '支付成功 优衣库 ￥239.00',
      occurred_at: `${month}-16T19:15:00+08:00`,
      created_at: `${month}-16T19:15:00+08:00`,
    },
    {
      id: 'demo-4',
      user_id: 'me',
      is_mine: true,
      amount_cents: 4250,
      category: '餐饮',
      merchant: '钱大妈生鲜',
      is_impulsive: 0,
      source: 'wechat_ocr',
      raw_text: null,
      occurred_at: `${month}-16T18:10:00+08:00`,
      created_at: `${month}-16T18:10:00+08:00`,
    },
    {
      id: 'demo-5',
      user_id: 'me',
      is_mine: true,
      amount_cents: 18800,
      category: '娱乐',
      merchant: 'Steam 游戏',
      is_impulsive: 1,
      source: 'manual',
      raw_text: null,
      occurred_at: `${month}-15T22:05:00+08:00`,
      created_at: `${month}-15T22:05:00+08:00`,
    },
    {
      id: 'demo-p3',
      user_id: 'partner',
      is_mine: false,
      amount_cents: 12800,
      category: '餐饮',
      merchant: '盒马鲜生周末采购',
      is_impulsive: 0,
      source: 'alipay_ocr',
      raw_text: null,
      occurred_at: `${month}-14T17:20:00+08:00`,
      created_at: `${month}-14T17:20:00+08:00`,
    },
    {
      id: 'demo-6',
      user_id: 'me',
      is_mine: true,
      amount_cents: 26000,
      category: '固定',
      merchant: '南方电网电费',
      is_impulsive: 0,
      source: 'alipay_ocr',
      raw_text: null,
      occurred_at: `${month}-12T09:00:00+08:00`,
      created_at: `${month}-12T09:00:00+08:00`,
    },
    {
      id: 'demo-7',
      user_id: 'me',
      is_mine: true,
      amount_cents: 2800,
      category: '餐饮',
      merchant: '霸王茶姬(天河城店)',
      is_impulsive: 1,
      source: 'alipay_ocr',
      raw_text: null,
      occurred_at: `${month}-11T15:30:00+08:00`,
      created_at: `${month}-11T15:30:00+08:00`,
    },
  ];
}

export function buildSummaryFromList(
  month: string,
  allTransactions: TransactionRecord[],
  scope: SummaryScope,
  personalBudgetCents: number,
  sharedBudgetCents: number | null,
  theme: ThemeName,
): SummaryResponse {
  const partnerDefaultBudget = 300000;
  const transactions =
    scope === 'mine'
      ? allTransactions.filter((tx) => tx.user_id === 'me')
      : allTransactions;

  const effectiveBudgetCents =
    scope === 'mine'
      ? personalBudgetCents
      : (sharedBudgetCents ?? personalBudgetCents + partnerDefaultBudget);

  const [year, m] = month.split('-').map(Number);
  const daysInMonth = new Date(year, m, 0).getDate();
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const remainingDays =
    month < currentMonth
      ? 1
      : month > currentMonth
        ? daysInMonth
        : Math.max(1, daysInMonth - now.getDate() + 1);

  let totalSpentCents = 0;
  let impulsiveSpentCents = 0;
  const catMap = new Map<Category, { amount_cents: number; count: number }>();
  for (const cat of CATEGORIES) {
    catMap.set(cat, { amount_cents: 0, count: 0 });
  }

  for (const tx of transactions) {
    totalSpentCents += tx.amount_cents;
    if (tx.is_impulsive === 1) impulsiveSpentCents += tx.amount_cents;
    const item = catMap.get(tx.category);
    if (item) {
      item.amount_cents += tx.amount_cents;
      item.count += 1;
    }
  }

  const remainingBudgetCents = effectiveBudgetCents - totalSpentCents;
  const dailyRemainingCents = Math.floor(remainingBudgetCents / remainingDays);

  const category_breakdown = Array.from(catMap.entries())
    .filter(([, v]) => v.amount_cents > 0)
    .map(([category, v]) => ({
      category,
      amount_cents: v.amount_cents,
      ratio: totalSpentCents > 0 ? Number((v.amount_cents / totalSpentCents).toFixed(4)) : 0,
      count: v.count,
    }))
    .sort((a, b) => b.amount_cents - a.amount_cents);

  const top_impulsive = transactions
    .filter((t) => t.is_impulsive === 1)
    .sort((a, b) => b.amount_cents - a.amount_cents)
    .slice(0, 3)
    .map((t) => ({
      id: t.id,
      user_id: t.user_id,
      is_mine: t.is_mine,
      merchant: t.merchant,
      category: t.category,
      amount_cents: t.amount_cents,
      occurred_at: t.occurred_at,
    }));

  return {
    month,
    scope,
    current_user: 'me',
    monthly_budget_cents: effectiveBudgetCents,
    personal_budget_cents: personalBudgetCents,
    shared_budget_cents: sharedBudgetCents,
    total_spent_cents: totalSpentCents,
    remaining_budget_cents: remainingBudgetCents,
    remaining_days: remainingDays,
    daily_remaining_cents: dailyRemainingCents,
    impulsive_spent_cents: impulsiveSpentCents,
    necessary_spent_cents: totalSpentCents - impulsiveSpentCents,
    theme,
    category_breakdown,
    top_impulsive,
    transactions,
  };
}
