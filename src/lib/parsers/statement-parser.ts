import * as XLSX from 'xlsx';
import type {
  Account,
  BankCode,
  CategorizationRule,
  Category,
  FundsSource,
  ParsedStatementRow,
  TxType,
} from '@/types/finance';
import { categorizeMerchant, detectIsInternalTransfer } from './categorizer';
import { computeDedupHash } from './dedup';

function decodeTextBuffer(buffer: Buffer): string {
  const utf8 = buffer.toString('utf8');
  // Heuristic: if UTF-8 produces replacement char U+FFFD or lacks Cyrillic while CP1251 has Cyrillic headers
  if (utf8.includes('\uFFFD')) {
    try {
      return new TextDecoder('windows-1251').decode(buffer);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

function parseRuDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // ISO format YYYY-MM-DD[THH:mm[:ss]]
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  // DD.MM.YYYY [HH:mm[:ss]] or DD.MM.YY
  const m = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{2,4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]) - 1;
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const hour = m[4] ? Number(m[4]) : 12;
    const min = m[5] ? Number(m[5]) : 0;
    const sec = m[6] ? Number(m[6]) : 0;
    const d = new Date(Date.UTC(year, month, day, hour - 3, min, sec)); // MSK -> UTC
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  return null;
}

function parseSignedAmount(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/\u00a0|\s+/g, '')
    .replace(',', '.')
    .replace(/[^\d.+-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '+') return null;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
}

function detectBankFromContent(fileName: string, headerText: string, override?: BankCode): BankCode {
  if (override) return override;
  const combined = `${fileName} ${headerText}`.toLowerCase();
  if (/халва|halva|совкомбанк/i.test(combined)) return 'halva';
  if (/яндекс\s*сплит|yandex\s*split/i.test(combined)) return 'yandex_split';
  if (/яндекс|yandex/i.test(combined)) return 'yandex_pay';
  if (/альфа|alfa/i.test(combined)) return 'alfa';
  if (/сбер|sber/i.test(combined)) return 'sber';
  return 'sber';
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvToRecords(text: string): Record<string, string>[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  // Find the first line that looks like a table header (has at least 2 delimiters)
  let headerIdx = 0;
  let delimiter = ';';
  for (let i = 0; i < Math.min(lines.length, 15); i++) {
    const semiCount = (lines[i].match(/;/g) || []).length;
    const commaCount = (lines[i].match(/,/g) || []).length;
    if (semiCount >= 2 || commaCount >= 2) {
      headerIdx = i;
      delimiter = semiCount >= commaCount ? ';' : ',';
      break;
    }
  }

  const headers = splitCsvLine(lines[headerIdx], delimiter).map((h, idx) => h || `col_${idx}`);
  const records: Record<string, string>[] = [];

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i], delimiter);
    if (cells.length < 2) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cells[idx] ?? '';
    });
    records.push(row);
  }
  return records;
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  const { extractText } = await import('unpdf');
  const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
  return text ?? '';
}

function parsePdfTextToRecords(text: string): Record<string, string>[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const records: Record<string, string>[] = [];
  // Common Russian bank PDF line pattern:
  // "14.11.2026 [15:20] ... Описание/Мерчант ... [+-]1 250,50 [45 200,00]"
  const lineRe =
    /^(\d{2}\.\d{2}\.\d{4})(?:\s+(\d{2}:\d{2}))?\s+(.+?)\s+([+-]?\d[\d\s\u00a0]*[.,]\d{2})(?:\s+(\d[\d\s\u00a0]*[.,]\d{2}))?(?:\s*(?:RUB|RUR|₽|р\.?))?$/i;

  for (const line of lines) {
    const m = line.match(lineRe);
    if (m) {
      records.push({
        Дата: m[2] ? `${m[1]} ${m[2]}` : m[1],
        Описание: m[3].trim(),
        Сумма: m[4].trim(),
        Остаток: m[5]?.trim() ?? '',
      });
    }
  }
  return records;
}

function pickField(row: Record<string, unknown>, candidates: RegExp): string {
  for (const [key, val] of Object.entries(row)) {
    if (candidates.test(key) && val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

export async function parseStatementFile(input: {
  fileName: string;
  buffer: Buffer;
  bankOverride?: BankCode;
  accounts: Account[];
  categories: Category[];
  rules: CategorizationRule[];
  existingDedupHashes: Set<string>;
}): Promise<{
  detectedBank: BankCode;
  rows: ParsedStatementRow[];
  totalCount: number;
  duplicateCount: number;
  transferCount: number;
}> {
  const ext = input.fileName.toLowerCase().split('.').pop() ?? '';
  let records: Record<string, unknown>[] = [];
  let headerSample = '';

  if (ext === 'csv' || ext === 'txt') {
    const text = decodeTextBuffer(input.buffer);
    headerSample = text.slice(0, 600);
    records = parseCsvToRecords(text);
  } else if (ext === 'xlsx' || ext === 'xls') {
    const wb = XLSX.read(input.buffer, { type: 'buffer' });
    const firstSheetName = wb.SheetNames[0];
    if (firstSheetName) {
      const sheet = wb.Sheets[firstSheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
      headerSample = matrix
        .slice(0, 8)
        .map((r) => (Array.isArray(r) ? r.join(' ') : ''))
        .join(' ');
      // Find first header row that contains a date/amount column keyword
      let headerRowIdx = 0;
      for (let i = 0; i < Math.min(matrix.length, 20); i++) {
        const rowStr = Array.isArray(matrix[i]) ? matrix[i].join(' ') : '';
        if (/дата|date|сумма|amount|описание|категория|операция/i.test(rowStr)) {
          headerRowIdx = i;
          break;
        }
      }
      records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        range: headerRowIdx,
        defval: '',
      });
    }
  } else if (ext === 'pdf') {
    const text = await extractPdfText(input.buffer);
    headerSample = text.slice(0, 800);
    records = parsePdfTextToRecords(text);
  } else {
    throw new Error(`Неподдерживаемый формат файла: .${ext}. Используйте CSV, XLSX или PDF.`);
  }

  const detectedBank = detectBankFromContent(input.fileName, headerSample, input.bankOverride);
  const activeAccounts = input.accounts.filter((a) => !a.is_archived);
  const account =
    activeAccounts.find((a) => a.bank_code === detectedBank) ??
    input.accounts.find((a) => a.bank_code === detectedBank) ??
    input.accounts[0];
  const transferCategory = input.categories.find((c) => c.slug === 'transfer');

  const rows: ParsedStatementRow[] = [];
  let duplicateCount = 0;
  let transferCount = 0;

  records.forEach((rawRow, idx) => {
    const dateRaw = pickField(rawRow, /дата|date|время|created/i);
    const occurredAt = parseRuDate(dateRaw);
    if (!occurredAt) return;

    const amountRaw = pickField(rawRow, /^сумма|^amount|итого/i);
    let signedAmount = parseSignedAmount(amountRaw);

    // Handle separate Debit / Credit columns (e.g. Alfa / Sovcombank exports)
    if (signedAmount === null) {
      const debit = parseSignedAmount(pickField(rawRow, /расход|списание|debit/i));
      const credit = parseSignedAmount(pickField(rawRow, /приход|пополнение|зачисление|credit/i));
      if (debit && debit !== 0) signedAmount = -Math.abs(debit);
      else if (credit && credit !== 0) signedAmount = Math.abs(credit);
    }

    if (signedAmount === null || signedAmount === 0) return;

    const merchant =
      pickField(rawRow, /описание|мерчант|назначение|наименование|контрагент|получатель|merchant|description/i) ||
      'Банковская операция';
    const categoryCol = pickField(rawRow, /категория|category/i);
    const balanceAfter = parseSignedAmount(pickField(rawRow, /остаток|баланс|balance/i));
    const fundsCol = pickField(rawRow, /источник|за[её]мн|тип\s*средств/i);

    const isTransfer = detectIsInternalTransfer(`${merchant} ${categoryCol}`);
    let txType: TxType = signedAmount < 0 ? 'expense' : 'income';
    if (isTransfer) {
      txType = 'transfer';
      transferCount++;
    }

    let fundsSource: FundsSource = 'own';
    if (detectedBank === 'yandex_split') fundsSource = 'credit';
    if (detectedBank === 'halva' && /за[её]мн|кредит|рассроч/i.test(`${merchant} ${fundsCol}`)) {
      fundsSource = 'credit';
    }

    const absAmount = Math.abs(signedAmount);
    const matchedCategory = isTransfer
      ? transferCategory ?? null
      : categorizeMerchant(`${merchant} ${categoryCol}`, input.rules, input.categories);

    const dedupHash = computeDedupHash({
      bankCode: detectedBank,
      occurredAt,
      amount: absAmount,
      txType,
      merchant,
    });

    const isDuplicate = input.existingDedupHashes.has(dedupHash);
    if (isDuplicate) duplicateCount++;

    rows.push({
      rowIndex: idx + 1,
      bankCode: detectedBank,
      accountId: account.id,
      occurredAt,
      txType,
      fundsSource,
      amount: absAmount,
      balanceAfter,
      merchant,
      description: categoryCol && categoryCol !== merchant ? categoryCol : '',
      categoryId: matchedCategory?.id ?? null,
      categoryName: matchedCategory?.name ?? null,
      isTransfer,
      isDuplicate,
      dedupHash,
      rawRow,
    });
  });

  return {
    detectedBank,
    rows,
    totalCount: rows.length,
    duplicateCount,
    transferCount,
  };
}
