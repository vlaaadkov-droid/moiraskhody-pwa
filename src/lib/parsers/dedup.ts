import { createHash } from 'node:crypto';
import type { BankCode, TxType } from '@/types/finance';

export function normalizeMerchantForHash(merchant: string): string {
  return merchant
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]/gi, '')
    .slice(0, 40);
}

/**
 * Computes a deterministic SHA-256 hash so repeated statement uploads
 * over overlapping date ranges or duplicate webhook deliveries are filtered out.
 */
export function computeDedupHash(input: {
  bankCode: BankCode;
  occurredAt: string;
  amount: number;
  txType: TxType;
  merchant: string;
}): string {
  const minuteBucket = new Date(input.occurredAt).toISOString().slice(0, 16); // YYYY-MM-DDTHH:mm
  const normalizedAmount = Number(input.amount).toFixed(2);
  const normalizedMerchant = normalizeMerchantForHash(input.merchant);
  const canonical = `${input.bankCode}|${minuteBucket}|${normalizedAmount}|${input.txType}|${normalizedMerchant}`;
  return createHash('sha256').update(canonical).digest('hex');
}
