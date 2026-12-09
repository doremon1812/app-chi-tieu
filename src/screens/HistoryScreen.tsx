import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { TransactionType, TransactionWithDetails } from '../types';
import { ThemeColors } from '../constants/theme';
import { TYPE_LABEL } from '../constants/defaults';
import { getCategoryUsageCounts, getTransactions } from '../db/database';
import { formatDateSectionHeader, formatVND, getMonthKey, shiftMonthKey } from '../utils/format';
import { selection } from '../utils/haptics';
import { duplicateTransaction, removeTransaction } from '../utils/txActions';
import MonthSelector from '../components/MonthSelector';
import TransactionItem from '../components/TransactionItem';

type SortMode = 'newest' | 'amount_desc' | 'amount_asc';

const SORT_LABELS: Record<SortMode, string> = {
  newest: 'Mới nhất',
  amount_desc: 'Cao → Thấp',
  amount_asc: 'Thấp → Cao',
};

const NEXT_SORT: Record<SortMode, SortMode> = {
  newest: 'amount_desc',
  amount_desc: 'amount_asc',
  amount_asc: 'newest',
};

const TYPE_FILTERS: { key: 'all' | TransactionType; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'expense', label: TYPE_LABEL.expense },
  { key: 'income', label: TYPE_LABEL.income },
  { key: 'transfer', label: TYPE_LABEL.transfer },
];

interface DayGroup {
  date: string;
  items: TransactionWithDetails[];
  customTitle?: string;
}

const PAST_MONTHS = 36;
const FUTURE_MONTHS = 24;

function buildMonthWindow(anchorMonth: string): string[] {
  const list: string[] = [];
  for (let i = -PAST_MONTHS; i <= FUTURE_MONTHS; i++) {
    list.push(shiftMonthKey(anchorMonth, i));
  }
  return list;
}

const MonthHistoryPage = memo(function MonthHistoryPage({
  width,
  webHeight,
  txs,
  theme,
  onPressTx,
  onDuplicate,
  onDelete,
  onSwipeStart,
  onSwipeEnd,
  isActive,
  scrollToTopTrigger,
  filterCategoryName,
  sortMode,
}: {
  width: number;
  webHeight?: number;
  txs: TransactionWithDetails[] | undefined;
  theme: ThemeColors;
  onPressTx: (tx: TransactionWithDetails) => void;
  onDuplicate: (tx: TransactionWithDetails) => void;
  onDelete: (tx: TransactionWithDetails) => void;
  onSwipeStart: () => void;
  onSwipeEnd: () => void;
  isActive: boolean;
  scrollToTopTrigger: number;
  filterCategoryName?: string;
  sortMode: SortMode;
}) {
  const listRef = useRef<FlatList<DayGroup>>(null);

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [isActive, scrollToTopTrigger]);

  const dayGroups = useMemo<DayGroup[]>(() => {
    if (!txs || txs.length === 0) return [];
    if (sortMode !== 'newest') {
      const sorted = [...txs].sort((a, b) =>
        sortMode === 'amount_desc' ? b.amount - a.amount : a.amount - b.amount,
      );
      return [{ date: sortMode, customTitle: `Sắp xếp: ${SORT_LABELS[sortMode]}`, items: sorted }];
    }
    const m = new Map<string, TransactionWithDetails[]>();
    txs.forEach((t) => m.set(t.date, [...(m.get(t.date) ?? []), t]));
    return Array.from(m.entries()).map(([date, items]) => ({ date, items }));
  }, [txs, sortMode]);

  return (
    <View
      style={{
        width,
        flex: 1,
        minHeight: 0,
        ...(webHeight ? { height: webHeight, maxHeight: webHeight, overflow: 'hidden' } : null),
      }}
    >
      <FlatList
        ref={listRef}
        data={dayGroups}
        keyExtractor={(g) => g.date}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}
        ListEmptyComponent={
          <View
            style={{
              backgroundColor: theme.card,
              borderRadius: 22,
              paddingVertical: 28,
              paddingHorizontal: 24,
              alignItems: 'center',
              marginTop: 4,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          >
            <Text style={{ textAlign: 'center', color: theme.text, fontWeight: '700', fontSize: 15 }}>
              {filterCategoryName
                ? `Không có giao dịch "${filterCategoryName}" trong tháng này`
                : 'Chưa có giao dịch trong tháng này'}
            </Text>
            <Text style={{ textAlign: 'center', color: theme.textSecondary, fontSize: 13, marginTop: 4 }}>
              {filterCategoryName
                ? 'Vuốt ngang để xem tháng khác, hoặc bấm "Bỏ lọc" để xem tất cả giao dịch'
                : 'Bấm nút + ở giữa bên dưới để ghi chép, hoặc vuốt ngang để xem tháng khác'}
            </Text>
          </View>
        }
        renderItem={({ item: group }) => {
          const { primary, secondary } = group.customTitle
            ? { primary: group.customTitle, secondary: `${group.items.length} giao dịch` }
            : formatDateSectionHeader(group.date);
          return (
            <View
              style={{
                backgroundColor: theme.cardSoft,
                borderRadius: 22,
                padding: 12,
                marginBottom: 12,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: 4,
                  marginBottom: 10,
                }}
              >
                <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15 }}>
                  {primary}
                </Text>
                {secondary && (
                  <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '500' }}>
                    {secondary}
                  </Text>
                )}
              </View>

              <View
                style={{
                  backgroundColor: theme.card,
                  borderRadius: 18,
                  paddingHorizontal: 14,
                  borderWidth: 1,
                  borderColor: theme.border,
                }}
              >
                {group.items.map((tx, idx) => (
                  <View key={tx.id}>
                    {idx > 0 && (
                      <View
                        style={{
                          height: 1,
                          backgroundColor: theme.border,
                          marginLeft: 56,
                        }}
                      />
                    )}
                    <TransactionItem
                      tx={tx}
                      onPress={() => onPressTx(tx)}
                      onDuplicate={onDuplicate}
                      onDelete={onDelete}
                      onSwipeStart={onSwipeStart}
                      onSwipeEnd={onSwipeEnd}
                    />
                  </View>
                ))}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
});

export default function HistoryScreen() {
  const { selectedMonth, setSelectedMonth, refreshKey, refreshAll, theme, openTxModal, categories } = useApp();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const jumpToLatestAt: number | undefined = route.params?.jumpToLatestAt;
  const filterAt: number | undefined = route.params?.filterAt;
  const filterMonth: string | undefined = route.params?.filterMonth;
  const filterCategoryName: string | undefined = route.params?.filterCategoryName;
  const filterType: TransactionType | undefined = route.params?.filterType;
  const filterColor: string | undefined = route.params?.filterColor;
  const routeParamsRef = useRef(route.params);
  routeParamsRef.current = route.params;
  const { width, height } = useWindowDimensions();
  const webPageHeight = Platform.OS === 'web' ? Math.max(300, height - 68) : undefined;

  const anchorMonth = useRef(getMonthKey(new Date())).current;
  const months = useMemo(() => buildMonthWindow(anchorMonth), [anchorMonth]);
  const initialIndex = useMemo(() => {
    const targetMonth = filterMonth && months.includes(filterMonth) ? filterMonth : getMonthKey(new Date());
    const idx = months.indexOf(targetMonth);
    return idx >= 0 ? idx : PAST_MONTHS;
  }, [months, filterMonth]);

  const hasInitialFilter =
    typeof filterAt === 'number' && !!filterCategoryName && !!filterType;

  const pagerRef = useRef<FlatList<string>>(null);
  const activeIndexRef = useRef(initialIndex);
  const isUserDraggingRef = useRef(false);
  const pendingFilterMonthRef = useRef<string | null>(
    hasInitialFilter && filterMonth && months.includes(filterMonth) ? filterMonth : null,
  );
  const lastJumpRef = useRef<number | null>(null);
  const lastFilterAtRef = useRef<number | null>(null);
  const lastFocusFilterAtRef = useRef<number | null>(null);
  const lastResetAtRef = useRef(0);
  const [scrollToTopTrigger, setScrollToTopTrigger] = useState(0);
  const [swipeActive, setSwipeActive] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [catPickerOpen, setCatPickerOpen] = useState(false);
  const [catUsage, setCatUsage] = useState<Record<number, number>>({});

  useEffect(() => {
    let cancelled = false;
    getCategoryUsageCounts().then((counts) => {
      if (!cancelled) setCatUsage(counts);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);
  const [activeFilter, setActiveFilter] = useState<{
    categoryName: string;
    type: TransactionType;
    color: string;
  } | null>(() =>
    hasInitialFilter
      ? {
          categoryName: filterCategoryName,
          type: filterType,
          color: filterColor ?? theme.primary,
        }
      : null,
  );
  const [txsByMonth, setTxsByMonth] = useState<Record<string, TransactionWithDetails[]>>({});

  const resetToLatest = useCallback(() => {
    const now = Date.now();
    if (now - lastResetAtRef.current < 80) return;
    lastResetAtRef.current = now;

    const latestMonth = getMonthKey(new Date());
    const latestIdx = months.indexOf(latestMonth);
    const resolvedIdx = latestIdx >= 0 ? latestIdx : PAST_MONTHS;
    const resolvedMonth = months[resolvedIdx];

    isUserDraggingRef.current = false;
    activeIndexRef.current = resolvedIdx;
    setSelectedMonth(resolvedMonth);
    pagerRef.current?.scrollToIndex({ index: resolvedIdx, animated: false });
    setScrollToTopTrigger((c) => c + 1);
  }, [months, setSelectedMonth]);

  useEffect(() => {
    const unsubFocus = navigation.addListener('focus', () => {
      const navState = navigation.getState?.();
      const matchedRoute = navState?.routes?.find((r: any) => r.key === route.key);
      const latestParams = matchedRoute?.params ?? routeParamsRef.current;
      const pendingFilterAt = latestParams?.filterAt;
      if (
        typeof pendingFilterAt === 'number' &&
        pendingFilterAt !== lastFocusFilterAtRef.current &&
        latestParams?.filterCategoryName &&
        latestParams?.filterType
      ) {
        lastFocusFilterAtRef.current = pendingFilterAt;
        return;
      }
      pendingFilterMonthRef.current = null;
      setActiveFilter(null);
      resetToLatest();
    });
    const unsubTabPress = navigation.addListener('tabPress', () => {
      if (navigation.isFocused()) {
        pendingFilterMonthRef.current = null;
        setActiveFilter(null);
        resetToLatest();
      }
    });
    return () => {
      unsubFocus();
      unsubTabPress();
    };
  }, [navigation, route.key, resetToLatest]);

  useEffect(() => {
    if (!jumpToLatestAt || jumpToLatestAt === lastJumpRef.current) return;
    lastJumpRef.current = jumpToLatestAt;
    pendingFilterMonthRef.current = null;
    setActiveFilter(null);
    resetToLatest();
  }, [jumpToLatestAt, resetToLatest]);

  useEffect(() => {
    if (!filterAt || filterAt === lastFilterAtRef.current || !filterCategoryName || !filterType) return;
    lastFilterAtRef.current = filterAt;
    setActiveFilter({
      categoryName: filterCategoryName,
      type: filterType,
      color: filterColor ?? theme.primary,
    });
    if (filterMonth) {
      const targetIdx = months.indexOf(filterMonth);
      if (targetIdx >= 0) {
        isUserDraggingRef.current = false;
        activeIndexRef.current = targetIdx;
        pendingFilterMonthRef.current = filterMonth;
        setSelectedMonth(filterMonth);
        pagerRef.current?.scrollToIndex({ index: targetIdx, animated: false });
      }
    }
    setScrollToTopTrigger((c) => c + 1);
  }, [filterAt, filterMonth, filterCategoryName, filterType, filterColor, months, setSelectedMonth, theme.primary]);

  useEffect(() => {
    setTxsByMonth({});
  }, [refreshKey]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const mPrev2 = shiftMonthKey(selectedMonth, -2);
      const mPrev1 = shiftMonthKey(selectedMonth, -1);
      const mNext1 = shiftMonthKey(selectedMonth, 1);
      const mNext2 = shiftMonthKey(selectedMonth, 2);

      const [tPrev2, tPrev1, tCur, tNext1, tNext2] = await Promise.all([
        getTransactions({ monthKey: mPrev2 }),
        getTransactions({ monthKey: mPrev1 }),
        getTransactions({ monthKey: selectedMonth }),
        getTransactions({ monthKey: mNext1 }),
        getTransactions({ monthKey: mNext2 }),
      ]);
      if (cancelled) return;
      setTxsByMonth((prev) => ({
        ...prev,
        [mPrev2]: tPrev2,
        [mPrev1]: tPrev1,
        [selectedMonth]: tCur,
        [mNext1]: tNext1,
        [mNext2]: tNext2,
      }));
    })();
    return () => { cancelled = true; };
  }, [selectedMonth, refreshKey]);

  useEffect(() => {
    if (pendingFilterMonthRef.current) {
      if (selectedMonth !== pendingFilterMonthRef.current) return;
      pendingFilterMonthRef.current = null;
    }
    const targetIdx = months.indexOf(selectedMonth);
    if (targetIdx < 0) return;
    if (targetIdx !== activeIndexRef.current && !isUserDraggingRef.current) {
      activeIndexRef.current = targetIdx;
      pagerRef.current?.scrollToIndex({ index: targetIdx, animated: true });
    }
  }, [selectedMonth, months]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (width <= 0) return;
      const idx = Math.round(e.nativeEvent.contentOffset.x / width);
      if (idx >= 0 && idx < months.length && idx !== activeIndexRef.current) {
        activeIndexRef.current = idx;
        setSelectedMonth(months[idx]);
      }
    },
    [width, months, setSelectedMonth],
  );

  const handleScrollBeginDrag = useCallback(() => {
    isUserDraggingRef.current = true;
  }, []);

  const handleMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      isUserDraggingRef.current = false;
      handleScroll(e);
    },
    [handleScroll],
  );

  const handlePressTx = useCallback(
    (tx: TransactionWithDetails) => openTxModal({ editing: tx }),
    [openTxModal],
  );

  const handleDuplicate = useCallback(
    async (tx: TransactionWithDetails) => {
      await duplicateTransaction(tx);
      await refreshAll();
    },
    [refreshAll],
  );

  const handleDelete = useCallback(
    async (tx: TransactionWithDetails) => {
      await removeTransaction(tx);
      await refreshAll();
    },
    [refreshAll],
  );

  const handleSwipeStart = useCallback(() => setSwipeActive(true), []);
  const handleSwipeEnd = useCallback(() => setSwipeActive(false), []);

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({ length: width, offset: width * index, index }),
    [width],
  );

  const filterMonthTxs = useCallback(
    (list: TransactionWithDetails[] | undefined) => {
      if (!list) return list;
      if (!activeFilter && typeFilter === 'all') return list;
      return list.filter((tx) => {
        if (activeFilter) {
          if (tx.type !== activeFilter.type) return false;
          const catName = tx.category_name ?? 'Chưa phân loại';
          return catName === activeFilter.categoryName;
        }
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        return true;
      });
    },
    [activeFilter, typeFilter],
  );

  const visibleCategories = useMemo(() => {
    const base = typeFilter === 'all' ? categories : categories.filter((c) => c.type === typeFilter);
    return [...base].sort((a, b) => {
      const diff = (catUsage[b.id] ?? 0) - (catUsage[a.id] ?? 0);
      if (diff !== 0) return diff;
      return (a.sort_order ?? a.id) - (b.sort_order ?? b.id);
    });
  }, [categories, typeFilter, catUsage]);

  const activeFilterTotal = useMemo(() => {
    if (!activeFilter) return 0;
    const filtered = filterMonthTxs(txsByMonth[selectedMonth]) ?? [];
    return filtered.reduce((s, t) => s + t.amount, 0);
  }, [activeFilter, filterMonthTxs, txsByMonth, selectedMonth]);

  return (
    <SafeAreaView style={{ flex: 1, minHeight: 0, backgroundColor: theme.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        <MonthSelector month={selectedMonth} onChange={setSelectedMonth} />

        {/* Dòng Sort & Lọc nhanh */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6, paddingBottom: 8, alignItems: 'center' }}
        >
          <TouchableOpacity
            onPress={() => {
              selection();
              setSortMode((m) => NEXT_SORT[m]);
            }}
            activeOpacity={0.7}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: sortMode !== 'newest' ? theme.primarySoft : theme.card,
              borderColor: sortMode !== 'newest' ? theme.primary : theme.border,
              borderWidth: 1,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 12,
            }}
          >
            <Ionicons
              name="swap-vertical-outline"
              size={14}
              color={sortMode !== 'newest' ? theme.primary : theme.textSecondary}
            />
            <Text
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: sortMode !== 'newest' ? theme.primary : theme.text,
              }}
            >
              {SORT_LABELS[sortMode]}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              selection();
              setCatPickerOpen((v) => !v);
            }}
            activeOpacity={0.7}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: activeFilter || catPickerOpen ? theme.primarySoft : theme.card,
              borderColor: activeFilter || catPickerOpen ? theme.primary : theme.border,
              borderWidth: 1,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 12,
            }}
          >
            <Ionicons
              name="funnel-outline"
              size={13}
              color={activeFilter || catPickerOpen ? theme.primary : theme.textSecondary}
            />
            <Text
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: activeFilter || catPickerOpen ? theme.primary : theme.text,
              }}
            >
              Danh mục
            </Text>
            <Ionicons
              name={catPickerOpen ? 'chevron-up' : 'chevron-down'}
              size={13}
              color={activeFilter || catPickerOpen ? theme.primary : theme.textSecondary}
            />
          </TouchableOpacity>

          {TYPE_FILTERS.map((tf) => {
            const selected = !activeFilter && typeFilter === tf.key;
            return (
              <TouchableOpacity
                key={tf.key}
                onPress={() => {
                  selection();
                  setActiveFilter(null);
                  setTypeFilter(tf.key);
                }}
                activeOpacity={0.7}
                style={{
                  backgroundColor: selected ? theme.primarySoft : theme.card,
                  borderColor: selected ? theme.primary : theme.border,
                  borderWidth: 1,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 12,
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: selected ? theme.primary : theme.textSecondary,
                  }}
                >
                  {tf.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {catPickerOpen && (
          <View
            style={{
              backgroundColor: theme.card,
              borderRadius: 16,
              padding: 8,
              marginBottom: 8,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          >
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
              {visibleCategories.map((c) => {
                const isSelected = activeFilter?.categoryName === c.name && activeFilter?.type === c.type;
                return (
                  <View key={c.id} style={{ width: '33.3333%', padding: 3 }}>
                    <TouchableOpacity
                      onPress={() => {
                        selection();
                        if (isSelected) {
                          setActiveFilter(null);
                        } else {
                          setActiveFilter({ categoryName: c.name, type: c.type, color: c.color });
                        }
                        setCatPickerOpen(false);
                      }}
                      activeOpacity={0.7}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 5,
                        paddingHorizontal: 8,
                        paddingVertical: 8,
                        borderRadius: 12,
                        backgroundColor: isSelected ? c.color + '26' : theme.cardSoft,
                        borderWidth: 1,
                        borderColor: isSelected ? c.color : theme.border,
                      }}
                    >
                      <Ionicons name={c.icon as any} size={13} color={c.color} />
                      <Text
                        style={{ fontSize: 12, fontWeight: '700', color: isSelected ? c.color : theme.text, flexShrink: 1 }}
                        numberOfLines={1}
                      >
                        {c.name}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {activeFilter && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: theme.card,
              borderRadius: 14,
              paddingHorizontal: 12,
              paddingVertical: 8,
              marginBottom: 8,
              borderWidth: 1,
              borderColor: activeFilter.color + '55',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 }}>
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: activeFilter.color,
                  marginRight: 8,
                }}
              />
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13, flexShrink: 1 }} numberOfLines={1}>
                {activeFilter.categoryName}
              </Text>
              <Text
                style={{
                  color: theme.textSecondary,
                  fontSize: 12,
                  fontWeight: '700',
                  marginLeft: 8,
                  fontVariant: ['tabular-nums'],
                }}
                numberOfLines={1}
              >
                • {formatVND(activeFilterTotal)}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setActiveFilter(null)}
              hitSlop={8}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                backgroundColor: theme.cardSoft,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 10,
              }}
            >
              <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>Bỏ lọc</Text>
              <Ionicons name="close" size={14} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>
        )}
      </View>

      <FlatList
        ref={pagerRef}
        data={months}
        keyExtractor={(m) => m}
        horizontal
        pagingEnabled
        scrollEnabled={!swipeActive}
        bounces
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={initialIndex}
        getItemLayout={getItemLayout}
        windowSize={5}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onScrollBeginDrag={handleScrollBeginDrag}
        onMomentumScrollEnd={handleMomentumEnd}
        style={{ flex: 1, minHeight: 0 }}
        contentContainerStyle={{ height: '100%' }}
        renderItem={({ item: monthKey }) => (
          <MonthHistoryPage
            width={width}
            webHeight={webPageHeight}
            txs={filterMonthTxs(txsByMonth[monthKey])}
            theme={theme}
            onPressTx={handlePressTx}
            onDuplicate={handleDuplicate}
            onDelete={handleDelete}
            onSwipeStart={handleSwipeStart}
            onSwipeEnd={handleSwipeEnd}
            isActive={monthKey === selectedMonth}
            scrollToTopTrigger={monthKey === selectedMonth ? scrollToTopTrigger : 0}
            filterCategoryName={activeFilter?.categoryName}
            sortMode={sortMode}
          />
        )}
      />
    </SafeAreaView>
  );
}
