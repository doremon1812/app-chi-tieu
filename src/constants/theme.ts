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
  heroText: string;
  heroTextMuted: string;
  heroPillBg: string;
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
  cardSoft: '#F3EFE7',
  text: '#292524',
  textSecondary: '#78716C',
  border: '#E9E3D8',
  primary: '#A6784E',
  primarySoft: '#F7E7CE',
  heroBg: '#F7E7CE',
  heroBorder: '#E9D3B3',
  heroBubble: 'rgba(255,255,255,0.22)',
  heroStatBg: 'rgba(255,255,255,0.68)',
  heroText: '#3B2F25',
  heroTextMuted: '#7A6552',
  heroPillBg: 'rgba(255,255,255,0.58)',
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
  heroText: '#FFFFFF',
  heroTextMuted: '#ffffffcc',
  heroPillBg: 'rgba(255,255,255,0.16)',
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
  '#2563EB', '#10B981', '#FF6B6B', '#F59E0B', '#8B5CF6',
  '#0EA5E9', '#14B8A6', '#FB923C', '#6366F1', '#64748B',
];

export const iconPalette = [
  'wallet', 'cash', 'card', 'business', 'phone-portrait', 'save',
  'restaurant', 'car', 'cart', 'receipt', 'home', 'medkit',
  'game-controller', 'school', 'gift', 'trending-up', 'briefcase', 'ellipsis-horizontal',
];
