import * as SQLite from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';
import {
  BackupPayload, Category, CategoryStat, ChartPeriodMode, DailyStat, HapticsLevel, LearnedCategoryHint, MonthComparisonStat, MonthlySummary,
  Transaction, TransactionType, TransactionWithDetails, UserProfile, Wallet, WalletWithBalance,
} from '../types';
import { DEFAULT_CATEGORIES, DEFAULT_WALLETS } from '../constants/defaults';
import { daysInMonth, getMonthKey, getTodayISO, shiftDateISO, shiftMonthKey } from '../utils/format';
import { validateBackupPayload } from '../utils/backupValidation';

const AUTO_SNAPSHOT_FILENAME = 'so-chi-tieu-auto-backup.json';

function getAutoSnapshotFile(): File {
  return new File(Paths.document, AUTO_SNAPSHOT_FILENAME);
}

let autoSnapshotTimer: ReturnType<typeof setTimeout> | null = null;
let autoSnapshotInFlight = false;
let autoSnapshotQueued = false;

async function writeAutoSnapshotNow(): Promise<void> {
  if (autoSnapshotInFlight) {
    autoSnapshotQueued = true;
    return;
  }
  autoSnapshotInFlight = true;
  try {
    const payload = await getAllForBackup();
    const json = JSON.stringify(payload);
    const file = getAutoSnapshotFile();
    if (!file.exists) file.create();
    await file.write(json);
  } catch {
    // Auto-snapshot is best-effort and must never crash user actions
  } finally {
    autoSnapshotInFlight = false;
    if (autoSnapshotQueued) {
      autoSnapshotQueued = false;
      scheduleAutoSnapshot();
    }
  }
}

export function scheduleAutoSnapshot(): void {
  try {
    if (autoSnapshotTimer) clearTimeout(autoSnapshotTimer);
    autoSnapshotTimer = setTimeout(() => {
      autoSnapshotTimer = null;
      void writeAutoSnapshotNow();
    }, 300);
  } catch {
    // Never throw
  }
}

function clearAutoSnapshotFile(): void {
  try {
    if (autoSnapshotTimer) {
      clearTimeout(autoSnapshotTimer);
      autoSnapshotTimer = null;
    }
    autoSnapshotQueued = false;
    const file = getAutoSnapshotFile();
    if (file.exists) file.delete();
  } catch {
    // Never throw
  }
}

async function tryAutoRestoreFromSnapshot(): Promise<boolean> {
  try {
    const file = getAutoSnapshotFile();
    if (!file.exists) return false;
    const raw = await file.text();
    if (!raw) return false;
    const parsed: unknown = JSON.parse(raw);
    const payload = validateBackupPayload(parsed);
    await restoreFromPayload(payload);
    return true;
  } catch {
    return false;
  }
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) dbPromise = SQLite.openDatabaseAsync('so_chi_tieu.db');
  return dbPromise;
}

async function seedDefaults(db: SQLite.SQLiteDatabase) {
  const seeded = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_meta WHERE key='defaults_seeded'");
  if (seeded?.value === '1') return;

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
    const orderByType: Record<string, number> = {};
    for (const x of DEFAULT_CATEGORIES) {
      const nextOrder = orderByType[x.type] ?? 0;
      orderByType[x.type] = nextOrder + 1;
      await db.runAsync(
        'INSERT INTO categories (name, type, icon, color, sort_order) VALUES (?, ?, ?, ?, ?)',
        x.name, x.type, x.icon, x.color, nextOrder,
      );
    }
  }
  await db.runAsync("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('defaults_seeded', '1')");
}

export async function initDatabase(): Promise<void> {
  const db = await getDb();
  await db.execAsync(`
    PRAGMA journal_mode = DELETE;
    PRAGMA synchronous = FULL;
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
      color TEXT NOT NULL DEFAULT '#64748B',
      sort_order INTEGER NOT NULL DEFAULT 0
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
      time TEXT NOT NULL DEFAULT '',
      location_name TEXT NOT NULL DEFAULT '',
      location_lat REAL,
      location_lng REAL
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
  if (!cols.some((c) => c.name === 'location_name')) {
    await db.execAsync("ALTER TABLE transactions ADD COLUMN location_name TEXT NOT NULL DEFAULT ''");
  }
  if (!cols.some((c) => c.name === 'location_lat')) {
    await db.execAsync('ALTER TABLE transactions ADD COLUMN location_lat REAL');
  }
  if (!cols.some((c) => c.name === 'location_lng')) {
    await db.execAsync('ALTER TABLE transactions ADD COLUMN location_lng REAL');
  }
  const catCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(categories)');
  if (!catCols.some((c) => c.name === 'sort_order')) {
    await db.execAsync('ALTER TABLE categories ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0');
    await db.execAsync('UPDATE categories SET sort_order = id WHERE sort_order = 0');
  }
  const seeded = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key='defaults_seeded'",
  );
  const txCount = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM transactions');
  if (seeded?.value !== '1' && (!txCount || txCount.c === 0)) {
    await tryAutoRestoreFromSnapshot();
  }
  await seedDefaults(db);
  try {
    if (!getAutoSnapshotFile().exists) scheduleAutoSnapshot();
  } catch {
    // Ignore file system errors during init
  }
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
  scheduleAutoSnapshot();
}

export async function updateWallet(w: Omit<Wallet, 'archived'>): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE wallets SET name=?, type=?, initial_balance=?, color=?, icon=? WHERE id=?',
    w.name, w.type, w.initial_balance, w.color, w.icon, w.id,
  );
  scheduleAutoSnapshot();
}

/** Xóa ví nếu chưa có giao dịch; ngược lại lưu trữ (ẩn) ví. Trả về 'deleted' | 'archived'. */
export async function deleteWallet(id: number): Promise<'deleted' | 'archived'> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM transactions WHERE wallet_id=? OR to_wallet_id=?', id, id,
  );
  if (r && r.c > 0) {
    await db.runAsync('UPDATE wallets SET archived=1 WHERE id=?', id);
    scheduleAutoSnapshot();
    return 'archived';
  }
  await db.runAsync('DELETE FROM wallets WHERE id=?', id);
  scheduleAutoSnapshot();
  return 'deleted';
}

// ---------- Categories ----------
export async function getCategories(type?: TransactionType): Promise<Category[]> {
  const db = await getDb();
  if (type) return db.getAllAsync<Category>('SELECT * FROM categories WHERE type=? ORDER BY sort_order ASC, id ASC', type);
  return db.getAllAsync<Category>('SELECT * FROM categories ORDER BY type, sort_order ASC, id ASC');
}

export async function createCategory(c: Omit<Category, 'id'>): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO categories (name, type, icon, color, sort_order) VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM categories WHERE type = ?))',
    c.name, c.type, c.icon, c.color, c.type,
  );
  scheduleAutoSnapshot();
}

export async function updateCategory(id: number, c: Omit<Category, 'id'>): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE categories SET name=?, type=?, icon=?, color=? WHERE id=?', c.name, c.type, c.icon, c.color, id);
  scheduleAutoSnapshot();
}

export async function updateCategoriesOrder(orderedIds: number[]): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (let i = 0; i < orderedIds.length; i++) {
      await db.runAsync('UPDATE categories SET sort_order=? WHERE id=?', i, orderedIds[i]);
    }
  });
  scheduleAutoSnapshot();
}

export async function deleteCategory(id: number): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE transactions SET category_id=NULL WHERE category_id=?', id);
    await db.runAsync('DELETE FROM categories WHERE id=?', id);
  });
  scheduleAutoSnapshot();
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
    'INSERT INTO transactions (type, amount, fee, wallet_id, to_wallet_id, category_id, note, date, time, location_name, location_lat, location_lng) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    t.type, t.amount, t.fee, t.wallet_id, t.to_wallet_id, t.category_id, t.note, t.date, t.time ?? '',
    t.location_name ?? '', t.location_lat ?? null, t.location_lng ?? null,
  );
  scheduleAutoSnapshot();
}

export async function updateTransaction(id: number, t: TxInput): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE transactions SET type=?, amount=?, fee=?, wallet_id=?, to_wallet_id=?, category_id=?, note=?, date=?, time=?, location_name=?, location_lat=?, location_lng=? WHERE id=?',
    t.type, t.amount, t.fee, t.wallet_id, t.to_wallet_id, t.category_id, t.note, t.date, t.time ?? '',
    t.location_name ?? '', t.location_lat ?? null, t.location_lng ?? null, id,
  );
  scheduleAutoSnapshot();
}

export async function deleteTransaction(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM transactions WHERE id=?', id);
  scheduleAutoSnapshot();
}

export async function getLearnedCategoryHints(): Promise<LearnedCategoryHint[]> {
  const db = await getDb();
  return db.getAllAsync<LearnedCategoryHint>(
    `SELECT LOWER(TRIM(note)) AS note, type, category_id, COUNT(*) AS count
     FROM transactions
     WHERE category_id IS NOT NULL AND LENGTH(TRIM(note)) >= 2
     GROUP BY LOWER(TRIM(note)), type, category_id
     ORDER BY count DESC, MAX(id) DESC
     LIMIT 250`,
  );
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

export async function getDailyComparison(monthKey: string): Promise<{ day: number; income: number; expense: number }[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ day: number; type: string; total: number }>(
    `SELECT CAST(substr(date,9,2) AS INTEGER) AS day, type, COALESCE(SUM(amount),0) AS total
     FROM transactions
     WHERE substr(date,1,7)=? AND type IN ('income','expense')
     GROUP BY day, type`,
    monthKey,
  );
  const n = daysInMonth(monthKey);
  const days = Array.from({ length: n }, (_, i) => ({ day: i + 1, income: 0, expense: 0 }));
  for (const r of rows) {
    if (r.day >= 1 && r.day <= n) {
      if (r.type === 'income') days[r.day - 1].income += r.total;
      else if (r.type === 'expense') days[r.day - 1].expense += r.total;
    }
  }
  return days;
}

export async function getWeeklyComparison(monthKey: string): Promise<{ label: string; income: number; expense: number }[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ day: number; type: string; total: number }>(
    `SELECT CAST(substr(date,9,2) AS INTEGER) AS day, type, COALESCE(SUM(amount),0) AS total
     FROM transactions
     WHERE substr(date,1,7)=? AND type IN ('income','expense')
     GROUP BY day, type`,
    monthKey,
  );
  const weeks = [
    { label: 'Tuần 1', income: 0, expense: 0 },
    { label: 'Tuần 2', income: 0, expense: 0 },
    { label: 'Tuần 3', income: 0, expense: 0 },
    { label: 'Tuần 4', income: 0, expense: 0 },
  ];
  for (const r of rows) {
    const wIdx = r.day <= 7 ? 0 : r.day <= 14 ? 1 : r.day <= 21 ? 2 : 3;
    if (r.type === 'income') weeks[wIdx].income += r.total;
    else if (r.type === 'expense') weeks[wIdx].expense += r.total;
  }
  return weeks;
}

export async function getYearlyComparison(year: string): Promise<MonthComparisonStat[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ mk: string; type: string; total: number }>(
    `SELECT substr(date,1,7) AS mk, type, COALESCE(SUM(amount),0) AS total
     FROM transactions
     WHERE substr(date,1,4)=? AND type IN ('income','expense')
     GROUP BY mk, type`,
    year,
  );
  const map = new Map<string, { income: number; expense: number }>();
  for (const r of rows) {
    const cur = map.get(r.mk) ?? { income: 0, expense: 0 };
    if (r.type === 'income') cur.income += r.total;
    else if (r.type === 'expense') cur.expense += r.total;
    map.set(r.mk, cur);
  }
  return Array.from({ length: 12 }, (_, i) => {
    const mk = `${year}-${String(i + 1).padStart(2, '0')}`;
    const v = map.get(mk) ?? { income: 0, expense: 0 };
    return { monthKey: mk, income: v.income, expense: v.expense };
  });
}

export async function getCategoryUsageCounts(): Promise<Record<number, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ category_id: number; c: number }>(
    'SELECT category_id, COUNT(*) AS c FROM transactions WHERE category_id IS NOT NULL GROUP BY category_id',
  );
  const counts: Record<number, number> = {};
  for (const r of rows) counts[r.category_id] = r.c;
  return counts;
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
  scheduleAutoSnapshot();
}

export async function getShortcutIcloudUrl(): Promise<string> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_meta WHERE key='shortcut_icloud_url'");
  return r?.value ?? '';
}

export async function setShortcutIcloudUrl(url: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('shortcut_icloud_url', ?)", url.trim());
  scheduleAutoSnapshot();
}

export const DEFAULT_USER_PROFILE: UserProfile = {
  name: '',
  avatarUri: null,
  avatarIcon: 'person',
  avatarColor: '#3B82F6',
};

let avatarCacheVersion = Date.now();

function stripUriQuery(uri: string): string {
  const qIdx = uri.indexOf('?');
  return qIdx >= 0 ? uri.slice(0, qIdx) : uri;
}

function resolveAvatarUri(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  if (/^(https?:|data:)/i.test(raw)) return raw;
  const clean = stripUriQuery(raw);
  const docIdx = clean.lastIndexOf('/Documents/');
  const filename = docIdx >= 0 ? clean.slice(docIdx + '/Documents/'.length) : (!clean.includes('/') && !clean.includes(':') ? clean : null);
  if (filename) {
    try {
      const baseUri = new File(Paths.document, filename).uri;
      return `${baseUri}?v=${avatarCacheVersion}`;
    } catch {
      return clean;
    }
  }
  return clean;
}

function serializeAvatarUri(uri: string | null): string | null {
  if (!uri) return null;
  if (/^(https?:|data:)/i.test(uri)) return uri;
  const clean = stripUriQuery(uri);
  const docIdx = clean.lastIndexOf('/Documents/');
  return docIdx >= 0 ? clean.slice(docIdx + '/Documents/'.length) : clean;
}

export async function getUserProfile(): Promise<UserProfile> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_meta WHERE key='user_profile'");
  if (!r?.value) return { ...DEFAULT_USER_PROFILE };
  try {
    const parsed = JSON.parse(r.value);
    return {
      name: typeof parsed.name === 'string' ? parsed.name : '',
      avatarUri: resolveAvatarUri(parsed.avatarUri),
      avatarIcon: typeof parsed.avatarIcon === 'string' && parsed.avatarIcon ? parsed.avatarIcon : 'person',
      avatarColor: typeof parsed.avatarColor === 'string' && parsed.avatarColor ? parsed.avatarColor : '#3B82F6',
    };
  } catch {
    return { ...DEFAULT_USER_PROFILE };
  }
}

export async function setUserProfile(profile: UserProfile): Promise<void> {
  const db = await getDb();
  if (profile.avatarUri) {
    const match = profile.avatarUri.match(/[?&]v=(\d+)/);
    avatarCacheVersion = match ? Number(match[1]) : Date.now();
  }
  const stored: UserProfile = {
    ...profile,
    avatarUri: serializeAvatarUri(profile.avatarUri),
  };
  await db.runAsync(
    "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('user_profile', ?)",
    JSON.stringify(stored),
  );
  scheduleAutoSnapshot();
}

export async function getHideBalance(): Promise<boolean> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_meta WHERE key='hide_balance'");
  return r?.value === '1';
}

export async function setHideBalance(hidden: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('hide_balance', ?)", hidden ? '1' : '0');
  scheduleAutoSnapshot();
}

export async function getChartPeriodMode(): Promise<ChartPeriodMode> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_meta WHERE key='chart_period_mode'");
  return r?.value === 'day' || r?.value === 'week' || r?.value === 'month' ? r.value : 'week';
}

export async function setChartPeriodMode(mode: ChartPeriodMode): Promise<void> {
  const db = await getDb();
  await db.runAsync("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('chart_period_mode', ?)", mode);
  scheduleAutoSnapshot();
}

export async function getHapticsLevel(): Promise<HapticsLevel> {
  const db = await getDb();
  const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_meta WHERE key='haptics_enabled'");
  const v = r?.value;
  if (v === 'off' || v === '0') return 'off';
  if (v === 'light' || v === '1') return 'light';
  if (v === 'medium' || v === 'heavy') return v;
  return 'light';
}

export async function setHapticsLevel(level: HapticsLevel): Promise<void> {
  const db = await getDb();
  await db.runAsync("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('haptics_enabled', ?)", level);
  scheduleAutoSnapshot();
}

export interface SavedLocationItem {
  name: string;
  lat: number;
  lng: number;
  count: number;
}

export async function getSavedLocations(limit = 12): Promise<SavedLocationItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ name: string; lat: number; lng: number; cnt: number }>(
    `SELECT
       TRIM(location_name) as name,
       location_lat as lat,
       location_lng as lng,
       COUNT(*) as cnt
     FROM transactions
     WHERE location_name IS NOT NULL
       AND TRIM(location_name) != ''
       AND location_lat IS NOT NULL
       AND location_lng IS NOT NULL
     GROUP BY LOWER(TRIM(location_name))
     ORDER BY cnt DESC, MAX(id) DESC
     LIMIT ?`,
    limit,
  );
  return rows
    .filter((r) => r.name && Number.isFinite(r.lat) && Number.isFinite(r.lng))
    .map((r) => ({ name: r.name, lat: r.lat, lng: r.lng, count: r.cnt }));
}

export async function seedDemoTransactions(): Promise<void> {
  // Chỉ chạy khi test local (__DEV__ = true), tuyệt đối không chạy trên bản .ipa Release
  if (!__DEV__) return;

  const db = await getDb();
  const wallets = await getWalletsWithBalance();
  const cats = await getCategories();
  if (wallets.length === 0) return;
  const w = (i: number) => wallets[Math.min(i, wallets.length - 1)].id;
  const cat = (type: string, name: string) => cats.find((c) => c.type === type && c.name === name)?.id ?? null;

  const today = getTodayISO();
  const nowMonth = getMonthKey(new Date());
  const day = (m: number, d: number) => `${shiftMonthKey(nowMonth, -m)}-${String(d).padStart(2, '0')}`;

  // Các cụm tọa độ thật tại TP.HCM để test gom cụm & tách cụm bản đồ bong bóng
  const LOCS = {
    highlandsQ1: { location_name: 'Highlands Coffee, Quận 1, TP.HCM', location_lat: 10.7769, location_lng: 106.7009 },
    phoQ1: { location_name: 'Phở Hòa, Quận 1, TP.HCM', location_lat: 10.7782, location_lng: 106.7016 },
    circleKQ1: { location_name: 'Circle K, Quận 1, TP.HCM', location_lat: 10.7755, location_lng: 106.6998 },
    landmarkBT: { location_name: 'Landmark 81, Bình Thạnh, TP.HCM', location_lat: 10.7950, location_lng: 106.7218 },
    sevenBT: { location_name: '7-Eleven, Bình Thạnh, TP.HCM', location_lat: 10.7962, location_lng: 106.7204 },
    bhxThuDuc: { location_name: 'Bách Hóa Xanh, Thủ Đức, TP.HCM', location_lat: 10.8495, location_lng: 106.7718 },
    winmartTD: { location_name: 'WinMart, Thủ Đức, TP.HCM', location_lat: 10.8511, location_lng: 106.7731 },
    xangQ3: { location_name: 'Petrolimex, Quận 3, TP.HCM', location_lat: 10.7845, location_lng: 106.6865 },
    officeQ1: { location_name: 'Bitexco, Quận 1, TP.HCM', location_lat: 10.7716, location_lng: 106.7044 },
  };

  const rows: TxInput[] = [
    // Hôm nay: nhiều giao dịch cả Thu + Chi trong 1 ngày
    { type: 'expense', amount: 55_000, fee: 0, wallet_id: w(2), to_wallet_id: null, category_id: cat('expense', 'Ăn uống'), note: 'Highlands Coffee', date: today, time: '08:15', ...LOCS.highlandsQ1 },
    { type: 'expense', amount: 42_000, fee: 0, wallet_id: w(2), to_wallet_id: null, category_id: cat('expense', 'Mua sắm'), note: '7-ELEVEN', date: today, time: '09:30', ...LOCS.sevenBT },
    { type: 'expense', amount: 65_000, fee: 0, wallet_id: w(0), to_wallet_id: null, category_id: cat('expense', 'Ăn uống'), note: 'Cơm trưa văn phòng', date: today, time: '12:10', ...LOCS.phoQ1 },
    { type: 'income', amount: 350_000, fee: 0, wallet_id: w(2), to_wallet_id: null, category_id: cat('income', 'Thưởng'), note: 'Hoàn tiền & chia bill', date: today, time: '13:05', ...LOCS.officeQ1 },
    { type: 'expense', amount: 185_000, fee: 0, wallet_id: w(1), to_wallet_id: null, category_id: cat('expense', 'Mua sắm'), note: 'Bách Hóa Xanh', date: today, time: '18:20', ...LOCS.bhxThuDuc },

    // Hôm qua: cả Thu + Chi + Di chuyển
    { type: 'income', amount: 18_500_000, fee: 0, wallet_id: w(1), to_wallet_id: null, category_id: cat('income', 'Lương'), note: 'Lương tháng', date: shiftDateISO(today, -1), time: '09:00', ...LOCS.officeQ1 },
    { type: 'expense', amount: 48_000, fee: 0, wallet_id: w(2), to_wallet_id: null, category_id: cat('expense', 'Ăn uống'), note: 'Phúc Long', date: shiftDateISO(today, -1), time: '09:45', ...LOCS.highlandsQ1 },
    { type: 'expense', amount: 72_000, fee: 0, wallet_id: w(2), to_wallet_id: null, category_id: cat('expense', 'Đi lại'), note: 'GrabCar', date: shiftDateISO(today, -1), time: '18:15', ...LOCS.xangQ3 },
    { type: 'expense', amount: 290_000, fee: 0, wallet_id: w(1), to_wallet_id: null, category_id: cat('expense', 'Giải trí'), note: 'CGV Landmark 81', date: shiftDateISO(today, -1), time: '20:10', ...LOCS.landmarkBT },

    // 2 ngày trước
    { type: 'expense', amount: 3_500_000, fee: 0, wallet_id: w(1), to_wallet_id: null, category_id: cat('expense', 'Nhà cửa'), note: 'Tiền nhà', date: shiftDateISO(today, -2), time: '10:05', ...LOCS.bhxThuDuc },
    { type: 'expense', amount: 85_000, fee: 0, wallet_id: w(0), to_wallet_id: null, category_id: cat('expense', 'Ăn uống'), note: 'Bún bò Huế', date: shiftDateISO(today, -2), time: '12:25', ...LOCS.phoQ1 },
    { type: 'income', amount: 1_200_000, fee: 0, wallet_id: w(1), to_wallet_id: null, category_id: cat('income', 'Kinh doanh'), note: 'Thu nhập freelance', date: shiftDateISO(today, -2), time: '16:40', ...LOCS.officeQ1 },
    { type: 'expense', amount: 145_000, fee: 0, wallet_id: w(2), to_wallet_id: null, category_id: cat('expense', 'Mua sắm'), note: 'WinMart', date: shiftDateISO(today, -2), time: '19:10', ...LOCS.winmartTD },
  ];

  // Rải dày trong 2 tháng (tháng hiện tại m=0 và tháng trước m=1), mỗi ngày test có 2-4 giao dịch Thu/Chi
  const locList = Object.values(LOCS);
  for (let m = 0; m <= 1; m++) {
    const busyDays = [1, 3, 5, 7, 10, 12, 15, 18, 20, 23, 25, 28];
    for (let idx = 0; idx < busyDays.length; idx++) {
      const d = busyDays[idx];
      const dt = day(m, d);
      if (dt > today || dt === today || dt === shiftDateISO(today, -1) || dt === shiftDateISO(today, -2)) continue;
      const locA = locList[(idx + m) % locList.length];
      const locB = locList[(idx + m + 3) % locList.length];

      rows.push({
        type: 'expense',
        amount: 35_000 + (idx % 4) * 15_000,
        fee: 0,
        wallet_id: w(2),
        to_wallet_id: null,
        category_id: cat('expense', 'Ăn uống'),
        note: idx % 2 === 0 ? 'Highlands Coffee' : 'Cà phê sáng',
        date: dt,
        time: '08:20',
        ...locA,
      });
      rows.push({
        type: 'expense',
        amount: 120_000 + (idx % 5) * 65_000,
        fee: 0,
        wallet_id: w(1),
        to_wallet_id: null,
        category_id: cat('expense', idx % 3 === 0 ? 'Mua sắm' : idx % 3 === 1 ? 'Đi lại' : 'Ăn uống'),
        note: idx % 3 === 0 ? 'Bách Hóa Xanh' : idx % 3 === 1 ? 'Đổ xăng & Grab' : 'Ăn tối cùng bạn',
        date: dt,
        time: '18:35',
        ...locB,
      });

      if (d === 5) {
        rows.push({
          type: 'income',
          amount: 18_000_000,
          fee: 0,
          wallet_id: w(1),
          to_wallet_id: null,
          category_id: cat('income', 'Lương'),
          note: 'Lương tháng',
          date: dt,
          time: '09:00',
          ...LOCS.officeQ1,
        });
      }
      if (d === 10 || d === 20) {
        rows.push({
          type: 'income',
          amount: 500_000 + idx * 100_000,
          fee: 0,
          wallet_id: w(2),
          to_wallet_id: null,
          category_id: cat('income', 'Thưởng'),
          note: d === 10 ? 'Hoàn tiền & lãi' : 'Thưởng dự án',
          date: dt,
          time: '15:15',
          ...LOCS.officeQ1,
        });
      }
      if (d === 7) {
        rows.push({
          type: 'expense',
          amount: 3_500_000,
          fee: 0,
          wallet_id: w(1),
          to_wallet_id: null,
          category_id: cat('expense', 'Nhà cửa'),
          note: 'Tiền nhà',
          date: dt,
          time: '10:00',
          ...LOCS.bhxThuDuc,
        });
      }
      if (d === 15) {
        rows.push({
          type: 'expense',
          amount: 920_000,
          fee: 0,
          wallet_id: w(1),
          to_wallet_id: null,
          category_id: cat('expense', 'Hóa đơn'),
          note: 'Tiền điện nước & Internet',
          date: dt,
          time: '14:10',
          ...LOCS.winmartTD,
        });
      }
      if (d === 23) {
        rows.push({
          type: 'expense',
          amount: 360_000,
          fee: 0,
          wallet_id: w(2),
          to_wallet_id: null,
          category_id: cat('expense', 'Giải trí'),
          note: 'CGV Xem phim',
          date: dt,
          time: '20:30',
          ...LOCS.landmarkBT,
        });
      }
    }
  }

  const valid = rows.filter((r) => r.date <= today);
  await db.withTransactionAsync(async () => {
    for (const t of valid) {
      await db.runAsync(
        'INSERT INTO transactions (type, amount, fee, wallet_id, to_wallet_id, category_id, note, date, time, location_name, location_lat, location_lng) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        t.type,
        t.amount,
        t.fee,
        t.wallet_id,
        t.to_wallet_id,
        t.category_id,
        t.note,
        t.date,
        t.time ?? '',
        t.location_name ?? '',
        t.location_lat ?? null,
        t.location_lng ?? null,
      );
    }
  });
  scheduleAutoSnapshot();
}

export async function seedDevDataIfNeeded(): Promise<void> {
  if (!__DEV__) return;
  const db = await getDb();
  const seeded = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_meta WHERE key = 'dev_auto_seeded'",
  );
  if (seeded?.value === '1') return;

  const existing = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) as c FROM transactions');
  if ((existing?.c ?? 0) === 0) {
    await seedDemoTransactions();
  }
  await db.runAsync("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('dev_auto_seeded', '1')");
}

export async function clearAllTransactions(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM transactions');
    await db.runAsync("DELETE FROM sqlite_sequence WHERE name='transactions'");
  });
  scheduleAutoSnapshot();
}

export async function resetAllData(): Promise<void> {
  clearAutoSnapshotFile();
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM transactions');
    await db.runAsync('DELETE FROM wallets');
    await db.runAsync('DELETE FROM categories');
    await db.runAsync("DELETE FROM app_meta WHERE key='defaults_seeded'");
    await db.runAsync("DELETE FROM sqlite_sequence WHERE name IN ('transactions','wallets','categories')");
  });
  await seedDefaults(db);
}

export async function getAllForBackup(): Promise<BackupPayload> {
  const db = await getDb();
  const wallets = await db.getAllAsync<Wallet>('SELECT * FROM wallets ORDER BY id');
  const categories = await db.getAllAsync<Category>('SELECT * FROM categories ORDER BY sort_order ASC, id ASC');
  const transactions = await db.getAllAsync<Transaction>('SELECT * FROM transactions ORDER BY id');
  const metaRows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM app_meta');
  const meta: Record<string, string> = {};
  for (const row of metaRows) {
    if (row.key && typeof row.value === 'string') meta[row.key] = row.value;
  }
  return { app: 'so-chi-tieu', version: 1, exportedAt: new Date().toISOString(), wallets, categories, transactions, meta };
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
      const sortOrder = typeof c.sort_order === 'number' ? c.sort_order : c.id;
      await db.runAsync(
        'INSERT INTO categories (id, name, type, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
        c.id, c.name, c.type, c.icon, c.color, sortOrder,
      );
    }
    for (const t of p.transactions) {
      await db.runAsync(
        'INSERT INTO transactions (id, type, amount, fee, wallet_id, to_wallet_id, category_id, note, date, time, location_name, location_lat, location_lng) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        t.id, t.type, t.amount, t.fee, t.wallet_id, t.to_wallet_id, t.category_id, t.note, t.date, t.time ?? '',
        t.location_name ?? '', t.location_lat ?? null, t.location_lng ?? null,
      );
    }
    if (p.meta) {
      for (const [k, v] of Object.entries(p.meta)) {
        await db.runAsync('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', k, v);
      }
    }
    await db.runAsync("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('defaults_seeded', '1')");
  });
  scheduleAutoSnapshot();
}
