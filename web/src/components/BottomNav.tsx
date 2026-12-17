import { Gauge, PieChart } from 'lucide-react';

export type ActiveTab = 'home' | 'review';

interface BottomNavProps {
  activeTab: ActiveTab;
  onChange: (tab: ActiveTab) => void;
}

export function BottomNav({ activeTab, onChange }: BottomNavProps) {
  return (
    <nav className="safe-bottom fixed bottom-0 left-0 right-0 z-30 bg-[var(--bg-paper)]/95 backdrop-blur-sm border-t-2 border-[var(--ink)]">
      <div className="max-w-md mx-auto px-6 pt-2 pb-1 grid grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onChange('home')}
          className={`comic-pill py-2 rounded-2xl flex items-center justify-center gap-2 font-display text-base ${
            activeTab === 'home'
              ? 'bg-[var(--card-hero)]'
              : 'bg-[var(--card-bg)] opacity-75'
          }`}
        >
          <Gauge className="w-4 h-4" />
          <span>消费刹车</span>
        </button>

        <button
          type="button"
          onClick={() => onChange('review')}
          className={`comic-pill py-2 rounded-2xl flex items-center justify-center gap-2 font-display text-base ${
            activeTab === 'review'
              ? 'bg-[var(--card-hero)]'
              : 'bg-[var(--card-bg)] opacity-75'
          }`}
        >
          <PieChart className="w-4 h-4" />
          <span>月度复盘</span>
        </button>
      </div>
    </nav>
  );
}
