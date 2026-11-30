export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  bg: string;
  card: string;
  cardSoft: string;
  text: string;
  textSecondary: string;
  border: string;
  primary: string;
  primarySoft: string;
  heroBg: string;
  heroBorder: string;
  heroBubble: string;
  heroStatBg: string;
  income: string;
  expense: string;
  transfer: string;
  warning: string;
  tabBg: string;
  shadow: string;
}

export const lightTheme: ThemeColors = {
  bg: '#F4F8FF',
  card: '#FFFFFF',
  cardSoft: '#EAF2FF',
  text: '#1E293B',
  textSecondary: '#64748B',
  border: '#E2ECFB',
  primary: '#3B82F6',
  primarySoft: '#DBEAFE',
  heroBg: '#3B82F6',
  heroBorder: '#3B82F6',
  heroBubble: 'rgba(255,255,255,0.18)',
  heroStatBg: 'rgba(255,255,255,0.20)',
  income: '#10B981',
  expense: '#FF6B6B',
  transfer: '#6366F1',
  warning: '#F59E0B',
  tabBg: '#FFFFFF',
  shadow: '#3B82F6',
};

export const darkTheme: ThemeColors = {
  bg: '#0F172A',
  card: '#1E293B',
  cardSoft: '#273549',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  border: '#334155',
  primary: '#60A5FA',
  primarySoft: '#1E3A5F',
  heroBg: '#1D3557',
  heroBorder: '#60A5FA44',
  heroBubble: 'rgba(96,165,250,0.16)',
  heroStatBg: 'rgba(255,255,255,0.09)',
  income: '#34D399',
  expense: '#FB7185',
  transfer: '#818CF8',
  warning: '#FBBF24',
  tabBg: '#1E293B',
  shadow: '#000000',
};

export const themes = { light: lightTheme, dark: darkTheme };

export const getTypeColor = (t: ThemeColors) =>
  ({ expense: t.expense, income: t.income, transfer: t.transfer } as const);

// Giữ để tương thích ngược
export const colors = lightTheme;
export const typeColor = getTypeColor(lightTheme);

export const colorPalette = [
  '#3B82F6', '#10B981', '#FF6B6B', '#F59E0B', '#8B5CF6',
  '#0EA5E9', '#14B8A6', '#FB923C', '#6366F1', '#64748B',
];

export const iconPalette = [
  'wallet', 'cash', 'card', 'business', 'phone-portrait', 'save',
  'restaurant', 'car', 'cart', 'receipt', 'home', 'medkit',
  'game-controller', 'school', 'gift', 'trending-up', 'briefcase', 'ellipsis-horizontal',
];
