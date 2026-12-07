-- =============================================================================
-- МоиРасходы PWA — Initial PostgreSQL / Supabase Schema
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Financial Accounts (5 fixed instruments)
CREATE TABLE IF NOT EXISTS accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  bank_code TEXT NOT NULL CHECK (bank_code IN ('sber', 'alfa', 'halva', 'yandex_pay', 'yandex_split')),
  account_type TEXT NOT NULL CHECK (account_type IN ('debit', 'hybrid', 'bnpl')),
  last4 TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'RUB',
  own_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  credit_limit_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  credit_limit_used NUMERIC(14, 2) NOT NULL DEFAULT 0,
  color_hex TEXT NOT NULL DEFAULT '#10B981',
  sort_order INT NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Categories
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'Tag',
  color_hex TEXT NOT NULL DEFAULT '#10B981',
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'income', 'transfer')),
  monthly_budget NUMERIC(14, 2)
);

-- 3. Auto-Categorization Rules
CREATE TABLE IF NOT EXISTS categorization_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pattern TEXT NOT NULL,
  match_type TEXT NOT NULL DEFAULT 'contains' CHECK (match_type IN ('contains', 'regex')),
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  priority INT NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_rules_priority ON categorization_rules(priority ASC) WHERE is_active = TRUE;

-- 4. Transactions
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  transfer_to_account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('expense', 'income', 'transfer', 'installment_payment')),
  funds_source TEXT NOT NULL DEFAULT 'own' CHECK (funds_source IN ('own', 'credit')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  balance_after NUMERIC(14, 2),
  merchant TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'webhook', 'import_csv', 'import_xlsx', 'import_pdf')),
  dedup_hash TEXT UNIQUE,
  needs_review BOOLEAN NOT NULL DEFAULT FALSE,
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at ON transactions(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions(account_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_needs_review ON transactions(needs_review) WHERE needs_review = TRUE;

-- 5. Installment Plans (Yandex Split & Halva)
CREATE TABLE IF NOT EXISTS installment_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  total_amount NUMERIC(14, 2) NOT NULL CHECK (total_amount > 0),
  months_count INT NOT NULL CHECK (months_count BETWEEN 1 AND 36),
  payment_frequency TEXT NOT NULL DEFAULT 'monthly' CHECK (payment_frequency IN ('biweekly', 'monthly')),
  start_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  source_transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Installment Payment Schedule Tranches
CREATE TABLE IF NOT EXISTS installment_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES installment_plans(id) ON DELETE CASCADE,
  payment_number INT NOT NULL,
  due_date DATE NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'paid', 'overdue')),
  paid_at TIMESTAMPTZ,
  paid_from_account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  payment_transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_installment_payments_due ON installment_payments(due_date ASC, status);

-- 7. Webhook Ingest Logs
CREATE TABLE IF NOT EXISTS ingest_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  raw_text TEXT NOT NULL,
  source_channel TEXT NOT NULL DEFAULT 'webhook',
  status TEXT NOT NULL CHECK (status IN ('parsed', 'duplicate', 'failed')),
  transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Local Security & Preferences
CREATE TABLE IF NOT EXISTS app_security (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  pin_hash TEXT,
  pin_salt TEXT,
  webauthn_credentials JSONB NOT NULL DEFAULT '[]'::jsonb,
  theme_accent TEXT NOT NULL DEFAULT 'emerald' CHECK (theme_accent IN ('emerald', 'violet', 'crimson', 'teal')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Dashboard KPI View (strict separation of own funds vs credit limit vs upcoming 30d payments)
CREATE OR REPLACE VIEW dashboard_summary AS
SELECT
  COALESCE((
    SELECT SUM(own_balance)
    FROM accounts
    WHERE slug IN ('sber', 'alfa', 'yandex_pay', 'halva')
  ), 0)::NUMERIC(14,2) AS real_own_balance,
  COALESCE((
    SELECT GREATEST(credit_limit_total - credit_limit_used, 0)
    FROM accounts
    WHERE slug = 'halva'
  ), 0)::NUMERIC(14,2) AS available_credit_limit,
  COALESCE((
    SELECT SUM(ip.amount)
    FROM installment_payments ip
    JOIN installment_plans pl ON pl.id = ip.plan_id
    WHERE pl.status = 'active'
      AND ip.status IN ('upcoming', 'overdue')
      AND ip.due_date <= (CURRENT_DATE + INTERVAL '30 days')::DATE
  ), 0)::NUMERIC(14,2) AS upcoming_30d_payments;

-- =============================================================================
-- Seed Data: 5 Accounts, Categories & Default Rules
-- =============================================================================

INSERT INTO accounts (slug, name, bank_code, account_type, last4, own_balance, credit_limit_total, credit_limit_used, color_hex, sort_order)
VALUES
  ('sber', 'Сбербанк', 'sber', 'debit', '4276', 0, 0, 0, '#10B981', 1),
  ('alfa', 'Альфа-Банк', 'alfa', 'debit', '5589', 0, 0, 0, '#EF4444', 2),
  ('halva', 'Халва (Совкомбанк)', 'halva', 'hybrid', '8814', 0, 150000, 0, '#F97316', 3),
  ('yandex_pay', 'Яндекс Пэй', 'yandex_pay', 'debit', '9901', 0, 0, 0, '#FACC15', 4),
  ('yandex_split', 'Яндекс Сплит', 'yandex_split', 'bnpl', '', 0, 0, 0, '#8B5CF6', 5)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO categories (slug, name, icon, color_hex, kind, monthly_budget)
VALUES
  ('groceries', 'Продукты', 'ShoppingBasket', '#10B981', 'expense', 35000),
  ('transport', 'Транспорт и такси', 'Car', '#38BDF8', 'expense', 12000),
  ('cafes', 'Кафе и рестораны', 'Utensils', '#F59E0B', 'expense', 15000),
  ('shopping', 'Маркетплейсы и покупки', 'ShoppingBag', '#A855F7', 'expense', 25000),
  ('bills', 'ЖКХ и связь', 'Receipt', '#64748B', 'expense', 10000),
  ('health', 'Здоровье и аптеки', 'HeartPulse', '#EC4899', 'expense', 8000),
  ('entertainment', 'Развлечения и подписки', 'Sparkles', '#6366F1', 'expense', 7000),
  ('salary', 'Доходы и зарплата', 'Wallet', '#22C55E', 'income', NULL),
  ('cashback', 'Кэшбэк и проценты', 'Gift', '#14B8A6', 'income', NULL),
  ('transfer', 'Перевод между счетами', 'ArrowLeftRight', '#94A3B8', 'transfer', NULL)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO categorization_rules (pattern, match_type, category_id, priority)
SELECT pattern, 'regex', c.id, prio
FROM (VALUES
  ('пятерочк|магнит|вкусвилл|перекрест|лента|ашан|дикси|самокат|яндекс\.?лавка', 'groceries', 10),
  ('яндекс\.?такси|uber|ситимобил|метро|мос\.?транс|ржд|аэрофлот|азс|лукойл|газпромнефт|роснефт', 'transport', 20),
  ('кофе|coffee|starbucks|додо|вкусно и точка|бургер|kfc|rostics|ресторан|яндекс\.?еда|delivery', 'cafes', 30),
  ('ozon|озон|wildberries|wb|яндекс\.?маркет|м\.?видео|dns|днс|ситилинк|lamoda|золотое яблоко', 'shopping', 40),
  ('мтс|билайн|мегафон|tele2|теле2|ростелеком|мосэнерго|жкх|квартплата|интернет', 'bills', 50),
  ('аптека|горздрав|ригла|инвитро|гемотест|клиника|стоматолог', 'health', 60),
  ('кинопоиск|яндекс\.?плюс|spotify|steam|playstation|кино|театр', 'entertainment', 70),
  ('зарплата|аванс|выплата|дивиденд', 'salary', 80),
  ('кэшбэк|кешбэк|процент на остаток|вознаграждение', 'cashback', 85),
  ('сбп|перевод между|перевод себе|пополнение карты|перевод на карту', 'transfer', 5)
) AS r(pattern, cat_slug, prio)
JOIN categories c ON c.slug = r.cat_slug;

INSERT INTO app_security (id, theme_accent)
VALUES (1, 'emerald')
ON CONFLICT (id) DO NOTHING;
