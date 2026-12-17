const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * 将 Date 转为东八区 (UTC+8) 的 ISO 8601 字符串，例如 2026-12-17T11:28:05+08:00
 */
export function toCstIsoString(date: Date = new Date()): string {
  const cst = new Date(date.getTime() + CST_OFFSET_MS);
  const year = cst.getUTCFullYear();
  const month = pad2(cst.getUTCMonth() + 1);
  const day = pad2(cst.getUTCDate());
  const hours = pad2(cst.getUTCHours());
  const minutes = pad2(cst.getUTCMinutes());
  const seconds = pad2(cst.getUTCSeconds());
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}+08:00`;
}

/**
 * 将输入的时间字符串规范为东八区 ISO 8601；非法时回退到当前时间
 */
export function normalizeOccurredAt(input?: string, now: Date = new Date()): string {
  if (!input || !input.trim()) {
    return toCstIsoString(now);
  }
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    return toCstIsoString(now);
  }
  return toCstIsoString(parsed);
}

/**
 * 获取当前东八区月份 YYYY-MM
 */
export function getCurrentCstMonth(now: Date = new Date()): string {
  const cst = new Date(now.getTime() + CST_OFFSET_MS);
  return `${cst.getUTCFullYear()}-${pad2(cst.getUTCMonth() + 1)}`;
}

/**
 * 获取某月的起止东八区 ISO 边界 [start, nextMonthStart)
 */
export function getMonthRange(month: string): { start: string; end: string; daysInMonth: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) {
    throw new Error(`Invalid month format: ${month}`);
  }
  const year = Number(match[1]);
  const monthNum = Number(match[2]);
  if (monthNum < 1 || monthNum > 12) {
    throw new Error(`Invalid month number: ${month}`);
  }

  const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const nextYear = monthNum === 12 ? year + 1 : year;
  const nextMonth = monthNum === 12 ? 1 : monthNum + 1;

  return {
    start: `${year}-${pad2(monthNum)}-01T00:00:00+08:00`,
    end: `${nextYear}-${pad2(nextMonth)}-01T00:00:00+08:00`,
    daysInMonth,
  };
}

/**
 * 计算指定月份的剩余天数（含今天）
 */
export function getRemainingDaysInMonth(month: string, now: Date = new Date()): number {
  const { daysInMonth } = getMonthRange(month);
  const currentMonth = getCurrentCstMonth(now);

  if (month < currentMonth) {
    return 1;
  }
  if (month > currentMonth) {
    return daysInMonth;
  }

  const cst = new Date(now.getTime() + CST_OFFSET_MS);
  const todayDate = cst.getUTCDate();
  return Math.max(1, daysInMonth - todayDate + 1);
}

/**
 * 计算今日可花额度（整数分）：(月预算 - 当月已花) / 当月剩余天数(含今天)
 */
export function calculateDailyRemainingCents(
  monthlyBudgetCents: number,
  totalSpentCents: number,
  month: string,
  now: Date = new Date(),
): { remainingDays: number; dailyRemainingCents: number } {
  const remainingDays = getRemainingDaysInMonth(month, now);
  const remainingBudget = monthlyBudgetCents - totalSpentCents;
  const dailyRemainingCents = Math.floor(remainingBudget / remainingDays);
  return { remainingDays, dailyRemainingCents };
}

/**
 * 将整数“分”安全格式化为“元”（两位小数），避免浮点数精度误差
 */
export function formatCentsToYuan(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const yuan = Math.floor(abs / 100);
  const fen = abs % 100;
  return `${negative ? '-' : ''}${yuan}.${pad2(fen)}`;
}
