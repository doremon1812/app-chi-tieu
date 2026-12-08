import React, { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors } from '../constants/theme';
import { TransactionWithDetails } from '../types';
import { daysInMonth, formatVND, getTodayISO } from '../utils/format';
import { selection } from '../utils/haptics';
import TransactionItem from './TransactionItem';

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
  dailyCmp: { day: number; income: number; expense: number }[];
  transactions: TransactionWithDetails[];
  theme: ThemeColors;
  onPressTx: (tx: TransactionWithDetails) => void;
  onDuplicateTx: (tx: TransactionWithDetails) => void;
  onDeleteTx: (tx: TransactionWithDetails) => void;
  onSwipeStart?: () => void;
  onSwipeEnd?: () => void;
}

const SpendingCalendar = memo(function SpendingCalendar({
  monthKey,
  dailyCmp,
  transactions,
  theme,
  onPressTx,
  onDuplicateTx,
  onDeleteTx,
  onSwipeStart,
  onSwipeEnd,
}: SpendingCalendarProps) {
  const todayISO = getTodayISO();
  const defaultSelected = todayISO.startsWith(`${monthKey}-`) ? todayISO : null;
  const [selectedDate, setSelectedDate] = useState<string | null>(defaultSelected);

  useEffect(() => {
    const today = getTodayISO();
    setSelectedDate(today.startsWith(`${monthKey}-`) ? today : null);
  }, [monthKey]);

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
    return result;
  }, [monthKey]);

  const selectedTxs = useMemo(() => {
    if (!selectedDate) return [];
    return transactions.filter((t) => t.date === selectedDate);
  }, [transactions, selectedDate]);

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

  const handlePressDay = (iso: string) => {
    selection();
    setSelectedDate((prev) => (prev === iso ? null : iso));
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
                onPress={() => handlePressDay(cell.iso!)}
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

      <View style={[styles.detailPanel, { borderTopColor: theme.border }]}>
        {!selectedDate ? (
          <Text style={[styles.hintText, { color: theme.textSecondary }]}>
            Chạm vào một ngày để xem giao dịch
          </Text>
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
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                Không có giao dịch
              </Text>
            ) : (
              <View style={styles.txList}>
                {selectedTxs.map((tx, idx) => (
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
                      onDuplicate={onDuplicateTx}
                      onDelete={onDeleteTx}
                      onSwipeStart={onSwipeStart}
                      onSwipeEnd={onSwipeEnd}
                    />
                  </View>
                ))}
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
    padding: 2,
  },
  dayCell: {
    minHeight: 56,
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
  hintText: {
    textAlign: 'center',
    fontSize: 13,
    paddingVertical: 8,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
});

export default SpendingCalendar;
