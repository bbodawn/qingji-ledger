import { useState } from 'react';
import { Trash2, Tag, Lock } from 'lucide-react';
import { CATEGORIES, type Category, type SummaryScope, type TransactionRecord } from '../types';
import {
  CATEGORY_EMOJI,
  SOURCE_LABELS,
  formatDayHeading,
  formatTimeHm,
  formatYuanWithSymbol,
  groupTransactionsByDay,
} from '../utils/format';

interface TransactionListProps {
  scope: SummaryScope;
  transactions: TransactionRecord[];
  onToggleImpulsive: (tx: TransactionRecord) => Promise<void>;
  onChangeCategory: (tx: TransactionRecord, category: Category) => Promise<void>;
  onDelete: (tx: TransactionRecord) => Promise<void>;
}

export function TransactionList({
  scope,
  transactions,
  onToggleImpulsive,
  onChangeCategory,
  onDelete,
}: TransactionListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (transactions.length === 0) {
    return (
      <div className="comic-card p-8 text-center">
        <div className="text-4xl mb-2">📒</div>
        <p className="font-display text-lg">本月还没有账单记录</p>
        <p className="text-xs text-[var(--ink-muted)] mt-1">
          点右下角「+」手动补录，或用 iPhone 快捷指令自动记账
        </p>
      </div>
    );
  }

  const groups = groupTransactionsByDay(transactions);
  const showOwnerBadge = scope === 'all';

  const handleToggle = async (tx: TransactionRecord) => {
    if (!tx.is_mine) return;
    setBusyId(tx.id);
    try {
      await onToggleImpulsive(tx);
    } finally {
      setBusyId(null);
    }
  };

  const handleCategory = async (tx: TransactionRecord, cat: Category) => {
    if (!tx.is_mine || tx.category === cat) return;
    setBusyId(tx.id);
    try {
      await onChangeCategory(tx, cat);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (tx: TransactionRecord) => {
    if (!tx.is_mine) return;
    if (!window.confirm(`确定删除「${tx.merchant} ${formatYuanWithSymbol(tx.amount_cents)}」？`)) {
      return;
    }
    setBusyId(tx.id);
    try {
      await onDelete(tx);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4">
      {groups.map((group) => (
        <div key={group.dateKey} className="space-y-2">
          {/* 日期分组头 */}
          <div className="flex items-center justify-between px-1">
            <span className="font-display text-sm tracking-wide">
              {formatDayHeading(group.dateKey)}
            </span>
            <span className="font-hand text-sm font-bold text-[var(--ink-muted)]">
              当日 {formatYuanWithSymbol(group.totalCents)}
            </span>
          </div>

          {/* 当日账单卡片 */}
          <div className="space-y-2.5">
            {group.items.map((tx) => {
              const isImpulsive = tx.is_impulsive === 1;
              const isExpanded = expandedId === tx.id;
              const isBusy = busyId === tx.id;
              const canEdit = tx.is_mine;

              return (
                <article
                  key={tx.id}
                  className={`comic-card px-3.5 py-3 transition-opacity ${isBusy ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    {/* 左侧：点击可展开改分类/删除 */}
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : tx.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[var(--card-sub)] border-2 border-[var(--ink)] flex items-center justify-center text-lg shrink-0">
                        {CATEGORY_EMOJI[tx.category]}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {showOwnerBadge && (
                            <span
                              className="font-display text-[11px] leading-none px-1.5 py-0.5 rounded-md border-[1.5px] border-[var(--ink)] shrink-0"
                              style={{
                                backgroundColor: tx.is_mine
                                  ? 'var(--card-hero)'
                                  : 'var(--card-sub)',
                              }}
                            >
                              {tx.is_mine ? '我' : 'TA'}
                            </span>
                          )}
                          <span className="font-bold text-sm truncate">{tx.merchant}</span>
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)] flex items-center gap-1.5 mt-0.5">
                          <span>{tx.category}</span>
                          <span>·</span>
                          <span>{formatTimeHm(tx.occurred_at)}</span>
                          <span>·</span>
                          <span>{SOURCE_LABELS[tx.source]}</span>
                        </div>
                      </div>
                    </button>

                    {/* 右侧：金额 + 必要/冲动胶囊标签 */}
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-hand text-xl font-bold">
                        {formatYuanWithSymbol(tx.amount_cents)}
                      </span>

                      <button
                        type="button"
                        disabled={isBusy || !canEdit}
                        onClick={() => handleToggle(tx)}
                        className={`comic-pill px-2.5 py-1 rounded-full text-xs font-bold min-w-[52px] text-center ${
                          !canEdit ? 'opacity-80 cursor-default' : ''
                        }`}
                        style={{
                          backgroundColor: isImpulsive
                            ? 'var(--impulsive)'
                            : 'var(--necessary-soft)',
                          color: isImpulsive ? '#FFFFFF' : 'var(--ink)',
                        }}
                        title={
                          canEdit
                            ? '点击一键切换必要/冲动，并自动记住该商户规则'
                            : 'TA 的账单仅支持查看'
                        }
                      >
                        {isImpulsive ? '冲动' : '必要'}
                      </button>
                    </div>
                  </div>

                  {/* 展开操作栏 */}
                  {isExpanded && (
                    <div className="mt-3 pt-2.5 border-t-2 border-dashed border-[var(--ink)]/25 space-y-2.5">
                      {canEdit ? (
                        <>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-bold text-[var(--ink-muted)] inline-flex items-center gap-0.5 mr-1">
                              <Tag className="w-3 h-3" />
                              改分类(自动学习):
                            </span>
                            {CATEGORIES.map((cat) => (
                              <button
                                key={cat}
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleCategory(tx, cat)}
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border-[1.5px] border-[var(--ink)] ${
                                  tx.category === cat
                                    ? 'bg-[var(--card-hero)]'
                                    : 'bg-[var(--card-bg)] opacity-75'
                                }`}
                              >
                                {CATEGORY_EMOJI[cat]} {cat}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[var(--ink-muted)] truncate max-w-[200px]">
                              {tx.raw_text
                                ? `原文: ${tx.raw_text.replace(/\s+/g, ' ')}`
                                : '无原始识别文本'}
                            </span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(tx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border-[1.5px] border-[var(--ink)] bg-[var(--impulsive-soft)] text-[var(--impulsive)] font-bold"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              删除
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                          <span className="inline-flex items-center gap-1 font-bold">
                            <Lock className="w-3 h-3" />
                            TA 的消费记录（仅本人可修改或删除）
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
