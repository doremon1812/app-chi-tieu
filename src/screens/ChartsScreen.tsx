import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { CategoryStat, DailyStat, MonthComparisonStat, MonthlySummary, TransactionType } from '../types';
import { getTypeColor } from '../constants/theme';
import { TYPE_LABEL } from '../constants/defaults';
import { getCategoryBreakdown, getDailySpending, getMonthlySummary, getSixMonthComparison } from '../db/database';
import { formatVND } from '../utils/format';
import MonthSelector from '../components/MonthSelector';
import DonutChart from '../components/DonutChart';
import BarChart from '../components/BarChart';

const TYPES: TransactionType[] = ['expense', 'income', 'transfer'];

export default function ChartsScreen() {
  const { selectedMonth, setSelectedMonth, refreshKey, theme } = useApp();
  const typeColor = getTypeColor(theme);
  const [type, setType] = useState<TransactionType>('expense');
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [breakdown, setBreakdown] = useState<CategoryStat[]>([]);
  const [daily, setDaily] = useState<DailyStat[]>([]);
  const [six, setSix] = useState<MonthComparisonStat[]>([]);

  const card = {
    backgroundColor: theme.card,
    borderRadius: 22,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: theme.border,
  };
  const title = { fontWeight: '800' as const, fontSize: 16, color: theme.text, marginBottom: 10 };

  useEffect(() => {
    (async () => {
      setSummary(await getMonthlySummary(selectedMonth));
      setSix(await getSixMonthComparison(selectedMonth));
    })();
  }, [selectedMonth, refreshKey]);

  useEffect(() => {
    (async () => {
      setBreakdown(await getCategoryBreakdown(selectedMonth, type));
      setDaily(await getDailySpending(selectedMonth, type));
    })();
  }, [selectedMonth, type, refreshKey]);

  const rate = summary && summary.income > 0 ? ((summary.income - summary.expense) / summary.income) * 100 : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <Text style={{ fontSize: 26, fontWeight: '800', color: theme.text }}>Biểu đồ 📊</Text>
        <MonthSelector month={selectedMonth} onChange={setSelectedMonth} />

        <View style={card}>
          <Row label="Thu nhập" value={formatVND(summary?.income ?? 0)} color={theme.income} labelColor={theme.textSecondary} />
          <Row label="Chi tiêu" value={formatVND(summary?.expense ?? 0)} color={theme.expense} labelColor={theme.textSecondary} />
          <Row label="Còn lại" value={formatVND(summary?.net ?? 0, true)} color={(summary?.net ?? 0) < 0 ? theme.expense : theme.income} labelColor={theme.textSecondary} bold />
          <Row label="Tỷ lệ tiết kiệm" value={rate == null ? '—' : `${rate.toFixed(1)}%`} color={theme.text} labelColor={theme.textSecondary} />
          <Row label="Chuyển tiền (không tính thu/chi)" value={formatVND(summary?.transferVolume ?? 0)} color={theme.transfer} labelColor={theme.textSecondary} />
          {(summary?.transferFees ?? 0) > 0 && <Row label="Phí chuyển tiền" value={formatVND(summary?.transferFees ?? 0)} color={theme.warning} labelColor={theme.textSecondary} />}
        </View>

        <View style={{ flexDirection: 'row', backgroundColor: theme.cardSoft, borderRadius: 16, padding: 4, marginTop: 14, borderWidth: 1, borderColor: theme.border }}>
          {TYPES.map((t) => (
            <TouchableOpacity key={t} onPress={() => setType(t)} style={{ flex: 1, paddingVertical: 9, borderRadius: 12, alignItems: 'center', backgroundColor: type === t ? theme.card : 'transparent' }}>
              <Text style={{ fontWeight: '700', color: type === t ? typeColor[t] : theme.textSecondary }}>{TYPE_LABEL[t]}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={card}>
          <Text style={title}>Cơ cấu {TYPE_LABEL[type].toLowerCase()}</Text>
          <DonutChart data={breakdown} label={TYPE_LABEL[type]} />
        </View>

        <View style={card}>
          <Text style={title}>Thu – Chi 6 tháng gần nhất</Text>
          <BarChart
            groups={six.map((s) => ({ label: `T${s.monthKey.slice(5)}`, values: [s.income, s.expense] }))}
            seriesColors={[theme.income, theme.expense]}
            legend={['Thu', 'Chi']}
          />
        </View>

        <View style={card}>
          <Text style={title}>{TYPE_LABEL[type]} theo ngày</Text>
          <BarChart
            groups={daily.map((d) => ({ label: String(d.day), values: [d.total] }))}
            seriesColors={[typeColor[type]]}
            showEvery={5}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value, color, labelColor, bold }: { label: string; value: string; color: string; labelColor: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
      <Text style={{ color: labelColor }}>{label}</Text>
      <Text style={{ color, fontWeight: bold ? '800' : '700' }}>{value}</Text>
    </View>
  );
}
