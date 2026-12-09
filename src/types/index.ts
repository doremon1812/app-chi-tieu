export type WalletType = 'cash' | 'bank' | 'ewallet' | 'credit' | 'savings';
export type TransactionType = 'expense' | 'income' | 'transfer';
export type ChartPeriodMode = 'day' | 'week' | 'month';
export type HapticsLevel = 'off' | 'light' | 'medium' | 'heavy';

export interface Wallet {
  id: number;
  name: string;
  type: WalletType;
  initial_balance: number;
  color: string;
  icon: string;
  archived: number;
}
export interface WalletWithBalance extends Wallet {
  balance: number;
}
export interface Category {
  id: number;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  sort_order?: number;
}
export interface Transaction {
  id: number;
  type: TransactionType;
  amount: number;
  fee: number;
  wallet_id: number;
  to_wallet_id: number | null;
  category_id: number | null;
  note: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  location_name?: string;
  location_lat?: number | null;
  location_lng?: number | null;
}
export interface TransactionWithDetails extends Transaction {
  wallet_name: string;
  to_wallet_name: string | null;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
}
export interface MonthlySummary {
  income: number;
  expense: number;
  net: number;
  transferVolume: number;
  transferFees: number;
}
export interface CategoryStat {
  name: string;
  color: string;
  total: number;
  percent: number;
}
export interface DailyStat {
  day: number;
  total: number;
}
export interface MonthComparisonStat {
  monthKey: string;
  income: number;
  expense: number;
}
export interface BackupPayload {
  app: 'so-chi-tieu';
  version: 1;
  exportedAt: string;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  meta?: Record<string, string>;
}

export interface UserProfile {
  name: string;
  avatarUri: string | null;
  avatarIcon: string;
  avatarColor: string;
}

export interface LearnedCategoryHint {
  note: string;
  type: TransactionType;
  category_id: number;
  count: number;
}
