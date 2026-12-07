'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, FileText, UploadCloud } from 'lucide-react';
import type { Account, BankCode, Category, ParsedStatementRow } from '@/types/finance';
import { AppShell } from '@/components/layout/AppShell';
import { formatRub, formatShortDate } from '@/lib/format';

interface PreviewResponse {
  fileName: string;
  detectedBank: BankCode;
  rows: ParsedStatementRow[];
  totalCount: number;
  duplicateCount: number;
  transferCount: number;
}

export default function ImportPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [bankOverride, setBankOverride] = useState<string>('auto');
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/transactions')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { accounts?: Account[]; categories?: Category[] } | null) => {
        if (d?.accounts) setAccounts(d.accounts);
        if (d?.categories) setCategories(d.categories);
      });
  }, []);

  const handleFile = async (file: File) => {
    setError(null);
    setResultMsg(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (bankOverride !== 'auto') fd.append('bankCode', bankOverride);

      const res = await fetch('/api/import/preview', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось разобрать файл');

      const p = data as PreviewResponse;
      setPreview(p);
      setSelectedIndices(
        new Set(p.rows.filter((r) => !r.isDuplicate).map((r) => r.rowIndex))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки');
    } finally {
      setUploading(false);
    }
  };

  const handleCategoryChange = (rowIndex: number, categoryId: string) => {
    if (!preview) return;
    const cat = categories.find((c) => c.id === categoryId) ?? null;
    setPreview({
      ...preview,
      rows: preview.rows.map((r) =>
        r.rowIndex === rowIndex
          ? { ...r, categoryId: cat?.id ?? null, categoryName: cat?.name ?? null }
          : r
      ),
    });
  };

  const handleCommit = async () => {
    if (!preview) return;
    setCommitting(true);
    setError(null);
    try {
      const chosenRows = preview.rows.filter((r) => selectedIndices.has(r.rowIndex));
      const res = await fetch('/api/import/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: preview.fileName, rows: chosenRows }),
      });
      const data = (await res.json()) as { imported: number; skippedDuplicates: number; error?: string };
      if (!res.ok) throw new Error(data.error || 'Ошибка импорта');
      setResultMsg(
        `Импортировано операций: ${data.imported}. Пропущено дубликатов: ${data.skippedDuplicates}.`
      );
      setPreview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <AppShell accounts={accounts} categories={categories}>
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-bold text-white">Импорт выписок</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Поддержка CSV (UTF-8 / Windows-1251), XLSX и PDF из Сбербанка, Альфа-Банка, Халвы и Яндекса с отсечкой дубликатов
          </p>
        </header>

        {/* Upload Dropzone */}
        <section className="bento-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-zinc-300">
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>CSV / XLSX</span>
              <span className="text-zinc-600">·</span>
              <FileText className="w-4 h-4 text-violet-400" />
              <span>PDF выписки</span>
            </div>

            <select
              value={bankOverride}
              onChange={(e) => setBankOverride(e.target.value)}
              className="rounded-xl bg-[#0B0D13] border border-white/10 px-3 py-1.5 text-xs text-white outline-none"
            >
              <option value="auto">Авто-определение банка</option>
              <option value="sber">Сбербанк</option>
              <option value="alfa">Альфа-Банк</option>
              <option value="halva">Халва (Совкомбанк)</option>
              <option value="yandex_pay">Яндекс Пэй</option>
            </select>
          </div>

          <label className="flex flex-col items-center justify-center gap-2.5 p-8 rounded-2xl border-2 border-dashed border-white/15 bg-black/25 hover:border-[var(--accent-primary)]/60 cursor-pointer transition text-center">
            <UploadCloud className="w-9 h-9" style={{ color: 'var(--accent-primary)' }} />
            <div className="text-sm font-medium text-white">
              {uploading ? 'Разбираем выписку...' : 'Выберите файл выписки (.csv, .xlsx, .pdf)'}
            </div>
            <div className="text-xs text-zinc-500">
              Перед записью в базу откроется экран предпросмотра с найденными дубликатами и переводами
            </div>
            <input
              type="file"
              accept=".csv,.xlsx,.xls,.pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300">
              {error}
            </div>
          )}

          {resultMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {resultMsg}
            </div>
          )}
        </section>

        {/* Interactive Import Preview */}
        {preview && (
          <section className="bento-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Предпросмотр: {preview.fileName}
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400 mt-1">
                  <span>Строк: {preview.totalCount}</span>
                  <span className="text-amber-300">Дубликатов: {preview.duplicateCount}</span>
                  <span className="text-sky-300">Переводов: {preview.transferCount}</span>
                  <span>К импорту: {selectedIndices.size}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={committing || selectedIndices.size === 0}
                onClick={handleCommit}
                className="px-5 py-2.5 rounded-2xl accent-gradient-bg text-white text-xs font-semibold disabled:opacity-50"
              >
                {committing ? 'Сохраняем...' : `Импортировать (${selectedIndices.size})`}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-zinc-400">
                  <tr>
                    <th className="py-2.5 px-2"></th>
                    <th className="py-2.5 px-3">Дата</th>
                    <th className="py-2.5 px-3">Мерчант</th>
                    <th className="py-2.5 px-3">Статус</th>
                    <th className="py-2.5 px-3">Категория</th>
                    <th className="py-2.5 px-3 text-right">Сумма</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {preview.rows.map((r) => {
                    const checked = selectedIndices.has(r.rowIndex);
                    return (
                      <tr key={r.rowIndex} className={r.isDuplicate ? 'opacity-45' : ''}>
                        <td className="py-2.5 px-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = new Set(selectedIndices);
                              if (checked) next.delete(r.rowIndex);
                              else next.add(r.rowIndex);
                              setSelectedIndices(next);
                            }}
                            className="accent-emerald-500"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-zinc-400 whitespace-nowrap tabular-nums">
                          {formatShortDate(r.occurredAt)}
                        </td>
                        <td className="py-2.5 px-3 text-white">{r.merchant}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {r.isDuplicate ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px]">
                              Дубликат
                            </span>
                          ) : r.isTransfer ? (
                            <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px]">
                              Перевод
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px]">
                              Новая
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={r.categoryId ?? ''}
                            onChange={(e) => handleCategoryChange(r.rowIndex, e.target.value)}
                            className="rounded-lg bg-[#0B0D13] border border-white/10 px-2 py-1 text-xs text-zinc-200 outline-none"
                          >
                            <option value="">Без категории</option>
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-white">
                          {formatRub(r.txType === 'income' ? r.amount : -r.amount, true)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
