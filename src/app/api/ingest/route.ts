import { NextResponse, type NextRequest } from 'next/server';
import { financeRepo } from '@/lib/db/repository';
import { categorizeMerchant, detectIsInternalTransfer } from '@/lib/parsers/categorizer';
import { computeDedupHash } from '@/lib/parsers/dedup';
import { parseNotificationText } from '@/lib/parsers/notification-parser';
import { isRequestAuthenticated } from '@/lib/auth/pin';

function verifyWebhookAuth(req: NextRequest, hasPin: boolean): boolean {
  // Allow authenticated browser session (e.g. from Settings Webhook Tester)
  if (isRequestAuthenticated(req, hasPin) && !hasPin) {
    // When PIN is off, still check Bearer token if INGEST_API_TOKEN is explicitly configured in env
    const configured = process.env.INGEST_API_TOKEN;
    if (!configured) return true;
    const authHeader = req.headers.get('authorization') || '';
    if (authHeader === `Bearer ${configured}`) return true;
    // Allow same-origin UI test calls when user is logged in
    return req.headers.get('x-ui-test') === '1';
  }

  const configured = process.env.INGEST_API_TOKEN || 'dev-webhook-token';
  const authHeader = req.headers.get('authorization') || '';
  if (authHeader === `Bearer ${configured}`) return true;
  if (isRequestAuthenticated(req, hasPin) && req.headers.get('x-ui-test') === '1') return true;
  return false;
}

/**
 * POST /api/ingest
 * Universal webhook endpoint for Android Push listeners, iOS Shortcuts, and Telegram bots.
 * Accepts JSON: { text: string, source_channel?: string, bank_hint?: string, received_at?: string }
 */
export async function POST(req: NextRequest) {
  const snap = await financeRepo.getSnapshot();
  const hasPin = Boolean(snap.app_security.pin_hash && snap.app_security.pin_salt);

  if (!verifyWebhookAuth(req, hasPin)) {
    return NextResponse.json({ error: 'Invalid or missing Bearer token' }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    text?: string;
    message?: string;
    source_channel?: string;
    bank_hint?: string;
    received_at?: string;
  } | null;

  const rawText = (body?.text ?? body?.message ?? '').trim();
  const sourceChannel = body?.source_channel || 'webhook';

  if (!rawText) {
    return NextResponse.json({ error: 'Поле text обязательно' }, { status: 400 });
  }

  const parsed = parseNotificationText(rawText, {
    bankHint: body?.bank_hint,
    receivedAt: body?.received_at,
  });

  if (!parsed) {
    await financeRepo.addIngestLog({
      raw_text: rawText,
      source_channel: sourceChannel,
      status: 'failed',
      transaction_id: null,
      error_message: 'Не удалось распознать сумму или формат уведомления',
    });
    return NextResponse.json(
      { ok: false, error: 'Не удалось распознать формат уведомления' },
      { status: 422 }
    );
  }

  const activeAccounts = snap.accounts.filter((a) => !a.is_archived);
  const account =
    (parsed.last4 ? activeAccounts.find((a) => a.last4 === parsed.last4) : null) ??
    activeAccounts.find((a) => a.bank_code === parsed.bankCode) ??
    snap.accounts.find((a) => a.bank_code === parsed.bankCode) ??
    snap.accounts[0];

  const isTransfer = detectIsInternalTransfer(rawText, parsed.txType);
  const txType = isTransfer ? 'transfer' : parsed.txType;

  const transferCat = snap.categories.find((c) => c.slug === 'transfer') ?? null;
  const matchedCat = isTransfer
    ? transferCat
    : categorizeMerchant(parsed.merchant, snap.categorization_rules, snap.categories);

  const dedupHash = computeDedupHash({
    bankCode: account.bank_code,
    occurredAt: parsed.occurredAt,
    amount: parsed.amount,
    txType,
    merchant: parsed.merchant,
  });

  try {
    const result = await financeRepo.createTransaction({
      accountId: account.id,
      txType,
      fundsSource: parsed.fundsSource,
      amount: parsed.amount,
      balanceAfter: parsed.balanceAfter,
      merchant: parsed.merchant,
      description: `Авто-ввод (${sourceChannel})`,
      categoryId: matchedCat?.id ?? null,
      occurredAt: parsed.occurredAt,
      source: 'webhook',
      dedupHash,
      needsReview: !matchedCat,
      rawPayload: { rawText, sourceChannel, parsed },
    });

    await financeRepo.addIngestLog({
      raw_text: rawText,
      source_channel: sourceChannel,
      status: 'parsed',
      transaction_id: result.transaction.id,
      error_message: null,
    });

    return NextResponse.json({
      ok: true,
      status: 'parsed',
      account: account.name,
      needsReview: result.transaction.needs_review,
      transaction: result.transaction,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
    if (message === 'DUPLICATE_TRANSACTION') {
      await financeRepo.addIngestLog({
        raw_text: rawText,
        source_channel: sourceChannel,
        status: 'duplicate',
        transaction_id: null,
        error_message: 'Отсечено как дубликат',
      });
      return NextResponse.json({ ok: true, status: 'duplicate' });
    }

    await financeRepo.addIngestLog({
      raw_text: rawText,
      source_channel: sourceChannel,
      status: 'failed',
      transaction_id: null,
      error_message: message,
    });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
