import type {
  Account,
  DashboardKPIs,
  FundsSource,
  InstallmentPayment,
  InstallmentPlan,
  Transaction,
  TxType,
} from '@/types/finance';

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Strictly computes the 3 primary KPIs without mixing own money and credit limits,
 * and ensures internal transfers never count as expenses or income.
 */
export function computeDashboardKPIs(
  accounts: Account[],
  transactions: Transaction[],
  plans: InstallmentPlan[],
  payments: InstallmentPayment[],
  referenceDate: Date = new Date()
): DashboardKPIs {
  const activeAccounts = accounts.filter((a) => !a.is_archived);

  const realOwnBalance = roundMoney(
    activeAccounts
      .filter((a) => ['sber', 'alfa', 'yandex_pay', 'halva'].includes(a.bank_code))
      .reduce((sum, a) => sum + Number(a.own_balance || 0), 0)
  );

  const halvaAccounts = activeAccounts.filter((a) => a.bank_code === 'halva');
  const halvaCreditLimitTotal = roundMoney(
    halvaAccounts.reduce((s, a) => s + Number(a.credit_limit_total || 0), 0)
  );
  const halvaCreditLimitUsed = roundMoney(
    halvaAccounts.reduce((s, a) => s + Number(a.credit_limit_used || 0), 0)
  );
  const availableCreditLimit = roundMoney(Math.max(halvaCreditLimitTotal - halvaCreditLimitUsed, 0));

  const activePlanIds = new Set(plans.filter((p) => p.status === 'active').map((p) => p.id));
  const planAccountMap = new Map(plans.map((p) => [p.id, p.account_id]));
  const splitAccountIds = new Set(
    activeAccounts.filter((a) => a.bank_code === 'yandex_split').map((a) => a.id)
  );

  const todayStr = referenceDate.toISOString().slice(0, 10);
  const plus30 = new Date(referenceDate);
  plus30.setUTCDate(plus30.getUTCDate() + 30);
  const plus30Str = plus30.toISOString().slice(0, 10);

  let upcoming30dPayments = 0;
  let yandexSplitTotalDebt = 0;

  for (const payment of payments) {
    if (!activePlanIds.has(payment.plan_id)) continue;
    if (payment.status !== 'upcoming' && payment.status !== 'overdue') continue;

    if (payment.due_date <= plus30Str) {
      upcoming30dPayments += Number(payment.amount || 0);
    }

    if (splitAccountIds.has(planAccountMap.get(payment.plan_id) ?? '')) {
      yandexSplitTotalDebt += Number(payment.amount || 0);
    }
  }

  // Current calendar month spend/income stats (excluding internal transfers!)
  const monthPrefix = todayStr.slice(0, 7); // YYYY-MM
  let monthlyExpenseOwn = 0;
  let monthlyExpenseCredit = 0;
  let monthlyIncome = 0;

  for (const tx of transactions) {
    if (!tx.occurred_at.startsWith(monthPrefix)) continue;
    if (tx.tx_type === 'transfer') continue;

    if (tx.tx_type === 'expense') {
      if (tx.funds_source === 'credit') {
        monthlyExpenseCredit += Number(tx.amount);
      } else {
        monthlyExpenseOwn += Number(tx.amount);
      }
    } else if (tx.tx_type === 'income') {
      monthlyIncome += Number(tx.amount);
    }
  }

  return {
    realOwnBalance,
    availableCreditLimit,
    halvaCreditLimitTotal,
    halvaCreditLimitUsed,
    upcoming30dPayments: roundMoney(upcoming30dPayments),
    yandexSplitTotalDebt: roundMoney(yandexSplitTotalDebt),
    monthlyExpenseOwn: roundMoney(monthlyExpenseOwn),
    monthlyExpenseCredit: roundMoney(monthlyExpenseCredit),
    monthlyIncome: roundMoney(monthlyIncome),
  };
}

/**
 * Applies balance mutations to in-memory account clones when inserting a transaction.
 * Returns updated account records that were touched.
 */
export function applyTransactionToAccounts(
  accounts: Account[],
  input: {
    accountId: string;
    transferToAccountId?: string | null;
    txType: TxType;
    fundsSource: FundsSource;
    amount: number;
    balanceAfter?: number | null;
  }
): Account[] {
  const nowIso = new Date().toISOString();
  const updated = accounts.map((a) => ({ ...a }));
  const sourceAcc = updated.find((a) => a.id === input.accountId);
  if (!sourceAcc) return updated;

  const amt = roundMoney(input.amount);

  if (input.txType === 'transfer') {
    if (input.fundsSource === 'credit' && sourceAcc.account_type === 'hybrid') {
      sourceAcc.credit_limit_used = roundMoney(sourceAcc.credit_limit_used + amt);
    } else if (input.balanceAfter != null && Number.isFinite(input.balanceAfter)) {
      sourceAcc.own_balance = roundMoney(input.balanceAfter);
    } else {
      sourceAcc.own_balance = roundMoney(sourceAcc.own_balance - amt);
    }
    sourceAcc.updated_at = nowIso;

    if (input.transferToAccountId) {
      const targetAcc = updated.find((a) => a.id === input.transferToAccountId);
      if (targetAcc) {
        if (targetAcc.account_type === 'hybrid' && targetAcc.credit_limit_used > 0) {
          // Paying down Halva borrowed balance first, then overflowing into own pocket
          const repayAmount = Math.min(targetAcc.credit_limit_used, amt);
          const leftover = roundMoney(amt - repayAmount);
          targetAcc.credit_limit_used = roundMoney(targetAcc.credit_limit_used - repayAmount);
          targetAcc.own_balance = roundMoney(targetAcc.own_balance + leftover);
        } else {
          targetAcc.own_balance = roundMoney(targetAcc.own_balance + amt);
        }
        targetAcc.updated_at = nowIso;
      }
    }
    return updated;
  }

  if (input.txType === 'income') {
    if (input.balanceAfter != null && Number.isFinite(input.balanceAfter)) {
      sourceAcc.own_balance = roundMoney(input.balanceAfter);
    } else {
      sourceAcc.own_balance = roundMoney(sourceAcc.own_balance + amt);
    }
    sourceAcc.updated_at = nowIso;
    return updated;
  }

  if (input.txType === 'expense' || input.txType === 'installment_payment') {
    if (input.fundsSource === 'credit' && sourceAcc.account_type === 'hybrid') {
      sourceAcc.credit_limit_used = roundMoney(sourceAcc.credit_limit_used + amt);
    } else if (sourceAcc.account_type !== 'bnpl') {
      if (input.balanceAfter != null && Number.isFinite(input.balanceAfter)) {
        sourceAcc.own_balance = roundMoney(input.balanceAfter);
      } else {
        sourceAcc.own_balance = roundMoney(sourceAcc.own_balance - amt);
      }
    }
    sourceAcc.updated_at = nowIso;
  }

  return updated;
}
