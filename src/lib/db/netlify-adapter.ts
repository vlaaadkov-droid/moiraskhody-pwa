import { getDatabase } from '@netlify/database';

export function isNetlifyDbConfigured(): boolean {
  return Boolean(process.env.NETLIFY_DB_URL);
}

export function getNetlifyDb() {
  return getDatabase();
}

export function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function toDateOnly(val: unknown): string {
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'string') return val.slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}
