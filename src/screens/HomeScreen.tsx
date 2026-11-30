import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, SectionList, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { MonthlySummary, TransactionWithDetails } from '../types';
import { getMonthlySummary, getTransactions } from '../db/database';
import { formatDateHeader, formatVND } from '../utils/format';
import MonthSelector from '../components/MonthSelector';
import TransactionItem from '../components/TransactionItem';

export default function HomeScreen() {
  const { wallets, selectedMonth, setSelectedMonth, refreshKey, openTxModal, theme, themeMode, toggleTheme } = useApp();
  const tabBarHeight = useBottomTabBarHeight();
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [txs, setTxs] = useState<TransactionWithDetails[]>([]);

  useEffect(() => {
    (async () => {
      setSummary(await getMonthlySummary(selectedMonth));
      setTxs(await getTransactions({ monthKey: selectedMonth }));
    })();
  }, [selectedMonth, refreshKey]);

  const total = wallets.reduce((s, w) => s + w.balance, 0);
  const sections = useMemo(() => {
    const m = new Map<string, TransactionWithDetails[]>();
    txs.forEach((t) => m.set(t.date, [...(m.get(t.date) ?? []), t]));
    return Array.from(m.entries()).map(([date, data]) => ({ title: date, data }));
  }, [txs]);

  const header = (
    <View>
      {/* Top Cute HUD Greeting + Theme Toggle */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <View>
          <Text style={{ fontSize: 22, fontWeight: '800', color: theme.text }}>Sổ Chi Tiêu ✨</Text>
          <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>Ghi chép vui vẻ mỗi ngày</Text>
        </View>
        <TouchableOpacity
          onPress={toggleTheme}
          activeOpacity={0.75}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: theme.card,
            borderWidth: 1,
            borderColor: theme.border,
            borderRadius: 20,
            paddingHorizontal: 12,
            paddingVertical: 8,
            shadowColor: theme.shadow,
            shadowOpacity: themeMode === 'dark' ? 0.25 : 0.1,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 2 },
            elevation: 2,
          }}
        >
          <Ionicons
            name={themeMode === 'dark' ? 'moon' : 'sunny'}
            size={16}
            color={themeMode === 'dark' ? '#FBBF24' : theme.primary}
          />
          <Text style={{ marginLeft: 6, fontSize: 12, fontWeight: '700', color: theme.text }}>
            {themeMode === 'dark' ? 'Tối' : 'Sáng'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Cute Hero Balance Card */}
      <View
        style={{
          backgroundColor: theme.heroBg,
          borderRadius: 28,
          padding: 20,
          marginBottom: 14,
          borderWidth: 1,
          borderColor: theme.heroBorder,
          overflow: 'hidden',
          shadowColor: theme.shadow,
          shadowOpacity: themeMode === 'dark' ? 0.35 : 0.22,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        }}
      >
        {/* Decorative bubbles */}
        <View
          style={{
            position: 'absolute',
            top: -34,
            right: -24,
            width: 120,
            height: 120,
            borderRadius: 60,
            backgroundColor: theme.heroBubble,
          }}
        />
        <View
          style={{
            position: 'absolute',
            bottom: -42,
            left: -26,
            width: 100,
            height: 100,
            borderRadius: 50,
            backgroundColor: theme.heroBubble,
          }}
        />

        <Text style={{ color: '#ffffffcc', fontSize: 13, fontWeight: '600' }}>Tổng số dư của bạn</Text>
        <Text style={{ color: '#fff', fontSize: 32, fontWeight: '800', marginTop: 4 }}>{formatVND(total)}</Text>

        <View style={{ flexDirection: 'row', marginTop: 16, gap: 8 }}>
          <Stat icon="arrow-down-circle" label="Thu" value={summary?.income ?? 0} bg={theme.heroStatBg} />
          <Stat icon="arrow-up-circle" label="Chi" value={summary?.expense ?? 0} bg={theme.heroStatBg} />
          <Stat icon="sparkles" label="Còn lại" value={summary?.net ?? 0} signed bg={theme.heroStatBg} />
        </View>
      </View>

      {/* Cute Wallet Cards Carousel */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
        {wallets.map((w) => (
          <View
            key={w.id}
            style={{
              backgroundColor: theme.card,
              borderRadius: 20,
              padding: 13,
              marginRight: 10,
              minWidth: 148,
              borderWidth: 1,
              borderColor: theme.border,
              shadowColor: theme.shadow,
              shadowOpacity: themeMode === 'dark' ? 0.2 : 0.08,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 3 },
              elevation: 2,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 12,
                  backgroundColor: w.color + '22',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={w.icon as any} size={16} color={w.color} />
              </View>
              <Text style={{ marginLeft: 8, color: theme.textSecondary, fontSize: 12, fontWeight: '600', flex: 1 }} numberOfLines={1}>
                {w.name}
              </Text>
            </View>
            <Text style={{ color: w.balance < 0 ? theme.expense : theme.text, fontWeight: '800', fontSize: 16, marginTop: 10 }}>
              {formatVND(w.balance)}
            </Text>
          </View>
        ))}
      </ScrollView>

      <MonthSelector month={selectedMonth} onChange={setSelectedMonth} />
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top']}>
      <SectionList
        sections={sections}
        keyExtractor={(t) => String(t.id)}
        contentContainerStyle={{ padding: 16, paddingBottom: tabBarHeight + 92 }}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View
            style={{
              backgroundColor: theme.card,
              borderRadius: 24,
              borderWidth: 1,
              borderColor: theme.border,
              padding: 28,
              alignItems: 'center',
              marginTop: 12,
            }}
          >
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 20,
                backgroundColor: theme.primarySoft,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
              }}
            >
              <Ionicons name="sparkles" size={26} color={theme.primary} />
            </View>
            <Text style={{ textAlign: 'center', color: theme.text, fontWeight: '700', fontSize: 15 }}>
              Tháng này chưa có giao dịch nào nè~
            </Text>
            <Text style={{ textAlign: 'center', color: theme.textSecondary, fontSize: 13, marginTop: 4 }}>
              Bấm nút + bên dưới để ghi chép nha!
            </Text>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14, marginBottom: 6 }}>
            <View style={{ backgroundColor: theme.cardSoft, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 }}>
              <Text style={{ color: theme.textSecondary, fontWeight: '700', fontSize: 12 }}>
                {formatDateHeader(section.title)}
              </Text>
            </View>
          </View>
        )}
        renderItem={({ item, index, section }) => {
          const isFirst = index === 0;
          const isLast = index === section.data.length - 1;
          return (
            <View
              style={{
                backgroundColor: theme.card,
                paddingHorizontal: 14,
                borderLeftWidth: 1,
                borderRightWidth: 1,
                borderTopWidth: isFirst ? 1 : 0,
                borderBottomWidth: 1,
                borderColor: theme.border,
                borderTopLeftRadius: isFirst ? 20 : 0,
                borderTopRightRadius: isFirst ? 20 : 0,
                borderBottomLeftRadius: isLast ? 20 : 0,
                borderBottomRightRadius: isLast ? 20 : 0,
              }}
            >
              <TransactionItem tx={item} onPress={() => openTxModal({ editing: item })} />
            </View>
          );
        }}
        stickySectionHeadersEnabled={false}
      />

      {/* Cute Squircle Floating Action Button */}
      <TouchableOpacity
        onPress={() => openTxModal()}
        activeOpacity={0.85}
        style={{
          position: 'absolute',
          right: 20,
          bottom: tabBarHeight + 16,
          width: 60,
          height: 60,
          borderRadius: 22,
          backgroundColor: theme.primary,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: theme.shadow,
          shadowOpacity: 0.35,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 5 },
          elevation: 7,
        }}
      >
        <Ionicons name="add" size={32} color="#fff" />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

function Stat({ icon, label, value, signed, bg }: { icon: string; label: string; value: number; signed?: boolean; bg: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: 16, padding: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Ionicons name={icon as any} size={13} color="#ffffffdd" />
        <Text style={{ color: '#ffffffdd', fontSize: 11, fontWeight: '600', marginLeft: 4 }}>{label}</Text>
      </View>
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13, marginTop: 4 }} numberOfLines={1} adjustsFontSizeToFit>
        {formatVND(value, signed)}
      </Text>
    </View>
  );
}
