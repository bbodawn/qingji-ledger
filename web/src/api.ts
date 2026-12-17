import type {
  AppConfig,
  Category,
  SummaryResponse,
  SummaryScope,
  ThemeName,
  TransactionRecord,
} from './types';

const STORAGE_API_URL = 'qingji_api_url';
const STORAGE_API_KEY = 'qingji_api_key';
const STORAGE_THEME = 'qingji_theme';
const STORAGE_SCOPE = 'qingji_scope';

export function loadConfig(): AppConfig {
  return {
    apiUrl: (localStorage.getItem(STORAGE_API_URL) || import.meta.env.VITE_API_BASE_URL || '')
      .trim()
      .replace(/\/+$/, ''),
    apiKey: (localStorage.getItem(STORAGE_API_KEY) || '').trim(),
  };
}

export function saveConfig(config: AppConfig): void {
  localStorage.setItem(STORAGE_API_URL, config.apiUrl.trim().replace(/\/+$/, ''));
  localStorage.setItem(STORAGE_API_KEY, config.apiKey.trim());
}

export function loadStoredTheme(): ThemeName {
  const val = localStorage.getItem(STORAGE_THEME);
  if (val === 'retro' || val === 'matcha' || val === 'manga') {
    return val;
  }
  return 'retro';
}

export function saveStoredTheme(theme: ThemeName): void {
  localStorage.setItem(STORAGE_THEME, theme);
}

export function loadStoredScope(): SummaryScope {
  const val = localStorage.getItem(STORAGE_SCOPE);
  return val === 'all' ? 'all' : 'mine';
}

export function saveStoredScope(scope: SummaryScope): void {
  localStorage.setItem(STORAGE_SCOPE, scope);
}

export function isConfigReady(config: AppConfig): boolean {
  return Boolean(config.apiUrl && config.apiKey);
}

async function apiRequest<T>(
  config: AppConfig,
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (!config.apiUrl) {
    throw new Error('请先在设置中填写后端 Workers API 地址');
  }
  if (!config.apiKey) {
    throw new Error('请先在设置中填写 API Key');
  }

  const res = await fetch(`${config.apiUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': config.apiKey,
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data?.error === 'string'
        ? data.error
        : res.status === 401
          ? 'API Key 校验失败，请检查设置'
          : `请求失败 (${res.status})`;
    throw new Error(msg);
  }

  return data as T;
}

export async function fetchSummary(
  config: AppConfig,
  month: string,
  scope: SummaryScope = 'mine',
): Promise<SummaryResponse> {
  return apiRequest<SummaryResponse>(
    config,
    `/api/summary?month=${encodeURIComponent(month)}&scope=${encodeURIComponent(scope)}`,
  );
}

export async function createTransaction(
  config: AppConfig,
  payload: {
    amount_cents: number;
    category: Category;
    merchant: string;
    is_impulsive: 0 | 1;
    occurred_at?: string;
  },
): Promise<{ ok: true; transaction: TransactionRecord }> {
  return apiRequest(config, '/api/transactions', {
    method: 'POST',
    body: JSON.stringify({ ...payload, source: 'manual' }),
  });
}

export async function updateTransaction(
  config: AppConfig,
  id: string,
  payload: {
    is_impulsive?: 0 | 1;
    category?: Category;
    merchant?: string;
  },
): Promise<{ ok: true; transaction: TransactionRecord }> {
  return apiRequest(config, `/api/transactions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteTransaction(
  config: AppConfig,
  id: string,
): Promise<{ ok: true; id: string }> {
  return apiRequest(config, `/api/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updateSettings(
  config: AppConfig,
  payload: {
    scope?: SummaryScope;
    monthly_budget_cents?: number | null;
    theme?: ThemeName;
  },
): Promise<{
  ok: true;
  settings: {
    scope: SummaryScope;
    personal_budget_cents: number;
    shared_budget_cents: number | null;
    monthly_budget_cents: number;
    theme: ThemeName;
  };
}> {
  return apiRequest(config, '/api/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
