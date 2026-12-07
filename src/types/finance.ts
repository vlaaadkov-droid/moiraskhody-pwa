export type BankCode = 'sber' | 'alfa' | 'halva' | 'yandex_pay' | 'yandex_split';
export type AccountType = 'debit' | 'hybrid' | 'bnpl';
export type TxType = 'expense' | 'income' | 'transfer' | 'installment_payment';
export type FundsSource = 'own' | 'credit';
export type TxSource = 'manual' | 'webhook' | 'import_csv' | 'import_xlsx' | 'import_pdf';
export type InstallmentFrequency = 'biweekly' | 'monthly';
export type InstallmentStatus = 'active' | 'completed' | 'cancelled';
export type PaymentStatus = 'upcoming' | 'paid' | 'overdue';
export type ThemeAccent = 'emerald' | 'violet' | 'crimson' | 'teal';

export interface Account {
  id: string;
  slug: string;
  name: string;
  bank_code: BankCode;
  account_type: AccountType;
  last4: string;
  currency: 'RUB';
  own_balance: number;
  credit_limit_total: number;
  credit_limit_used: number;
  color_hex: string;
  sort_order: number;
  is_archived?: boolean;
  updated_at: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  icon: string;
  color_hex: string;
  kind: 'expense' | 'income' | 'transfer';
  monthly_budget: number | null;
}

export interface CategorizationRule {
  id: string;
  pattern: string;
  match_type: 'contains' | 'regex';
  category_id: string;
  priority: number;
  is_active: boolean;
}

export interface Transaction {
  id: string;
  account_id: string;
  transfer_to_account_id: string | null;
  tx_type: TxType;
  funds_source: FundsSource;
  amount: number;
  balance_after: number | null;
  merchant: string;
  description: string;
  category_id: string | null;
  occurred_at: string;
  source: TxSource;
  dedup_hash: string | null;
  needs_review: boolean;
  raw_payload: Record<string, unknown> | null;
  created_at: string;
}

export interface InstallmentPlan {
  id: string;
  account_id: string;
  title: string;
  total_amount: number;
  months_count: number;
  payment_frequency: InstallmentFrequency;
  start_date: string; // YYYY-MM-DD
  status: InstallmentStatus;
  source_transaction_id: string | null;
  created_at: string;
}

export interface InstallmentPayment {
  id: string;
  plan_id: string;
  payment_number: number;
  due_date: string; // YYYY-MM-DD
  amount: number;
  status: PaymentStatus;
  paid_at: string | null;
  paid_from_account_id: string | null;
  payment_transaction_id: string | null;
}

export interface IngestLog {
  id: string;
  raw_text: string;
  source_channel: string;
  status: 'parsed' | 'duplicate' | 'failed';
  transaction_id: string | null;
  error_message: string | null;
  created_at: string;
}

export interface WebAuthnCredentialRecord {
  id: string;
  publicKey: string;
  counter: number;
  deviceName: string;
  createdAt: string;
}

export interface AppSecurity {
  id: 1;
  pin_hash: string | null;
  pin_salt: string | null;
  webauthn_credentials: WebAuthnCredentialRecord[];
  theme_accent: ThemeAccent;
  updated_at: string;
}

export interface DashboardKPIs {
  realOwnBalance: number;
  availableCreditLimit: number;
  halvaCreditLimitTotal: number;
  halvaCreditLimitUsed: number;
  upcoming30dPayments: number;
  yandexSplitTotalDebt: number;
  monthlyExpenseOwn: number;
  monthlyExpenseCredit: number;
  monthlyIncome: number;
}

export interface CategoryBreakdownItem {
  categoryId: string | null;
  slug: string;
  name: string;
  colorHex: string;
  icon: string;
  amount: number;
  percent: number;
  budget: number | null;
}

export interface MonthlyTrendPoint {
  monthKey: string; // YYYY-MM
  label: string;
  expense: number;
  income: number;
}

export interface UpcomingPaymentItem extends InstallmentPayment {
  plan_title: string;
  account_slug: BankCode;
  account_name: string;
  total_payments: number;
}

export interface ParsedNotification {
  bankCode: BankCode;
  last4: string | null;
  txType: TxType;
  fundsSource: FundsSource;
  amount: number;
  balanceAfter: number | null;
  merchant: string;
  occurredAt: string;
  confidence: number;
  rawText: string;
}

export interface ParsedStatementRow {
  rowIndex: number;
  bankCode: BankCode;
  accountId: string;
  occurredAt: string;
  txType: TxType;
  fundsSource: FundsSource;
  amount: number;
  balanceAfter: number | null;
  merchant: string;
  description: string;
  categoryId: string | null;
  categoryName: string | null;
  isTransfer: boolean;
  isDuplicate: boolean;
  dedupHash: string;
  rawRow: Record<string, unknown>;
}

export interface LocalDatabaseSchema {
  accounts: Account[];
  categories: Category[];
  categorization_rules: CategorizationRule[];
  transactions: Transaction[];
  installment_plans: InstallmentPlan[];
  installment_payments: InstallmentPayment[];
  ingest_logs: IngestLog[];
  app_security: AppSecurity;
}
