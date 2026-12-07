import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { TransactionWithDetails } from '../types';
import { ThemeColors } from '../constants/theme';
import { getTransactions } from '../db/database';
import { formatDateSectionHeader, getMonthKey, shiftMonthKey } from '../utils/format';
import { duplicateTransaction, removeTransaction } from '../utils/txActions';
import MonthSelector from '../components/MonthSelector';
import TransactionItem from '../components/TransactionItem';

interface DayGroup {
  date: string;
  items: TransactionWithDetails[];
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
}) {
  const listRef = useRef<FlatList<DayGroup>>(null);

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [isActive, scrollToTopTrigger]);

  const dayGroups = useMemo<DayGroup[]>(() => {
    if (!txs || txs.length === 0) return [];
    const m = new Map<string, TransactionWithDetails[]>();
    txs.forEach((t) => m.set(t.date, [...(m.get(t.date) ?? []), t]));
    return Array.from(m.entries()).map(([date, items]) => ({ date, items }));
  }, [txs]);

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
              Chưa có giao dịch trong tháng này
            </Text>
            <Text style={{ textAlign: 'center', color: theme.textSecondary, fontSize: 13, marginTop: 4 }}>
              Bấm nút + ở giữa bên dưới để ghi chép, hoặc vuốt ngang để xem tháng khác
            </Text>
          </View>
        }
        renderItem={({ item: group }) => {
          const { primary, secondary } = formatDateSectionHeader(group.date);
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
  const { selectedMonth, setSelectedMonth, refreshKey, refreshAll, theme, openTxModal } = useApp();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const jumpToLatestAt: number | undefined = route.params?.jumpToLatestAt;
  const { width, height } = useWindowDimensions();
  const webPageHeight = Platform.OS === 'web' ? Math.max(300, height - 68) : undefined;

  const anchorMonth = useRef(getMonthKey(new Date())).current;
  const months = useMemo(() => buildMonthWindow(anchorMonth), [anchorMonth]);
  const initialIndex = useMemo(() => {
    const latestIdx = months.indexOf(getMonthKey(new Date()));
    return latestIdx >= 0 ? latestIdx : PAST_MONTHS;
  }, [months]);

  const pagerRef = useRef<FlatList<string>>(null);
  const activeIndexRef = useRef(initialIndex);
  const isUserDraggingRef = useRef(false);
  const lastJumpRef = useRef<number | null>(null);
  const lastResetAtRef = useRef(0);
  const [scrollToTopTrigger, setScrollToTopTrigger] = useState(0);
  const [swipeActive, setSwipeActive] = useState(false);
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
      resetToLatest();
    });
    const unsubTabPress = navigation.addListener('tabPress', () => {
      if (navigation.isFocused()) {
        resetToLatest();
      }
    });
    return () => {
      unsubFocus();
      unsubTabPress();
    };
  }, [navigation, resetToLatest]);

  useEffect(() => {
    if (!jumpToLatestAt || jumpToLatestAt === lastJumpRef.current) return;
    lastJumpRef.current = jumpToLatestAt;
    resetToLatest();
  }, [jumpToLatestAt, resetToLatest]);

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

  return (
    <SafeAreaView style={{ flex: 1, minHeight: 0, backgroundColor: theme.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        <MonthSelector month={selectedMonth} onChange={setSelectedMonth} />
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
            txs={txsByMonth[monthKey]}
            theme={theme}
            onPressTx={handlePressTx}
            onDuplicate={handleDuplicate}
            onDelete={handleDelete}
            onSwipeStart={handleSwipeStart}
            onSwipeEnd={handleSwipeEnd}
            isActive={monthKey === selectedMonth}
            scrollToTopTrigger={monthKey === selectedMonth ? scrollToTopTrigger : 0}
          />
        )}
      />
    </SafeAreaView>
  );
}
