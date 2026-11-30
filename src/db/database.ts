import * as SQLite from 'expo-sqlite';
import {
  BackupPayload, Category, CategoryStat, DailyStat, MonthComparisonStat, MonthlySummary,
  Transaction, TransactionType, TransactionWithDetails, Wallet, WalletWithBalance,
} from '../types';
import { DEFAULT_CATEGORIES, DEFAULT_WALLETS } from '../constants/defaults';
import { daysInMonth, getMonthKey, getTodayISO, shiftMonthKey } from '../utils/format';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) dbPromise = SQLite.openDatabaseAsync('so_chi_tieu.db');
  return dbPromise;
}

async function seedDefaults(db: SQLite.SQLiteDatabase) {
  const w = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM wallets');
  if (!w || w.c === 0) {
    for (const x of DEFAULT_WALLETS) {
      await db.runAsync(
        'INSERT INTO wallets (name, type, initial_balance, color, icon, archived) VALUES (?, ?, 0, ?, ?, 0)',
        x.name, x.type, x.color, x.icon,
      );
    }
  }
  const c = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM categories');
  if (!c || c.c === 0) {
    for (const x of DEFAULT_CATEGORIES) {
      await db.runAsync(
        'INSERT INTO categories (name, type, icon, color) VALUES (?, ?, ?, ?)',
        x.name, x.type, x.icon, x.color,
      );
    }
  }
}

export async function initDatabase(): Promise<void> {
  const db = await getDb();
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS wallets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      initial_balance REAL NOT NULL DEFAULT 0,
      color TEXT NOT NULL DEFAULT '#007AFF',
      icon TEXT NOT NULL DEFAULT 'wallet',
      archived INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'ellipsis-horizontal',
      color TEXT NOT NULL DEFAULT '#64748B'
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      fee REAL NOT NULL DEFAULT 0,
      wallet_id INTEGER NOT NULL,
      to_wallet_id INTEGER,
      category_id INTEGER,
      note TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      time TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
    CREATE INDEX IF NOT EXISTS idx_tx_wallet ON transactions(wallet_id);
    CREATE INDEX IF NOT EXISTS idx_tx_to_wallet ON transactions(to_wallet_id);
  `);
  const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(transactions)');
  if (!cols.some((c) => c.name === 'time')) {
    await db.execAsync("ALTER TABLE transactions ADD COLUMN time TEXT NOT NULL DEFAULT ''");
  }
  await seedDefaults(db);
}

// ---------- Wallets ----------
export async function getWalletsWithBalance(includeArchived = false): Promise<WalletWithBalance[]> {
  const db = await getDb();
  return db.getAllAsync<WalletWithBalance>(
    `SELECT w.*,
      w.initial_balance
      + COALESCE((SELECT SUM(amount) FROM transactions WHERE type='income' AND wallet_id=w.id), 0)
      - COALESCE((SELECT SUM(amount) FROM transactions WHERE type='expense' AND wallet_id=w.id), 0)
      - COALESCE((SELECT SUM(amount + fee) FROM transactions WHERE type='transfer' AND wallet_id=w.id), 0)
      + COALESCE((SELECT SUM(amount) FROM transactions WHERE type='transfer' AND to_wallet_id=w.id), 0)
      AS balance
     FROM wallets w
     ${includeArchived ? '' : 'WHERE w.archived = 0'}
     ORDER BY w.id`,
  );
}

export async function createWallet(w: Omit<Wallet, 'id' | 'archived'>): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO wallets (name, type, initial_balance, color, icon, archived) VALUES (?, ?, ?, ?, ?, 0)',
    w.name, w.type, w.initial_balance, w.color, w.icon,
  );
}

export async function updateWallet(w: Omit<Wallet, 'archived'>): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE wallets SET name=?, type=?, initial_balance=?, color=?, icon=? WHERE id=?',
    w.name, w.type, w.initial_balance, w.color, w.icon, w.id,
  );
}

/** Xóa ví nếu chưa có giao dịch; ngược lại lưu trữ (ẩn) ví. Trả về 'deleted' | 'archived'. */
export async function deleteWallet(id: number): Promise<'deleted' | 'archived'> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM transactions WHERE wallet_id=? OR to_wallet_id=?', id, id,
  );
  if (r && r.c > 0) {
    await db.runAsync('UPDATE wallets SET archived=1 WHERE id=?', id);
    return 'archived';
  }
  await db.runAsync('DELETE FROM wallets WHERE id=?', id);
  return 'deleted';
}

// ---------- Categories ----------
export async function getCategories(type?: TransactionType): Promise<Category[]> {
  const db = await getDb();
  if (type) return db.getAllAsync<Category>('SELECT * FROM categories WHERE type=? ORDER BY id', type);
  return db.getAllAsync<Category>('SELECT * FROM categories ORDER BY type, id');
}

export async function createCategory(c: Omit<Category, 'id'>): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT INTO categories (name, type, icon, color) VALUES (?, ?, ?, ?)', c.name, c.type, c.icon, c.color);
}

export async function deleteCategory(id: number): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE transactions SET category_id=NULL WHERE category_id=?', id);
    await db.runAsync('DELETE FROM categories WHERE id=?', id);
  });
}

// ---------- Transactions ----------
export interface TxFilter { monthKey?: string; walletId?: number; type?: TransactionType; limit?: number }

export async function getTransactions(f: TxFilter = {}): Promise<TransactionWithDetails[]> {
  const db = await getDb();
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (f.monthKey) { where.push("substr(t.date,1,7)=?"); params.push(f.monthKey); }
  if (f.walletId != null) { where.push('(t.wallet_id=? OR t.to_wallet_id=?)'); params.push(f.walletId, f.walletId); }
  if (f.type) { where.push('t.type=?'); params.push(f.type); }
  const sql = `SELECT t.*, w.name AS wallet_name, w2.name AS to_wallet_name,
      c.name AS category_name, c.icon AS category_icon, c.color AS category_color
    FROM transactions t
    JOIN wallets w ON w.id = t.wallet_id
    LEFT JOIN wallets w2 ON w2.id = t.to_wallet_id
    LEFT JOIN categories c ON c.id = t.category_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY t.date DESC, t.time DESC, t.id DESC
    ${f.limit ? 'LIMIT ' + Math.floor(f.limit) : ''}`;
  return db.getAllAsync<TransactionWithDetails>(sql, ...params);
}

export type TxInput = Omit<Transaction, 'id'>;

export async function createTransaction(t: TxInput): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO transactions (type, amount, fee, wallet_id, to_wallet_id, category_id, note, date, time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    t.type, t.amount, t.fee, t.wallet_id, t.to_wallet_id, t.category_id, t.note, t.date, t.time ?? '',
  );
}

export async function updateTransaction(id: number, t: TxInput): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE transactions SET type=?, amount=?, fee=?, wallet_id=?, to_wallet_id=?, category_id=?, note=?, date=?, time=? WHERE id=?',
    t.type, t.amount, t.fee, t.wallet_id, t.to_wallet_id, t.category_id, t.note, t.date, t.time ?? '', id,
  );
}

export async function deleteTransaction(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM transactions WHERE id=?', id);
}

// ---------- Analytics ----------
export async function getMonthlySummary(monthKey: string): Promise<MonthlySummary> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ income: number; expense: number; tv: number; tf: number }>(
    `SELECT
      COALESCE(SUM(CASE WHEN type='income' THEN amount END),0) AS income,
      COALESCE(SUM(CASE WHEN type='expense' THEN amount END),0) AS expense,
      COALESCE(SUM(CASE WHEN type='transfer' THEN amount END),0) AS tv,
      COALESCE(SUM(CASE WHEN type='transfer' THEN fee END),0) AS tf
     FROM transactions WHERE substr(date,1,7)=?`, monthKey,
  );
  const income = r?.income ?? 0;
  const expense = r?.expense ?? 0;
  return { income, expense, net: income - expense, transferVolume: r?.tv ?? 0, transferFees: r?.tf ?? 0 };
}

export async function getCategoryBreakdown(monthKey: string, type: TransactionType): Promise<CategoryStat[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ name: string | null; color: string | null; total: number }>(
    `SELECT c.name AS name, c.color AS color, SUM(t.amount) AS total
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
     WHERE t.type=? AND substr(t.date,1,7)=?
     GROUP BY t.category_id ORDER BY total DESC`, type, monthKey,
  );
  const sum = rows.reduce((s, x) => s + x.total, 0);
  return rows.map((x) => ({
    name: x.name ?? 'Chưa phân loại',
    color: x.color ?? '#64748B',
    total: x.total,
    percent: sum > 0 ? (x.total / sum) * 100 : 0,
  }));
}

export async function getDailySpending(monthKey: string, type: TransactionType): Promise<DailyStat[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ d: string; total: number }>(
    `SELECT date AS d, SUM(amount) AS total FROM transactions
     WHERE type=? AND substr(date,1,7)=? GROUP BY date`, type, monthKey,
  );
  const map = new Map<number, number>();
  rows.forEach((r) => map.set(parseInt(r.d.slice(8, 10), 10), r.total));
  const n = daysInMonth(monthKey);
  return Array.from({ length: n }, (_, i) => ({ day: i + 1, total: map.get(i + 1) ?? 0 }));
}

export async function getSixMonthComparison(endMonthKey: string): Promise<MonthComparisonStat[]> {
  const out: MonthComparisonStat[] = [];
  for (let i = 5; i >= 0; i--) {
    const k = shiftMonthKey(endMonthKey, -i);
    const s = await getMonthlySummary(k);
    out.push({ monthKey: k, income: s.income, expense: s.expense });
  }
  return out;
}

// ---------- Meta, demo, reset, backup restore ----------
export async function getLastBackupTime(): Promise<string | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_meta WHERE key='last_backup_at'");
  return r?.value ?? null;
}

export async function setLastBackupTime(iso: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('last_backup_at', ?)", iso);
}

export async function getThemeMode(): Promise<'light' | 'dark' | null> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_meta WHERE key='theme_mode'");
  return r?.value === 'dark' || r?.value === 'light' ? r.value : null;
}

export async function setThemeMode(mode: 'light' | 'dark'): Promise<void> {
  const db = await getDb();
  await db.runAsync("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('theme_mode', ?)", mode);
}

export async function seedDemoTransactions(): Promise<void> {
  const db = await getDb();
  const wallets = await getWalletsWithBalance();
  const cats = await getCategories();
  if (wallets.length === 0) return;
  const w = (i: number) => wallets[Math.min(i, wallets.length - 1)].id;
  const cat = (type: string, name: string) => cats.find((c) => c.type === type && c.name === name)?.id ?? null;
  const now = getMonthKey(new Date());
  const day = (m: number, d: number) => `${shiftMonthKey(now, -m)}-${String(d).padStart(2, '0')}`;
  const rows: TxInput[] = [];
  for (let m = 0; m <= 2; m++) {
    rows.push({ type: 'income', amount: 15_000_000, fee: 0, wallet_id: w(1), to_wallet_id: null, category_id: cat('income', 'Lương'), note: 'Lương tháng', date: day(m, 5) });
    rows.push({ type: 'expense', amount: 1_200_000 + m * 150_000, fee: 0, wallet_id: w(1), to_wallet_id: null, category_id: cat('expense', 'Nhà cửa'), note: 'Tiền điện nước', date: day(m, 8) });
    rows.push({ type: 'expense', amount: 65_000, fee: 0, wallet_id: w(0), to_wallet_id: null, category_id: cat('expense', 'Ăn uống'), note: 'Ăn trưa', date: day(m, 10) });
    rows.push({ type: 'expense', amount: 320_000, fee: 0, wallet_id: w(2), to_wallet_id: null, category_id: cat('expense', 'Mua sắm'), note: 'Mua đồ', date: day(m, 14) });
    rows.push({ type: 'expense', amount: 180_000, fee: 0, wallet_id: w(0), to_wallet_id: null, category_id: cat('expense', 'Đi lại'), note: 'Xăng xe', date: day(m, 18) });
    rows.push({ type: 'expense', amount: 250_000, fee: 0, wallet_id: w(2), to_wallet_id: null, category_id: cat('expense', 'Giải trí'), note: 'Xem phim', date: day(m, 21) });
    rows.push({ type: 'transfer', amount: 2_000_000, fee: 0, wallet_id: w(1), to_wallet_id: w(0), category_id: cat('transfer', 'Rút tiền mặt'), note: 'Rút ATM', date: day(m, 6) });
    rows.push({ type: 'transfer', amount: 3_000_000, fee: 0, wallet_id: w(1), to_wallet_id: w(3), category_id: cat('transfer', 'Chuyển tiết kiệm'), note: 'Gửi tiết kiệm', date: day(m, 7) });
  }
  const today = getTodayISO();
  const valid = rows.filter((r) => r.date <= today);
  await db.withTransactionAsync(async () => {
    for (const t of valid) {
      await db.runAsync(
        'INSERT INTO transactions (type, amount, fee, wallet_id, to_wallet_id, category_id, note, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        t.type, t.amount, t.fee, t.wallet_id, t.to_wallet_id, t.category_id, t.note, t.date,
      );
    }
  });
}

export async function resetAllData(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM transactions');
    await db.runAsync('DELETE FROM wallets');
    await db.runAsync('DELETE FROM categories');
    await db.runAsync("DELETE FROM sqlite_sequence WHERE name IN ('transactions','wallets','categories')");
  });
  await seedDefaults(db);
}

export async function getAllForBackup(): Promise<BackupPayload> {
  const db = await getDb();
  const wallets = await db.getAllAsync<Wallet>('SELECT * FROM wallets ORDER BY id');
  const categories = await db.getAllAsync<Category>('SELECT * FROM categories ORDER BY id');
  const transactions = await db.getAllAsync<Transaction>('SELECT * FROM transactions ORDER BY id');
  return { app: 'so-chi-tieu', version: 1, exportedAt: new Date().toISOString(), wallets, categories, transactions };
}

export async function restoreFromPayload(p: BackupPayload): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM transactions');
    await db.runAsync('DELETE FROM wallets');
    await db.runAsync('DELETE FROM categories');
    for (const w of p.wallets) {
      await db.runAsync(
        'INSERT INTO wallets (id, name, type, initial_balance, color, icon, archived) VALUES (?, ?, ?, ?, ?, ?, ?)',
        w.id, w.name, w.type, w.initial_balance, w.color, w.icon, w.archived,
      );
    }
    for (const c of p.categories) {
      await db.runAsync('INSERT INTO categories (id, name, type, icon, color) VALUES (?, ?, ?, ?, ?)', c.id, c.name, c.type, c.icon, c.color);
    }
    for (const t of p.transactions) {
      await db.runAsync(
        'INSERT INTO transactions (id, type, amount, fee, wallet_id, to_wallet_id, category_id, note, date, time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        t.id, t.type, t.amount, t.fee, t.wallet_id, t.to_wallet_id, t.category_id, t.note, t.date, t.time ?? '',
      );
    }
  });
}
