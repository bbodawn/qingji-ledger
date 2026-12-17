export const CATEGORIES = ['餐饮', '购物', '交通', '娱乐', '固定', '其他'] as const;
export type Category = (typeof CATEGORIES)[number];

export const SOURCES = ['apple_pay', 'wechat_ocr', 'alipay_ocr', 'manual'] as const;
export type TransactionSource = (typeof SOURCES)[number];

export const THEMES = ['retro', 'matcha', 'manga'] as const;
export type ThemeName = (typeof THEMES)[number];

export type UserId = 'me' | 'partner';
export type SummaryScope = 'mine' | 'all';
export type SettingScope = 'me' | 'partner' | 'all';

export interface Env {
  DB: D1Database;
  API_KEY_ME: string;
  API_KEY_PARTNER?: string;
}

export interface TransactionRecord {
  id: string;
  user_id: UserId;
  amount_cents: number;
  category: Category;
  merchant: string;
  is_impulsive: 0 | 1;
  source: TransactionSource;
  raw_text: string | null;
  occurred_at: string;
  created_at: string;
}

export interface TransactionWithOwnership extends TransactionRecord {
  is_mine: boolean;
}

export interface MerchantRule {
  user_id?: UserId;
  keyword: string;
  category: Category;
  is_impulsive: 0 | 1;
}

export interface IngestPayload {
  text?: string;
  source: 'wechat_ocr' | 'alipay_ocr' | 'apple_pay';
  amount?: number;
  merchant?: string;
  occurred_at?: string;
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
  transactions: TransactionWithOwnership[];
}

export function isValidCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
}

export function isValidSource(value: unknown): value is TransactionSource {
  return typeof value === 'string' && (SOURCES as readonly string[]).includes(value);
}

export function isValidTheme(value: unknown): value is ThemeName {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value);
}

export function isValidSummaryScope(value: unknown): value is SummaryScope {
  return value === 'mine' || value === 'all';
}
