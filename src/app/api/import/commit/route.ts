import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth/guard';
import { financeRepo } from '@/lib/db/repository';
import type { ParsedStatementRow, TxSource } from '@/types/finance';

export async function POST(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as {
    fileName?: string;
    rows?: ParsedStatementRow[];
  } | null;

  if (!body?.rows?.length) {
    return NextResponse.json({ error: 'Нет строк для импорта' }, { status: 400 });
  }

  const ext = (body.fileName ?? '').toLowerCase().split('.').pop();
  const source: TxSource =
    ext === 'pdf' ? 'import_pdf' : ext === 'xlsx' || ext === 'xls' ? 'import_xlsx' : 'import_csv';

  let imported = 0;
  let skippedDuplicates = 0;

  // Sort chronologically ascending so the latest balance_after stays accurate on the account
  const ordered = [...body.rows].sort(
    (a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
  );

  for (const row of ordered) {
    if (row.isDuplicate) {
      skippedDuplicates++;
      continue;
    }

    try {
      await financeRepo.createTransaction({
        accountId: row.accountId,
        txType: row.txType,
        fundsSource: row.fundsSource,
        amount: row.amount,
        balanceAfter: row.balanceAfter,
        merchant: row.merchant,
        description: row.description,
        categoryId: row.categoryId,
        occurredAt: row.occurredAt,
        source,
        dedupHash: row.dedupHash,
        needsReview: !row.categoryId && !row.isTransfer,
        rawPayload: row.rawRow,
      });
      imported++;
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_TRANSACTION') {
        skippedDuplicates++;
      }
    }
  }

  return NextResponse.json({ ok: true, imported, skippedDuplicates });
}
