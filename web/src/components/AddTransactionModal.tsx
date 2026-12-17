import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { CATEGORIES, type Category } from '../types';
import { CATEGORY_EMOJI } from '../utils/format';

interface AddTransactionModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    amount_cents: number;
    category: Category;
    merchant: string;
    is_impulsive: 0 | 1;
    occurred_at: string;
  }) => Promise<void>;
}

function getLocalDateTimeInputValue(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function AddTransactionModal({ open, onClose, onSubmit }: AddTransactionModalProps) {
  const [amountStr, setAmountStr] = useState('');
  const [merchant, setMerchant] = useState('');
  const [category, setCategory] = useState<Category>('餐饮');
  const [isImpulsive, setIsImpulsive] = useState<0 | 1>(0);
  const [occurredLocal, setOccurredLocal] = useState(getLocalDateTimeInputValue);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const parsed = Number.parseFloat(amountStr);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('请输入大于 0 的金额');
      return;
    }
    const cleanMerchant = merchant.trim();
    if (!cleanMerchant) {
      setError('请填写商户名或消费摘要');
      return;
    }

    const amountCents = Math.round(parsed * 100);
    const occurredAt = `${occurredLocal}:00+08:00`;

    setSubmitting(true);
    try {
      await onSubmit({
        amount_cents: amountCents,
        category,
        merchant: cleanMerchant,
        is_impulsive: isImpulsive,
        occurred_at: occurredAt,
      });
      setAmountStr('');
      setMerchant('');
      setCategory('餐饮');
      setIsImpulsive(0);
      setOccurredLocal(getLocalDateTimeInputValue());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3">
      <div className="comic-card w-full max-w-md p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl">手账补录一笔</h2>
          <button
            type="button"
            onClick={onClose}
            className="comic-pill bg-[var(--card-sub)] p-1.5 rounded-full"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1">金额（元）</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-hand text-2xl font-bold">
                ¥
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                placeholder="19.00"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="comic-input w-full pl-9 pr-3 py-2.5 font-hand text-2xl font-bold"
                autoFocus
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">商户 / 摘要</label>
            <input
              type="text"
              placeholder="例如：瑞幸咖啡、钱大妈买菜"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="comic-input w-full px-3 py-2.5 text-sm font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5">分类</label>
            <div className="grid grid-cols-3 gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`comic-pill py-2 rounded-xl text-xs font-bold ${
                    category === cat ? 'bg-[var(--card-hero)]' : 'bg-[var(--card-bg)]'
                  }`}
                >
                  {CATEGORY_EMOJI[cat]} {cat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5">消费性质</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setIsImpulsive(0)}
                className="comic-pill py-2.5 rounded-xl text-sm font-bold"
                style={{
                  backgroundColor: isImpulsive === 0 ? 'var(--necessary-soft)' : 'var(--card-bg)',
                }}
              >
                ✅ 必要消费
              </button>
              <button
                type="button"
                onClick={() => setIsImpulsive(1)}
                className="comic-pill py-2.5 rounded-xl text-sm font-bold"
                style={{
                  backgroundColor: isImpulsive === 1 ? 'var(--impulsive)' : 'var(--card-bg)',
                  color: isImpulsive === 1 ? '#FFFFFF' : 'var(--ink)',
                }}
              >
                🔥 冲动消费
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">消费时间</label>
            <input
              type="datetime-local"
              value={occurredLocal}
              onChange={(e) => setOccurredLocal(e.target.value)}
              className="comic-input w-full px-3 py-2 text-sm"
            />
          </div>

          {error && (
            <p className="text-xs font-bold text-[var(--impulsive)] bg-[var(--impulsive-soft)] border border-[var(--ink)] rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="comic-btn w-full py-3 rounded-xl font-display text-lg bg-[var(--card-hero)] disabled:opacity-60"
          >
            {submitting ? '正在记账...' : '记下来！'}
          </button>
        </form>
      </div>
    </div>
  );
}
