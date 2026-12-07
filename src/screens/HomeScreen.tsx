import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { MonthlySummary, TransactionWithDetails } from '../types';
import { getMonthlySummary, getTransactions } from '../db/database';
import { formatVND, getMonthKey, shiftMonthKey } from '../utils/format';
import { selection } from '../utils/haptics';
import { duplicateTransaction, removeTransaction } from '../utils/txActions';
import TransactionItem from '../components/TransactionItem';

const MASKED_AMOUNT = '•••••••• ₫';

export default function HomeScreen() {
  const { wallets, selectedMonth, setSelectedMonth, refreshKey, refreshAll, theme, themeMode, openTxModal, profile, openAccountModal, hideBalance, toggleHideBalance } = useApp();
  const navigation = useNavigation<any>();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [summary, setSummary] = useState<MonthlySummary | null>(null);
  const [prevSummary, setPrevSummary] = useState<MonthlySummary | null>(null);
  const [recentTxs, setRecentTxs] = useState<TransactionWithDetails[]>([]);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [profile.avatarUri]);

  useEffect(() => {
    const resetHome = () => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      setSelectedMonth(getMonthKey(new Date()));
    };
    const unsubFocus = navigation.addListener('focus', resetHome);
    const unsubTabPress = navigation.addListener('tabPress', resetHome);
    return () => {
      unsubFocus();
      unsubTabPress();
    };
  }, [navigation, setSelectedMonth]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [curSum, prevSum] = await Promise.all([
        getMonthlySummary(selectedMonth),
        getMonthlySummary(shiftMonthKey(selectedMonth, -1)),
      ]);
      if (cancelled) return;
      setSummary(curSum);
      setPrevSummary(prevSum);
    })();
    return () => { cancelled = true; };
  }, [selectedMonth, refreshKey]);

  useEffect(() => {
    let cancelled = false;
    getTransactions({ limit: 5 }).then((recent) => {
      if (!cancelled) setRecentTxs(recent);
    });
    return () => { cancelled = true; };
  }, [refreshKey]);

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

  const total = wallets.reduce((s, w) => s + w.balance, 0);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top']}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        {/* Top Header + Name & Avatar */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={{ fontSize: 22, fontWeight: '800', color: theme.text }}>Sổ chi tiêu</Text>
            <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>Ghi lại chi tiêu hằng ngày</Text>
          </View>
          <TouchableOpacity
            onPress={openAccountModal}
            activeOpacity={0.75}
            style={{ flexDirection: 'row', alignItems: 'center' }}
          >
            {profile.name ? (
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '700',
                  color: theme.text,
                  marginRight: 8,
                  maxWidth: 110,
                }}
                numberOfLines={1}
              >
                {profile.name}
              </Text>
            ) : null}
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: theme.primarySoft,
                borderWidth: 2,
                borderColor: theme.primary,
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                shadowColor: theme.shadow,
                shadowOpacity: themeMode === 'dark' ? 0.25 : 0.12,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 2 },
                elevation: 2,
              }}
            >
              {profile.avatarUri && !avatarLoadFailed ? (
                <Image
                  source={{ uri: profile.avatarUri }}
                  style={{ width: 44, height: 44 }}
                  resizeMode="cover"
                  onError={() => setAvatarLoadFailed(true)}
                />
              ) : (
                <Ionicons name="person" size={22} color={theme.primary} />
              )}
            </View>
          </TouchableOpacity>
        </View>

        {/* Hero Balance Card */}
        <View
          style={{
            backgroundColor: theme.heroBg,
            borderRadius: 28,
            padding: 20,
            marginBottom: 16,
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
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ color: theme.heroTextMuted, fontSize: 13, fontWeight: '600' }}>Số dư hiện tại</Text>
              <Pressable
                onPress={() => {
                  selection();
                  toggleHideBalance();
                }}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={hideBalance ? 'Hiện số dư' : 'Ẩn số dư'}
                style={({ pressed }) => ({
                  padding: 4,
                  borderRadius: 12,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Ionicons
                  name={hideBalance ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={theme.heroTextMuted}
                />
              </Pressable>
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate('Cài đặt', { openWalletsAt: Date.now() })}
              activeOpacity={0.7}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Ví của tôi"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 2,
                backgroundColor: theme.heroPillBg,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
              }}
            >
              <Text style={{ color: theme.heroText, fontSize: 12, fontWeight: '700' }}>Ví của tôi</Text>
              <Ionicons name="chevron-forward" size={14} color={theme.heroText} />
            </TouchableOpacity>
          </View>
          <Text
            style={{
              color: theme.heroText,
              fontSize: 32,
              fontWeight: '800',
              marginTop: 4,
              fontVariant: ['tabular-nums'],
            }}
          >
            {hideBalance ? MASKED_AMOUNT : formatVND(total)}
          </Text>

          <View style={{ flexDirection: 'row', marginTop: 16, gap: 10 }}>
            <Stat
              icon="arrow-down-circle"
              label="Thu"
              value={summary?.income ?? 0}
              prevValue={prevSummary?.income ?? 0}
              hidden={hideBalance}
              labelColor={themeMode === 'dark' ? '#34D399' : '#059669'}
              valueColor={theme.text}
              upColor={themeMode === 'dark' ? '#34D399' : '#059669'}
              downColor={themeMode === 'dark' ? '#FB7185' : '#DC2626'}
              mutedColor={theme.textSecondary}
              bg={themeMode === 'dark' ? 'rgba(26,34,52,0.50)' : 'rgba(255,253,249,0.94)'}
            />
            <Stat
              icon="arrow-up-circle"
              label="Chi"
              value={summary?.expense ?? 0}
              prevValue={prevSummary?.expense ?? 0}
              hidden={hideBalance}
              labelColor={themeMode === 'dark' ? '#FB7185' : '#DC2626'}
              valueColor={theme.text}
              upColor={themeMode === 'dark' ? '#FB7185' : '#DC2626'}
              downColor={themeMode === 'dark' ? '#34D399' : '#059669'}
              mutedColor={theme.textSecondary}
              bg={themeMode === 'dark' ? 'rgba(26,34,52,0.50)' : 'rgba(255,253,249,0.94)'}
            />
          </View>
        </View>

        {/* Giao dịch gần đây (xem nhanh, bấm Xem tất cả chuyển qua tab Lịch sử) */}
        <View
          style={{
            backgroundColor: theme.cardSoft,
            borderRadius: 22,
            padding: 12,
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
            <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15 }}>Giao dịch gần đây</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Lịch sử', { jumpToLatestAt: Date.now() })}
              style={{ flexDirection: 'row', alignItems: 'center' }}
            >
              <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700' }}>Xem lịch sử</Text>
              <Ionicons name="chevron-forward" size={14} color={theme.primary} />
            </TouchableOpacity>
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
            {recentTxs.length === 0 ? (
              <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                  Chưa có giao dịch nào — bấm nút + bên dưới để thêm mới
                </Text>
              </View>
            ) : (
              recentTxs.map((tx, idx) => (
                <View key={tx.id}>
                  {idx > 0 && <View style={{ height: 1, backgroundColor: theme.border, marginLeft: 56 }} />}
                  <TransactionItem
                    tx={tx}
                    onPress={() => openTxModal({ editing: tx })}
                    onDuplicate={handleDuplicate}
                    onDelete={handleDelete}
                  />
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function calcDeltaPct(curr: number, prev: number): number {
  if (prev === 0) return curr === 0 ? 0 : 100;
  return Math.round(((curr - prev) / prev) * 100);
}

function Stat({
  icon, label, value, prevValue, hidden, labelColor, valueColor, upColor, downColor, mutedColor, bg,
}: {
  icon: string;
  label: string;
  value: number;
  prevValue: number;
  hidden: boolean;
  labelColor: string;
  valueColor: string;
  upColor: string;
  downColor: string;
  mutedColor: string;
  bg: string;
}) {
  const pct = calcDeltaPct(value, prevValue);
  const trendColor = pct > 0 ? upColor : pct < 0 ? downColor : mutedColor;
  const trendPrefix = pct > 0 ? '▲ +' : pct < 0 ? '▼ ' : '';

  return (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: 16, padding: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Ionicons name={icon as any} size={14} color={labelColor} />
        <Text style={{ color: labelColor, fontSize: 12, fontWeight: '700', marginLeft: 4 }}>{label}</Text>
      </View>
      <Text
        style={{ color: valueColor, fontWeight: '800', fontSize: 15, marginTop: 4, fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {hidden ? MASKED_AMOUNT : formatVND(value)}
      </Text>
      <Text style={{ color: trendColor, fontSize: 10, fontWeight: '700', marginTop: 4, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
        {trendPrefix}{pct}% so với tháng trước
      </Text>
    </View>
  );
}
