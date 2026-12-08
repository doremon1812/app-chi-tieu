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
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { CategoryStat, MonthComparisonStat, MonthlySummary, TransactionType, TransactionWithDetails } from '../types';
import { getTypeColor, ThemeColors } from '../constants/theme';
import { TYPE_LABEL } from '../constants/defaults';
import {
  getCategoryBreakdown,
  getDailyComparison,
  getMonthlySummary,
  getTransactions,
  getWeeklyComparison,
  getYearlyComparison,
} from '../db/database';
import { formatVND, getMonthKey, shiftMonthKey } from '../utils/format';
import { duplicateTransaction, removeTransaction } from '../utils/txActions';
import MonthSelector from '../components/MonthSelector';
import SpendingCalendar from '../components/SpendingCalendar';
import DonutChart from '../components/DonutChart';
import BarChart from '../components/BarChart';

const TYPES: TransactionType[] = ['expense', 'income', 'transfer'];
const PAST_MONTHS = 36;
const FUTURE_MONTHS = 24;

type PeriodMode = 'day' | 'week' | 'month';

function buildMonthWindow(anchorMonth: string): string[] {
  const list: string[] = [];
  for (let i = -PAST_MONTHS; i <= FUTURE_MONTHS; i++) {
    list.push(shiftMonthKey(anchorMonth, i));
  }
  return list;
}

interface ChartMonthData {
  summary: MonthlySummary | null;
  dailyCmp: { day: number; income: number; expense: number }[];
  weekly: { label: string; income: number; expense: number }[];
  yearly: MonthComparisonStat[];
  breakdown: CategoryStat[];
  transactions: TransactionWithDetails[];
}

const ChartMonthPage = memo(function ChartMonthPage({
  monthKey,
  width,
  webHeight,
  data,
  type,
  onChangeType,
  periodMode,
  onChangePeriodMode,
  theme,
  isActive,
  scrollToTopTrigger,
  onPressTx,
  onDuplicateTx,
  onDeleteTx,
  onPressCategory,
  onSwipeStart,
  onSwipeEnd,
}: {
  monthKey: string;
  width: number;
  webHeight?: number;
  data: ChartMonthData | undefined;
  type: TransactionType;
  onChangeType: (t: TransactionType) => void;
  periodMode: PeriodMode;
  onChangePeriodMode: (m: PeriodMode) => void;
  theme: ThemeColors;
  isActive: boolean;
  scrollToTopTrigger: number;
  onPressTx: (tx: TransactionWithDetails) => void;
  onDuplicateTx: (tx: TransactionWithDetails) => void;
  onDeleteTx: (tx: TransactionWithDetails) => void;
  onPressCategory: (monthKey: string, item: CategoryStat, type: TransactionType) => void;
  onSwipeStart: () => void;
  onSwipeEnd: () => void;
}) {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [isActive, scrollToTopTrigger]);

  const typeColor = getTypeColor(theme);
  const summary = data?.summary ?? null;
  const breakdown = data?.breakdown ?? [];
  const dailyCmp = data?.dailyCmp ?? [];
  const weekly = data?.weekly ?? [];
  const yearly = data?.yearly ?? [];
  const transactions = data?.transactions ?? [];

  const card = {
    backgroundColor: theme.card,
    borderRadius: 22,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: theme.border,
  };
  const title = { fontWeight: '800' as const, fontSize: 16, color: theme.text, marginBottom: 10 };
  const rate = summary && summary.income > 0 ? ((summary.income - summary.expense) / summary.income) * 100 : null;

  const comparisonGroups = periodMode === 'day'
    ? dailyCmp.map((d) => ({ label: String(d.day), values: [d.income, d.expense] }))
    : periodMode === 'week'
      ? weekly.map((w) => ({ label: w.label, values: [w.income, w.expense] }))
      : yearly.map((m) => ({ label: `T${Number(m.monthKey.slice(5))}`, values: [m.income, m.expense] }));

  const comparisonTitle = periodMode === 'day'
    ? 'Thu – Chi theo ngày'
    : periodMode === 'week'
      ? 'Thu – Chi theo tuần'
      : 'Thu – Chi theo tháng';

  return (
    <View
      style={{
        width,
        flex: 1,
        minHeight: 0,
        ...(webHeight ? { height: webHeight, maxHeight: webHeight, overflow: 'hidden' } : null),
      }}
    >
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1, minHeight: 0, ...(webHeight ? { height: webHeight } : null) }}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}
      >
        <View style={[card, { marginTop: 2 }]}>
          <Row label="Thu nhập" value={formatVND(summary?.income ?? 0)} color={theme.income} labelColor={theme.textSecondary} />
          <Row label="Chi tiêu" value={formatVND(summary?.expense ?? 0)} color={theme.expense} labelColor={theme.textSecondary} />
          <Row label="Còn lại" value={formatVND(summary?.net ?? 0, true)} color={(summary?.net ?? 0) < 0 ? theme.expense : theme.income} labelColor={theme.textSecondary} bold />
          <Row label="Tỷ lệ tiết kiệm" value={rate == null ? '—' : `${rate.toFixed(1)}%`} color={theme.text} labelColor={theme.textSecondary} />
          <Row label="Chuyển tiền (không tính thu/chi)" value={formatVND(summary?.transferVolume ?? 0)} color={theme.transfer} labelColor={theme.textSecondary} />
          {(summary?.transferFees ?? 0) > 0 && (
            <Row label="Phí chuyển tiền" value={formatVND(summary?.transferFees ?? 0)} color={theme.warning} labelColor={theme.textSecondary} />
          )}
        </View>

        <SpendingCalendar
          monthKey={monthKey}
          dailyCmp={dailyCmp}
          transactions={transactions}
          theme={theme}
          onPressTx={onPressTx}
          onDuplicateTx={onDuplicateTx}
          onDeleteTx={onDeleteTx}
          onSwipeStart={onSwipeStart}
          onSwipeEnd={onSwipeEnd}
        />

        <View
          style={{
            flexDirection: 'row',
            backgroundColor: theme.cardSoft,
            borderRadius: 16,
            padding: 4,
            marginTop: 14,
            borderWidth: 1,
            borderColor: theme.border,
          }}
        >
          {TYPES.map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => onChangeType(t)}
              style={{
                flex: 1,
                paddingVertical: 9,
                borderRadius: 12,
                alignItems: 'center',
                backgroundColor: type === t ? theme.card : 'transparent',
              }}
            >
              <Text style={{ fontWeight: '700', color: type === t ? typeColor[t] : theme.textSecondary }}>
                {TYPE_LABEL[t]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={card}>
          <Text style={title}>Cơ cấu {TYPE_LABEL[type].toLowerCase()}</Text>
          <DonutChart
            data={breakdown}
            label={TYPE_LABEL[type]}
            onPressItem={(item) => onPressCategory(monthKey, item, type)}
          />
        </View>

        <View style={card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <Text style={{ fontWeight: '800', fontSize: 15, color: theme.text, flex: 1, marginRight: 8 }} numberOfLines={1}>
              {comparisonTitle}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                backgroundColor: theme.cardSoft,
                borderRadius: 12,
                padding: 3,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              {(['day', 'week', 'month'] as PeriodMode[]).map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => onChangePeriodMode(m)}
                  style={{
                    paddingHorizontal: 9,
                    paddingVertical: 5,
                    borderRadius: 9,
                    backgroundColor: periodMode === m ? theme.card : 'transparent',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: periodMode === m ? theme.primary : theme.textSecondary,
                    }}
                  >
                    {m === 'day' ? 'Ngày' : m === 'week' ? 'Tuần' : 'Tháng'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <BarChart
            groups={comparisonGroups}
            seriesColors={[theme.income, theme.expense]}
            showEvery={periodMode === 'day' ? 5 : 1}
            legend={['Thu', 'Chi']}
          />
        </View>
      </ScrollView>
    </View>
  );
});

export default function ChartsScreen() {
  const { refreshKey, refreshAll, openTxModal, theme, chartPeriodMode: periodMode, setChartPeriodMode: setPeriodMode } = useApp();
  const navigation = useNavigation<any>();
  const { width, height } = useWindowDimensions();
  const webPageHeight = Platform.OS === 'web' ? Math.max(300, height - 68) : undefined;

  const anchorMonth = useRef(getMonthKey(new Date())).current;
  const months = useMemo(() => buildMonthWindow(anchorMonth), [anchorMonth]);
  const [chartMonth, setChartMonth] = useState(anchorMonth);
  const [type, setType] = useState<TransactionType>('expense');
  const [swipeActive, setSwipeActive] = useState(false);

  const pagerRef = useRef<FlatList<string>>(null);
  const activeIndexRef = useRef(PAST_MONTHS);
  const isUserDraggingRef = useRef(false);
  const [scrollToTopTrigger, setScrollToTopTrigger] = useState(0);
  const [cache, setCache] = useState<Record<string, ChartMonthData>>({});

  const resetToLatest = useCallback(() => {
    const latestMonth = getMonthKey(new Date());
    const latestIdx = months.indexOf(latestMonth);
    const resolvedIdx = latestIdx >= 0 ? latestIdx : PAST_MONTHS;
    const resolvedMonth = months[resolvedIdx];

    isUserDraggingRef.current = false;
    activeIndexRef.current = resolvedIdx;
    setChartMonth(resolvedMonth);
    pagerRef.current?.scrollToIndex({ index: resolvedIdx, animated: false });
    setScrollToTopTrigger((c) => c + 1);
  }, [months]);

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
    setCache({});
  }, [refreshKey]);

  const loadMonth = useCallback(async (mk: string, txType: TransactionType): Promise<ChartMonthData> => {
    const year = mk.slice(0, 4);
    const [summary, dailyCmp, weekly, yearly, breakdown, transactions] = await Promise.all([
      getMonthlySummary(mk),
      getDailyComparison(mk),
      getWeeklyComparison(mk),
      getYearlyComparison(year),
      getCategoryBreakdown(mk, txType),
      getTransactions({ monthKey: mk }),
    ]);
    return { summary, dailyCmp, weekly, yearly, breakdown, transactions };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const mPrev = shiftMonthKey(chartMonth, -1);
      const mNext = shiftMonthKey(chartMonth, 1);
      const [dPrev, dCur, dNext] = await Promise.all([
        loadMonth(mPrev, type),
        loadMonth(chartMonth, type),
        loadMonth(mNext, type),
      ]);
      if (cancelled) return;
      setCache((prev) => ({
        ...prev,
        [`${mPrev}-${type}`]: dPrev,
        [`${chartMonth}-${type}`]: dCur,
        [`${mNext}-${type}`]: dNext,
      }));
    })();
    return () => { cancelled = true; };
  }, [chartMonth, type, refreshKey, loadMonth]);

  useEffect(() => {
    const targetIdx = months.indexOf(chartMonth);
    if (targetIdx < 0) return;
    if (targetIdx !== activeIndexRef.current && !isUserDraggingRef.current) {
      activeIndexRef.current = targetIdx;
      pagerRef.current?.scrollToIndex({ index: targetIdx, animated: true });
    }
  }, [chartMonth, months]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (width <= 0) return;
      const idx = Math.round(e.nativeEvent.contentOffset.x / width);
      if (idx >= 0 && idx < months.length && idx !== activeIndexRef.current) {
        activeIndexRef.current = idx;
        setChartMonth(months[idx]);
      }
    },
    [width, months],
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

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({ length: width, offset: width * index, index }),
    [width],
  );

  const handlePressTx = useCallback(
    (tx: TransactionWithDetails) => {
      openTxModal({ editing: tx });
    },
    [openTxModal],
  );

  const handleDuplicateTx = useCallback(
    async (tx: TransactionWithDetails) => {
      await duplicateTransaction(tx);
      await refreshAll();
    },
    [refreshAll],
  );

  const handleDeleteTx = useCallback(
    async (tx: TransactionWithDetails) => {
      await removeTransaction(tx);
      await refreshAll();
    },
    [refreshAll],
  );

  const handleSwipeStart = useCallback(() => setSwipeActive(true), []);
  const handleSwipeEnd = useCallback(() => setSwipeActive(false), []);
  const handlePressCategory = useCallback(
    (mk: string, item: CategoryStat, txType: TransactionType) => {
      navigation.navigate('Lịch sử', {
        filterMonth: mk,
        filterCategoryName: item.name,
        filterType: txType,
        filterColor: item.color,
        filterAt: Date.now(),
      });
    },
    [navigation],
  );

  return (
    <SafeAreaView style={{ flex: 1, minHeight: 0, backgroundColor: theme.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        <MonthSelector month={chartMonth} onChange={setChartMonth} />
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
        initialScrollIndex={PAST_MONTHS}
        getItemLayout={getItemLayout}
        windowSize={3}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onScrollBeginDrag={handleScrollBeginDrag}
        onMomentumScrollEnd={handleMomentumEnd}
        style={{ flex: 1, minHeight: 0 }}
        contentContainerStyle={{ height: '100%' }}
        renderItem={({ item: monthKey }) => (
          <ChartMonthPage
            monthKey={monthKey}
            width={width}
            webHeight={webPageHeight}
            data={cache[`${monthKey}-${type}`]}
            type={type}
            onChangeType={setType}
            periodMode={periodMode}
            onChangePeriodMode={setPeriodMode}
            theme={theme}
            isActive={monthKey === chartMonth}
            scrollToTopTrigger={monthKey === chartMonth ? scrollToTopTrigger : 0}
            onPressTx={handlePressTx}
            onDuplicateTx={handleDuplicateTx}
            onDeleteTx={handleDeleteTx}
            onPressCategory={handlePressCategory}
            onSwipeStart={handleSwipeStart}
            onSwipeEnd={handleSwipeEnd}
          />
        )}
      />
    </SafeAreaView>
  );
}

function Row({ label, value, color, labelColor, bold }: { label: string; value: string; color: string; labelColor: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
      <Text style={{ color: labelColor }}>{label}</Text>
      <Text style={{ color, fontWeight: bold ? '800' : '700', fontVariant: ['tabular-nums'] }}>{value}</Text>
    </View>
  );
}
