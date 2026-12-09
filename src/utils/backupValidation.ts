import type { BackupPayload } from '../types';

const TYPES = ['expense', 'income', 'transfer'];
const WTYPES = ['cash', 'bank', 'ewallet', 'credit', 'savings'];

function fail(msg: string): never {
  throw new Error(`File sao lưu không hợp lệ: ${msg}`);
}
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

export function validateBackupPayload(data: unknown): BackupPayload {
  if (!data || typeof data !== 'object') fail('không phải JSON object');
  const d = data as Record<string, unknown>;
  if (d.app !== 'so-chi-tieu') fail('không phải file của Sổ Chi Tiêu');
  if (d.version !== 1) fail('phiên bản không hỗ trợ');
  if (!Array.isArray(d.wallets) || !Array.isArray(d.categories) || !Array.isArray(d.transactions)) {
    fail('thiếu danh sách ví/danh mục/giao dịch');
  }
  const walletIds = new Set<number>();
  for (const w of d.wallets as any[]) {
    if (!w || !isNum(w.id) || !isStr(w.name) || !WTYPES.includes(w.type) || !isNum(w.initial_balance)) {
      fail('ví sai định dạng');
    }
    walletIds.add(w.id);
  }
  const catIds = new Set<number>();
  for (const c of d.categories as any[]) {
    if (!c || !isNum(c.id) || !isStr(c.name) || !TYPES.includes(c.type)) fail('danh mục sai định dạng');
    catIds.add(c.id);
  }
  for (const t of d.transactions as any[]) {
    if (
      !t || !isNum(t.id) || !TYPES.includes(t.type) || !isNum(t.amount) || t.amount < 0 ||
      !isNum(t.wallet_id) || !isStr(t.date) || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)
    ) {
      fail('giao dịch sai định dạng');
    }
    if (!walletIds.has(t.wallet_id)) fail('giao dịch trỏ tới ví không tồn tại');
    if (t.to_wallet_id != null && !walletIds.has(t.to_wallet_id)) fail('ví đích không tồn tại');
    if (t.category_id != null && !catIds.has(t.category_id)) fail('danh mục không tồn tại');
  }
  return {
    app: 'so-chi-tieu',
    version: 1,
    exportedAt: isStr(d.exportedAt) ? d.exportedAt : new Date().toISOString(),
    wallets: (d.wallets as any[]).map((w) => ({
      id: w.id, name: w.name, type: w.type, initial_balance: w.initial_balance,
      color: isStr(w.color) ? w.color : '#007AFF',
      icon: isStr(w.icon) ? w.icon : 'wallet',
      archived: w.archived ? 1 : 0,
    })),
    categories: (d.categories as any[]).map((c) => ({
      id: c.id, name: c.name, type: c.type,
      icon: isStr(c.icon) ? c.icon : 'ellipsis-horizontal',
      color: isStr(c.color) ? c.color : '#64748B',
      ...(isNum(c.sort_order) ? { sort_order: c.sort_order } : {}),
    })),
    transactions: (d.transactions as any[]).map((t) => ({
      id: t.id, type: t.type, amount: t.amount, fee: isNum(t.fee) ? t.fee : 0,
      wallet_id: t.wallet_id, to_wallet_id: t.to_wallet_id ?? null,
      category_id: t.category_id ?? null, note: isStr(t.note) ? t.note : '', date: t.date,
      time: isStr(t.time) ? t.time : '',
      location_name: isStr(t.location_name) ? t.location_name : '',
      location_lat: isNum(t.location_lat) ? t.location_lat : null,
      location_lng: isNum(t.location_lng) ? t.location_lng : null,
    })),
    ...(d.meta && typeof d.meta === 'object' && !Array.isArray(d.meta)
      ? {
          meta: Object.fromEntries(
            Object.entries(d.meta as Record<string, unknown>).filter(
              ([k, v]) => isStr(k) && isStr(v),
            ) as [string, string][],
          ),
        }
      : {}),
  };
}
