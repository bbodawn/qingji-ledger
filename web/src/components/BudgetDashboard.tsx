import { Flame, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { SummaryResponse } from '../types';
import { formatCents, formatYuanWithSymbol } from '../utils/format';

interface BudgetDashboardProps {
  summary: SummaryResponse;
}

export function BudgetDashboard({ summary }: BudgetDashboardProps) {
  const {
    scope,
    monthly_budget_cents: budget,
    total_spent_cents: spent,
    remaining_budget_cents: remaining,
    remaining_days: remainingDays,
    daily_remaining_cents: dailyRemaining,
    impulsive_spent_cents: impulsiveSpent,
  } = summary;

  const isShared = scope === 'all';
  const usedRatio = budget > 0 ? Math.min(1, spent / budget) : 1;
  const remainingRatio = budget > 0 ? Math.max(0, Math.min(1, remaining / budget)) : 0;
  const usedPercent = Math.round(usedRatio * 100);

  // 额度状态：紧张变橙，超支或极低变红
  const isDanger = dailyRemaining <= 0 || remaining <= 0 || dailyRemaining < 2000;
  const isWarning = !isDanger && (dailyRemaining < 5000 || usedRatio >= 0.8);

  const amountColorClass = isDanger
    ? 'text-[var(--impulsive)]'
    : isWarning
      ? 'text-[var(--warn)]'
      : 'text-[var(--ink)]';

  const progressColor = isDanger
    ? 'var(--impulsive)'
    : isWarning
      ? 'var(--warn)'
      : 'var(--necessary)';

  return (
    <section className="comic-card-hero comic-hero-pattern p-4 relative overflow-hidden">
      {/* 顶部状态徽章 */}
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--card-bg)] border-2 border-[var(--ink)]">
          {isDanger ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-[var(--impulsive)]" />
              <span className="text-[var(--impulsive)]">急刹警告！</span>
            </>
          ) : isWarning ? (
            <>
              <Flame className="w-3.5 h-3.5 text-[var(--warn)]" />
              <span className="text-[var(--warn)]">轻踩刹车</span>
            </>
          ) : (
            <>
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--necessary)]" />
              <span>{isShared ? '共同预算健康' : '个人预算健康'}</span>
            </>
          )}
        </span>

        <span className="text-xs font-bold text-[var(--ink-muted)]">
          本月剩 {remainingDays} 天
        </span>
      </div>

      {/* 超大号手写体：今日可花额度 */}
      <div className="my-3 text-center">
        <p className="text-xs font-bold tracking-widest text-[var(--ink-muted)] uppercase">
          {isShared
            ? dailyRemaining >= 0
              ? '两人今日可花额度'
              : '两人今日已超支'
            : dailyRemaining >= 0
              ? '今日可花额度'
              : '今日已超支'}
        </p>
        <div
          className={`font-hand text-6xl leading-none font-bold tracking-tight mt-1 ${amountColorClass}`}
        >
          <span className="text-3xl align-top mr-0.5">¥</span>
          {formatCents(Math.abs(dailyRemaining))}
        </div>
        <p className="text-[11px] text-[var(--ink-muted)] mt-1.5">
          ({isShared ? '共同预算' : '月预算'} {formatYuanWithSymbol(budget)} - 已花{' '}
          {formatYuanWithSymbol(spent)}) ÷ {remainingDays}天
        </p>
      </div>

      {/* 本月剩余预算进度条 */}
      <div className="mt-4">
        <div className="flex items-center justify-between text-xs font-bold mb-1.5">
          <span>本月剩余 {formatYuanWithSymbol(remaining)}</span>
          <span className="font-hand text-sm">已用 {usedPercent}%</span>
        </div>

        <div className="h-4 w-full rounded-full bg-[var(--card-bg)] border-2 border-[var(--ink)] overflow-hidden p-0.5">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${Math.max(remainingRatio * 100, remaining > 0 ? 4 : 0)}%`,
              backgroundColor: progressColor,
            }}
          />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[var(--card-bg)] border-2 border-[var(--ink)] px-3 py-2 flex items-center justify-between">
            <span className="text-xs text-[var(--ink-muted)] font-bold">
              {isShared ? '两人已花' : '本月已花'}
            </span>
            <span className="font-hand text-lg font-bold">{formatYuanWithSymbol(spent)}</span>
          </div>
          <div className="rounded-xl bg-[var(--card-bg)] border-2 border-[var(--ink)] px-3 py-2 flex items-center justify-between">
            <span className="text-xs text-[var(--impulsive)] font-bold">冲动剁手</span>
            <span className="font-hand text-lg font-bold text-[var(--impulsive)]">
              {formatYuanWithSymbol(impulsiveSpent)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
