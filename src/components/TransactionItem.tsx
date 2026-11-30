import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TransactionWithDetails } from '../types';
import { useApp } from '../context/AppContext';
import { getTypeColor } from '../constants/theme';
import { formatVND } from '../utils/format';

export default function TransactionItem({ tx, onPress }: { tx: TransactionWithDetails; onPress?: () => void }) {
  const { theme } = useApp();
  const typeColor = getTypeColor(theme);
  const isTransfer = tx.type === 'transfer';
  const color = tx.category_color ?? typeColor[tx.type];
  const icon = (tx.category_icon ?? (isTransfer ? 'swap-horizontal' : 'ellipsis-horizontal')) as any;
  const title = tx.category_name ?? (isTransfer ? 'Chuyển tiền' : 'Chưa phân loại');
  const sub = isTransfer ? `${tx.wallet_name} → ${tx.to_wallet_name ?? '?'}` : tx.wallet_name;
  const amountColor = typeColor[tx.type];
  const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '';

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.65}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 15,
          backgroundColor: color + '22',
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: 12,
        }}
      >
        <Ionicons name={icon} size={20} color={color} />
      </View>
      <View style={{ flex: 1, marginRight: 8 }}>
        <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }} numberOfLines={1}>{title}</Text>
        <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
          {tx.time ? `${tx.time} · ` : ''}{sub}{tx.note ? ` · ${tx.note}` : ''}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ color: amountColor, fontWeight: '800', fontSize: 15 }}>{sign}{formatVND(tx.amount)}</Text>
        {isTransfer && tx.fee > 0 && (
          <View style={{ backgroundColor: theme.warning + '22', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, marginTop: 3 }}>
            <Text style={{ color: theme.warning, fontSize: 10, fontWeight: '700' }}>Phí {formatVND(tx.fee)}</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}
