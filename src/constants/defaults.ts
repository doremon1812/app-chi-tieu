import { TransactionType, WalletType } from '../types';

export const WALLET_TYPE_LABEL: Record<WalletType, string> = {
  cash: 'Tiền mặt',
  bank: 'Ngân hàng',
  ewallet: 'Ví điện tử',
  credit: 'Thẻ tín dụng',
  savings: 'Tiết kiệm',
};

export const WALLET_TYPE_ICON: Record<WalletType, string> = {
  cash: 'cash',
  bank: 'business',
  ewallet: 'phone-portrait',
  credit: 'card',
  savings: 'save',
};

export const DEFAULT_WALLETS: { name: string; type: WalletType; color: string; icon: string }[] = [
  { name: 'Tiền mặt', type: 'cash', color: '#10B981', icon: 'cash' },
  { name: 'Ngân hàng', type: 'bank', color: '#007AFF', icon: 'business' },
  { name: 'Ví điện tử', type: 'ewallet', color: '#EC4899', icon: 'phone-portrait' },
  { name: 'Tiết kiệm', type: 'savings', color: '#F59E0B', icon: 'save' },
];

type Def = { name: string; type: TransactionType; icon: string; color: string };

export const DEFAULT_CATEGORIES: Def[] = [
  { name: 'Ăn uống', type: 'expense', icon: 'restaurant', color: '#F97316' },
  { name: 'Đi lại', type: 'expense', icon: 'car', color: '#3B82F6' },
  { name: 'Mua sắm', type: 'expense', icon: 'cart', color: '#EC4899' },
  { name: 'Hóa đơn', type: 'expense', icon: 'receipt', color: '#F59E0B' },
  { name: 'Nhà cửa', type: 'expense', icon: 'home', color: '#8B5CF6' },
  { name: 'Sức khỏe', type: 'expense', icon: 'medkit', color: '#EF4444' },
  { name: 'Giải trí', type: 'expense', icon: 'game-controller', color: '#14B8A6' },
  { name: 'Giáo dục', type: 'expense', icon: 'school', color: '#6366F1' },
  { name: 'Khác', type: 'expense', icon: 'ellipsis-horizontal', color: '#64748B' },
  { name: 'Lương', type: 'income', icon: 'briefcase', color: '#10B981' },
  { name: 'Thưởng', type: 'income', icon: 'gift', color: '#F59E0B' },
  { name: 'Kinh doanh', type: 'income', icon: 'business', color: '#007AFF' },
  { name: 'Đầu tư', type: 'income', icon: 'trending-up', color: '#8B5CF6' },
  { name: 'Quà tặng', type: 'income', icon: 'gift', color: '#EC4899' },
  { name: 'Khác', type: 'income', icon: 'ellipsis-horizontal', color: '#64748B' },
  { name: 'Rút tiền mặt', type: 'transfer', icon: 'cash', color: '#10B981' },
  { name: 'Nạp ví điện tử', type: 'transfer', icon: 'phone-portrait', color: '#EC4899' },
  { name: 'Trả thẻ tín dụng', type: 'transfer', icon: 'card', color: '#EF4444' },
  { name: 'Chuyển tiết kiệm', type: 'transfer', icon: 'save', color: '#F59E0B' },
  { name: 'Chuyển nội bộ', type: 'transfer', icon: 'wallet', color: '#3B82F6' },
  { name: 'Khác', type: 'transfer', icon: 'ellipsis-horizontal', color: '#64748B' },
];

export const TYPE_LABEL: Record<TransactionType, string> = {
  expense: 'Chi tiêu',
  income: 'Thu nhập',
  transfer: 'Chuyển tiền',
};
