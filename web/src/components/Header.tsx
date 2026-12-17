import { ChevronLeft, ChevronRight, Palette, Settings, User, Users } from 'lucide-react';
import type { SummaryScope, ThemeName } from '../types';
import { formatMonthLabel } from '../utils/format';

interface HeaderProps {
  month: string;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  scope: SummaryScope;
  onChangeScope: (scope: SummaryScope) => void;
  theme: ThemeName;
  onCycleTheme: () => void;
  onOpenSettings: () => void;
  isDemoMode: boolean;
}

const THEME_LABELS: Record<ThemeName, string> = {
  retro: '绘本',
  matcha: '抹茶',
  manga: '漫风',
};

export function Header({
  month,
  onPrevMonth,
  onNextMonth,
  scope,
  onChangeScope,
  theme,
  onCycleTheme,
  onOpenSettings,
  isDemoMode,
}: HeaderProps) {
  return (
    <header className="safe-top sticky top-0 z-30 backdrop-blur-sm bg-[var(--bg-paper)]/90 border-b-2 border-[var(--ink)]">
      <div className="max-w-md mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg comic-pill bg-[var(--card-hero)] flex items-center justify-center font-hand font-bold text-lg shrink-0">
            ¥
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-xl leading-none tracking-wide truncate">
              轻记·刹车
            </h1>
            {isDemoMode && (
              <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 mt-0.5 rounded bg-[var(--warn-soft)] text-[var(--impulsive)] border border-[var(--ink)]">
                演示预览 · 点设置连云端
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onCycleTheme}
            className="comic-pill bg-[var(--card-bg)] px-2.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1"
            aria-label="切换主题"
            title="一键切换漫画手账主题"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>{THEME_LABELS[theme]}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="comic-pill bg-[var(--card-bg)] p-2 rounded-full"
            aria-label="设置"
            title="API 与预算设置"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 视角切换胶囊 + 月份选择 */}
      <div className="max-w-md mx-auto px-4 pb-2.5 flex items-center justify-between gap-2">
        {/* 漫画风双视角胶囊切换开关 */}
        <div
          className="inline-flex p-0.5 rounded-full border-2 border-[var(--ink)] bg-[var(--card-bg)] shadow-[2px_2px_0_var(--ink)]"
          role="tablist"
          aria-label="记账视角切换"
        >
          <button
            type="button"
            role="tab"
            aria-selected={scope === 'mine'}
            onClick={() => onChangeScope('mine')}
            className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 transition-colors ${
              scope === 'mine'
                ? 'bg-[var(--card-hero)] border border-[var(--ink)]'
                : 'text-[var(--ink-muted)]'
            }`}
          >
            <User className="w-3 h-3" />
            <span>仅看我的</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scope === 'all'}
            onClick={() => onChangeScope('all')}
            className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 transition-colors ${
              scope === 'all'
                ? 'bg-[var(--card-hero)] border border-[var(--ink)]'
                : 'text-[var(--ink-muted)]'
            }`}
          >
            <Users className="w-3 h-3" />
            <span>两人一起</span>
          </button>
        </div>

        {/* 月份切换器 */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevMonth}
            className="comic-pill bg-[var(--card-bg)] w-7 h-7 rounded-full flex items-center justify-center"
            aria-label="上个月"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-display text-sm tracking-wide min-w-[78px] text-center">
            {formatMonthLabel(month)}
          </span>
          <button
            type="button"
            onClick={onNextMonth}
            className="comic-pill bg-[var(--card-bg)] w-7 h-7 rounded-full flex items-center justify-center"
            aria-label="下个月"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
