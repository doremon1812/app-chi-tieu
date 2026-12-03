import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TransactionWithDetails } from '../types';
import { useApp } from '../context/AppContext';
import { getTypeColor } from '../constants/theme';
import { formatVND } from '../utils/format';

interface TransactionItemProps {
  tx: TransactionWithDetails;
  onPress?: () => void;
}

const TransactionItem = memo(function TransactionItem({ tx, onPress }: TransactionItemProps) {
  const { theme } = useApp();
  const typeColor = getTypeColor(theme);
  const isTransfer = tx.type === 'transfer';
  const color = tx.category_color ?? typeColor[tx.type];
  const icon = (tx.category_icon ?? (isTransfer ? 'swap-horizontal' : 'ellipsis-horizontal')) as any;
  const catName = tx.category_name ?? (isTransfer ? 'Chuyển tiền' : 'Chưa phân loại');
  const trimmedNote = tx.note?.trim() ?? '';

  const title = trimmedNote || catName;
  const baseSub = isTransfer
    ? `${tx.wallet_name} → ${tx.to_wallet_name ?? '?'}`
    : trimmedNote
      ? catName
      : tx.wallet_name;
  const subParts = [baseSub, tx.time].filter(Boolean);

  const amountColor = typeColor[tx.type];
  const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '';
  const formattedAmount = sign ? `${sign} ${formatVND(tx.amount)}` : formatVND(tx.amount);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.iconBox, { backgroundColor: color + '1E' }]}>
        <Ionicons name={icon} size={21} color={color} />
      </View>
      <View style={styles.content}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
          {subParts.join('  •  ')}
        </Text>
      </View>
      <View style={styles.right}>
        <Text style={[styles.amount, { color: amountColor }]}>
          {formattedAmount}
        </Text>
        {isTransfer && tx.fee > 0 && (
          <View style={[styles.feeBadge, { backgroundColor: theme.warning + '22' }]}>
            <Text style={[styles.feeText, { color: theme.warning }]}>Phí {formatVND(tx.fee)}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
  },
  pressed: {
    opacity: 0.65,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  content: {
    flex: 1,
    marginRight: 10,
  },
  title: {
    fontWeight: '700',
    fontSize: 15,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 3,
  },
  right: {
    alignItems: 'flex-end',
  },
  amount: {
    fontWeight: '700',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  feeBadge: {
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 3,
  },
  feeText: {
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});

export default TransactionItem;
