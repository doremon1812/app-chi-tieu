import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { WalletType, WalletWithBalance } from '../types';
import { useApp } from '../context/AppContext';
import { colorPalette } from '../constants/theme';
import { WALLET_TYPE_ICON, WALLET_TYPE_LABEL } from '../constants/defaults';
import { createWallet, deleteWallet, updateWallet } from '../db/database';
import { formatVND, parseAmountInput } from '../utils/format';
import KeyboardDoneButton from './KeyboardDoneButton';

interface Props {
  visible: boolean;
  wallet: WalletWithBalance | null;
  onClose: () => void;
  onSaved: () => void;
}

const WTYPES = Object.keys(WALLET_TYPE_LABEL) as WalletType[];
const WALLET_ICONS = ['wallet', 'cash', 'card', 'phone-portrait', 'business', 'save'];

export default function WalletModal({ visible, wallet, onClose, onSaved }: Props) {
  const { theme } = useApp();
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>('cash');
  const [balanceText, setBalanceText] = useState('');
  const [negative, setNegative] = useState(false);
  const [color, setColor] = useState(colorPalette[0]);
  const [icon, setIcon] = useState('wallet');
  const [saving, setSaving] = useState(false);

  const label = { color: theme.textSecondary, fontSize: 12, marginTop: 14, marginBottom: 6, fontWeight: '700' as const };
  const input = {
    backgroundColor: theme.card, borderRadius: 14, padding: 13, fontSize: 16,
    color: theme.text, borderWidth: 1, borderColor: theme.border,
  };

  useEffect(() => {
    if (!visible) return;
    setSaving(false);
    if (wallet) {
      const initBal = Number(wallet.initial_balance) || 0;
      const absBal = Math.round(Math.abs(initBal));
      setName(wallet.name);
      setType(wallet.type);
      setBalanceText(absBal > 0 ? String(absBal) : '');
      setNegative(initBal < 0);
      setColor(wallet.color);
      setIcon(wallet.icon);
    } else {
      setName('');
      setType('cash');
      setBalanceText('');
      setNegative(false);
      setColor(colorPalette[0]);
      setIcon('wallet');
    }
  }, [visible, wallet]);

  const save = async () => {
    if (saving) return;
    if (!name.trim()) return Alert.alert('Thiếu tên', 'Vui lòng nhập tên ví.');
    const rawBal = parseAmountInput(balanceText);
    const bal = rawBal === 0 ? 0 : rawBal * (negative ? -1 : 1);
    setSaving(true);
    try {
      if (wallet) await updateWallet({ id: wallet.id, name: name.trim(), type, initial_balance: bal, color, icon });
      else await createWallet({ name: name.trim(), type, initial_balance: bal, color, icon });
      onSaved();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.message ?? String(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!wallet) return;
    Alert.alert('Xóa ví', 'Ví có giao dịch sẽ được lưu trữ (ẩn), ví trống sẽ bị xóa hẳn.', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa', style: 'destructive',
        onPress: async () => {
          await deleteWallet(wallet.id);
          onSaved();
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: theme.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 56 : 0}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }}>
          <TouchableOpacity onPress={onClose} style={{ backgroundColor: theme.cardSoft, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 14 }}>
            <Text style={{ color: theme.primary, fontSize: 14, fontWeight: '700' }}>Hủy</Text>
          </TouchableOpacity>
          <Text style={{ fontWeight: '800', fontSize: 17, color: theme.text }}>{wallet ? 'Sửa ví' : 'Ví mới'}</Text>
          <TouchableOpacity onPress={save} disabled={saving} style={{ backgroundColor: theme.primary, paddingHorizontal: 16, paddingVertical: 7, borderRadius: 14, opacity: saving ? 0.6 : 1 }}>
            <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>Lưu</Text>
          </TouchableOpacity>
        </View>
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 96 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
        >
          <Text style={label}>TÊN VÍ</Text>
          <TextInput value={name} onChangeText={setName} placeholder="VD: Vietcombank" placeholderTextColor={theme.textSecondary} style={input} />

          <Text style={label}>LOẠI</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {WTYPES.map((t) => (
              <TouchableOpacity
                key={t}
                onPress={() => { setType(t); if (!wallet) setIcon(WALLET_TYPE_ICON[t]); }}
                style={{
                  paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, marginRight: 8, marginBottom: 8,
                  backgroundColor: type === t ? theme.primary : theme.card, borderWidth: 1, borderColor: type === t ? theme.primary : theme.border,
                }}
              >
                <Text style={{ color: type === t ? '#fff' : theme.text, fontWeight: '600', fontSize: 13 }}>{WALLET_TYPE_LABEL[t]}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={label}>SỐ DƯ BAN ĐẦU</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity
              onPress={() => setNegative(!negative)}
              style={{
                paddingHorizontal: 16, paddingVertical: 13, marginRight: 8, borderRadius: 14,
                backgroundColor: negative ? theme.expense : theme.card, borderWidth: 1, borderColor: negative ? theme.expense : theme.border,
              }}
            >
              <Text style={{ color: negative ? '#fff' : theme.text, fontWeight: '800' }}>−</Text>
            </TouchableOpacity>
            <TextInput
              value={balanceText ? formatVND(parseAmountInput(balanceText)).replace(' ₫', '') : ''}
              onChangeText={(text) => setBalanceText(text.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={theme.textSecondary}
              style={[input, { flex: 1, minWidth: 0 }]}
            />
          </View>

          <Text style={label}>MÀU</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {colorPalette.map((c) => (
              <TouchableOpacity
                key={c}
                onPress={() => setColor(c)}
                style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c, marginRight: 10, marginBottom: 10, borderWidth: color === c ? 3 : 0, borderColor: theme.text }}
              />
            ))}
          </View>

          <Text style={label}>BIỂU TƯỢNG</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {WALLET_ICONS.map((i) => (
              <TouchableOpacity
                key={i}
                onPress={() => setIcon(i)}
                style={{
                  width: 46, height: 46, borderRadius: 15, marginRight: 8, marginBottom: 8,
                  alignItems: 'center', justifyContent: 'center',
                  backgroundColor: icon === i ? color : theme.card, borderWidth: 1, borderColor: icon === i ? color : theme.border,
                }}
              >
                <Ionicons name={i as any} size={22} color={icon === i ? '#fff' : theme.textSecondary} />
              </TouchableOpacity>
            ))}
          </View>

          {wallet && (
            <TouchableOpacity onPress={remove} style={{ padding: 15, alignItems: 'center', marginTop: 20 }}>
              <Text style={{ color: theme.expense, fontWeight: '700' }}>Xóa ví</Text>
            </TouchableOpacity>
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
        <KeyboardDoneButton />
      </KeyboardAvoidingView>
    </Modal>
  );
}
