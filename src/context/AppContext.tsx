import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Text, View } from 'react-native';
import { Category, ChartPeriodMode, HapticsLevel, LearnedCategoryHint, TransactionType, TransactionWithDetails, UserProfile, WalletWithBalance } from '../types';
import {
  createTransaction, DEFAULT_USER_PROFILE, getCategories, getChartPeriodMode, getHapticsLevel,
  getHideBalance, getLearnedCategoryHints, getThemeMode, getUserProfile, getWalletsWithBalance,
  initDatabase, seedDevDataIfNeeded, setChartPeriodMode as persistChartPeriodMode, setHapticsLevel as persistHapticsLevel,
  setHideBalance as persistHideBalance, setThemeMode as persistThemeMode, setUserProfile as persistUserProfile,
} from '../db/database';
import { previewHapticsLevel, setHapticsLevelRuntime } from '../utils/haptics';
import { formatVND, getMonthKey } from '../utils/format';
import { getCurrentLocation } from '../utils/location';
import { ThemeColors, ThemeMode, themes } from '../constants/theme';
import {
  extractApplePayFromDeepLink,
  extractTextFromDeepLink,
  parseApplePayPayload,
  ParsedTx,
  parseNotificationText,
} from '../utils/txParser';
import {
  normalizeTxFingerprint,
  PendingTxEntry,
  readPendingQueueFile,
  writePendingQueueFile,
} from '../utils/pendingQueue';

export interface TxModalState {
  visible: boolean;
  editing: TransactionWithDetails | null;
  initialType: TransactionType;
  prefill: ParsedTx | null;
}

interface Ctx {
  wallets: WalletWithBalance[];
  categories: Category[];
  learnedHints: LearnedCategoryHint[];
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
  hideBalance: boolean;
  toggleHideBalance: () => void;
  chartPeriodMode: ChartPeriodMode;
  setChartPeriodMode: (m: ChartPeriodMode) => void;
  hapticsLevel: HapticsLevel;
  setHapticsLevel: (level: HapticsLevel) => void;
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
  const [learnedHints, setLearnedHints] = useState<LearnedCategoryHint[]>([]);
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
  const [hideBalance, setHideBalanceState] = useState(false);
  const [chartPeriodMode, setChartPeriodModeState] = useState<ChartPeriodMode>('week');
  const [hapticsLevel, setHapticsLevelState] = useState<HapticsLevel>('light');

  const walletsRef = useRef<WalletWithBalance[]>([]);
  const categoriesRef = useRef<Category[]>([]);
  const learnedHintsRef = useRef<LearnedCategoryHint[]>([]);
  const lastHandledRef = useRef<{ url: string; at: number } | null>(null);
  const pendingQueueRef = useRef<PendingTxEntry[]>([]);
  const recentHandledFingerprintsRef = useRef<Map<string, number>>(new Map());
  const txModalVisibleRef = useRef(false);
  const drainingRef = useRef(false);
  const nextModalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    txModalVisibleRef.current = txModal.visible;
  }, [txModal.visible]);

  const markHandledFingerprint = useCallback((text: string) => {
    const fp = normalizeTxFingerprint(text);
    if (!fp) return;
    const now = Date.now();
    const map = recentHandledFingerprintsRef.current;
    map.set(fp, now);
    for (const [k, ts] of map.entries()) {
      if (now - ts > 45_000) map.delete(k);
    }
  }, []);

  const openNextPendingItem = useCallback(() => {
    if (txModalVisibleRef.current) return;
    const next = pendingQueueRef.current.shift();
    if (!next) return;
    writePendingQueueFile(pendingQueueRef.current).catch(() => {});
    markHandledFingerprint(next.text);
    const parsed = parseNotificationText(next.text, walletsRef.current, categoriesRef.current, {
      appName: next.appName,
      learnedHints: learnedHintsRef.current,
    });
    txModalVisibleRef.current = true;
    setTxModal({ visible: true, editing: null, initialType: parsed.type, prefill: parsed });
  }, [markHandledFingerprint]);

  const drainPendingQueue = useCallback(async () => {
    if (drainingRef.current) return;
    drainingRef.current = true;
    try {
      const entries = await readPendingQueueFile();
      if (entries.length === 0) return;
      const now = Date.now();
      const recent = recentHandledFingerprintsRef.current;
      const existing = new Set(pendingQueueRef.current.map((e) => e.fingerprint));
      let added = false;
      for (const entry of entries) {
        const recentTs = recent.get(entry.fingerprint);
        if (recentTs && now - recentTs <= 45_000) continue;
        if (existing.has(entry.fingerprint)) continue;
        existing.add(entry.fingerprint);
        pendingQueueRef.current.push(entry);
        added = true;
      }
      // Lưu lại file chỉ gồm các mục chưa xử lý (loại bỏ các mục đã xử lý trùng qua Mở URL)
      await writePendingQueueFile(pendingQueueRef.current);
      if ((added || pendingQueueRef.current.length > 0) && !txModalVisibleRef.current) {
        openNextPendingItem();
      }
    } finally {
      drainingRef.current = false;
    }
  }, [openNextPendingItem]);

  const theme = themes[themeMode];

  const refreshAll = useCallback(async () => {
    const [w, c, hints, savedTheme, savedProfile, savedHide, savedPeriod, savedHaptics] = await Promise.all([
      getWalletsWithBalance(),
      getCategories(),
      getLearnedCategoryHints(),
      getThemeMode(),
      getUserProfile(),
      getHideBalance(),
      getChartPeriodMode(),
      getHapticsLevel(),
    ]);
    walletsRef.current = w;
    categoriesRef.current = c;
    learnedHintsRef.current = hints;
    setWallets(w);
    setCategories(c);
    setLearnedHints(hints);
    if (savedTheme) setThemeModeState(savedTheme);
    setProfile(savedProfile);
    setHideBalanceState(savedHide);
    setChartPeriodModeState(savedPeriod);
    setHapticsLevelRuntime(savedHaptics);
    setHapticsLevelState(savedHaptics);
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
        const parsed = parseApplePayPayload(applePay, walletsRef.current, categoriesRef.current, learnedHintsRef.current);
        if (applePay.autoSave && parsed.amount && parsed.amount > 0 && parsed.wallet_id != null) {
          try {
            const loc = await getCurrentLocation(2500).catch(() => null);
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
              location_name: loc?.name ?? '',
              location_lat: loc?.lat ?? null,
              location_lng: loc?.lng ?? null,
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
      markHandledFingerprint(extracted.text);

      const parsed = parseNotificationText(extracted.text, walletsRef.current, categoriesRef.current, {
        appName: extracted.appName,
        walletName: extracted.walletName,
        learnedHints: learnedHintsRef.current,
      });
      if (extracted.autoSave && parsed.amount && parsed.amount > 0 && parsed.wallet_id != null) {
        try {
          const loc = await getCurrentLocation(2500).catch(() => null);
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
            location_name: loc?.name ?? '',
            location_lat: loc?.lat ?? null,
            location_lng: loc?.lng ?? null,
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
  }, [refreshAll, markHandledFingerprint]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      try {
        await initDatabase();
        if (__DEV__) {
          await seedDevDataIfNeeded();
        }
        const savedTheme = await getThemeMode();
        if (savedTheme) setThemeModeState(savedTheme);
        const savedProfile = await getUserProfile();
        setProfile(savedProfile);
        await refreshAll();
        const initialUrl = await Linking.getInitialURL();
        setShortcutBaseUrl(buildShortcutBaseUrl(initialUrl ?? null));
        setReady(true);
        if (initialUrl) handleIncomingUrl(initialUrl);
        timer = setTimeout(() => {
          drainPendingQueue().catch(() => {});
        }, 350);
      } catch (e: any) {
        setError(e?.message ?? String(e));
      }
    })();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [refreshAll, handleIncomingUrl, drainPendingQueue]);

  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      handleIncomingUrl(url, true);
    });
    return () => sub.remove();
  }, [handleIncomingUrl]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          drainPendingQueue().catch(() => {});
        }, 350);
      }
    });
    return () => {
      sub.remove();
      if (timer) clearTimeout(timer);
    };
  }, [drainPendingQueue]);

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
  const closeTxModal = useCallback(() => {
    txModalVisibleRef.current = false;
    setTxModal((s) => ({ ...s, visible: false, prefill: null }));
    if (pendingQueueRef.current.length > 0) {
      if (nextModalTimerRef.current) clearTimeout(nextModalTimerRef.current);
      nextModalTimerRef.current = setTimeout(() => {
        nextModalTimerRef.current = null;
        openNextPendingItem();
      }, 320);
    }
  }, [openNextPendingItem]);

  const updateProfile = useCallback(async (next: UserProfile) => {
    setProfile(next);
    await persistUserProfile(next);
  }, []);
  const openAccountModal = useCallback(() => setAccountModalOpen(true), []);
  const closeAccountModal = useCallback(() => setAccountModalOpen(false), []);

  const toggleHideBalance = useCallback(() => {
    setHideBalanceState((prev) => {
      const next = !prev;
      persistHideBalance(next).catch(() => {});
      return next;
    });
  }, []);

  const setChartPeriodMode = useCallback((m: ChartPeriodMode) => {
    setChartPeriodModeState(m);
    persistChartPeriodMode(m).catch(() => {});
  }, []);

  const setHapticsLevel = useCallback((level: HapticsLevel) => {
    setHapticsLevelState(level);
    setHapticsLevelRuntime(level);
    persistHapticsLevel(level).catch(() => {});
    previewHapticsLevel(level);
  }, []);

  const value = useMemo(
    () => ({
      wallets, categories, learnedHints, selectedMonth, setSelectedMonth, refreshKey, refreshAll,
      txModal, openTxModal, closeTxModal, themeMode, theme, setThemeMode, toggleTheme,
      shortcutBaseUrl, lastReceivedUrl, profile, updateProfile,
      accountModalOpen, openAccountModal, closeAccountModal,
      hideBalance, toggleHideBalance, chartPeriodMode, setChartPeriodMode,
      hapticsLevel, setHapticsLevel,
    }),
    [
      wallets, categories, learnedHints, selectedMonth, refreshKey, refreshAll,
      txModal, openTxModal, closeTxModal, themeMode, theme, setThemeMode, toggleTheme,
      shortcutBaseUrl, lastReceivedUrl, profile, updateProfile,
      accountModalOpen, openAccountModal, closeAccountModal,
      hideBalance, toggleHideBalance, chartPeriodMode, setChartPeriodMode,
      hapticsLevel, setHapticsLevel,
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
