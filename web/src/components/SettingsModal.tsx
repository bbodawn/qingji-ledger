import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { AppConfig, SummaryScope, ThemeName } from '../types';

interface SettingsModalProps {
  open: boolean;
  config: AppConfig;
  activeScope: SummaryScope;
  personalBudgetCents: number;
  sharedBudgetCents: number | null;
  theme: ThemeName;
  onClose: () => void;
  onSave: (next: {
    apiUrl: string;
    apiKey: string;
    budgetScope: SummaryScope;
    monthlyBudgetCents: number | null;
    theme: ThemeName;
  }) => Promise<void>;
}

const THEME_OPTIONS: Array<{ value: ThemeName; name: string; desc: string }> = [
  { value: 'retro', name: '复古绘本', desc: '暖米纸 + 奶油黄' },
  { value: 'matcha', name: '奶油抹茶', desc: '淡抹茶 + 珊瑚橘' },
  { value: 'manga', name: '黑白漫风', desc: '纯白网点 + 朱砂红' },
];

export function SettingsModal({
  open,
  config,
  activeScope,
  personalBudgetCents,
  sharedBudgetCents,
  theme,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [apiUrl, setApiUrl] = useState(config.apiUrl);
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [budgetScope, setBudgetScope] = useState<SummaryScope>(activeScope);
  const [budgetYuan, setBudgetYuan] = useState('');
  const [selectedTheme, setSelectedTheme] = useState<ThemeName>(theme);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setApiUrl(config.apiUrl);
      setApiKey(config.apiKey);
      setBudgetScope(activeScope);
      setSelectedTheme(theme);
      setError('');
      if (activeScope === 'all') {
        setBudgetYuan(
          sharedBudgetCents !== null ? String(Math.round(sharedBudgetCents / 100)) : '',
        );
      } else {
        setBudgetYuan(String(Math.round(personalBudgetCents / 100)));
      }
    }
  }, [open, config, activeScope, personalBudgetCents, sharedBudgetCents, theme]);

  if (!open) return null;

  const handleSwitchBudgetScope = (nextScope: SummaryScope) => {
    setBudgetScope(nextScope);
    if (nextScope === 'all') {
      setBudgetYuan(
        sharedBudgetCents !== null ? String(Math.round(sharedBudgetCents / 100)) : '',
      );
    } else {
      setBudgetYuan(String(Math.round(personalBudgetCents / 100)));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    let nextBudgetCents: number | null;
    if (budgetScope === 'all' && budgetYuan.trim() === '') {
      nextBudgetCents = null; // 留空则默认取两人个人预算之和
    } else {
      const parsedBudget = Number.parseFloat(budgetYuan);
      if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
        setError('请输入有效的月度预算金额');
        return;
      }
      nextBudgetCents = Math.round(parsedBudget * 100);
    }

    setSaving(true);
    try {
      await onSave({
        apiUrl: apiUrl.trim().replace(/\/+$/, ''),
        apiKey: apiKey.trim(),
        budgetScope,
        monthlyBudgetCents: nextBudgetCents,
        theme: selectedTheme,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存设置失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3">
      <div className="comic-card w-full max-w-md p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl">手账设置</h2>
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
            <label className="block text-xs font-bold mb-1">
              Cloudflare Workers API 地址
            </label>
            <input
              type="url"
              placeholder="https://qingji-api.你的子域.workers.dev"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              className="comic-input w-full px-3 py-2 text-sm"
            />
            <p className="text-[11px] text-[var(--ink-muted)] mt-1">
              留空则保持本地双人演示模式；填写后自动连接你的 Cloudflare D1 账本。
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">
              个人 X-API-Key（自动识别“我 / TA”）
            </label>
            <input
              type="password"
              placeholder="输入你的 API_KEY_ME 或 API_KEY_PARTNER"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="comic-input w-full px-3 py-2 text-sm"
            />
            <p className="text-[11px] text-[var(--ink-muted)] mt-1">
              两位用户各自填自己的 Key，仅保存在本机浏览器的 localStorage 中。
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold">月度预算（元）</label>
              <div className="inline-flex rounded-full border-[1.5px] border-[var(--ink)] bg-[var(--card-sub)] p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => handleSwitchBudgetScope('mine')}
                  className={`px-2 py-0.5 rounded-full ${
                    budgetScope === 'mine' ? 'bg-[var(--card-hero)]' : ''
                  }`}
                >
                  个人预算
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchBudgetScope('all')}
                  className={`px-2 py-0.5 rounded-full ${
                    budgetScope === 'all' ? 'bg-[var(--card-hero)]' : ''
                  }`}
                >
                  两人共同预算
                </button>
              </div>
            </div>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="100"
              placeholder={budgetScope === 'all' ? '留空默认取两人个人预算之和' : '3000'}
              value={budgetYuan}
              onChange={(e) => setBudgetYuan(e.target.value)}
              className="comic-input w-full px-3 py-2 font-hand text-xl font-bold"
            />
            {budgetScope === 'all' && (
              <p className="text-[11px] text-[var(--ink-muted)] mt-1">
                若留空，系统会自动汇总两人的个人月预算作为共同预算。
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5">手账主题</label>
            <div className="grid grid-cols-3 gap-2">
              {THEME_OPTIONS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setSelectedTheme(item.value)}
                  className={`comic-pill p-2 rounded-xl text-left ${
                    selectedTheme === item.value
                      ? 'bg-[var(--card-hero)]'
                      : 'bg-[var(--card-bg)]'
                  }`}
                >
                  <div className="text-xs font-bold">{item.name}</div>
                  <div className="text-[10px] text-[var(--ink-muted)] mt-0.5">{item.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="text-xs font-bold text-[var(--impulsive)] bg-[var(--impulsive-soft)] border border-[var(--ink)] rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="comic-btn w-full py-3 rounded-xl font-display text-lg bg-[var(--card-hero)] disabled:opacity-60"
          >
            {saving ? '保存中...' : '保存配置'}
          </button>
        </form>
      </div>
    </div>
  );
}
