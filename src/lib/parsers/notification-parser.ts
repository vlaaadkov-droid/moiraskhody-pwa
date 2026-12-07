import type { BankCode, FundsSource, ParsedNotification, TxType } from '@/types/finance';

function parseRuNumber(raw: string): number {
  const cleaned = raw
    .replace(/\u00a0|\s+/g, '')
    .replace(',', '.')
    .replace(/[^\d.-]/g, '');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? Math.abs(Math.round(num * 100) / 100) : 0;
}

function detectBankCode(text: string, hint?: string): BankCode {
  if (hint && ['sber', 'alfa', 'halva', 'yandex_pay', 'yandex_split'].includes(hint)) {
    return hint as BankCode;
  }
  const lower = text.toLowerCase();
  if (/халва|halva|совкомбанк|sovcombank/i.test(lower)) return 'halva';
  if (/сплит|split/i.test(lower) && /яндекс|yandex/i.test(lower)) return 'yandex_split';
  if (/яндекс\s*пэй|yandex\s*pay|яндекс\s*банк|пэй\s*карт/i.test(lower)) return 'yandex_pay';
  if (/альфа|alfa|rur\b|\*\d{4}.*доступно/i.test(lower)) return 'alfa';
  if (/сбер|sber|mir-\d{4}|visa\d{4}|ecmc\d{4}/i.test(lower)) return 'sber';
  return 'sber';
}

function extractLast4(text: string): string | null {
  const match = text.match(/(?:mir|visa|ecmc|mc|карт[аы]?|\*|••)\s*-?\s*(\d{4})\b/i);
  return match ? match[1] : null;
}

function extractBalance(text: string): number | null {
  const balanceMatch = text.match(
    /(?:баланс|остаток(?:\s+своих)?|доступно(?:\s+своих)?)\s*:?\s*([\d\s\u00a0]+[.,]?\d{0,2})\s*(?:р(?:уб)?\.?|₽|rur|rub)?/i
  );
  if (!balanceMatch) return null;
  const val = parseRuNumber(balanceMatch[1]);
  return val >= 0 ? val : null;
}

function extractTxType(text: string): TxType {
  const lower = text.toLowerCase();
  if (/перевод\s+(?:себе|между|сбп)|пополнение\s+своего/i.test(lower)) return 'transfer';
  if (/зачисление|пополнение|поступление|возврат|кэшбэк|кешбэк|зарплата|перевод\s+от/i.test(lower)) {
    return 'income';
  }
  if (/сплит|рассрочка|плат[её]ж\s+по\s+графику/i.test(lower)) {
    return 'installment_payment';
  }
  return 'expense';
}

function extractFundsSource(text: string, bankCode: BankCode): FundsSource {
  if (bankCode === 'yandex_split') return 'credit';
  if (bankCode === 'halva') {
    if (/за[её]мн|кредитн|рассрочк|из\s+лимита/i.test(text)) return 'credit';
    if (/своими|собственн/i.test(text)) return 'own';
  }
  return 'own';
}

/**
 * Parses Russian SMS / Push / Telegram notifications from:
 * - Сбербанк: "MIR-4276 14:25 Покупка 1 250.50р ПЯТЕРОЧКА Баланс: 45 200.50р"
 * - Альфа-Банк: "Покупка 890 RUR OZON *5589 Доступно 12 400.00 RUR"
 * - Халва (Совкомбанк): "Покупка 3 500р заемными DNS. Остаток своих 10 000р. Лимит 146 500р"
 * - Яндекс Пэй: "Оплата 450 ₽ Яндекс Такси. Баланс 8 200 ₽"
 */
export function parseNotificationText(
  rawText: string,
  options?: { bankHint?: string; receivedAt?: string }
): ParsedNotification | null {
  const text = rawText.replace(/\r\n/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;

  const bankCode = detectBankCode(text, options?.bankHint);
  const last4 = extractLast4(text);
  const txType = extractTxType(text);
  const fundsSource = extractFundsSource(text, bankCode);
  const balanceAfter = extractBalance(text);

  // Extract primary operation amount (prefer amount right after operation verb or before currency)
  const opAmountMatch = text.match(
    /(?:покупка|оплата|списание|перевод|зачисление|пополнение|поступление|выдача|плат[её]ж)\s*(?:на\s+сумму\s*)?([\d\s\u00a0]+(?:[.,]\d{1,2})?)\s*(?:р(?:уб)?\.?|₽|rur|rub)/i
  );

  const fallbackAmountMatch = text.match(
    /([\d\s\u00a0]+(?:[.,]\d{1,2})?)\s*(?:р(?:уб)?\.?|₽|rur|rub)/i
  );

  const rawAmount = opAmountMatch?.[1] ?? fallbackAmountMatch?.[1];
  const amount = rawAmount ? parseRuNumber(rawAmount) : 0;
  if (!amount || amount <= 0) return null;

  // Extract merchant by stripping known prefixes, card masks, amounts, timestamps, and balance tail
  let merchant = text
    .replace(/(?:баланс|остаток(?:\s+своих)?|доступно(?:\s+своих)?|лимит)\s*:?.*$/i, '')
    .replace(/(?:mir|visa|ecmc|mc|карт[аы]?|\*|••)\s*-?\s*\d{4}/gi, '')
    .replace(/\b\d{2}[:.]\d{2}(?::\d{2})?\b/g, '')
    .replace(/\b\d{2}\.\d{2}\.\d{2,4}\b/g, '')
    .replace(
      /(?:сбербанк|альфа-банк|совкомбанк|халва|яндекс\s*пэй|яндекс\s*банк|покупка|оплата|списание|зачисление|пополнение|поступление|перевод|за[её]мными|своими|собственными|средствами|успешно|выполнено)/gi,
      ''
    )
    .replace(/([\d\s\u00a0]+(?:[.,]\d{1,2})?)\s*(?:р(?:уб)?\.?|₽|rur|rub)/gi, '')
    .replace(/^[\s.,:;-]+|[\s.,:;-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!merchant) {
    merchant =
      txType === 'income'
        ? 'Пополнение счёта'
        : txType === 'transfer'
          ? 'Перевод между счетами'
          : 'Операция по карте';
  }

  // Extract time if present (HH:MM) and anchor to receivedAt date
  const now = options?.receivedAt ? new Date(options.receivedAt) : new Date();
  const timeMatch = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (timeMatch) {
    now.setHours(Number(timeMatch[1]), Number(timeMatch[2]), 0, 0);
  }

  return {
    bankCode,
    last4,
    txType,
    fundsSource,
    amount,
    balanceAfter,
    merchant,
    occurredAt: now.toISOString(),
    confidence: opAmountMatch ? 0.92 : 0.72,
    rawText,
  };
}
