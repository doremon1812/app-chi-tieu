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
import MonthSelector from '../components/MonthSelector';
import SpendingCalendar from '../components/SpendingCalendar';
import SpendingMapCard from '../components/SpendingMapCard';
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

interface ScrollAnchor {
  sectionIdx: number;
  offsetInSection: number;
  rawY: number;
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
  selectedDayNum,
  onChangeSelectedDayNum,
  theme,
  isActive,
  sharedScrollAnchorRef,
  registerScrollSync,
  onPageScroll,
  onPageScrollEnd,
  onPressTx,
  onPressCategory,
}: {
  monthKey: string;
  width: number;
  webHeight?: number;
  data: ChartMonthData | undefined;
  type: TransactionType;
  onChangeType: (t: TransactionType) => void;
  periodMode: PeriodMode;
  onChangePeriodMode: (m: PeriodMode) => void;
  selectedDayNum: number | null;
  onChangeSelectedDayNum: (day: number | null) => void;
  theme: ThemeColors;
  isActive: boolean;
  sharedScrollAnchorRef: React.MutableRefObject<ScrollAnchor>;
  registerScrollSync: (monthKey: string, syncFn: ((anchor: ScrollAnchor) => void) | null) => void;
  onPageScroll: (monthKey: string, anchor: ScrollAnchor) => void;
  onPageScrollEnd: (monthKey: string) => void;
  onPressTx: (tx: TransactionWithDetails) => void;
  onPressCategory: (monthKey: string, item: CategoryStat, type: TransactionType) => void;
}) {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const sectionYsRef = useRef<number[]>([0, 0, 0, 0, 0]);
  const localScrollYRef = useRef(0);
  const isVerticalScrollingRef = useRef(false);
  const programmaticScrollRef = useRef(false);
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingContentSyncRef = useRef(true);
  const prevHasDataRef = useRef(Boolean(data));

  const resolveTargetY = useCallback((anchor: ScrollAnchor): number => {
    if (anchor.rawY <= 2) return 0;
    const secY = sectionYsRef.current[anchor.sectionIdx];
    if (anchor.sectionIdx === 0) {
      return Math.max(0, anchor.rawY);
    }
    if (typeof secY === 'number' && secY > 0) {
      return Math.max(0, secY + anchor.offsetInSection);
    }
    return Math.max(0, anchor.rawY);
  }, []);

  const applyScrollAnchor = useCallback(
    (anchor: ScrollAnchor) => {
      const node = scrollRef.current;
      if (!node || isVerticalScrollingRef.current) return;
      const targetY = resolveTargetY(anchor);
      if (Math.abs(localScrollYRef.current - targetY) < 1) return;
      programmaticScrollRef.current = true;
      localScrollYRef.current = targetY;
      node.scrollTo({ y: targetY, animated: false });
      if (programmaticTimerRef.current) clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = setTimeout(() => {
        programmaticScrollRef.current = false;
        programmaticTimerRef.current = null;
      }, 150);
    },
    [resolveTargetY],
  );

  useEffect(() => {
    registerScrollSync(monthKey, applyScrollAnchor);
    applyScrollAnchor(sharedScrollAnchorRef.current);
    return () => {
      registerScrollSync(monthKey, null);
      if (programmaticTimerRef.current) {
        clearTimeout(programmaticTimerRef.current);
        programmaticTimerRef.current = null;
      }
    };
  }, [monthKey, registerScrollSync, applyScrollAnchor, sharedScrollAnchorRef]);

  useEffect(() => {
    if (isActive) {
      pendingContentSyncRef.current = true;
      applyScrollAnchor(sharedScrollAnchorRef.current);
    }
  }, [isActive, applyScrollAnchor, sharedScrollAnchorRef]);

  useEffect(() => {
    const hasData = Boolean(data);
    if (!prevHasDataRef.current && hasData) {
      pendingContentSyncRef.current = true;
    }
    prevHasDataRef.current = hasData;
  }, [data]);

  const handlePageScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = Math.max(0, e.nativeEvent.contentOffset.y);
      localScrollYRef.current = y;
      if (!programmaticScrollRef.current) {
        pendingContentSyncRef.current = false;
        const ys = sectionYsRef.current;
        let sectionIdx = 0;
        for (let i = ys.length - 1; i >= 1; i--) {
          if (ys[i] > 0 && y >= ys[i] - 8) {
            sectionIdx = i;
            break;
          }
        }
        const baseSecY = sectionIdx === 0 ? 0 : ys[sectionIdx];
        onPageScroll(monthKey, {
          sectionIdx,
          offsetInSection: y - baseSecY,
          rawY: y,
        });
      }
    },
    [monthKey, onPageScroll],
  );

  const handleVerticalDragStart = useCallback(() => {
    isVerticalScrollingRef.current = true;
    pendingContentSyncRef.current = false;
    programmaticScrollRef.current = false;
    if (programmaticTimerRef.current) {
      clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = null;
    }
  }, []);

  const handleVerticalScrollEnd = useCallback(() => {
    isVerticalScrollingRef.current = false;
    onPageScrollEnd(monthKey);
  }, [monthKey, onPageScrollEnd]);

  const handleSectionLayout = useCallback(
    (idx: number, y: number) => {
      sectionYsRef.current[idx] = y;
      if (isVerticalScrollingRef.current) return;
      if (!isActive || pendingContentSyncRef.current) {
        applyScrollAnchor(sharedScrollAnchorRef.current);
      }
    },
    [isActive, applyScrollAnchor, sharedScrollAnchorRef],
  );

  const handleContentSizeChange = useCallback(() => {
    if (isVerticalScrollingRef.current) return;
    if (!isActive) {
      applyScrollAnchor(sharedScrollAnchorRef.current);
      return;
    }
    if (pendingContentSyncRef.current) {
      applyScrollAnchor(sharedScrollAnchorRef.current);
      if (data) {
        pendingContentSyncRef.current = false;
      }
    }
  }, [isActive, data, sharedScrollAnchorRef, applyScrollAnchor]);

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
        scrollEventThrottle={16}
        onScroll={handlePageScroll}
        onScrollBeginDrag={handleVerticalDragStart}
        onScrollEndDrag={handleVerticalScrollEnd}
        onMomentumScrollBegin={handleVerticalDragStart}
        onMomentumScrollEnd={handleVerticalScrollEnd}
        onContentSizeChange={handleContentSizeChange}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}
      >
        <View
          style={[card, { marginTop: 2 }]}
          onLayout={(e) => handleSectionLayout(0, e.nativeEvent.layout.y)}
        >
          <Row label="Thu nhập" value={formatVND(summary?.income ?? 0)} color={theme.income} labelColor={theme.textSecondary} />
          <Row label="Chi tiêu" value={formatVND(summary?.expense ?? 0)} color={theme.expense} labelColor={theme.textSecondary} />
          <Row label="Còn lại" value={formatVND(summary?.net ?? 0, true)} color={(summary?.net ?? 0) < 0 ? theme.expense : theme.income} labelColor={theme.textSecondary} bold />
          <Row label="Tỷ lệ tiết kiệm" value={rate == null ? '—' : `${rate.toFixed(1)}%`} color={theme.text} labelColor={theme.textSecondary} />
          <Row label="Chuyển tiền (không tính thu/chi)" value={formatVND(summary?.transferVolume ?? 0)} color={theme.transfer} labelColor={theme.textSecondary} />
          {(summary?.transferFees ?? 0) > 0 && (
            <Row label="Phí chuyển tiền" value={formatVND(summary?.transferFees ?? 0)} color={theme.warning} labelColor={theme.textSecondary} />
          )}
        </View>

        <View onLayout={(e) => handleSectionLayout(1, e.nativeEvent.layout.y)}>
          <SpendingCalendar
            monthKey={monthKey}
            isActive={isActive}
            selectedDayNum={selectedDayNum}
            onChangeSelectedDayNum={onChangeSelectedDayNum}
            dailyCmp={dailyCmp}
            transactions={transactions}
            theme={theme}
            onPressTx={onPressTx}
          />
        </View>

        <View onLayout={(e) => handleSectionLayout(2, e.nativeEvent.layout.y)}>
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
              resetKey={`${monthKey}-${type}`}
              isActive={isActive}
              onPressItem={(item) => onPressCategory(monthKey, item, type)}
            />
          </View>
        </View>

        <View style={card} onLayout={(e) => handleSectionLayout(3, e.nativeEvent.layout.y)}>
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

        <View onLayout={(e) => handleSectionLayout(4, e.nativeEvent.layout.y)}>
          <SpendingMapCard
            monthKey={monthKey}
            transactions={transactions}
            theme={theme}
            onPressTx={onPressTx}
          />
        </View>
      </ScrollView>
    </View>
  );
});

export default function ChartsScreen() {
  const { refreshKey, openTxModal, theme, chartPeriodMode: periodMode, setChartPeriodMode: setPeriodMode } = useApp();
  const navigation = useNavigation<any>();
  const { width, height } = useWindowDimensions();
  const webPageHeight = Platform.OS === 'web' ? Math.max(300, height - 68) : undefined;

  const anchorMonth = useRef(getMonthKey(new Date())).current;
  const months = useMemo(() => buildMonthWindow(anchorMonth), [anchorMonth]);
  const [chartMonth, setChartMonth] = useState(anchorMonth);
  const [type, setType] = useState<TransactionType>('expense');
  const [selectedDayNum, setSelectedDayNum] = useState<number | null>(() => new Date().getDate());

  const pagerRef = useRef<FlatList<string>>(null);
  const activeIndexRef = useRef(PAST_MONTHS);
  const activeMonthRef = useRef(anchorMonth);
  const isUserDraggingRef = useRef(false);
  const sharedScrollAnchorRef = useRef<ScrollAnchor>({ sectionIdx: 0, offsetInSection: 0, rawY: 0 });
  const scrollSyncMapRef = useRef<Map<string, (anchor: ScrollAnchor) => void>>(new Map());
  const [cache, setCache] = useState<Record<string, ChartMonthData>>({});

  const registerScrollSync = useCallback((monthKey: string, syncFn: ((anchor: ScrollAnchor) => void) | null) => {
    if (syncFn) {
      scrollSyncMapRef.current.set(monthKey, syncFn);
    } else {
      scrollSyncMapRef.current.delete(monthKey);
    }
  }, []);

  const syncAroundMonth = useCallback((centerMonth: string, includeCenter: boolean) => {
    const anchor = sharedScrollAnchorRef.current;
    const prev = shiftMonthKey(centerMonth, -1);
    const next = shiftMonthKey(centerMonth, 1);
    scrollSyncMapRef.current.get(prev)?.(anchor);
    if (includeCenter) {
      scrollSyncMapRef.current.get(centerMonth)?.(anchor);
    }
    scrollSyncMapRef.current.get(next)?.(anchor);
  }, []);

  const handlePageScroll = useCallback((monthKey: string, anchor: ScrollAnchor) => {
    if (monthKey === activeMonthRef.current) {
      sharedScrollAnchorRef.current = anchor;
    }
  }, []);

  const handlePageScrollEnd = useCallback(
    (monthKey: string) => {
      if (monthKey === activeMonthRef.current) {
        syncAroundMonth(monthKey, false);
      }
    },
    [syncAroundMonth],
  );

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
    activeMonthRef.current = chartMonth;
    syncAroundMonth(chartMonth, true);
    const targetIdx = months.indexOf(chartMonth);
    if (targetIdx < 0) return;
    if (targetIdx !== activeIndexRef.current && !isUserDraggingRef.current) {
      activeIndexRef.current = targetIdx;
      pagerRef.current?.scrollToIndex({ index: targetIdx, animated: true });
    }
  }, [chartMonth, months, syncAroundMonth]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (width <= 0 || !isUserDraggingRef.current) return;
      const idx = Math.round(e.nativeEvent.contentOffset.x / width);
      if (idx >= 0 && idx < months.length && idx !== activeIndexRef.current) {
        activeIndexRef.current = idx;
        const nextMonth = months[idx];
        activeMonthRef.current = nextMonth;
        setChartMonth(nextMonth);
      }
    },
    [width, months],
  );

  const handleScrollBeginDrag = useCallback(() => {
    isUserDraggingRef.current = true;
    syncAroundMonth(activeMonthRef.current, false);
  }, [syncAroundMonth]);

  const handleMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (width > 0) {
        const idx = Math.round(e.nativeEvent.contentOffset.x / width);
        if (idx >= 0 && idx < months.length && idx !== activeIndexRef.current) {
          activeIndexRef.current = idx;
          const nextMonth = months[idx];
          activeMonthRef.current = nextMonth;
          setChartMonth(nextMonth);
        }
      }
      isUserDraggingRef.current = false;
      syncAroundMonth(activeMonthRef.current, false);
    },
    [width, months, syncAroundMonth],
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
            selectedDayNum={selectedDayNum}
            onChangeSelectedDayNum={setSelectedDayNum}
            theme={theme}
            isActive={monthKey === chartMonth}
            sharedScrollAnchorRef={sharedScrollAnchorRef}
            registerScrollSync={registerScrollSync}
            onPageScroll={handlePageScroll}
            onPageScrollEnd={handlePageScrollEnd}
            onPressTx={handlePressTx}
            onPressCategory={handlePressCategory}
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
