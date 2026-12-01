import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Text, View } from 'react-native';
import { Category, TransactionType, TransactionWithDetails, UserProfile, WalletWithBalance } from '../types';
import {
  createTransaction, DEFAULT_USER_PROFILE, getCategories, getThemeMode, getUserProfile,
  getWalletsWithBalance, initDatabase, setThemeMode as persistThemeMode, setUserProfile as persistUserProfile,
} from '../db/database';
import { formatVND, getMonthKey } from '../utils/format';
import { ThemeColors, ThemeMode, themes } from '../constants/theme';
import {
  extractApplePayFromDeepLink,
  extractTextFromDeepLink,
  parseApplePayPayload,
  ParsedTx,
  parseNotificationText,
} from '../utils/txParser';

export interface TxModalState {
  visible: boolean;
  editing: TransactionWithDetails | null;
  initialType: TransactionType;
  prefill: ParsedTx | null;
}

interface Ctx {
  wallets: WalletWithBalance[];
  categories: Category[];
  selectedMonth: string;
  setSelectedMonth: (m: string) => void;
  refreshKey: number;
  refreshAll: () => Promise<void>;
  txModal: TxModalState;
  openTxModal: (opts?: { editing?: TransactionWithDetails; type?: TransactionType; prefill?: ParsedTx }) => void;
  closeTxModal: () => void;
  themeMode: ThemeMode;
  theme: ThemeColors;
  setThemeMode: (m: ThemeMode) => void;
  toggleTheme: () => void;
  shortcutBaseUrl: string;
  lastReceivedUrl: string | null;
  profile: UserProfile;
  updateProfile: (next: UserProfile) => Promise<void>;
  accountModalOpen: boolean;
  openAccountModal: () => void;
  closeAccountModal: () => void;
}

const AppContext = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppContext);
  if (!c) throw new Error('useApp must be inside AppProvider');
  return c;
}

function buildShortcutBaseUrl(initialUrl: string | null): string {
  if (initialUrl && /^exps?:\/\//i.test(initialUrl)) {
    const clean = initialUrl.split('?')[0].replace(/\/--\/.*$/, '').replace(/\/+$/, '');
    return `${clean}/--/auto?text=`;
  }
  return 'sochitieu://auto?text=';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(getMonthKey(new Date()));
  const [refreshKey, setRefreshKey] = useState(0);
  const [txModal, setTxModal] = useState<TxModalState>({
    visible: false, editing: null, initialType: 'expense', prefill: null,
  });
  const [themeMode, setThemeModeState] = useState<ThemeMode>('light');
  const [shortcutBaseUrl, setShortcutBaseUrl] = useState('sochitieu://auto?text=');
  const [lastReceivedUrl, setLastReceivedUrl] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile>({ ...DEFAULT_USER_PROFILE });
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const walletsRef = useRef<WalletWithBalance[]>([]);
  const categoriesRef = useRef<Category[]>([]);
  const lastHandledRef = useRef<{ url: string; at: number } | null>(null);

  const theme = themes[themeMode];

  const refreshAll = useCallback(async () => {
    const [w, c] = await Promise.all([getWalletsWithBalance(), getCategories()]);
    walletsRef.current = w;
    categoriesRef.current = c;
    setWallets(w);
    setCategories(c);
    setRefreshKey((k) => k + 1);
  }, []);

  const handleIncomingUrl = useCallback(async (url: string | null, fromEvent = false) => {
    if (!url) return;
    setLastReceivedUrl(url);
    const now = Date.now();
    if (lastHandledRef.current && lastHandledRef.current.url === url && now - lastHandledRef.current.at < 1500) {
      return;
    }

    try {
      const applePay = extractApplePayFromDeepLink(url);
      if (applePay) {
        lastHandledRef.current = { url, at: now };
        const parsed = parseApplePayPayload(applePay, walletsRef.current, categoriesRef.current);
        if (applePay.autoSave && parsed.amount && parsed.amount > 0 && parsed.wallet_id != null) {
          try {
            await createTransaction({
              type: parsed.type,
              amount: parsed.amount,
              fee: 0,
              wallet_id: parsed.wallet_id,
              to_wallet_id: null,
              category_id: parsed.category_id,
              note: parsed.note,
              date: parsed.date,
              time: parsed.time,
            });
            await refreshAll();
            Alert.alert('Đã tự động ghi Apple Pay', `Chi tiêu: ${formatVND(parsed.amount)}\n${parsed.note}`);
            return;
          } catch {
            // Fallback: mở popup nếu lưu tự động lỗi
          }
        }
        setTxModal({ visible: true, editing: null, initialType: 'expense', prefill: parsed });
        return;
      }

      const extracted = extractTextFromDeepLink(url);
      if (!extracted) {
        if (fromEvent || url.toLowerCase().includes('auto') || url.toLowerCase().includes('text=')) {
          Alert.alert(
            'Đã nhận link nhưng thiếu văn bản',
            `Link nhận được:\n${url.slice(0, 180)}`,
          );
        }
        return;
      }
      lastHandledRef.current = { url, at: now };

      const parsed = parseNotificationText(extracted.text, walletsRef.current, categoriesRef.current, {
        appName: extracted.appName,
        walletName: extracted.walletName,
      });
      if (extracted.autoSave && parsed.amount && parsed.amount > 0 && parsed.wallet_id != null) {
        try {
          await createTransaction({
            type: parsed.type,
            amount: parsed.amount,
            fee: 0,
            wallet_id: parsed.wallet_id,
            to_wallet_id: null,
            category_id: parsed.category_id,
            note: parsed.note,
            date: parsed.date,
            time: parsed.time,
          });
          await refreshAll();
          const label = parsed.type === 'income' ? 'Thu nhập' : 'Chi tiêu';
          Alert.alert('Đã tự động ghi! ✨', `${label}: ${formatVND(parsed.amount)}\n${parsed.note}`);
          return;
        } catch {
          // Fallback: mở popup nếu lưu tự động lỗi
        }
      }

      setTxModal({ visible: true, editing: null, initialType: parsed.type, prefill: parsed });
    } catch (e: any) {
      Alert.alert('Lỗi đọc link Phím tắt', e?.message ?? String(e));
    }
  }, [refreshAll]);

  useEffect(() => {
    (async () => {
      try {
        await initDatabase();
        const savedTheme = await getThemeMode();
        if (savedTheme) setThemeModeState(savedTheme);
        const savedProfile = await getUserProfile();
        setProfile(savedProfile);
        await refreshAll();
        const initialUrl = await Linking.getInitialURL();
        setShortcutBaseUrl(buildShortcutBaseUrl(initialUrl ?? null));
        setReady(true);
        if (initialUrl) handleIncomingUrl(initialUrl);
      } catch (e: any) {
        setError(e?.message ?? String(e));
      }
    })();
  }, [refreshAll, handleIncomingUrl]);

  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      handleIncomingUrl(url, true);
    });
    return () => sub.remove();
  }, [handleIncomingUrl]);

  const setThemeMode = useCallback((m: ThemeMode) => {
    setThemeModeState(m);
    persistThemeMode(m).catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeModeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      persistThemeMode(next).catch(() => {});
      return next;
    });
  }, []);

  const openTxModal = useCallback((opts?: { editing?: TransactionWithDetails; type?: TransactionType; prefill?: ParsedTx }) => {
    setTxModal({
      visible: true,
      editing: opts?.editing ?? null,
      initialType: opts?.prefill?.type ?? opts?.type ?? opts?.editing?.type ?? 'expense',
      prefill: opts?.prefill ?? null,
    });
  }, []);
  const closeTxModal = useCallback(() => setTxModal((s) => ({ ...s, visible: false, prefill: null })), []);

  const updateProfile = useCallback(async (next: UserProfile) => {
    setProfile(next);
    await persistUserProfile(next);
  }, []);
  const openAccountModal = useCallback(() => setAccountModalOpen(true), []);
  const closeAccountModal = useCallback(() => setAccountModalOpen(false), []);

  const value = useMemo(
    () => ({
      wallets, categories, selectedMonth, setSelectedMonth, refreshKey, refreshAll,
      txModal, openTxModal, closeTxModal, themeMode, theme, setThemeMode, toggleTheme,
      shortcutBaseUrl, lastReceivedUrl, profile, updateProfile,
      accountModalOpen, openAccountModal, closeAccountModal,
    }),
    [
      wallets, categories, selectedMonth, refreshKey, refreshAll,
      txModal, openTxModal, closeTxModal, themeMode, theme, setThemeMode, toggleTheme,
      shortcutBaseUrl, lastReceivedUrl, profile, updateProfile,
      accountModalOpen, openAccountModal, closeAccountModal,
    ],
  );

  if (error) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: theme.bg }}>
        <Text style={{ color: theme.expense, textAlign: 'center' }}>Lỗi khởi tạo dữ liệu: {error}</Text>
      </View>
    );
  }
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.bg }}>
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
