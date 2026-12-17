import type { Category, TransactionRecord, TransactionSource } from '../types';

export function formatCents(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const yuan = Math.floor(abs / 100);
  const fen = String(abs % 100).padStart(2, '0');
  return `${negative ? '-' : ''}${yuan}.${fen}`;
}

export function formatYuanWithSymbol(cents: number): string {
  if (cents < 0) {
    return `-¥${formatCents(Math.abs(cents))}`;
  }
  return `¥${formatCents(cents)}`;
}

export function getCurrentMonthStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(month: string): string {
  const [y, m] = month.split('-');
  return `${y}年${Number(m)}月`;
}

export function extractDateKey(iso: string): string {
  return iso.slice(0, 10);
}

export function formatTimeHm(iso: string): string {
  const match = /T(\d{2}:\d{2})/.exec(iso);
  if (match) return match[1];
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDayHeading(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

  const suffix =
    dateKey === todayKey ? ' · 今天' : dateKey === yesterdayKey ? ' · 昨天' : '';

  return `${m}月${d}日 ${weekdays[date.getDay()]}${suffix}`;
}

export function groupTransactionsByDay(
  transactions: TransactionRecord[],
): Array<{ dateKey: string; totalCents: number; items: TransactionRecord[] }> {
  const map = new Map<string, TransactionRecord[]>();
  for (const tx of transactions) {
    const key = extractDateKey(tx.occurred_at);
    const list = map.get(key);
    if (list) {
      list.push(tx);
    } else {
      map.set(key, [tx]);
    }
  }

  return Array.from(map.entries())
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([dateKey, items]) => ({
      dateKey,
      totalCents: items.reduce((sum, item) => sum + item.amount_cents, 0),
      items,
    }));
}

export const SOURCE_LABELS: Record<TransactionSource, string> = {
  apple_pay: 'Apple Pay',
  wechat_ocr: '微信识别',
  alipay_ocr: '支付宝识别',
  manual: '手动补录',
};

export const CATEGORY_EMOJI: Record<Category, string> = {
  餐饮: '🍜',
  购物: '🛍️',
  交通: '🚇',
  娱乐: '🎮',
  固定: '🏠',
  其他: '📦',
};
