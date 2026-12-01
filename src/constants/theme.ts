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
  bg: '#FAF7F2',
  card: '#FEFDFB',
  cardSoft: '#F5F1E9',
  text: '#1E293B',
  textSecondary: '#78716C',
  border: '#EFEAE1',
  primary: '#3B82F6',
  primarySoft: '#EAF1FE',
  heroBg: '#3B82F6',
  heroBorder: '#3B82F6',
  heroBubble: 'rgba(255,255,255,0.18)',
  heroStatBg: 'rgba(255,255,255,0.20)',
  income: '#10B981',
  expense: '#EF4444',
  transfer: '#6366F1',
  warning: '#F59E0B',
  tabBg: '#FEFDFB',
  shadow: '#C8BFB2',
};

export const darkTheme: ThemeColors = {
  bg: '#1C2230',
  card: '#242B3C',
  cardSoft: '#202636',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  border: '#2C3448',
  primary: '#60A5FA',
  primarySoft: '#22334D',
  heroBg: '#213554',
  heroBorder: '#2C4266',
  heroBubble: 'rgba(96,165,250,0.14)',
  heroStatBg: 'rgba(255,255,255,0.08)',
  income: '#34D399',
  expense: '#FB7185',
  transfer: '#818CF8',
  warning: '#FBBF24',
  tabBg: '#242B3C',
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
