import React, { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { WalletWithBalance } from '../types';
import { WALLET_TYPE_LABEL } from '../constants/defaults';
import { formatVND } from '../utils/format';
import WalletModal from '../components/WalletModal';

export default function WalletsScreen({ onClose }: { onClose?: () => void } = {}) {
  const { wallets, refreshAll, theme } = useApp();
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState<WalletWithBalance | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const total = wallets.reduce((s, w) => s + w.balance, 0);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: Math.max(insets.top, 16), paddingBottom: insets.bottom }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 }}>
        {onClose && (
          <TouchableOpacity
            onPress={onClose}
            hitSlop={10}
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: theme.card,
              borderWidth: 1,
              borderColor: theme.border,
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 10,
            }}
          >
            <Ionicons name="chevron-back" size={20} color={theme.text} />
          </TouchableOpacity>
        )}
        <Text style={{ fontSize: 20, fontWeight: '800', color: theme.text }}>Ví của tôi</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}>
        <View
          style={{
            backgroundColor: theme.card,
            borderRadius: 24,
            padding: 18,
            borderWidth: 1,
            borderColor: theme.border,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View>
            <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '600' }}>Số dư hiện tại</Text>
            <Text style={{ fontSize: 28, fontWeight: '800', color: total < 0 ? theme.expense : theme.text, marginTop: 4 }}>
              {formatVND(total)}
            </Text>
          </View>
          <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: theme.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="wallet" size={26} color={theme.primary} />
          </View>
        </View>

        {wallets.map((w) => (
          <TouchableOpacity
            key={w.id}
            activeOpacity={0.7}
            onPress={() => { setEditing(w); setModalOpen(true); }}
            style={{
              backgroundColor: theme.card,
              borderRadius: 22,
              padding: 15,
              marginTop: 12,
              borderWidth: 1,
              borderColor: theme.border,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 16,
                backgroundColor: w.color + '22',
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 12,
              }}
            >
              <Ionicons name={w.icon as any} size={22} color={w.color} />
            </View>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={{ fontWeight: '700', fontSize: 16, color: theme.text }} numberOfLines={1}>{w.name}</Text>
              <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 2 }}>{WALLET_TYPE_LABEL[w.type]}</Text>
            </View>
            <Text style={{ fontWeight: '800', fontSize: 16, color: w.balance < 0 ? theme.expense : theme.text, marginRight: 6 }}>
              {formatVND(w.balance)}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
          </TouchableOpacity>
        ))}

        {/* Banner to Thêm ví mới nằm ngay dưới ví cuối cùng */}
        <TouchableOpacity
          onPress={() => { setEditing(null); setModalOpen(true); }}
          activeOpacity={0.75}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.primarySoft,
            borderRadius: 22,
            paddingVertical: 18,
            marginTop: 14,
            borderWidth: 1.5,
            borderStyle: 'dashed',
            borderColor: theme.primary + '66',
          }}
        >
          <Ionicons name="add-circle" size={22} color={theme.primary} style={{ marginRight: 8 }} />
          <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 16 }}>Thêm ví mới</Text>
        </TouchableOpacity>
      </ScrollView>

      <WalletModal
        visible={modalOpen}
        wallet={editing}
        onClose={() => setModalOpen(false)}
        onSaved={async () => { setModalOpen(false); await refreshAll(); }}
      />
    </View>
  );
}
