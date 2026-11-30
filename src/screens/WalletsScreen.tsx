import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { TransactionWithDetails, WalletWithBalance } from '../types';
import { WALLET_TYPE_LABEL } from '../constants/defaults';
import { getTransactions } from '../db/database';
import { formatVND } from '../utils/format';
import WalletModal from '../components/WalletModal';
import TransactionItem from '../components/TransactionItem';

export default function WalletsScreen() {
  const { wallets, refreshKey, refreshAll, openTxModal, theme } = useApp();
  const [editing, setEditing] = useState<WalletWithBalance | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [history, setHistory] = useState<TransactionWithDetails[]>([]);

  useEffect(() => {
    if (selected == null) { setHistory([]); return; }
    getTransactions({ walletId: selected, limit: 50 }).then(setHistory);
  }, [selected, refreshKey]);

  const total = wallets.reduce((s, w) => s + w.balance, 0);
  const selectedWallet = wallets.find((w) => w.id === selected);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 26, fontWeight: '800', color: theme.text }}>Ví của bạn 👛</Text>
          <TouchableOpacity
            onPress={() => { setEditing(null); setModalOpen(true); }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: theme.primarySoft,
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 18,
            }}
          >
            <Ionicons name="add-circle" size={18} color={theme.primary} />
            <Text style={{ color: theme.primary, fontWeight: '700', marginLeft: 5, fontSize: 13 }}>Thêm ví</Text>
          </TouchableOpacity>
        </View>

        <View
          style={{
            backgroundColor: theme.card,
            borderRadius: 24,
            padding: 18,
            marginTop: 14,
            borderWidth: 1,
            borderColor: theme.border,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View>
            <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '600' }}>Tổng tài sản</Text>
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
            activeOpacity={0.75}
            onPress={() => setSelected(selected === w.id ? null : w.id)}
            style={{
              backgroundColor: theme.card,
              borderRadius: 22,
              padding: 15,
              marginTop: 12,
              borderWidth: selected === w.id ? 2 : 1,
              borderColor: selected === w.id ? w.color : theme.border,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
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
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', fontSize: 16, color: theme.text }}>{w.name}</Text>
                <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 2 }}>{WALLET_TYPE_LABEL[w.type]}</Text>
              </View>
              <Text style={{ fontWeight: '800', fontSize: 16, color: w.balance < 0 ? theme.expense : theme.text }}>{formatVND(w.balance)}</Text>
            </View>
            <View style={{ flexDirection: 'row', marginTop: 12, gap: 10 }}>
              <TouchableOpacity
                onPress={() => openTxModal({ type: 'transfer' })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: theme.transfer + '1A',
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 14,
                }}
              >
                <Ionicons name="swap-horizontal" size={15} color={theme.transfer} />
                <Text style={{ color: theme.transfer, marginLeft: 5, fontWeight: '700', fontSize: 12 }}>Chuyển tiền</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { setEditing(w); setModalOpen(true); }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: theme.primarySoft,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 14,
                }}
              >
                <Ionicons name="create-outline" size={15} color={theme.primary} />
                <Text style={{ color: theme.primary, marginLeft: 5, fontWeight: '700', fontSize: 12 }}>Sửa</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        ))}

        {selectedWallet && (
          <View style={{ marginTop: 20 }}>
            <Text style={{ fontWeight: '800', fontSize: 16, color: theme.text, marginBottom: 8 }}>Lịch sử: {selectedWallet.name}</Text>
            <View style={{ backgroundColor: theme.card, borderRadius: 20, paddingHorizontal: 14, borderWidth: 1, borderColor: theme.border }}>
              {history.length === 0 ? (
                <Text style={{ color: theme.textSecondary, padding: 18, textAlign: 'center' }}>Chưa có giao dịch ✨</Text>
              ) : (
                history.map((t, idx) => (
                  <View key={t.id} style={{ borderBottomWidth: idx < history.length - 1 ? 1 : 0, borderBottomColor: theme.border }}>
                    <TransactionItem tx={t} onPress={() => openTxModal({ editing: t })} />
                  </View>
                ))
              )}
            </View>
          </View>
        )}
      </ScrollView>

      <WalletModal
        visible={modalOpen}
        wallet={editing}
        onClose={() => setModalOpen(false)}
        onSaved={async () => { setModalOpen(false); setSelected(null); await refreshAll(); }}
      />
    </SafeAreaView>
  );
}
