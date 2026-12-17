-- 轻记 · 消费刹车 (Cloudflare D1 / SQLite Schema - 双人视角版)

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'me' CHECK (user_id IN ('me', 'partner')),
  amount_cents INTEGER NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('餐饮', '购物', '交通', '娱乐', '固定', '其他')),
  merchant TEXT NOT NULL,
  is_impulsive INTEGER NOT NULL DEFAULT 0 CHECK (is_impulsive IN (0, 1)),
  source TEXT NOT NULL CHECK (source IN ('apple_pay', 'wechat_ocr', 'alipay_ocr', 'manual')),
  raw_text TEXT,
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at ON transactions(occurred_at);
CREATE INDEX IF NOT EXISTS idx_transactions_user_occurred ON transactions(user_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category);
CREATE INDEX IF NOT EXISTS idx_transactions_impulsive ON transactions(is_impulsive);

CREATE TABLE IF NOT EXISTS merchant_rules (
  user_id TEXT NOT NULL DEFAULT 'me' CHECK (user_id IN ('me', 'partner')),
  keyword TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('餐饮', '购物', '交通', '娱乐', '固定', '其他')),
  is_impulsive INTEGER NOT NULL CHECK (is_impulsive IN (0, 1)),
  PRIMARY KEY (user_id, keyword)
);

CREATE TABLE IF NOT EXISTS settings (
  scope TEXT NOT NULL CHECK (scope IN ('me', 'partner', 'all')),
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (scope, key)
);

-- 默认个人月预算各 ¥3000.00；scope='all' 未单独设置时自动取两人个人预算之和
INSERT OR IGNORE INTO settings (scope, key, value) VALUES ('me', 'monthly_budget_cents', '300000');
INSERT OR IGNORE INTO settings (scope, key, value) VALUES ('partner', 'monthly_budget_cents', '300000');
INSERT OR IGNORE INTO settings (scope, key, value) VALUES ('me', 'theme', 'retro');
INSERT OR IGNORE INTO settings (scope, key, value) VALUES ('partner', 'theme', 'retro');
