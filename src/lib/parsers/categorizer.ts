import type { CategorizationRule, Category } from '@/types/finance';

const TRANSFER_KEYWORDS_RE =
  /(сбп|перевод между|между своими|перевод себе|пополнение карты|перевод на карту|перевод на счет|собственных средств|перевод с карты|тинькофф|сбербанк|альфа-банк|халва|яндекс пэй)/i;

const INCOME_TRANSFER_RE = /(перевод|сбп|пополнение)/i;

export function detectIsInternalTransfer(text: string, txTypeHint?: string): boolean {
  if (txTypeHint === 'transfer') return true;
  const normalized = text.trim();
  if (!normalized) return false;
  if (TRANSFER_KEYWORDS_RE.test(normalized)) {
    // Exclude merchant purchases that happen to mention a bank terminal unless clearly a transfer
    if (/покупка|оплата заказа|магазин/i.test(normalized) && !/перевод/i.test(normalized)) {
      return false;
    }
    return INCOME_TRANSFER_RE.test(normalized) || /между своими|перевод себе|пополнение карты/i.test(normalized);
  }
  return false;
}

export function categorizeMerchant(
  merchantAndDescription: string,
  rules: CategorizationRule[],
  categories: Category[]
): Category | null {
  const text = merchantAndDescription.trim().toLowerCase();
  if (!text) return null;

  const sortedRules = [...rules]
    .filter((r) => r.is_active)
    .sort((a, b) => a.priority - b.priority);

  const catMap = new Map(categories.map((c) => [c.id, c]));

  for (const rule of sortedRules) {
    try {
      if (rule.match_type === 'regex') {
        const re = new RegExp(rule.pattern, 'i');
        if (re.test(text)) {
          return catMap.get(rule.category_id) ?? null;
        }
      } else {
        if (text.includes(rule.pattern.toLowerCase())) {
          return catMap.get(rule.category_id) ?? null;
        }
      }
    } catch {
      // Ignore malformed user regex gracefully
    }
  }

  return null;
}
