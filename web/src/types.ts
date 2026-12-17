export const CATEGORIES = ['餐饮', '购物', '交通', '娱乐', '固定', '其他'] as const;
export type Category = (typeof CATEGORIES)[number];

export type TransactionSource = 'apple_pay' | 'wechat_ocr' | 'alipay_ocr' | 'manual';

export type ThemeName = 'retro' | 'matcha' | 'manga';

export type UserId = 'me' | 'partner';
export type SummaryScope = 'mine' | 'all';

export interface TransactionRecord {
  id: string;
  user_id: UserId;
  is_mine: boolean;
  amount_cents: number;
  category: Category;
  merchant: string;
  is_impulsive: 0 | 1;
  source: TransactionSource;
  raw_text: string | null;
  occurred_at: string;
  created_at: string;
}

export interface CategoryBreakdownItem {
  category: Category;
  amount_cents: number;
  ratio: number;
  count: number;
}

export interface TopImpulsiveItem {
  id: string;
  user_id: UserId;
  is_mine: boolean;
  merchant: string;
  category: Category;
  amount_cents: number;
  occurred_at: string;
}

export interface SummaryResponse {
  month: string;
  scope: SummaryScope;
  current_user: UserId;
  monthly_budget_cents: number;
  personal_budget_cents: number;
  shared_budget_cents: number | null;
  total_spent_cents: number;
  remaining_budget_cents: number;
  remaining_days: number;
  daily_remaining_cents: number;
  impulsive_spent_cents: number;
  necessary_spent_cents: number;
  theme: ThemeName;
  category_breakdown: CategoryBreakdownItem[];
  top_impulsive: TopImpulsiveItem[];
  transactions: TransactionRecord[];
}

export interface AppConfig {
  apiUrl: string;
  apiKey: string;
}
