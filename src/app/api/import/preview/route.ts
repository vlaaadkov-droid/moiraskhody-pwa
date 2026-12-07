import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth/guard';
import { financeRepo } from '@/lib/db/repository';
import { parseStatementFile } from '@/lib/parsers/statement-parser';
import type { BankCode } from '@/types/finance';

export async function POST(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: 'Ожидается multipart/form-data' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Файл не передан' }, { status: 400 });
  }

  const bankOverrideRaw = formData.get('bankCode');
  const bankOverride =
    typeof bankOverrideRaw === 'string' &&
    ['sber', 'alfa', 'halva', 'yandex_pay', 'yandex_split'].includes(bankOverrideRaw)
      ? (bankOverrideRaw as BankCode)
      : undefined;

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const snap = await financeRepo.getSnapshot();
  const existingDedupHashes = new Set(
    snap.transactions.map((t) => t.dedup_hash).filter((h): h is string => Boolean(h))
  );

  try {
    const preview = await parseStatementFile({
      fileName: file.name,
      buffer,
      bankOverride,
      accounts: snap.accounts,
      categories: snap.categories,
      rules: snap.categorization_rules,
      existingDedupHashes,
    });

    return NextResponse.json({
      ok: true,
      fileName: file.name,
      ...preview,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Ошибка разбора файла';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
