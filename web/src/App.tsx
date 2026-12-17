import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import {
  createTransaction,
  deleteTransaction,
  fetchSummary,
  isConfigReady,
  loadConfig,
  loadStoredScope,
  loadStoredTheme,
  saveConfig,
  saveStoredScope,
  saveStoredTheme,
  updateSettings,
  updateTransaction,
} from './api';
import { AddTransactionModal } from './components/AddTransactionModal';
import { BottomNav, type ActiveTab } from './components/BottomNav';
import { BudgetDashboard } from './components/BudgetDashboard';
import { Header } from './components/Header';
import { ReviewTab } from './components/ReviewTab';
import { SettingsModal } from './components/SettingsModal';
import { TransactionList } from './components/TransactionList';
import type {
  AppConfig,
  Category,
  SummaryResponse,
  SummaryScope,
  ThemeName,
  TransactionRecord,
} from './types';
import { buildSummaryFromList, createInitialDemoTransactions } from './utils/demoData';
import { getCurrentMonthStr, shiftMonth } from './utils/format';

const THEME_ORDER: ThemeName[] = ['retro', 'matcha', 'manga'];
const THEME_BG_COLOR: Record<ThemeName, string> = {
  retro: '#FAF6F0',
  matcha: '#F4F7F2',
  manga: '#FFFFFF',
};

export function App() {
  const [config, setConfig] = useState<AppConfig>(() => loadConfig());
  const [theme, setTheme] = useState<ThemeName>(() => loadStoredTheme());
  const [scope, setScope] = useState<SummaryScope>(() => loadStoredScope());
  const [month, setMonth] = useState<string>(() => getCurrentMonthStr());
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');

  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // 本地演示状态（未配置后端时使用，含 me + partner 双人模拟账单）
  const [demoPersonalBudgetCents, setDemoPersonalBudgetCents] = useState(300000);
  const [demoSharedBudgetCents, setDemoSharedBudgetCents] = useState<number | null>(null);
  const [demoByMonth, setDemoByMonth] = useState<Record<string, TransactionRecord[]>>(() => {
    const m = getCurrentMonthStr();
    return { [m]: createInitialDemoTransactions(m) };
  });

  const isDemoMode = !isConfigReady(config);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 2400);
  }, []);

  // 应用主题到 HTML 根元素与 iPhone 状态栏 theme-color
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveStoredTheme(theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', THEME_BG_COLOR[theme]);
    }
  }, [theme]);

  const handleChangeScope = (nextScope: SummaryScope) => {
    setScope(nextScope);
    saveStoredScope(nextScope);
  };

  const loadMonthData = useCallback(async () => {
    if (isDemoMode) {
      const list = demoByMonth[month] ?? [];
      setSummary(
        buildSummaryFromList(
          month,
          list,
          scope,
          demoPersonalBudgetCents,
          demoSharedBudgetCents,
          theme,
        ),
      );
      setError('');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await fetchSummary(config, month, scope);
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载账单失败');
    } finally {
      setLoading(false);
    }
  }, [
    isDemoMode,
    demoByMonth,
    month,
    scope,
    demoPersonalBudgetCents,
    demoSharedBudgetCents,
    theme,
    config,
  ]);

  useEffect(() => {
    void loadMonthData();
  }, [loadMonthData]);

  const handleCycleTheme = async () => {
    const nextTheme = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length];
    setTheme(nextTheme);
    if (!isDemoMode) {
      try {
        await updateSettings(config, { theme: nextTheme });
      } catch {
        // 本地已切换，云端同步失败不打断体验
      }
    }
  };

  const handleAddTransaction = async (payload: {
    amount_cents: number;
    category: Category;
    merchant: string;
    is_impulsive: 0 | 1;
    occurred_at: string;
  }) => {
    if (isDemoMode) {
      const targetMonth = payload.occurred_at.slice(0, 7);
      const newTx: TransactionRecord = {
        id: `demo-${Date.now()}`,
        user_id: 'me',
        is_mine: true,
        amount_cents: payload.amount_cents,
        category: payload.category,
        merchant: payload.merchant,
        is_impulsive: payload.is_impulsive,
        source: 'manual',
        raw_text: null,
        occurred_at: payload.occurred_at,
        created_at: payload.occurred_at,
      };
      setDemoByMonth((prev) => ({
        ...prev,
        [targetMonth]: [newTx, ...(prev[targetMonth] ?? [])],
      }));
      showToast(`已记录：${payload.merchant}`);
      return;
    }

    await createTransaction(config, payload);
    showToast(`已记账：${payload.merchant}`);
    await loadMonthData();
  };

  const handleToggleImpulsive = async (tx: TransactionRecord) => {
    const nextImpulsive: 0 | 1 = tx.is_impulsive === 1 ? 0 : 1;
    if (isDemoMode) {
      setDemoByMonth((prev) => ({
        ...prev,
        [month]: (prev[month] ?? []).map((item) =>
          item.id === tx.id ? { ...item, is_impulsive: nextImpulsive } : item,
        ),
      }));
      showToast(`已标记「${tx.merchant}」为${nextImpulsive === 1 ? '冲动' : '必要'}`);
      return;
    }

    await updateTransaction(config, tx.id, { is_impulsive: nextImpulsive });
    showToast(`已记住「${tx.merchant}」→ ${nextImpulsive === 1 ? '冲动' : '必要'}`);
    await loadMonthData();
  };

  const handleChangeCategory = async (tx: TransactionRecord, category: Category) => {
    if (isDemoMode) {
      setDemoByMonth((prev) => ({
        ...prev,
        [month]: (prev[month] ?? []).map((item) =>
          item.id === tx.id ? { ...item, category } : item,
        ),
      }));
      showToast(`已将「${tx.merchant}」改为${category}`);
      return;
    }

    await updateTransaction(config, tx.id, { category });
    showToast(`已记住「${tx.merchant}」→ ${category}`);
    await loadMonthData();
  };

  const handleDeleteTransaction = async (tx: TransactionRecord) => {
    if (isDemoMode) {
      setDemoByMonth((prev) => ({
        ...prev,
        [month]: (prev[month] ?? []).filter((item) => item.id !== tx.id),
      }));
      showToast('已删除该账单');
      return;
    }

    await deleteTransaction(config, tx.id);
    showToast('已删除该账单');
    await loadMonthData();
  };

  const handleSaveSettings = async (next: {
    apiUrl: string;
    apiKey: string;
    budgetScope: SummaryScope;
    monthlyBudgetCents: number | null;
    theme: ThemeName;
  }) => {
    const nextConfig: AppConfig = { apiUrl: next.apiUrl, apiKey: next.apiKey };
    saveConfig(nextConfig);
    setConfig(nextConfig);
    setTheme(next.theme);

    if (isConfigReady(nextConfig)) {
      await updateSettings(nextConfig, {
        scope: next.budgetScope,
        monthly_budget_cents: next.monthlyBudgetCents,
        theme: next.theme,
      });
      showToast(next.budgetScope === 'all' ? '共同预算已保存' : '个人设置已保存');
      await loadMonthData();
    } else {
      if (next.budgetScope === 'all') {
        setDemoSharedBudgetCents(next.monthlyBudgetCents);
      } else if (next.monthlyBudgetCents !== null) {
        setDemoPersonalBudgetCents(next.monthlyBudgetCents);
      }
      showToast('本地演示设置已更新');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        month={month}
        onPrevMonth={() => setMonth((m) => shiftMonth(m, -1))}
        onNextMonth={() => setMonth((m) => shiftMonth(m, 1))}
        scope={scope}
        onChangeScope={handleChangeScope}
        theme={theme}
        onCycleTheme={handleCycleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
        isDemoMode={isDemoMode}
      />

      <main className="flex-1 max-w-md w-full mx-auto px-4 pt-4 pb-nav-safe space-y-4">
        {error && (
          <div className="comic-card p-3.5 bg-[var(--impulsive-soft)] flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--impulsive)]">{error}</span>
            <button
              type="button"
              onClick={() => void loadMonthData()}
              className="comic-pill bg-[var(--card-bg)] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              重试
            </button>
          </div>
        )}

        {loading && !summary ? (
          <div className="comic-card p-10 text-center">
            <p className="font-display text-lg">正在翻开手账...</p>
          </div>
        ) : summary ? (
          activeTab === 'home' ? (
            <>
              <BudgetDashboard summary={summary} />

              <div className="flex items-center justify-between px-1 pt-1">
                <h2 className="font-display text-lg">
                  {scope === 'all' ? '两人账单流' : '我的账单流'}
                </h2>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[var(--ink-muted)]">
                    共 {summary.transactions.length} 笔
                  </span>
                  {!isDemoMode && (
                    <button
                      type="button"
                      onClick={() => void loadMonthData()}
                      className="comic-pill bg-[var(--card-bg)] p-1.5 rounded-full"
                      aria-label="刷新"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                  )}
                </div>
              </div>

              <TransactionList
                scope={scope}
                transactions={summary.transactions}
                onToggleImpulsive={handleToggleImpulsive}
                onChangeCategory={handleChangeCategory}
                onDelete={handleDeleteTransaction}
              />
            </>
          ) : (
            <ReviewTab summary={summary} />
          )
        ) : null}
      </main>

      {/* 手动补录悬浮按钮 */}
      <button
        type="button"
        onClick={() => setAddOpen(true)}
        className="comic-btn fixed right-5 z-40 w-14 h-14 rounded-full bg-[var(--card-hero)] flex items-center justify-center"
        style={{ bottom: 'calc(84px + env(safe-area-inset-bottom))' }}
        aria-label="手动补录账单"
        title="手动补录一笔"
      >
        <Plus className="w-7 h-7 stroke-[2.8]" />
      </button>

      {/* 轻提示 Toast */}
      {toast && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full comic-pill bg-[var(--ink)] text-[var(--card-bg)] text-xs font-bold whitespace-nowrap"
          style={{ bottom: 'calc(94px + env(safe-area-inset-bottom))' }}
        >
          {toast}
        </div>
      )}

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />

      <AddTransactionModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSubmit={handleAddTransaction}
      />

      <SettingsModal
        open={settingsOpen}
        config={config}
        activeScope={scope}
        personalBudgetCents={summary?.personal_budget_cents ?? demoPersonalBudgetCents}
        sharedBudgetCents={summary?.shared_budget_cents ?? demoSharedBudgetCents}
        theme={theme}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />
    </div>
  );
}

export default App;
