import React, { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ThemeColors } from '../constants/theme';
import { TransactionWithDetails } from '../types';
import { daysInMonth, formatVND, getTodayISO } from '../utils/format';
import { selection } from '../utils/haptics';
import TransactionItem from './TransactionItem';

const MAX_COLLAPSED_TXS = 3;
// Tổng chiều cao cố định của detailPanel khi thu gọn (paddingTop 12 + header ~34 + 3 dòng ~198 + vùng bóng mờ 60 + đệm = 312)
const COLLAPSED_DETAIL_MIN_HEIGHT = 312;

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
const DOW_SHORT = ['CN', 'Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7'] as const;

const pad = (n: number) => String(n).padStart(2, '0');

export function fmtCompact(n: number): string {
  const abs = Math.abs(Math.round(n));
  if (abs < 1000) return String(abs);
  if (abs < 999500) return `${Math.round(abs / 1000)}k`;
  if (abs < 1e9) return `${(abs / 1e6).toFixed(1).replace(/\.0$/, '')}tr`;
  return `${(abs / 1e9).toFixed(1).replace(/\.0$/, '')}tỷ`;
}

function formatSelectedDayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return `${DOW_SHORT[dow]}, ${pad(d)}/${pad(m)}`;
}

export interface SpendingCalendarProps {
  monthKey: string; // 'YYYY-MM'
  isActive?: boolean;
  selectedDayNum: number | null;
  onChangeSelectedDayNum: (day: number | null) => void;
  dailyCmp: { day: number; income: number; expense: number }[];
  transactions: TransactionWithDetails[];
  theme: ThemeColors;
  onPressTx: (tx: TransactionWithDetails) => void;
}

const SpendingCalendar = memo(function SpendingCalendar({
  monthKey,
  isActive = true,
  selectedDayNum,
  onChangeSelectedDayNum,
  dailyCmp,
  transactions,
  theme,
  onPressTx,
}: SpendingCalendarProps) {
  const todayISO = getTodayISO();
  const [expanded, setExpanded] = useState(false);

  const selectedDate = useMemo(() => {
    if (selectedDayNum == null) return null;
    const clamped = Math.min(selectedDayNum, daysInMonth(monthKey));
    return `${monthKey}-${pad(clamped)}`;
  }, [monthKey, selectedDayNum]);

  useEffect(() => {
    setExpanded(false);
  }, [monthKey, selectedDayNum]);

  useEffect(() => {
    if (!isActive) setExpanded(false);
  }, [isActive]);

  const dailyMap = useMemo(() => {
    const map = new Map<number, { income: number; expense: number }>();
    for (const item of dailyCmp) {
      map.set(item.day, { income: item.income, expense: item.expense });
    }
    return map;
  }, [dailyCmp]);

  const cells = useMemo(() => {
    const [year, month] = monthKey.split('-').map(Number);
    const offset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
    const totalDays = daysInMonth(monthKey);
    const result: { key: string; day: number | null; iso: string | null }[] = [];

    for (let i = 0; i < offset; i++) {
      result.push({ key: `empty-${i}`, day: null, iso: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${monthKey}-${pad(d)}`;
      result.push({ key: iso, day: d, iso });
    }
    // Luôn đủ 6 hàng (42 ô) để độ cao khung lịch giữa các tháng bằng nhau tuyệt đối
    while (result.length < 42) {
      result.push({ key: `trail-${result.length}`, day: null, iso: null });
    }
    return result;
  }, [monthKey]);

  const selectedTxs = useMemo(() => {
    if (!selectedDate) return [];
    return transactions
      .filter((t) => t.date === selectedDate)
      .sort((a, b) => {
        const tDiff = (b.time || '').localeCompare(a.time || '');
        if (tDiff !== 0) return tDiff;
        return b.id - a.id;
      });
  }, [transactions, selectedDate]);

  const hasMoreTxs = selectedTxs.length > MAX_COLLAPSED_TXS;
  const hiddenCount = Math.max(0, selectedTxs.length - MAX_COLLAPSED_TXS);
  const visibleTxs = expanded || !hasMoreTxs ? selectedTxs : selectedTxs.slice(0, MAX_COLLAPSED_TXS);
  const peekTx = !expanded && hasMoreTxs ? selectedTxs[MAX_COLLAPSED_TXS] : null;

  const selectedTotals = useMemo(() => {
    if (!selectedDate) return { income: 0, expense: 0 };
    const dayNum = Number(selectedDate.slice(8, 10));
    const fromDaily = dailyMap.get(dayNum);
    if (fromDaily) return fromDaily;
    let income = 0;
    let expense = 0;
    for (const tx of selectedTxs) {
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    return { income, expense };
  }, [selectedDate, dailyMap, selectedTxs]);

  const handlePressDay = (day: number) => {
    selection();
    setExpanded(false);
    onChangeSelectedDayNum(selectedDayNum === day ? null : day);
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
        },
      ]}
    >
      <Text style={[styles.headerTitle, { color: theme.text }]}>Lịch chi tiêu</Text>

      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((wd) => (
          <View key={wd} style={styles.weekdayCell}>
            <Text style={[styles.weekdayText, { color: theme.textSecondary }]}>{wd}</Text>
          </View>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((cell) => {
          if (cell.day == null || cell.iso == null) {
            return <View key={cell.key} style={styles.dayCellOuter} />;
          }

          const stats = dailyMap.get(cell.day);
          const income = stats?.income ?? 0;
          const expense = stats?.expense ?? 0;
          const isToday = cell.iso === todayISO;
          const isSelected = cell.iso === selectedDate;

          return (
            <View key={cell.key} style={styles.dayCellOuter}>
              <Pressable
                onPress={() => handlePressDay(cell.day!)}
                style={({ pressed }) => [
                  styles.dayCell,
                  isToday && {
                    borderWidth: 1.5,
                    borderColor: theme.primary,
                  },
                  isSelected && {
                    backgroundColor: theme.primarySoft,
                    borderWidth: 1.5,
                    borderColor: theme.primary,
                  },
                  pressed && styles.dayCellPressed,
                ]}
              >
                <Text
                  style={[
                    styles.dayNumber,
                    { color: isSelected || isToday ? theme.primary : theme.text },
                  ]}
                >
                  {cell.day}
                </Text>
                <View style={styles.amountsWrap}>
                  {income > 0 && (
                    <Text
                      style={[styles.amountText, { color: theme.income }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                    >
                      +{fmtCompact(income)}
                    </Text>
                  )}
                  {expense > 0 && (
                    <Text
                      style={[styles.amountText, { color: theme.expense }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                    >
                      -{fmtCompact(expense)}
                    </Text>
                  )}
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>

      <View
        style={[
          styles.detailPanel,
          !expanded && styles.detailPanelCollapsed,
          { borderTopColor: theme.border },
        ]}
      >
        {!selectedDate ? (
          <View style={styles.fixedEmptyBox}>
            <Text style={[styles.hintText, { color: theme.textSecondary }]}>
              Chạm vào một ngày để xem giao dịch
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.detailHeader}>
              <Text style={[styles.detailDateText, { color: theme.text }]}>
                {formatSelectedDayLabel(selectedDate)}
              </Text>
              <View style={styles.detailTotals}>
                {selectedTotals.income > 0 && (
                  <View
                    style={[
                      styles.totalBadge,
                      { backgroundColor: theme.income + '18', borderColor: theme.income + '35' },
                    ]}
                  >
                    <Ionicons name="arrow-down-circle" size={14} color={theme.income} />
                    <Text style={[styles.detailTotalText, { color: theme.income }]}>
                      {formatVND(selectedTotals.income)}
                    </Text>
                  </View>
                )}
                {selectedTotals.expense > 0 && (
                  <View
                    style={[
                      styles.totalBadge,
                      { backgroundColor: theme.expense + '18', borderColor: theme.expense + '35' },
                    ]}
                  >
                    <Ionicons name="arrow-up-circle" size={14} color={theme.expense} />
                    <Text style={[styles.detailTotalText, { color: theme.expense }]}>
                      {formatVND(selectedTotals.expense)}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {selectedTxs.length === 0 ? (
              <View style={styles.fixedEmptyBox}>
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                  Không có giao dịch
                </Text>
              </View>
            ) : (
              <View style={styles.txList}>
                {visibleTxs.map((tx, idx) => (
                  <View
                    key={tx.id}
                    style={
                      idx > 0
                        ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }
                        : undefined
                    }
                  >
                    <TransactionItem
                      tx={tx}
                      onPress={() => onPressTx(tx)}
                    />
                  </View>
                ))}

                {peekTx && (
                  <View
                    style={[
                      styles.peekWrap,
                      { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                    ]}
                  >
                    <View pointerEvents="none" style={styles.peekItemFade}>
                      <TransactionItem tx={peekTx} onPress={() => {}} />
                    </View>
                    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                      <Svg width="100%" height="100%" preserveAspectRatio="none">
                        <Defs>
                          <LinearGradient id={`calFade-${monthKey}`} x1="0" y1="0" x2="0" y2="1">
                            <Stop offset="0" stopColor={theme.card} stopOpacity="0.18" />
                            <Stop offset="0.55" stopColor={theme.card} stopOpacity="0.82" />
                            <Stop offset="1" stopColor={theme.card} stopOpacity="1" />
                          </LinearGradient>
                        </Defs>
                        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#calFade-${monthKey})`} />
                      </Svg>
                    </View>
                    <View style={styles.expandOverlay}>
                      <Pressable
                        onPress={() => {
                          selection();
                          setExpanded(true);
                        }}
                        style={({ pressed }) => [
                          styles.expandPill,
                          {
                            backgroundColor: theme.card,
                            borderColor: theme.border,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <Text style={[styles.expandPillText, { color: theme.primary }]}>
                          Hiển thị đầy đủ (+{hiddenCount})
                        </Text>
                        <Ionicons name="chevron-down" size={14} color={theme.primary} />
                      </Pressable>
                    </View>
                  </View>
                )}

                {expanded && hasMoreTxs && (
                  <Pressable
                    onPress={() => {
                      selection();
                      setExpanded(false);
                    }}
                    style={({ pressed }) => [
                      styles.collapseBtn,
                      { borderTopColor: theme.border, opacity: pressed ? 0.7 : 1 },
                    ]}
                  >
                    <Text style={[styles.expandPillText, { color: theme.textSecondary }]}>Thu gọn</Text>
                    <Ionicons name="chevron-up" size={14} color={theme.textSecondary} />
                  </Pressable>
                )}
              </View>
            )}
          </>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
  },
  headerTitle: {
    fontWeight: '800',
    fontSize: 16,
    marginBottom: 10,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  weekdayCell: {
    width: '14.2857%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  weekdayText: {
    fontSize: 11,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellOuter: {
    width: '14.2857%',
    height: 60,
    padding: 2,
  },
  dayCell: {
    height: 56,
    borderRadius: 12,
    paddingHorizontal: 2,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'flex-start',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  dayCellPressed: {
    opacity: 0.7,
  },
  dayNumber: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  amountsWrap: {
    marginTop: 3,
    alignItems: 'center',
    width: '100%',
    gap: 1,
  },
  amountText: {
    fontSize: 9,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  detailPanel: {
    borderTopWidth: 1,
    marginTop: 10,
    paddingTop: 12,
  },
  detailPanelCollapsed: {
    minHeight: COLLAPSED_DETAIL_MIN_HEIGHT,
  },
  hintText: {
    textAlign: 'center',
    fontSize: 13,
    paddingVertical: 8,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 28,
    marginBottom: 6,
    gap: 8,
  },
  detailDateText: {
    fontSize: 14,
    fontWeight: '800',
  },
  detailTotals: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
    flexShrink: 1,
  },
  totalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  detailTotalText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 13,
    paddingVertical: 12,
  },
  txList: {
    marginTop: 2,
  },
  fixedEmptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  peekWrap: {
    height: 60,
    overflow: 'hidden',
    position: 'relative',
  },
  peekItemFade: {
    opacity: 0.45,
  },
  expandOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 6,
  },
  expandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  expandPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  collapseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 10,
    paddingBottom: 2,
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

export default SpendingCalendar;
