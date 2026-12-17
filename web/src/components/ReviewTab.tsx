import { Flame } from 'lucide-react';
import type { SummaryResponse } from '../types';
import { CATEGORY_EMOJI, formatYuanWithSymbol } from '../utils/format';
import { ComicPieChart } from './ComicPieChart';

interface ReviewTabProps {
  summary: SummaryResponse;
}

const RANK_BADGES = ['🥇', '🥈', '🥉'];

export function ReviewTab({ summary }: ReviewTabProps) {
  const {
    scope,
    total_spent_cents: total,
    necessary_spent_cents: necessary,
    impulsive_spent_cents: impulsive,
    category_breakdown: breakdown,
    top_impulsive: topImpulsive,
  } = summary;

  const isShared = scope === 'all';
  const necessaryPct = total > 0 ? Math.round((necessary / total) * 100) : 0;
  const impulsivePct = total > 0 ? 100 - necessaryPct : 0;

  return (
    <div className="space-y-4">
      {/* 交互式漫画风月度消费饼图 */}
      <ComicPieChart data={breakdown} totalSpentCents={total} />

      {/* 必要 vs 冲动消费占比条 */}
      <section className="comic-card p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-display text-lg">
            {isShared ? '两人必要 vs. 冲动' : '必要 vs. 冲动'}
          </h3>
          <span className="font-hand text-base font-bold">
            总支出 {formatYuanWithSymbol(total)}
          </span>
        </div>

        <div className="h-6 w-full rounded-full border-2 border-[var(--ink)] bg-[var(--card-sub)] overflow-hidden flex">
          {total > 0 ? (
            <>
              <div
                className="h-full transition-all duration-300 flex items-center justify-center text-[11px] font-bold text-white"
                style={{
                  width: `${necessaryPct}%`,
                  backgroundColor: 'var(--necessary)',
                }}
              >
                {necessaryPct >= 18 ? `${necessaryPct}%` : ''}
              </div>
              <div
                className="h-full transition-all duration-300 flex items-center justify-center text-[11px] font-bold text-white border-l-2 border-[var(--ink)]"
                style={{
                  width: `${impulsivePct}%`,
                  backgroundColor: 'var(--impulsive)',
                }}
              >
                {impulsivePct >= 18 ? `${impulsivePct}%` : ''}
              </div>
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[11px] text-[var(--ink-muted)]">
              暂无数据
            </div>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[var(--necessary-soft)] border-2 border-[var(--ink)] p-2.5">
            <div className="text-xs font-bold">✅ 必要消费 ({necessaryPct}%)</div>
            <div className="font-hand text-2xl font-bold mt-0.5">
              {formatYuanWithSymbol(necessary)}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--impulsive-soft)] border-2 border-[var(--ink)] p-2.5">
            <div className="text-xs font-bold text-[var(--impulsive)]">
              🔥 冲动消费 ({impulsivePct}%)
            </div>
            <div className="font-hand text-2xl font-bold text-[var(--impulsive)] mt-0.5">
              {formatYuanWithSymbol(impulsive)}
            </div>
          </div>
        </div>
      </section>

      {/* 本月冲动消费 Top 3 红黑榜 */}
      <section className="comic-card p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display text-lg inline-flex items-center gap-1.5">
            <Flame className="w-5 h-5 text-[var(--impulsive)]" />
            冲动消费 Top 3 红黑榜
          </h3>
          <span className="text-[11px] font-bold text-[var(--ink-muted)]">
            {isShared ? '双人反思剁手' : '反思剁手时刻'}
          </span>
        </div>

        {topImpulsive.length === 0 ? (
          <div className="rounded-xl bg-[var(--necessary-soft)] border-2 border-[var(--ink)] p-4 text-center">
            <p className="font-display text-base">太棒了！本月暂无冲动消费 🎉</p>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">刹车踩得非常稳！</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {topImpulsive.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-xl bg-[var(--card-sub)] border-2 border-[var(--ink)] px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl shrink-0">{RANK_BADGES[idx] ?? `#${idx + 1}`}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isShared && (
                        <span
                          className="font-display text-[11px] leading-none px-1.5 py-0.5 rounded-md border-[1.5px] border-[var(--ink)] shrink-0"
                          style={{
                            backgroundColor: item.is_mine
                              ? 'var(--card-hero)'
                              : 'var(--card-bg)',
                          }}
                        >
                          {item.is_mine ? '我' : 'TA'}
                        </span>
                      )}
                      <span className="font-bold text-sm truncate">{item.merchant}</span>
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      {CATEGORY_EMOJI[item.category]} {item.category} · {item.occurred_at.slice(5, 10)}
                    </div>
                  </div>
                </div>
                <span className="font-hand text-xl font-bold text-[var(--impulsive)] shrink-0">
                  {formatYuanWithSymbol(item.amount_cents)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
